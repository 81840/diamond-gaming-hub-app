
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type StationStatus = "available" | "in_use" | "maintenance";

type Station = {
  id: string;
  name: string;
  type: "playstation" | "pubg" | "other";
  hourly_rate: number;
  status: StationStatus;
};

type Session = {
  id: string;
  station_id: string;
  started_at: string;
  hourly_rate: number;
  total_amount: number;
  status: string;
};

type Booking = {
  id: string;
  station_id: string;
  start_at: string;
  end_at: string;
  status: string;
};

type Customer = {
  id: string;
  full_name: string;
  phone: string | null;
};

export default function SessionsPage() {
  const router = useRouter();

  const [stations, setStations] = useState<Station[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [, setTick] = useState(0);

  const [pendingStation, setPendingStation] = useState<Station | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTick((value) => value + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  async function loadData() {
    setError("");

    const [
      { data: stationData, error: stationError },
      { data: sessionData, error: sessionError },
      { data: bookingData, error: bookingError },
      { data: customerData, error: customerError },
    ] = await Promise.all([
      supabase
        .from("stations")
        .select("id, name, type, hourly_rate, status")
        .order("name"),

      supabase
        .from("sessions")
        .select("id, station_id, started_at, hourly_rate, total_amount, status")
        .eq("status", "active")
        .order("started_at"),

      supabase
        .from("bookings")
        .select("id, station_id, start_at, end_at, status")
        .order("start_at", { ascending: true }),

      supabase.rpc("get_booking_customers"),
    ]);

    if (stationError) {
      setError("تعذر تحميل الأجهزة: " + stationError.message);
      return;
    }

    if (sessionError) {
      setError("تعذر تحميل الجلسات: " + sessionError.message);
      return;
    }

    if (bookingError) {
      setError("تعذر تحميل الحجوزات: " + bookingError.message);
      return;
    }

    if (customerError) {
      setError("تعذر تحميل بيانات الزبائن: " + customerError.message);
      return;
    }

    setStations((stationData || []) as Station[]);
    setSessions((sessionData || []) as Session[]);
    setBookings((bookingData || []) as Booking[]);
    setCustomers((customerData || []) as Customer[]);
  }

  useEffect(() => {
    async function initialize() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (
        profileError ||
        !profile ||
        !["owner", "admin", "cashier"].includes(profile.role)
      ) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      await loadData();
      setLoading(false);
    }

    initialize();
  }, [router]);

  function getBlockingBooking(stationId: string) {
    const now = Date.now();

    const activeBookings = bookings
      .filter((booking) => {
        if (["cancelled", "completed"].includes(booking.status)) {
          return false;
        }

        return (
          booking.station_id === stationId &&
          new Date(booking.end_at).getTime() > now
        );
      })
      .sort(
        (a, b) =>
          new Date(a.start_at).getTime() -
          new Date(b.start_at).getTime()
      );

    return activeBookings[0] || null;
  }

  function getBookingTime(value: string) {
    return new Date(value).toLocaleTimeString("ar-SY", {
      timeZone: "Asia/Damascus",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }

  function getSessionForStation(stationId: string) {
    return sessions.find(
      (session) => session.station_id === stationId
    );
  }

  function openStartSession(station: Station) {
    setError("");
    setSuccess("");

    if (station.status !== "available") {
      setError("لا يمكن بدء جلسة: الجهاز غير متاح حالياً.");
      return;
    }

    if (getSessionForStation(station.id)) {
      setError("هذا الجهاز لديه جلسة نشطة بالفعل.");
      return;
    }

    setSelectedCustomerId("");
    setPendingStation(station);
  }

  async function startSession(customerId: string | null) {
    if (!pendingStation) return;

    const station = pendingStation;

    setError("");
    setSuccess("");
    setBusyId(station.id);

    const { data, error: rpcError } = await supabase.rpc(
      "start_station_session",
      {
        p_station_id: station.id,
        p_customer_id: customerId,
      }
    );

    if (rpcError) {
      setError("تعذر بدء الجلسة: " + rpcError.message);
      await loadData();
      setBusyId("");
      return;
    }

    const result = data as {
      success?: boolean;
      session_id?: string;
      message?: string;
    } | null;

    if (!result?.success) {
      setError(
        result?.message || "لم يتم بدء الجلسة. يرجى المحاولة مجدداً."
      );
      await loadData();
      setBusyId("");
      return;
    }

    setPendingStation(null);
    setSelectedCustomerId("");

    setSuccess("تم بدء الجلسة بنجاح.");
    await loadData();
    setBusyId("");
  }

  async function endSession(sessionId: string) {
    setError("");
    setSuccess("");
    setBusyId(sessionId);

    const { data, error } = await supabase.rpc(
      "close_session_and_create_sale",
      {
        p_session_id: sessionId,
      }
    );

    if (error) {
      setError("تعذر إنهاء الجلسة: " + error.message);
      setBusyId("");
      return;
    }

    const result = data as {
      success: boolean;
      minutes: number;
      total_amount: number;
      sale_id: string;
    };

    if (!result?.success) {
      setError("لم يتم إنهاء الجلسة. يرجى مراجعة قاعدة البيانات.");
      setBusyId("");
      return;
    }

    setSuccess(
      `تم إنهاء الجلسة وتسجيل الفاتورة بقيمة ${
        Number(result.total_amount).toLocaleString("en-US")
      } ل.س`
    );

    await loadData();
    setBusyId("");
  }

  function getElapsedTime(startedAt: string) {
    const elapsed = Math.max(
      0,
      Math.floor(
        (Date.now() - new Date(startedAt).getTime()) / 1000
      )
    );

    const hours = Math.floor(elapsed / 3600);
    const minutes = Math.floor((elapsed % 3600) / 60);
    const seconds = elapsed % 60;

    return `${hours} ساعة ${minutes} دقيقة ${seconds} ثانية`;
  }

  function getEstimatedAmount(session: Session) {
    const elapsedMinutes = Math.max(
      1,
      Math.ceil(
        (Date.now() - new Date(session.started_at).getTime()) /
          60000
      )
    );

    return Math.round(
      (Number(session.hourly_rate) * elapsedMinutes) / 60
    );
  }

  function statusLabel(status: StationStatus) {
    if (status === "available") return "متاح";
    if (status === "in_use") return "قيد الاستخدام";
    return "صيانة";
  }

  if (loading) {
    return (
      <main
        dir="rtl"
        className="admin-shell admin-safe-bottom min-h-screen px-4 py-10 text-foreground sm:px-7"
      >
        <div className="admin-panel mx-auto max-w-6xl text-center text-text-muted">
          جاري تحميل الكاشير...
        </div>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="admin-shell min-h-screen px-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] pt-6 text-foreground sm:px-7 lg:px-10 lg:py-10"
    >
      <div className="mx-auto max-w-6xl">
      <header className="mb-8 border-b border-diamond-gold/20 pb-6">
        <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
          DIAMOND GAMING HUB
        </p>
        <h1 className="admin-gradient-text text-3xl font-bold sm:text-4xl">
          الكاشير وإدارة الجلسات
        </h1>
        <p className="mt-3 leading-7 text-text-muted">
          إدارة وقت اللعب وحساب الفواتير تلقائياً
        </p>
      </header>

      <nav className="mb-7 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => router.push("/admin")}
          className="admin-button admin-button-secondary min-h-12 px-5"
        >
          الرئيسية
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/sessions")}
          className="admin-button admin-button-primary min-h-12 px-5"
        >
          إدارة الجلسات
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/pos")}
          className="admin-button admin-button-secondary min-h-12 px-5"
        >
          الكاشير والبيع
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/products")}
          className="admin-button admin-button-secondary min-h-12 px-5"
        >
          المنتجات والمخزون
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/sales")}
          className="admin-button admin-button-secondary min-h-12 px-5"
        >
          سجل المبيعات
        </button>
      </nav>

      {error && (
        <p
          className="mb-5 rounded-xl border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-status-danger"
        >
          {error}
        </p>
      )}

      {success && (
        <p
          className="mb-5 rounded-xl border border-status-available/30 bg-status-available/10 px-4 py-3 text-status-available"
        >
          {success}
        </p>
      )}

      <section className="mt-8">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="admin-gradient-text text-2xl font-bold">
            أجهزة الصالة ({stations.length})
          </h2>
        </div>

        {stations.length === 0 ? (
          <p className="admin-panel text-center text-text-muted">
            لا توجد أجهزة مضافة حالياً.
          </p>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {stations.map((station) => {
              const session = getSessionForStation(station.id);
              const booking = getBlockingBooking(station.id);

              const isBusy =
                busyId === station.id ||
                (session && busyId === session.id);

              return (
                <article
                  key={station.id}
                  className={`admin-panel admin-device-card admin-device-card-${session ? "in_use" : station.status} grid gap-4`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-xl font-bold text-foreground">
                        {station.name}
                      </h3>
                      <p className="mt-1 text-sm text-text-muted">
                        النوع:{" "}
                        {station.type === "playstation"
                          ? "PlayStation"
                          : station.type === "pubg"
                            ? "PUBG Mobile"
                            : "أخرى"}
                      </p>
                    </div>
                    <span
                      className={`admin-badge inline-flex border px-3 py-1 text-xs font-semibold ${
                        station.status === "available"
                          ? "admin-badge-available"
                          : station.status === "in_use"
                            ? "admin-badge-danger"
                            : "admin-badge-reserved"
                      }`}
                    >
                        الحالة: {statusLabel(station.status)}
                    </span>
                  </div>

                  <div className="rounded-xl border border-diamond-gold/15 bg-white/5 p-4">
                    <p className="text-sm text-text-muted">سعر الساعة</p>
                    <p className="mt-1 font-semibold text-diamond-gold">
                      {Number(station.hourly_rate).toLocaleString("en-US")} ل.س
                    </p>
                  </div>

                  {booking && !session && (
                    <div
                      className="rounded-[14px] border border-status-reserved/50 bg-status-reserved/10 p-4 text-status-reserved"
                    >
                      <strong className="admin-badge admin-badge-reserved inline-flex border px-3 py-1 text-xs">
                        {new Date(booking.start_at).getTime() <= Date.now()
                          ? "الجهاز محجوز حالياً"
                          : "يوجد حجز قادم لهذا الجهاز"}
                      </strong>

                      <p className="mt-2 text-sm">
                        موعد الحجز: {getBookingTime(booking.start_at)}
                        {" — "}
                        {getBookingTime(booking.end_at)}
                      </p>
                    </div>
                  )}

                  {session ? (
                    <div className="grid gap-4 border-t border-white/10 pt-4">
                      <h3 className="font-semibold text-foreground">
                        الجلسة الحالية
                      </h3>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-diamond-gold/20 bg-white/5 p-4">
                          <p className="text-sm text-text-muted">مدة اللعب</p>
                          <p className="mt-2 text-lg font-bold text-foreground">
                            {getElapsedTime(session.started_at)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-diamond-gold/20 bg-white/5 p-4">
                          <p className="text-sm text-text-muted">المبلغ التقريبي</p>
                          <p className="admin-gradient-text mt-1 text-3xl font-extrabold tabular-nums">
                            {getEstimatedAmount(session).toLocaleString("en-US")}{" "}
                            <span className="text-base">ل.س</span>
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!!isBusy}
                        onClick={() => endSession(session.id)}
                        className="admin-button admin-button-danger min-h-14 w-full px-6 text-base disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isBusy
                          ? "جاري إنهاء الجلسة..."
                          : "إنهاء الجلسة وتسجيل الفاتورة"}
                      </button>
                    </div>
                  ) : station.status === "available" && !booking ? (
                    <button
                      type="button"
                      disabled={!!isBusy}
                      onClick={() => openStartSession(station)}
                      className="admin-button admin-button-primary min-h-14 w-full px-6 text-base disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isBusy ? "جاري بدء الجلسة..." : "بدء جلسة"}
                    </button>
                  ) : booking ? (
                    <p className="font-semibold text-status-reserved">
                      لا يمكن بدء جلسة جديدة بسبب وجود حجز قائم أو قادم.
                    </p>
                  ) : (
                    <p className="text-sm text-text-muted">
                      {station.status === "maintenance"
                        ? "الجهاز تحت الصيانة."
                        : "الجهاز قيد الاستخدام ولا توجد جلسة نشطة ظاهرة."}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {pendingStation && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            dir="rtl"
            className="admin-modal w-full max-w-md p-6 text-foreground shadow-[0_20px_60px_#000a]"
          >
            <h2 className="admin-gradient-text text-xl font-bold">
              بدء جلسة جديدة
            </h2>

            <p className="mt-4 text-text-muted">
              الجهاز: <strong>{pendingStation.name}</strong>
            </p>

            <label
              htmlFor="session-customer"
              className="mb-2 mt-5 block font-semibold text-text-muted"
            >
              اختر الزبون
            </label>

            <select
              id="session-customer"
              value={selectedCustomerId}
              onChange={(event) =>
                setSelectedCustomerId(event.target.value)
              }
              className="admin-input mb-5 min-h-12 w-full rounded-[10px] border px-4 py-3"
            >
              <option value="">بدون زبون</option>

              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.full_name}
                  {customer.phone ? ` - ${customer.phone}` : ""}
                </option>
              ))}
            </select>

            {customers.length === 0 && (
              <p className="mb-4 text-sm text-status-reserved">
                لا يوجد زبائن مسجلون حالياً. يمكنك بدء الجلسة بدون زبون.
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busyId === pendingStation.id}
                onClick={() =>
                  startSession(selectedCustomerId || null)
                }
                className="admin-button admin-button-primary min-h-12 min-w-32 flex-1 px-5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busyId === pendingStation.id
                  ? "جاري بدء الجلسة..."
                  : "تأكيد وبدء الجلسة"}
              </button>

              <button
                type="button"
                disabled={busyId === pendingStation.id}
                onClick={() => {
                  setPendingStation(null);
                  setSelectedCustomerId("");
                }}
                className="admin-button admin-button-secondary min-h-12 min-w-24 flex-1 px-5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </main>
  );
}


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
      <main dir="rtl" style={{ padding: 30 }}>
        جاري تحميل الكاشير...
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      style={{
        minHeight: "100vh",
        padding: 24,
        maxWidth: 1100,
        margin: "auto",
      }}
    >
      <header style={{ marginBottom: 25 }}>
        <h1>DIAMOND GAMING HUB</h1>
        <h2>الكاشير وإدارة الجلسات</h2>
        <p>إدارة وقت اللعب وحساب الفواتير تلقائياً</p>
      </header>

      <nav
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 25,
        }}
      >
        <button
          type="button"
          onClick={() => router.push("/admin")}
          style={{ padding: 12, cursor: "pointer" }}
        >
          الرئيسية
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/sessions")}
          style={{ padding: 12, cursor: "pointer" }}
        >
          إدارة الجلسات
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/pos")}
          style={{ padding: 12, cursor: "pointer" }}
        >
          الكاشير والبيع
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/products")}
          style={{ padding: 12, cursor: "pointer" }}
        >
          المنتجات والمخزون
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/sales")}
          style={{ padding: 12, cursor: "pointer" }}
        >
          سجل المبيعات
        </button>
      </nav>

      {error && (
        <p
          style={{
            color: "#991b1b",
            background: "#fee2e2",
            padding: 12,
            borderRadius: 8,
            marginBottom: 15,
          }}
        >
          {error}
        </p>
      )}

      {success && (
        <p
          style={{
            color: "#166534",
            background: "#dcfce7",
            padding: 12,
            borderRadius: 8,
            marginBottom: 15,
          }}
        >
          {success}
        </p>
      )}

      <hr />

      <section style={{ marginTop: 25 }}>
        <h2>أجهزة الصالة ({stations.length})</h2>

        {stations.length === 0 ? (
          <p>لا توجد أجهزة مضافة حالياً.</p>
        ) : (
          <div style={{ display: "grid", gap: 16 }}>
            {stations.map((station) => {
              const session = getSessionForStation(station.id);
              const booking = getBlockingBooking(station.id);

              const isBusy =
                busyId === station.id ||
                (session && busyId === session.id);

              return (
                <article
                  key={station.id}
                  style={{
                    border: "1px solid #888",
                    borderRadius: 12,
                    padding: 18,
                    display: "grid",
                    gap: 12,
                  }}
                >
                  <h3>{station.name}</h3>

                  <p>
                    النوع:{" "}
                    {station.type === "playstation"
                      ? "PlayStation"
                      : station.type === "pubg"
                        ? "PUBG Mobile"
                        : "أخرى"}
                  </p>

                  <p>
                    سعر الساعة:{" "}
                    {Number(station.hourly_rate).toLocaleString(
                      "en-US"
                    )}{" "}
                    ل.س
                  </p>

                  <p>
                    الحالة: {statusLabel(station.status)}
                  </p>

                  {booking && !session && (
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 8,
                        background: "#fef3c7",
                        color: "#92400e",
                        border: "1px solid #f59e0b",
                      }}
                    >
                      <strong>
                        {new Date(booking.start_at).getTime() <= Date.now()
                          ? "الجهاز محجوز حالياً"
                          : "يوجد حجز قادم لهذا الجهاز"}
                      </strong>

                      <p style={{ marginBottom: 0 }}>
                        موعد الحجز: {getBookingTime(booking.start_at)}
                        {" — "}
                        {getBookingTime(booking.end_at)}
                      </p>
                    </div>
                  )}

                  {session ? (
                    <>
                      <hr />

                      <h3>الجلسة الحالية</h3>

                      <p>
                        مدة اللعب:{" "}
                        {getElapsedTime(session.started_at)}
                      </p>

                      <p>
                        المبلغ التقريبي:{" "}
                        {getEstimatedAmount(
                          session
                        ).toLocaleString("en-US")}{" "}
                        ل.س
                      </p>

                      <button
                        type="button"
                        disabled={!!isBusy}
                        onClick={() => endSession(session.id)}
                        style={{
                          padding: 14,
                          cursor: "pointer",
                          borderRadius: 8,
                        }}
                      >
                        {isBusy
                          ? "جاري إنهاء الجلسة..."
                          : "إنهاء الجلسة وتسجيل الفاتورة"}
                      </button>
                    </>
                  ) : station.status === "available" && !booking ? (
                    <button
                      type="button"
                      disabled={!!isBusy}
                      onClick={() => openStartSession(station)}
                      style={{
                        padding: 14,
                        cursor: "pointer",
                        borderRadius: 8,
                      }}
                    >
                      {isBusy ? "جاري بدء الجلسة..." : "بدء جلسة"}
                    </button>
                  ) : booking ? (
                    <p style={{ color: "#b45309", fontWeight: "bold" }}>
                      لا يمكن بدء جلسة جديدة بسبب وجود حجز قائم أو قادم.
                    </p>
                  ) : (
                    <p>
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
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(0, 0, 0, 0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            dir="rtl"
            style={{
              background: "#fff",
              color: "#111",
              width: "100%",
              maxWidth: 450,
              padding: 24,
              borderRadius: 14,
              boxShadow: "0 10px 35px rgba(0,0,0,0.3)",
            }}
          >
            <h2 style={{ marginTop: 0 }}>بدء جلسة جديدة</h2>

            <p>
              الجهاز: <strong>{pendingStation.name}</strong>
            </p>

            <label
              htmlFor="session-customer"
              style={{
                display: "block",
                marginBottom: 8,
                fontWeight: "bold",
              }}
            >
              اختر الزبون
            </label>

            <select
              id="session-customer"
              value={selectedCustomerId}
              onChange={(event) =>
                setSelectedCustomerId(event.target.value)
              }
              style={{
                width: "100%",
                padding: 12,
                borderRadius: 8,
                border: "1px solid #999",
                marginBottom: 18,
                fontSize: 16,
                background: "#fff",
                color: "#111",
              }}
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
              <p style={{ color: "#92400e", fontSize: 14 }}>
                لا يوجد زبائن مسجلون حالياً. يمكنك بدء الجلسة بدون زبون.
              </p>
            )}

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <button
                type="button"
                disabled={busyId === pendingStation.id}
                onClick={() =>
                  startSession(selectedCustomerId || null)
                }
                style={{
                  flex: 1,
                  minWidth: 130,
                  padding: 13,
                  borderRadius: 8,
                  cursor: "pointer",
                  background: "#166534",
                  color: "#fff",
                  border: "none",
                  fontWeight: "bold",
                }}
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
                style={{
                  flex: 1,
                  minWidth: 100,
                  padding: 13,
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

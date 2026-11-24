
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type StationStatus = "available" | "in_use" | "maintenance";
type UserRole = "owner" | "admin" | "cashier";

type Station = {
  id: string;
  name: string;
  type: "playstation" | "pubg" | "other";
  hourly_rate: number;
  status: StationStatus;
};

type Booking = {
  id: string;
  station_id: string;
  start_at: string;
  end_at: string;
  status: string;
  customer_id: string | null;
};

export default function AdminPage() {
  const router = useRouter();

  const [name, setName] = useState("جاري التحميل...");
  const [role, setRole] = useState<UserRole>("cashier");
  const [stations, setStations] = useState<Station[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [stationName, setStationName] = useState("");
  const [stationType, setStationType] =
    useState<Station["type"]>("playstation");
  const [hourlyRate, setHourlyRate] = useState("");

  const [todayKey, setTodayKey] = useState("");
  const [currentTime, setCurrentTime] = useState(0);

  const canManageStations = role === "owner" || role === "admin";

  function getDamascusDateKey(date: Date) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Damascus",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);

    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;

    return `${year}-${month}-${day}`;
  }

  useEffect(() => {
    const now = new Date();
    setTodayKey(getDamascusDateKey(now));
    setCurrentTime(now.getTime());
  }, []);

  function getBookingTime(value: string) {
    return new Date(value).toLocaleTimeString("ar-SY", {
      timeZone: "Asia/Damascus",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }

  async function loadStations() {
    setError("");

    const [
      { data: stationData, error: stationError },
      { data: bookingData, error: bookingError },
    ] = await Promise.all([
      supabase
        .from("stations")
        .select("id, name, type, hourly_rate, status")
        .order("name"),

      supabase
        .from("bookings")
        .select("id, station_id, start_at, end_at, status, customer_id")
        .order("start_at", { ascending: true }),
    ]);

    if (stationError) {
      setError("تعذر تحميل الأجهزة: " + stationError.message);
      return;
    }

    if (bookingError) {
      setError("تعذر تحميل الحجوزات: " + bookingError.message);
      return;
    }

    setStations((stationData || []) as Station[]);
    setBookings((bookingData || []) as Booking[]);
  }

  useEffect(() => {
    async function checkAccess() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();

      if (
        error ||
        !profile ||
        !["owner", "admin", "cashier"].includes(profile.role)
      ) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      setName(profile.full_name || "موظف");
      setRole(profile.role as UserRole);

      await loadStations();
      setLoading(false);
    }

    checkAccess();
  }, [router]);

  async function addStation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!canManageStations) {
      setError("ليس لديك صلاحية إضافة الأجهزة.");
      return;
    }

    setError("");
    setSuccess("");

    const rate = Number(hourlyRate);

    if (
      !stationName.trim() ||
      !hourlyRate ||
      !Number.isFinite(rate) ||
      rate < 0
    ) {
      setError("أدخل اسم الجهاز وسعر ساعة صحيح.");
      return;
    }

    setSaving(true);

    const { error } = await supabase.from("stations").insert({
      name: stationName.trim(),
      type: stationType,
      hourly_rate: rate,
      status: "available",
    });

    if (error) {
      setError("تعذرت إضافة الجهاز: " + error.message);
    } else {
      setStationName("");
      setHourlyRate("");
      setSuccess("تمت إضافة الجهاز بنجاح.");
      await loadStations();
    }

    setSaving(false);
  }

  async function changeStatus(id: string, status: StationStatus) {
    if (!canManageStations) {
      setError("ليس لديك صلاحية تغيير حالة الأجهزة.");
      return;
    }

    setError("");
    setSuccess("");

    const { error } = await supabase
      .from("stations")
      .update({ status })
      .eq("id", id);

    if (error) {
      setError("تعذر تحديث حالة الجهاز: " + error.message);
      return;
    }

    setSuccess("تم تحديث حالة الجهاز.");
    await loadStations();
  }

  async function deleteStation(id: string) {
    if (!canManageStations) {
      setError("ليس لديك صلاحية حذف الأجهزة.");
      return;
    }

    const confirmed = window.confirm(
      "هل أنت متأكد من حذف هذا الجهاز؟"
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    const { error } = await supabase
      .from("stations")
      .delete()
      .eq("id", id);

    if (error) {
      setError("تعذر حذف الجهاز: " + error.message);
      return;
    }

    setSuccess("تم حذف الجهاز.");
    await loadStations();
  }

  function typeLabel(type: Station["type"]) {
    if (type === "playstation") return "PlayStation";
    if (type === "pubg") return "PUBG";
    return "أخرى";
  }

  function statusLabel(status: StationStatus) {
    if (status === "available") return "متاح";
    if (status === "in_use") return "قيد الاستخدام";
    return "صيانة";
  }

  const todayBookings = bookings.filter((booking) => {
    if (["cancelled", "completed"].includes(booking.status)) {
      return false;
    }

    return (
      todayKey !== "" &&
      getDamascusDateKey(new Date(booking.start_at)) === todayKey
    );
  });

  function getStationBookingInfo(stationId: string) {
    const now = currentTime;

    const stationBookings = todayBookings
      .filter((booking) => booking.station_id === stationId)
      .sort(
        (a, b) =>
          new Date(a.start_at).getTime() -
          new Date(b.start_at).getTime()
      );

    const currentBooking = stationBookings.find((booking) => {
      const start = new Date(booking.start_at).getTime();
      const end = new Date(booking.end_at).getTime();

      return start <= now && now < end;
    });

    if (currentBooking) {
      return {
        label: "محجوز حالياً",
        color: "#b45309",
        background: "#fef3c7",
        booking: currentBooking,
      };
    }

    const nextBooking = stationBookings.find(
      (booking) => new Date(booking.start_at).getTime() > now
    );

    if (nextBooking) {
      return {
        label: "محجوز لاحقاً اليوم",
        color: "#1d4ed8",
        background: "#dbeafe",
        booking: nextBooking,
      };
    }

    return null;
  }

  if (loading) {
    return (
      <main dir="rtl" style={{ padding: 30 }}>
        جاري تحميل لوحة الإدارة...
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
      <header style={{ marginBottom: 30 }}>
        <h1>DIAMOND GAMING HUB</h1>
        <h2>لوحة الإدارة</h2>
        <p>أهلاً بك {name}</p>
        <p>
          الصلاحية:{" "}
          <strong>
            {role === "owner"
              ? "المالك"
              : role === "admin"
              ? "مدير"
              : "كاشير"}
          </strong>
        </p>
        <p>إدارة أجهزة الصالة والكاشير والحجوزات</p>
      </header>

      <nav
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 25,
        }}
      >
        {role === "owner" && (
          <button
            type="button"
            onClick={() => router.push("/admin/users")}
            style={{
              padding: 12,
              cursor: "pointer",
              fontWeight: "bold",
              backgroundColor: "#1d4ed8",
              color: "white",
              border: "none",
              borderRadius: 6,
            }}
          >
            {"\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646"}
          </button>
        )}

        <button
          type="button"
          onClick={() => router.push("/admin/sessions")}
          style={{ padding: 12, cursor: "pointer" }}
        >
          إدارة الجلسات
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/bookings")}
          style={{ padding: 12, cursor: "pointer" }}
        >
          إدارة الحجوزات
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

        {/* سجل المبيعات متاح للمالك والمدير والكاشير */}
        <button
          type="button"
          onClick={() => router.push("/admin/sales")}
          style={{ padding: 12, cursor: "pointer" }}
        >
          سجل المبيعات
        </button>

        {/* بقية الوظائف الإدارية تبقى مخفية عن الكاشير */}
        {role !== "cashier" && (
          <>
            <button
              type="button"
              onClick={() => router.push("/admin/purchases")}
              style={{ padding: 12, cursor: "pointer" }}
            >
              تسجيل المشتريات
            </button>

            <button
              type="button"
              onClick={() => router.push("/admin/purchases/history")}
              style={{ padding: 12, cursor: "pointer" }}
            >
              سجل المشتريات
            </button>

            <button
              type="button"
              onClick={() => router.push("/admin/cash-closing")}
              style={{
                padding: 12,
                cursor: "pointer",
                fontWeight: "bold",
                backgroundColor: "#16a34a",
                color: "white",
                border: "none",
                borderRadius: 6,
              }}
            >
              إغلاق الصندوق اليومي
            </button>

            <button
              type="button"
              onClick={() => router.push("/admin/stock-movements")}
              style={{
                padding: 12,
                cursor: "pointer",
                fontWeight: "bold",
                backgroundColor: "#facc15",
                color: "#111827",
                border: "none",
                borderRadius: 6,
              }}
            >
              حركات المخزون
            </button>
          </>
        )}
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

      <section style={{ marginBottom: 25 }}>
        <h2>ملخص حجوزات اليوم</h2>

        <div
          style={{
            padding: 18,
            border: "1px solid #888",
            borderRadius: 10,
            marginTop: 12,
          }}
        >
          <h2 style={{ margin: 0 }}>
            {todayBookings.length} حجز
          </h2>

          <p style={{ marginBottom: 0 }}>
            عدد الحجوزات غير الملغاة وغير المكتملة لهذا اليوم.
          </p>
        </div>
      </section>

      {canManageStations && (
        <>
          <hr />

          <section style={{ marginTop: 25, marginBottom: 35 }}>
            <h2>إضافة جهاز جديد</h2>

            <form
              onSubmit={addStation}
              style={{
                display: "grid",
                gap: 12,
                maxWidth: 500,
              }}
            >
              <label>اسم الجهاز</label>

              <input
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                placeholder="مثلاً: PlayStation 1"
                required
                style={{ padding: 12 }}
              />

              <label>نوع الجهاز</label>

              <select
                value={stationType}
                onChange={(e) =>
                  setStationType(e.target.value as Station["type"])
                }
                style={{ padding: 12 }}
              >
                <option value="playstation">PlayStation</option>
                <option value="pubg">PUBG Mobile</option>
                <option value="other">أخرى</option>
              </select>

              <label>سعر الساعة بالليرة السورية</label>

              <input
                type="number"
                min="0"
                step="1"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                placeholder="مثلاً: 10000"
                required
                style={{ padding: 12 }}
              />

              <button
                type="submit"
                disabled={saving}
                style={{ padding: 14, cursor: "pointer" }}
              >
                {saving ? "جاري الإضافة..." : "إضافة الجهاز"}
              </button>
            </form>
          </section>

          <hr />
        </>
      )}

      <section style={{ marginTop: 25 }}>
        <h2>أجهزة الصالة ({stations.length})</h2>

        {stations.length === 0 ? (
          <p>ما في أجهزة مضافة حالياً.</p>
        ) : (
          <div style={{ display: "grid", gap: 15 }}>
            {stations.map((station) => {
              const bookingInfo = getStationBookingInfo(station.id);

              return (
                <article
                  key={station.id}
                  style={{
                    border: "1px solid #888",
                    borderRadius: 10,
                    padding: 16,
                    display: "grid",
                    gap: 10,
                  }}
                >
                  <h3>{station.name}</h3>

                  <p>النوع: {typeLabel(station.type)}</p>

                  <p>
                    سعر الساعة:{" "}
                    {Number(station.hourly_rate).toLocaleString("en-US")} ل.س
                  </p>

                  <p>
                    حالة الجهاز:{" "}
                    <strong>{statusLabel(station.status)}</strong>
                  </p>

                  {bookingInfo && (
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 8,
                        background: bookingInfo.background,
                        color: bookingInfo.color,
                        border: `1px solid ${bookingInfo.color}`,
                      }}
                    >
                      <strong>{bookingInfo.label}</strong>

                      <p style={{ marginBottom: 0 }}>
                        موعد الحجز:{" "}
                        {getBookingTime(bookingInfo.booking.start_at)}
                        {" — "}
                        {getBookingTime(bookingInfo.booking.end_at)}
                      </p>
                    </div>
                  )}

                  {!bookingInfo && (
                    <p
                      style={{
                        color: "#15803d",
                        fontWeight: "bold",
                      }}
                    >
                      لا يوجد حجز قادم لهذا الجهاز اليوم.
                    </p>
                  )}

                  {canManageStations && (
                    <>
                      <label>تغيير حالة الجهاز</label>

                      <select
                        value={station.status}
                        onChange={(e) =>
                          changeStatus(
                            station.id,
                            e.target.value as StationStatus
                          )
                        }
                        style={{ padding: 10 }}
                      >
                        <option value="available">متاح</option>
                        <option value="in_use">قيد الاستخدام</option>
                        <option value="maintenance">صيانة</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => deleteStation(station.id)}
                        style={{ padding: 10, cursor: "pointer" }}
                      >
                        حذف الجهاز
                      </button>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

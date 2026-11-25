
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type UserRole = "owner" | "admin" | "cashier";

type Station = {
  id: string;
  name: string;
  type: string;
  status: string;
};

type Customer = {
  id: string;
  full_name: string;
  phone: string | null;
};

type Booking = {
  id: string;
  customer_id: string | null;
  station_id: string;
  start_at: string;
  end_at: string;
  status: string;
  created_at: string;
};

const DAMASCUS_TIME_ZONE = "Asia/Damascus";

function getDateKeyInDamascus(date: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DAMASCUS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

function getDamascusDateTime(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DAMASCUS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const getPart = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);

  return {
    year: getPart("year"),
    month: getPart("month"),
    day: getPart("day"),
    hour: getPart("hour"),
    minute: getPart("minute"),
    second: getPart("second"),
  };
}

// تحويل وقت دمشق المحلي إلى لحظة زمنية صحيحة عالمياً.
function createDamascusDate(dateKey: string, time: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);

  if (
    !year ||
    !month ||
    !day ||
    Number.isNaN(hour) ||
    Number.isNaN(minute)
  ) {
    return new Date(NaN);
  }

  const targetTimestamp = Date.UTC(
    year,
    month - 1,
    day,
    hour,
    minute,
    0
  );

  let timestamp = targetTimestamp;

  for (let i = 0; i < 4; i++) {
    const local = getDamascusDateTime(new Date(timestamp));

    const representedTimestamp = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      local.hour,
      local.minute,
      local.second
    );

    const difference = targetTimestamp - representedTimestamp;

    if (difference === 0) break;

    timestamp += difference;
  }

  const result = new Date(timestamp);
  const check = getDamascusDateTime(result);

  if (
    check.year !== year ||
    check.month !== month ||
    check.day !== day ||
    check.hour !== hour ||
    check.minute !== minute
  ) {
    return new Date(NaN);
  }

  return result;
}

export default function BookingsPage() {
  const router = useRouter();

  const [role, setRole] = useState<UserRole | null>(null);
  const [stations, setStations] = useState<Station[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);

  const [stationId, setStationId] = useState("");
  const [customerId, setCustomerId] = useState("");

  // نحدد التاريخ بعد فتح الصفحة في المتصفح لتجنب خطأ Next.js أثناء البناء.
  const [bookingDate, setBookingDate] = useState("");
  const [todayKey, setTodayKey] = useState("");

  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [notes, setNotes] = useState("");

  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isAdmin = role === "owner" || role === "admin";

  function createBookingDate(time: string) {
    return createDamascusDate(bookingDate, time);
  }

  function getTime(value: string) {
    return new Date(value).toLocaleTimeString("ar-SY", {
      timeZone: DAMASCUS_TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }

  async function loadData() {
    setError("");

    const [
      { data: stationData, error: stationError },
      { data: customerData, error: customerError },
      { data: bookingData, error: bookingError },
    ] = await Promise.all([
      supabase
        .from("stations")
        .select("id, name, type, status")
        .order("name"),

      supabase.rpc("get_booking_customers"),

      supabase
        .from("bookings")
        .select(
          "id, customer_id, station_id, start_at, end_at, status, created_at"
        )
        .order("start_at", { ascending: false }),
    ]);

    if (stationError) {
      setError("تعذر تحميل الأجهزة: " + stationError.message);
      return;
    }

    if (customerError) {
      setError("تعذر تحميل بيانات الزبائن: " + customerError.message);
      return;
    }

    if (bookingError) {
      setError("تعذر تحميل الحجوزات: " + bookingError.message);
      return;
    }

    setStations((stationData || []) as Station[]);
    setCustomers((customerData || []) as Customer[]);
    setBookings((bookingData || []) as Booking[]);
  }

  useEffect(() => {
    async function initialize() {
      try {
        // قراءة تاريخ دمشق بعد تحميل الصفحة في المتصفح.
        const today = getDateKeyInDamascus();
        setTodayKey(today);
        setBookingDate(today);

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

        setRole(profile.role as UserRole);
        await loadData();
      } catch (err) {
        setError(
          err instanceof Error
            ? "حدث خطأ أثناء تحميل الصفحة: " + err.message
            : "حدث خطأ غير متوقع أثناء تحميل الصفحة."
        );
      } finally {
        setLoading(false);
      }
    }

    initialize();
  }, [router]);

  function getCustomerName(id: string | null) {
    if (!id) return "بدون زبون محدد";

    const customer = customers.find((item) => item.id === id);

    return customer?.full_name || "زبون غير معروف";
  }

  function getCustomerPhone(id: string | null) {
    if (!id) return "";

    const customer = customers.find((item) => item.id === id);

    return customer?.phone || "";
  }

  function getStationName(id: string) {
    return (
      stations.find((item) => item.id === id)?.name ||
      "جهاز غير معروف"
    );
  }

  function getStatusLabel(status: string) {
    const labels: Record<string, string> = {
      pending: "قيد الانتظار",
      confirmed: "مؤكد",
      completed: "مكتمل",
      cancelled: "ملغى",
    };

    return labels[status] || status;
  }

  async function createCustomer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setSuccess("");

    const fullName = newCustomerName.trim();
    const phone = newCustomerPhone.trim();

    if (!fullName || !phone) {
      setError("يرجى إدخال اسم الزبون ورقم هاتفه.");
      return;
    }

    setSavingCustomer(true);

    try {
      const { data, error: customerError } = await supabase.rpc(
        "create_booking_customer",
        {
          p_full_name: fullName,
          p_phone: phone,
        }
      );

      if (customerError) {
        if (
          customerError.message.includes("customers_phone_key") ||
          customerError.message.toLowerCase().includes("duplicate key")
        ) {
          setError("رقم الهاتف مسجل مسبقاً. اختر الزبون من القائمة.");
        } else {
          setError("تعذرت إضافة الزبون: " + customerError.message);
        }
        return;
      }

      if (!data) {
        setError("لم يتم إرجاع معرّف الزبون الجديد.");
        return;
      }

      await loadData();

      setCustomerId(data as string);
      setNewCustomerName("");
      setNewCustomerPhone("");
      setShowNewCustomer(false);
      setSuccess("تمت إضافة الزبون بنجاح واختياره للحجز.");
    } catch (err) {
      setError(
        err instanceof Error
          ? "حدث خطأ أثناء إضافة الزبون: " + err.message
          : "حدث خطأ غير متوقع أثناء إضافة الزبون."
      );
    } finally {
      setSavingCustomer(false);
    }
  }

  async function createBooking(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!stationId || !bookingDate || !startAt || !endAt) {
      setError("يرجى تحديد الجهاز والتاريخ ووقت البداية والنهاية.");
      return;
    }

    const start = createBookingDate(startAt);
    const end = createBookingDate(endAt);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      setError("وقت النهاية يجب أن يكون بعد وقت البداية في التاريخ المحدد.");
      return;
    }

    if (start <= new Date()) {
      setError("لا يمكن إنشاء حجز بوقت بداية مضى. اختر تاريخاً أو ساعة قادمة.");
      return;
    }

    const selectedStation = stations.find(
      (station) => station.id === stationId
    );

    if (!selectedStation) {
      setError("الجهاز المحدد غير موجود.");
      return;
    }

    if (selectedStation.status === "maintenance") {
      setError("هذا الجهاز في الصيانة ولا يمكن حجزه.");
      return;
    }

    setSaving(true);

    try {
      const { data: activeSessions, error: sessionError } = await supabase
        .from("sessions")
        .select("id")
        .eq("station_id", stationId)
        .eq("status", "active")
        .limit(1);

      if (sessionError) {
        setError("تعذر التحقق من حالة الجهاز: " + sessionError.message);
        return;
      }

      if (activeSessions && activeSessions.length > 0) {
        setError("هذا الجهاز مشغول حالياً بجلسة لعب، لا يمكن حجزه.");
        return;
      }

      const { data, error: bookingError } = await supabase.rpc(
        "create_station_booking",
        {
          p_station_id: stationId,
          p_start_at: start.toISOString(),
          p_end_at: end.toISOString(),
          p_customer_id: customerId || null,
          p_notes: notes.trim() || null,
        }
      );

      if (bookingError) {
        setError("تعذر إنشاء الحجز: " + bookingError.message);
        return;
      }

      const result = data as {
        success?: boolean;
        booking_id?: string;
        message?: string;
      } | null;

      if (!result?.success) {
        setError(
          result?.message ||
            "لم يتم إنشاء الحجز. يرجى المحاولة مجدداً."
        );
        return;
      }

      setSuccess("تم إنشاء الحجز بنجاح.");

      setStationId("");
      setCustomerId("");
      setStartAt("");
      setEndAt("");
      setNotes("");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? "حدث خطأ: " + err.message
          : "حدث خطأ غير متوقع أثناء إنشاء الحجز."
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(bookingId: string, status: string) {
    setError("");
    setSuccess("");
    setBusyId(bookingId);

    try {
      const { error: updateError } = await supabase.rpc(
        "update_booking_status",
        {
          p_booking_id: bookingId,
          p_status: status,
        }
      );

      if (updateError) {
        setError("تعذر تحديث حالة الحجز: " + updateError.message);
        return;
      }

      setSuccess("تم تحديث حالة الحجز بنجاح.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? "حدث خطأ: " + err.message
          : "تعذر تحديث حالة الحجز."
      );
    } finally {
      setBusyId("");
    }
  }

  async function deleteBooking(bookingId: string) {
    if (!isAdmin) return;

    const confirmed = window.confirm(
      "هل أنت متأكد من حذف هذا الحجز؟"
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setBusyId(bookingId);

    try {
      const { error: deleteError } = await supabase
        .from("bookings")
        .delete()
        .eq("id", bookingId);

      if (deleteError) {
        setError("تعذر حذف الحجز: " + deleteError.message);
        return;
      }

      setSuccess("تم حذف الحجز بنجاح.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? "حدث خطأ: " + err.message
          : "تعذر حذف الحجز."
      );
    } finally {
      setBusyId("");
    }
  }

  // عرض حجوزات التاريخ الذي اختاره المستخدم.
  const selectedDateBookings = bookings.filter((booking) => {
    return (
      bookingDate !== "" &&
      getDateKeyInDamascus(new Date(booking.start_at)) === bookingDate
    );
  });

  const activeBookings = selectedDateBookings.filter(
    (booking) => booking.status !== "cancelled"
  );

  const pendingCount = selectedDateBookings.filter(
    (booking) => booking.status === "pending"
  ).length;

  const confirmedCount = selectedDateBookings.filter(
    (booking) => booking.status === "confirmed"
  ).length;

  if (loading) {
    return (
      <main dir="rtl" className="admin-shell admin-safe-bottom min-h-screen px-4 py-10 text-foreground">
        <div className="admin-panel mx-auto max-w-6xl text-center text-text-muted">
          جاري تحميل الحجوزات...
        </div>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom min-h-screen px-4 py-6 text-foreground sm:px-7 lg:px-10 lg:py-10"
    >
      <div className="mx-auto max-w-6xl">
      <header className="mb-7 border-b border-diamond-gold/20 pb-6">
        <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
          DIAMOND GAMING HUB
        </p>
        <h1 className="admin-gradient-text text-3xl font-bold sm:text-4xl">
          إدارة الحجوزات
        </h1>
        <p className="mt-3 leading-7 text-text-muted">
          إدارة حجوزات أجهزة الصالة حسب التاريخ المحدد.
        </p>
      </header>

      <nav
        className="mb-7 flex flex-wrap gap-3"
      >
        <button
          type="button"
          onClick={() => router.push("/admin")}
          className="admin-button admin-button-secondary min-h-11 rounded-xl border px-4 py-2.5"
        >
          الرئيسية
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/sessions")}
          className="admin-button admin-button-secondary min-h-11 rounded-xl border px-4 py-2.5"
        >
          إدارة الجلسات
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/pos")}
          className="admin-button admin-button-secondary min-h-11 rounded-xl border px-4 py-2.5"
        >
          الكاشير والبيع
        </button>

        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => router.push("/admin/products")}
              className="admin-button admin-button-secondary min-h-11 rounded-xl border px-4 py-2.5"
            >
              المنتجات
            </button>

            <button
              type="button"
              onClick={() => router.push("/admin/sales")}
              className="admin-button admin-button-secondary min-h-11 rounded-xl border px-4 py-2.5"
            >
              سجل المبيعات
            </button>
          </>
        )}
      </nav>

      {error && (
        <div
          className="mb-4 rounded-xl border border-status-danger/30 bg-status-danger/10 p-4 text-status-danger"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          className="mb-4 rounded-xl border border-status-available/30 bg-status-available/10 p-4 text-status-available"
        >
          {success}
        </div>
      )}

      <section
        className="mb-7 grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <article className="admin-stat-card rounded-xl border border-diamond-gold/20">
          <h3 className="text-sm text-text-muted">حجوزات التاريخ المحدد</h3>
          <h2 className="admin-gradient-text text-2xl font-bold">{selectedDateBookings.length}</h2>
        </article>

        <article className="admin-stat-card rounded-xl border border-diamond-gold/20">
          <h3 className="text-sm text-text-muted">قيد الانتظار</h3>
          <h2 className="admin-gradient-text text-2xl font-bold">{pendingCount}</h2>
        </article>

        <article className="admin-stat-card rounded-xl border border-diamond-gold/20">
          <h3 className="text-sm text-text-muted">الحجوزات المؤكدة</h3>
          <h2 className="admin-gradient-text text-2xl font-bold">{confirmedCount}</h2>
        </article>

        <article className="admin-stat-card rounded-xl border border-diamond-gold/20">
          <h3 className="text-sm text-text-muted">الحجوزات النشطة</h3>
          <h2 className="admin-gradient-text text-2xl font-bold">{activeBookings.length}</h2>
        </article>
      </section>

      <section style={cardStyle} className="mb-6">
        <h2 className="admin-gradient-text text-xl font-bold">إدارة الزبائن</h2>

        <p className="text-text-muted">
          عدد الزبائن المسجلين: <strong className="text-foreground">{customers.length}</strong>
        </p>

        <button
          type="button"
          onClick={() => {
            setShowNewCustomer(!showNewCustomer);
            setError("");
            setSuccess("");
          }}
          style={{
            ...buttonStyle,
            background: "rgba(255,255,255,.05)",
            color: "#f5f2ea",
            border: "1px solid rgba(212,164,49,.3)",
          }}
        >
          {showNewCustomer ? "إغلاق نموذج الإضافة" : "إضافة زبون جديد"}
        </button>

        {showNewCustomer && (
          <form
            onSubmit={createCustomer}
            style={{ display: "grid", gap: 15, marginTop: 15 }}
          >
            <label>
              اسم الزبون

              <input
                type="text"
                required
                value={newCustomerName}
                onChange={(e) => setNewCustomerName(e.target.value)}
                placeholder="أدخل الاسم الكامل"
                style={inputStyle}
              />
            </label>

            <label>
              رقم الهاتف

              <input
                type="tel"
                required
                value={newCustomerPhone}
                onChange={(e) => setNewCustomerPhone(e.target.value)}
                placeholder="أدخل رقم الهاتف"
                style={inputStyle}
              />
            </label>

            <button
              type="submit"
              disabled={savingCustomer}
              style={{
                ...buttonStyle,
                background: "linear-gradient(135deg,#f6e27a,#d4a431 55%,#8a6414)",
                color: "#1a1204",
                opacity: savingCustomer ? 0.7 : 1,
              }}
            >
              {savingCustomer ? "جاري إضافة الزبون..." : "حفظ الزبون"}
            </button>
          </form>
        )}
      </section>

      <section style={cardStyle}>
        <h2 className="admin-gradient-text text-xl font-bold">إضافة حجز جديد</h2>

        <form
          onSubmit={createBooking}
          style={{ display: "grid", gap: 15 }}
        >
          <div className="grid gap-4 rounded-2xl border border-diamond-gold/20 bg-white/[0.02] p-4">
            <h3 className="admin-gradient-text font-bold">01 · المحطة</h3>
            <label>
              اختيار الجهاز

              <select
                required
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                style={inputStyle}
              >
                <option value="">اختر الجهاز</option>

                {stations.map((station) => (
                  <option
                    key={station.id}
                    value={station.id}
                    disabled={station.status === "maintenance"}
                  >
                    {station.name}
                    {station.status === "maintenance" ? " (صيانة)" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 rounded-2xl border border-diamond-gold/20 bg-white/[0.02] p-4">
            <h3 className="admin-gradient-text font-bold">02 · الموعد</h3>
            <label>
              تاريخ الحجز

              <input
                type="date"
                required
                min={todayKey}
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                style={inputStyle}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                وقت البداية (بتوقيت دمشق)

                <input
                  type="time"
                  required
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  style={inputStyle}
                />
              </label>

              <label>
                وقت النهاية (بتوقيت دمشق)

                <input
                  type="time"
                  required
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                  style={inputStyle}
                />
              </label>
            </div>

            <p className="m-0 text-sm leading-6 text-text-muted">
              اختر التاريخ والوقت المناسبين. يجب أن يكون وقت بداية الحجز في المستقبل.
              جميع الأوقات محسوبة بتوقيت دمشق.
            </p>
          </div>

          <div className="grid gap-4 rounded-2xl border border-diamond-gold/20 bg-white/[0.02] p-4">
            <h3 className="admin-gradient-text font-bold">03 · الزبون</h3>
            <label>
              اختيار الزبون

              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                style={inputStyle}
              >
                <option value="">بدون زبون محدد</option>

                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.full_name}
                    {customer.phone ? " - " + customer.phone : ""}
                  </option>
                ))}
              </select>
            </label>

            <p className="m-0 text-sm text-text-muted">
              يمكنك إضافة زبون جديد من قسم إدارة الزبائن أعلاه.
            </p>
          </div>

          <label>
            ملاحظات الحجز

            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات إضافية عن الحجز..."
              rows={3}
              style={inputStyle}
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            style={{
              ...buttonStyle,
              background: "linear-gradient(135deg,#f6e27a,#d4a431 55%,#8a6414)",
              color: "#1a1204",
              minHeight: 52,
              fontSize: 16,
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? "جاري إنشاء الحجز..." : "تأكيد إضافة الحجز"}
          </button>
        </form>
      </section>

      <section className="mt-8">
        <h2 className="admin-gradient-text text-2xl font-bold">
          حجوزات التاريخ المحدد ({selectedDateBookings.length})
        </h2>

        <p className="my-4 text-text-muted">
          التاريخ المختار: <strong className="text-foreground">{bookingDate}</strong>
        </p>

        {selectedDateBookings.length === 0 ? (
          <div className="admin-empty-state p-6 text-center text-text-muted">
            لا توجد حجوزات لهذا التاريخ حالياً.
          </div>
        ) : (
          <div className="grid gap-4">
            {selectedDateBookings.map((booking) => {
              const busy = busyId === booking.id;
              const customerPhone = getCustomerPhone(booking.customer_id);

              return (
                <article key={booking.id} style={cardStyle} className="admin-device-card">
                  <h3 className="admin-gradient-text text-lg font-bold">
                    {getStationName(booking.station_id)}
                  </h3>

                  <p className="text-text-muted">
                    الزبون: {getCustomerName(booking.customer_id)}
                  </p>

                  {customerPhone && (
                    <p className="text-text-muted">رقم الهاتف: {customerPhone}</p>
                  )}

                  <p className="text-text-muted">
                    وقت البداية:{" "}
                    <strong className="text-foreground">{getTime(booking.start_at)}</strong>
                  </p>

                  <p className="text-text-muted">
                    وقت النهاية:{" "}
                    <strong className="text-foreground">{getTime(booking.end_at)}</strong>
                  </p>

                  <p className="flex flex-wrap items-center gap-2 text-text-muted">
                    الحالة:{" "}
                    <strong
                      className="admin-badge rounded-full border px-3 py-1 text-sm"
                      style={{
                        borderColor:
                          booking.status === "confirmed" ||
                          booking.status === "completed"
                            ? "#3ddc97"
                            : booking.status === "cancelled"
                              ? "#ff6b6b"
                              : "#f5b942",
                        color:
                          booking.status === "confirmed" ||
                          booking.status === "completed"
                            ? "#3ddc97"
                            : booking.status === "cancelled"
                              ? "#ff6b6b"
                              : "#f5b942",
                      }}
                    >
                      {getStatusLabel(booking.status)}
                    </strong>
                  </p>

                  <div
                    className="mt-3 flex flex-wrap gap-2"
                  >
                    {booking.status === "pending" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          updateStatus(booking.id, "confirmed")
                        }
                        style={{
                          ...buttonStyle,
                          background: "rgba(61,220,151,.1)",
                          border: "1px solid rgba(61,220,151,.45)",
                          color: "#3ddc97",
                        }}
                      >
                        تأكيد الحجز
                      </button>
                    )}

                    {booking.status === "confirmed" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          updateStatus(booking.id, "completed")
                        }
                        style={{
                          ...buttonStyle,
                          background: "rgba(212,164,49,.12)",
                          border: "1px solid rgba(212,164,49,.45)",
                          color: "#f6e27a",
                        }}
                      >
                        إكمال الحجز
                      </button>
                    )}

                    {["pending", "confirmed"].includes(booking.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          updateStatus(booking.id, "cancelled")
                        }
                        style={{
                          ...buttonStyle,
                          background: "rgba(255,107,107,.1)",
                          border: "1px solid rgba(255,107,107,.45)",
                          color: "#ff6b6b",
                        }}
                      >
                        إلغاء الحجز
                      </button>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => deleteBooking(booking.id)}
                        style={{
                          ...buttonStyle,
                          background: "rgba(255,255,255,.05)",
                          border: "1px solid rgba(212,164,49,.3)",
                          color: "#f5f2ea",
                        }}
                      >
                        حذف
                      </button>
                    )}
                  </div>

                  {busy && <p className="text-sm text-text-muted">جاري تنفيذ العملية...</p>}
                </article>
              );
            })}
          </div>
        )}
      </section>
      </div>
    </main>
  );
}

const cardStyle: React.CSSProperties = {
  border: "1px solid rgba(212,164,49,.3)",
  borderRadius: 20,
  padding: 12,
  display: "grid",
  gap: 10,
  background:
    "linear-gradient(160deg,rgba(255,255,255,.08),rgba(255,255,255,.02))",
  boxShadow: "0 20px 60px #000a, 0 0 40px rgba(212,164,49,.08)",
};

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  padding: 12,
  marginTop: 8,
  borderRadius: 10,
  border: "1px solid rgba(212,164,49,.3)",
  background: "rgba(255,255,255,.07)",
  color: "#f5f2ea",
  boxSizing: "border-box",
};

const buttonStyle: React.CSSProperties = {
  padding: "11px 22px",
  minHeight: 44,
  borderRadius: 12,
  border: "1px solid transparent",
  background: "linear-gradient(135deg,#f6e27a,#d4a431 55%,#8a6414)",
  color: "#1a1204",
  fontWeight: 700,
  cursor: "pointer",
};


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
      <main dir="rtl" style={{ padding: 30 }}>
        جاري تحميل الحجوزات...
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      style={{
        minHeight: "100vh",
        padding: 24,
        maxWidth: 1200,
        margin: "auto",
      }}
    >
      <header style={{ marginBottom: 25 }}>
        <h1>DIAMOND GAMING HUB</h1>
        <h2>إدارة الحجوزات</h2>
        <p>إدارة حجوزات أجهزة الصالة حسب التاريخ المحدد.</p>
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
          style={navButtonStyle}
        >
          الرئيسية
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/sessions")}
          style={navButtonStyle}
        >
          إدارة الجلسات
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/pos")}
          style={navButtonStyle}
        >
          الكاشير والبيع
        </button>

        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => router.push("/admin/products")}
              style={navButtonStyle}
            >
              المنتجات
            </button>

            <button
              type="button"
              onClick={() => router.push("/admin/sales")}
              style={navButtonStyle}
            >
              سجل المبيعات
            </button>
          </>
        )}
      </nav>

      {error && (
        <div
          style={{
            padding: 14,
            background: "#fee2e2",
            color: "#991b1b",
            borderRadius: 8,
            marginBottom: 15,
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          style={{
            padding: 14,
            background: "#dcfce7",
            color: "#166534",
            borderRadius: 8,
            marginBottom: 15,
          }}
        >
          {success}
        </div>
      )}

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
          gap: 14,
          marginBottom: 25,
        }}
      >
        <article style={cardStyle}>
          <h3>حجوزات التاريخ المحدد</h3>
          <h2>{selectedDateBookings.length}</h2>
        </article>

        <article style={cardStyle}>
          <h3>قيد الانتظار</h3>
          <h2>{pendingCount}</h2>
        </article>

        <article style={cardStyle}>
          <h3>الحجوزات المؤكدة</h3>
          <h2>{confirmedCount}</h2>
        </article>

        <article style={cardStyle}>
          <h3>الحجوزات النشطة</h3>
          <h2>{activeBookings.length}</h2>
        </article>
      </section>

      <section style={{ ...cardStyle, marginBottom: 25 }}>
        <h2>إدارة الزبائن</h2>

        <p>
          عدد الزبائن المسجلين: <strong>{customers.length}</strong>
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
            background: "#1d4ed8",
            color: "white",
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
                background: "#166534",
                color: "white",
                opacity: savingCustomer ? 0.7 : 1,
              }}
            >
              {savingCustomer ? "جاري إضافة الزبون..." : "حفظ الزبون"}
            </button>
          </form>
        )}
      </section>

      <section style={cardStyle}>
        <h2>إضافة حجز جديد</h2>

        <form
          onSubmit={createBooking}
          style={{ display: "grid", gap: 15 }}
        >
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

          <p style={{ color: "#666", margin: 0 }}>
            يمكنك إضافة زبون جديد من قسم إدارة الزبائن أعلاه.
          </p>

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

          <p style={{ color: "#666", margin: 0 }}>
            اختر التاريخ والوقت المناسبين. يجب أن يكون وقت بداية الحجز في المستقبل.
            جميع الأوقات محسوبة بتوقيت دمشق.
          </p>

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
              background: "#166534",
              color: "white",
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? "جاري إنشاء الحجز..." : "تأكيد إضافة الحجز"}
          </button>
        </form>
      </section>

      <section style={{ marginTop: 30 }}>
        <h2>حجوزات التاريخ المحدد ({selectedDateBookings.length})</h2>

        <p>
          التاريخ المختار: <strong>{bookingDate}</strong>
        </p>

        {selectedDateBookings.length === 0 ? (
          <p>لا توجد حجوزات لهذا التاريخ حالياً.</p>
        ) : (
          <div style={{ display: "grid", gap: 15 }}>
            {selectedDateBookings.map((booking) => {
              const busy = busyId === booking.id;
              const customerPhone = getCustomerPhone(booking.customer_id);

              return (
                <article key={booking.id} style={cardStyle}>
                  <h3>{getStationName(booking.station_id)}</h3>

                  <p>
                    الزبون: {getCustomerName(booking.customer_id)}
                  </p>

                  {customerPhone && (
                    <p>رقم الهاتف: {customerPhone}</p>
                  )}

                  <p>
                    وقت البداية:{" "}
                    <strong>{getTime(booking.start_at)}</strong>
                  </p>

                  <p>
                    وقت النهاية:{" "}
                    <strong>{getTime(booking.end_at)}</strong>
                  </p>

                  <p>
                    الحالة:{" "}
                    <strong>{getStatusLabel(booking.status)}</strong>
                  </p>

                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                      marginTop: 12,
                    }}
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
                          background: "#166534",
                          color: "white",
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
                          background: "#1d4ed8",
                          color: "white",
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
                          background: "#b91c1c",
                          color: "white",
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
                          background: "#555",
                          color: "white",
                        }}
                      >
                        حذف
                      </button>
                    )}
                  </div>

                  {busy && <p>جاري تنفيذ العملية...</p>}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

const cardStyle: React.CSSProperties = {
  border: "1px solid #888",
  borderRadius: 12,
  padding: 18,
  display: "grid",
  gap: 10,
};

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  padding: 12,
  marginTop: 8,
  borderRadius: 8,
  border: "1px solid #888",
  boxSizing: "border-box",
};

const buttonStyle: React.CSSProperties = {
  padding: 12,
  borderRadius: 8,
  border: "none",
  cursor: "pointer",
};

const navButtonStyle: React.CSSProperties = {
  padding: 12,
  cursor: "pointer",
};

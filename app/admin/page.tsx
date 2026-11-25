
"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { AppShell } from "@/components/ui/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";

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

type LoyaltySettings = {
  spendingThreshold: number;
  pointsAwarded: number;
  offerDescription: string;
};

type LoyaltySettingsDraft = {
  spendingThreshold: string;
  pointsAwarded: string;
  offerDescription: string;
};

const loyaltySettingsStorageKey = "diamond-gaming-hub-loyalty-settings-v1";
const loyaltySettingsStorageError = "__loyalty_settings_storage_error__";
const defaultLoyaltySettings: LoyaltySettings = {
  spendingThreshold: 1000,
  pointsAwarded: 10,
  offerDescription: "",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function subscribeToLoyaltySettings(onChange: () => void) {
  if (typeof window === "undefined") return () => {};

  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function getLoyaltySettingsSnapshot() {
  try {
    return window.localStorage.getItem(loyaltySettingsStorageKey) || "";
  } catch {
    return loyaltySettingsStorageError;
  }
}

function getServerLoyaltySettingsSnapshot() {
  return "";
}

function parseLoyaltySettings(raw: string) {
  if (raw === loyaltySettingsStorageError) {
    return {
      settings: defaultLoyaltySettings,
      error: "تعذر قراءة إعدادات الولاء من التخزين المحلي.",
    };
  }

  if (!raw) {
    return { settings: defaultLoyaltySettings, error: "" };
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (
      !isRecord(parsed) ||
      typeof parsed.spendingThreshold !== "number" ||
      !Number.isSafeInteger(parsed.spendingThreshold) ||
      parsed.spendingThreshold < 1 ||
      typeof parsed.pointsAwarded !== "number" ||
      !Number.isSafeInteger(parsed.pointsAwarded) ||
      parsed.pointsAwarded < 1 ||
      typeof parsed.offerDescription !== "string"
    ) {
      throw new Error("Invalid loyalty settings");
    }

    return {
      settings: {
        spendingThreshold: parsed.spendingThreshold,
        pointsAwarded: parsed.pointsAwarded,
        offerDescription: parsed.offerDescription,
      },
      error: "",
    };
  } catch {
    return {
      settings: defaultLoyaltySettings,
      error:
        "تعذر قراءة الإعدادات المحفوظة؛ عُرضت القيم الافتراضية. احفظها لتحديث التخزين المحلي.",
    };
  }
}

export default function AdminPage() {
  const router = useRouter();
  const storedLoyaltySettings = useSyncExternalStore(
    subscribeToLoyaltySettings,
    getLoyaltySettingsSnapshot,
    getServerLoyaltySettingsSnapshot
  );
  const parsedLoyaltySettings = parseLoyaltySettings(storedLoyaltySettings);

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
  const [loyaltySettingsDraft, setLoyaltySettingsDraft] =
    useState<LoyaltySettingsDraft | null>(null);
  const [loyaltySettingsFeedback, setLoyaltySettingsFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const loyaltySettingsForm = loyaltySettingsDraft || {
    spendingThreshold: String(
      parsedLoyaltySettings.settings.spendingThreshold
    ),
    pointsAwarded: String(parsedLoyaltySettings.settings.pointsAwarded),
    offerDescription: parsedLoyaltySettings.settings.offerDescription,
  };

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

  function saveLoyaltySettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoyaltySettingsFeedback(null);

    const spendingThreshold = Number(
      loyaltySettingsForm.spendingThreshold
    );
    const pointsAwarded = Number(loyaltySettingsForm.pointsAwarded);

    if (
      !Number.isSafeInteger(spendingThreshold) ||
      spendingThreshold < 1 ||
      !Number.isSafeInteger(pointsAwarded) ||
      pointsAwarded < 1
    ) {
      setLoyaltySettingsFeedback({
        type: "error",
        message: "أدخل قيمة إنفاق وعدد نقاط صحيحين وأكبر من صفر.",
      });
      return;
    }

    const settings: LoyaltySettings = {
      spendingThreshold,
      pointsAwarded,
      offerDescription: loyaltySettingsForm.offerDescription.trim(),
    };

    try {
      window.localStorage.setItem(
        loyaltySettingsStorageKey,
        JSON.stringify(settings)
      );
      setLoyaltySettingsDraft(null);
      setLoyaltySettingsFeedback({
        type: "success",
        message: "تم حفظ الإعدادات في هذا المتصفح فقط.",
      });
    } catch (error: unknown) {
      console.error("Could not save loyalty settings locally:", error);
      setLoyaltySettingsFeedback({
        type: "error",
        message: "تعذر حفظ الإعدادات في التخزين المحلي لهذا المتصفح.",
      });
    }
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
        color: "var(--res)",
        background: "rgba(245, 185, 66, 0.08)",
        booking: currentBooking,
      };
    }

    const nextBooking = stationBookings.find(
      (booking) => new Date(booking.start_at).getTime() > now
    );

    if (nextBooking) {
      return {
        label: "محجوز لاحقاً اليوم",
        color: "var(--res)",
        background: "rgba(245, 185, 66, 0.08)",
        booking: nextBooking,
      };
    }

    return null;
  }

  const navigation = (
    <>
      {role === "owner" && (
        <Button
          variant="secondary"
          className="admin-nav-item w-full justify-start text-start lg:w-full"
          type="button"
          onClick={() => router.push("/admin/users")}
        >
          <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <circle cx="9" cy="8" r="3" />
              <path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20zM16 5.5a3 3 0 0 1 0 5.8M18 14a4 4 0 0 1 2.5 3.7V20h-3" />
            </svg>
          </span>
          <span className="admin-nav-desktop-label">إدارة المستخدمين</span>
          <span className="admin-nav-mobile-label">المستخدمون</span>
        </Button>
      )}

      <Button
        variant="ghost"
        className="admin-nav-item shrink-0 whitespace-nowrap lg:w-full lg:justify-start"
        type="button"
        onClick={() => router.push("/admin/sessions")}
      >
        <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="3" y="5" width="18" height="13" rx="2" />
            <path d="M8 21h8M12 18v3M7 10h4M7 14h2m4-4h4m-4 4h4" />
          </svg>
        </span>
        <span className="admin-nav-desktop-label">إدارة الجلسات</span>
        <span className="admin-nav-mobile-label">الجلسات</span>
      </Button>
      <Button
        variant="ghost"
        className="admin-nav-item shrink-0 whitespace-nowrap lg:w-full lg:justify-start"
        type="button"
        onClick={() => router.push("/admin/bookings")}
      >
        <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M16 3v4M8 3v4M3 10h18M7 14h3m-3 3h7" />
          </svg>
        </span>
        <span className="admin-nav-desktop-label">إدارة الحجوزات</span>
        <span className="admin-nav-mobile-label">الحجوزات</span>
      </Button>
      <Button
        variant="ghost"
        className="admin-nav-item shrink-0 whitespace-nowrap lg:w-full lg:justify-start"
        type="button"
        onClick={() => router.push("/admin/pos")}
      >
        <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="4" y="3" width="16" height="18" rx="2" />
            <path d="M8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2m-7 6v-3m6 3v-3" />
          </svg>
        </span>
        <span className="admin-nav-desktop-label">الكاشير والبيع</span>
        <span className="admin-nav-mobile-label">الكاشير</span>
      </Button>
      <Button
        variant="ghost"
        className="admin-nav-item shrink-0 whitespace-nowrap lg:w-full lg:justify-start"
        type="button"
        onClick={() => router.push("/admin/products")}
      >
        <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="m3 7 9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10M7.5 5 16 9" />
          </svg>
        </span>
        <span className="admin-nav-desktop-label">المنتجات والمخزون</span>
        <span className="admin-nav-mobile-label">المخزون</span>
      </Button>
      <Button
        variant="ghost"
        className="admin-nav-item shrink-0 whitespace-nowrap lg:w-full lg:justify-start"
        type="button"
        onClick={() => router.push("/admin/sales")}
      >
        <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 20V10m5 10V4m5 16v-7m5 7V7M2 20h20" />
          </svg>
        </span>
        <span className="admin-nav-desktop-label">سجل المبيعات</span>
        <span className="admin-nav-mobile-label">المبيعات</span>
      </Button>

      {role !== "cashier" && (
        <>
          <Button
            variant="ghost"
            className="admin-nav-item shrink-0 whitespace-nowrap lg:w-full lg:justify-start"
            type="button"
            onClick={() => router.push("/admin/purchases")}
          >
            <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M3 4h2l2.2 11.5a2 2 0 0 0 2 1.5h8.6a2 2 0 0 0 2-1.6L21 8H6" />
                <circle cx="10" cy="21" r="1" />
                <circle cx="18" cy="21" r="1" />
              </svg>
            </span>
            <span className="admin-nav-desktop-label">تسجيل المشتريات</span>
            <span className="admin-nav-mobile-label">مشتريات</span>
          </Button>
          <Button
            variant="ghost"
            className="admin-nav-item shrink-0 whitespace-nowrap lg:w-full lg:justify-start"
            type="button"
            onClick={() => router.push("/admin/purchases/history")}
          >
            <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5" />
                <path d="M2 8V2h6" />
              </svg>
            </span>
            <span className="admin-nav-desktop-label">سجل المشتريات</span>
            <span className="admin-nav-mobile-label">سجل الشراء</span>
          </Button>
          <Button
            variant="secondary"
            className="admin-nav-item shrink-0 whitespace-nowrap lg:w-full lg:justify-start"
            type="button"
            onClick={() => router.push("/admin/cash-closing")}
          >
            <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="3" y="6" width="18" height="14" rx="2" />
                <path d="M7 6V4h10v2m-8 5h6m-3-3v6" />
              </svg>
            </span>
            <span className="admin-nav-desktop-label">إغلاق الصندوق اليومي</span>
            <span className="admin-nav-mobile-label">الإغلاق</span>
          </Button>
          <Button
            variant="secondary"
            className="admin-nav-item shrink-0 whitespace-nowrap lg:w-full lg:justify-start"
            type="button"
            onClick={() => router.push("/admin/stock-movements")}
          >
            <span className="admin-icon-box admin-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M4 7h14m0 0-3-3m3 3-3 3M20 17H6m0 0 3-3m-3 3 3 3" />
              </svg>
            </span>
            <span className="admin-nav-desktop-label">حركات المخزون</span>
            <span className="admin-nav-mobile-label">الحركات</span>
          </Button>
        </>
      )}
    </>
  );

  if (loading) {
    return (
      <main className="admin-shell admin-safe-bottom min-h-screen px-4 text-foreground">
        <Spinner label="جاري تحميل لوحة الإدارة..." />
      </main>
    );
  }

  return (
    <AppShell name={name} role={role} navigation={navigation}>
      <PageHeader
        eyebrow="DIAMOND GAMING HUB"
        title="لوحة الإدارة"
        description="إدارة أجهزة الصالة والكاشير والحجوزات"
      />

      <Card className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-text-muted">أهلاً بك</p>
          <p className="mt-1 text-xl font-bold text-foreground">{name}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-text-muted">الصلاحية</span>
          <Badge variant="gold">
            {role === "owner" ? "المالك" : role === "admin" ? "مدير" : "كاشير"}
          </Badge>
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-status-danger"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="mb-5 rounded-lg border border-status-available/30 bg-status-available/10 px-4 py-3 text-status-available"
        >
          {success}
        </div>
      )}

      <section className="mb-8">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-sm text-text-muted">نظرة سريعة</p>
            <h2 className="admin-gradient-text mt-1 font-heading text-xl font-bold">
              ملخص حجوزات اليوم
            </h2>
          </div>
          <Badge variant="gold">اليوم</Badge>
        </div>
        <Card className="admin-stat-card border-s-2 border-s-diamond-gold">
          <p className="admin-gradient-text font-heading text-4xl font-bold">
            {todayBookings.length}
          </p>
          <p className="mt-2 text-sm text-text-muted">
            حجز غير ملغى وغير مكتمل لهذا اليوم.
          </p>
        </Card>
      </section>

      {role === "owner" && (
        <Card className="mb-8">
          <div className="mb-5">
            <p className="text-sm text-diamond-gold">للمالك فقط</p>
            <h2
              id="loyalty-settings-title"
              className="admin-gradient-text mt-1 font-heading text-xl font-bold"
            >
              إعدادات نقاط الولاء
            </h2>
            <p className="mt-2 text-sm leading-6 text-text-muted">
              حدّد قيمة الإنفاق وعدد النقاط، وأضف وصفًا نصيًا للعرض أو المكافأة.
            </p>
          </div>

          {parsedLoyaltySettings.error && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm leading-6 text-status-danger"
            >
              {parsedLoyaltySettings.error}
            </p>
          )}

          {loyaltySettingsFeedback && (
            <p
              role={loyaltySettingsFeedback.type === "error" ? "alert" : "status"}
              className={`mb-4 rounded-lg border px-4 py-3 text-sm leading-6 ${
                loyaltySettingsFeedback.type === "error"
                  ? "border-status-danger/30 bg-status-danger/10 text-status-danger"
                  : "border-status-available/30 bg-status-available/10 text-status-available"
              }`}
            >
              {loyaltySettingsFeedback.message}
            </p>
          )}

          <form
            onSubmit={saveLoyaltySettings}
            className="grid gap-4 sm:grid-cols-2"
          >
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              قيمة الإنفاق لكل احتساب (ل.س)
              <Input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={loyaltySettingsForm.spendingThreshold}
                onChange={(event) =>
                  setLoyaltySettingsDraft({
                    ...loyaltySettingsForm,
                    spendingThreshold: event.target.value,
                  })
                }
                required
              />
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted">
              النقاط المكتسبة
              <Input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={loyaltySettingsForm.pointsAwarded}
                onChange={(event) =>
                  setLoyaltySettingsDraft({
                    ...loyaltySettingsForm,
                    pointsAwarded: event.target.value,
                  })
                }
                required
              />
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted sm:col-span-2">
              وصف المكافأة أو العرض (نص فقط)
              <textarea
                className="admin-input min-h-24 w-full resize-y rounded-[10px] border px-4 py-3 text-foreground outline-none placeholder:text-text-muted/70"
                value={loyaltySettingsForm.offerDescription}
                maxLength={240}
                onChange={(event) =>
                  setLoyaltySettingsDraft({
                    ...loyaltySettingsForm,
                    offerDescription: event.target.value,
                  })
                }
                placeholder="وصف اختياري للعرض أو المكافأة"
              />
            </label>

            <p className="text-xs leading-6 text-text-muted sm:col-span-2">
              تُحفظ القيم في هذا المتصفح فقط. هذا الوصف لا ينفذ خصمًا أو
              استبدالًا، والإعدادات لا تغيّر احتساب النقاط عبر RPC ولا تُطبّق
              على العمليات السابقة.
            </p>

            <div className="sm:col-span-2 sm:flex sm:justify-end">
              <Button type="submit" className="w-full sm:w-auto">
                حفظ إعدادات الولاء
              </Button>
            </div>
          </form>
        </Card>
      )}

      {canManageStations && (
        <Card className="mb-8">
          <div className="mb-6">
            <p className="text-sm text-diamond-gold">إدارة الأجهزة</p>
            <h2 className="admin-gradient-text mt-1 font-heading text-xl font-bold">
              إضافة جهاز جديد
            </h2>
          </div>
          <form onSubmit={addStation} className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              اسم الجهاز
              <Input
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                placeholder="مثلاً: PlayStation 1"
                required
              />
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted">
              نوع الجهاز
              <Select
                value={stationType}
                onChange={(e) =>
                  setStationType(e.target.value as Station["type"])
                }
              >
                <option value="playstation">PlayStation</option>
                <option value="pubg">PUBG Mobile</option>
                <option value="other">أخرى</option>
              </Select>
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted sm:col-span-2">
              سعر الساعة بالليرة السورية
              <Input
                type="number"
                min="0"
                step="1"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                placeholder="مثلاً: 10000"
                required
              />
            </label>

            <div className="sm:col-span-2 sm:flex sm:justify-end">
              <Button type="submit" disabled={saving} className="w-full sm:w-auto">
                {saving ? "جاري الإضافة..." : "إضافة الجهاز"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-sm text-text-muted">الأجهزة والحالة التشغيلية</p>
            <h2 className="admin-gradient-text mt-1 font-heading text-xl font-bold">
              أجهزة الصالة
            </h2>
          </div>
          <Badge variant="neutral">{stations.length} جهاز</Badge>
        </div>

        {stations.length === 0 ? (
          <EmptyState
            title="ما في أجهزة مضافة حالياً."
            description="ستظهر أجهزة الصالة هنا بعد إضافتها."
          />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {stations.map((station) => {
              const bookingInfo = getStationBookingInfo(station.id);

              return (
                <Card
                  key={station.id}
                  className={`admin-device-card admin-device-card-${station.status} grid gap-4`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-heading text-lg font-bold text-foreground">
                        {station.name}
                      </h3>
                      <p className="mt-1 text-sm text-text-muted">
                        {typeLabel(station.type)}
                      </p>
                    </div>
                    <Badge
                      variant={
                        station.status === "available"
                          ? "available"
                          : station.status === "in_use"
                            ? "danger"
                            : "reserved"
                      }
                    >
                      {statusLabel(station.status)}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-white/5 p-4">
                    <p className="text-sm text-text-muted">سعر الساعة</p>
                    <p className="text-end font-semibold text-diamond-gold">
                      {Number(station.hourly_rate).toLocaleString("en-US")} ل.س
                    </p>
                  </div>

                  {bookingInfo && (
                    <div
                      className="rounded-lg border px-4 py-3"
                      style={{
                        background: bookingInfo.background,
                        color: bookingInfo.color,
                        borderColor: bookingInfo.color,
                      }}
                    >
                      <Badge variant="reserved">{bookingInfo.label}</Badge>
                      <p className="mt-2 text-sm">
                        موعد الحجز: {getBookingTime(bookingInfo.booking.start_at)}
                        {" — "}
                        {getBookingTime(bookingInfo.booking.end_at)}
                      </p>
                    </div>
                  )}

                  {!bookingInfo && (
                    <p className="text-sm font-semibold text-status-available">
                      لا يوجد حجز قادم لهذا الجهاز اليوم.
                    </p>
                  )}

                  {canManageStations && (
                    <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-[1fr_auto] sm:items-end">
                      <label className="grid gap-2 text-sm text-text-muted">
                        تغيير حالة الجهاز
                        <Select
                          value={station.status}
                          onChange={(e) =>
                            changeStatus(
                              station.id,
                              e.target.value as StationStatus
                            )
                          }
                        >
                          <option value="available">متاح</option>
                          <option value="in_use">قيد الاستخدام</option>
                          <option value="maintenance">صيانة</option>
                        </Select>
                      </label>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => deleteStation(station.id)}
                        className="w-full sm:w-auto"
                      >
                        حذف الجهاز
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </AppShell>
  );
}

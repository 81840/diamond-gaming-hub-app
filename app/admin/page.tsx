
"use client";

import {
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  parseLoyaltySettings,
  type LoyaltySettings,
} from "@/lib/loyalty-settings";
import {
  customerOrderStatuses,
  isCustomerOrderStatus,
  parseCustomerOrders,
  type CustomerOrder,
  type CustomerOrderStatus,
} from "@/lib/customer-orders";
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

type LoyaltySettingsDraft = {
  spendUnitLsy: string;
  pointsPerUnit: string;
  rewardDescription: string;
};

function customerOrderStatusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: "بانتظار التجهيز",
    preparing: "قيد التجهيز",
    delivered: "تم التسليم",
    cancelled: "ملغي",
  };

  return labels[status] || status;
}

function customerOrderStatusVariant(
  status: string
): "available" | "danger" | "gold" | "neutral" | "reserved" {
  if (status === "delivered") return "available";
  if (status === "cancelled") return "danger";
  if (status === "preparing") return "gold";
  return "reserved";
}

export default function AdminPage() {
  const router = useRouter();

  const [name, setName] = useState("جاري التحميل...");
  const [role, setRole] = useState<UserRole>("cashier");
  const [stations, setStations] = useState<Station[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [orderStatusDrafts, setOrderStatusDrafts] = useState<
    Record<string, CustomerOrderStatus>
  >({});
  const [loading, setLoading] = useState(true);
  const [customerOrdersLoading, setCustomerOrdersLoading] = useState(true);
  const [customerOrdersError, setCustomerOrdersError] = useState("");
  const [customerOrdersFeedback, setCustomerOrdersFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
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
    useState<LoyaltySettingsDraft>({
      spendUnitLsy: "1000",
      pointsPerUnit: "10",
      rewardDescription: "",
    });
  const [loyaltySettingsLoading, setLoyaltySettingsLoading] = useState(false);
  const [loyaltySettingsLoaded, setLoyaltySettingsLoaded] = useState(false);
  const [loyaltySettingsSaving, setLoyaltySettingsSaving] = useState(false);
  const [loyaltySettingsError, setLoyaltySettingsError] = useState("");
  const [loyaltySettingsActive, setLoyaltySettingsActive] =
    useState<boolean | null>(null);
  const [loyaltySettingsFeedback, setLoyaltySettingsFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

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

  async function loadCustomerOrders(): Promise<boolean> {
    setCustomerOrdersLoading(true);
    setCustomerOrdersError("");

    try {
      const { data, error } = await supabase
        .from("customer_orders")
        .select(
          "id, customer_id, reservation_id, items, total_amount, notes, status, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        setCustomerOrders([]);
        setCustomerOrdersError(
          "تعذر تحميل الطلبات الواردة: " + error.message
        );
        return false;
      }

      const orders = parseCustomerOrders(data);
      if (!orders) {
        setCustomerOrders([]);
        setCustomerOrdersError("تعذر قراءة بيانات الطلبات الواردة.");
        return false;
      }

      setCustomerOrders(orders);
      return true;
    } catch (error: unknown) {
      setCustomerOrders([]);
      setCustomerOrdersError(
        error instanceof Error
          ? "تعذر تحميل الطلبات الواردة: " + error.message
          : "تعذر تحميل الطلبات الواردة."
      );
      return false;
    } finally {
      setCustomerOrdersLoading(false);
    }
  }

  async function loadLoyaltySettings(): Promise<LoyaltySettings | null> {
    setLoyaltySettingsLoading(true);
    setLoyaltySettingsLoaded(false);
    setLoyaltySettingsError("");

    try {
      const { data, error } = await supabase.rpc("get_loyalty_settings");

      if (error) {
        setLoyaltySettingsError(
          "تعذر تحميل إعدادات الولاء: " + error.message
        );
        return null;
      }

      const settings = parseLoyaltySettings(data);
      if (!settings) {
        setLoyaltySettingsError(
          "تعذر قراءة بيانات إعدادات الولاء من قاعدة البيانات."
        );
        return null;
      }

      setLoyaltySettingsDraft({
        spendUnitLsy: String(settings.spend_unit_lsy),
        pointsPerUnit: String(settings.points_per_unit),
        rewardDescription: settings.reward_description,
      });
      setLoyaltySettingsActive(settings.is_active);
      setLoyaltySettingsLoaded(true);
      return settings;
    } catch (error: unknown) {
      console.error("Could not load loyalty settings:", error);
      setLoyaltySettingsError(
        error instanceof Error
          ? "تعذر تحميل إعدادات الولاء: " + error.message
          : "تعذر تحميل إعدادات الولاء."
      );
      return null;
    } finally {
      setLoyaltySettingsLoading(false);
    }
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

      if (profile.role === "owner") {
        await loadLoyaltySettings();
      }

      await Promise.all([loadStations(), loadCustomerOrders()]);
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

  async function updateCustomerOrderStatus(order: CustomerOrder) {
    if (!["owner", "admin", "cashier"].includes(role)) {
      setCustomerOrdersFeedback({
        type: "error",
        message: "ليس لديك صلاحية تحديث حالة الطلب.",
      });
      return;
    }

    const status = orderStatusDrafts[order.id] || order.status;
    if (!isCustomerOrderStatus(status)) {
      setCustomerOrdersFeedback({
        type: "error",
        message: "حالة الطلب المختارة غير صالحة.",
      });
      return;
    }

    setCustomerOrdersFeedback(null);
    setUpdatingOrderId(order.id);

    try {
      const { error } = await supabase
        .from("customer_orders")
        .update({ status })
        .eq("id", order.id);

      if (error) {
        setCustomerOrdersFeedback({
          type: "error",
          message: "تعذر تحديث حالة الطلب: " + error.message,
        });
        return;
      }

      setOrderStatusDrafts((current) => {
        const next = { ...current };
        delete next[order.id];
        return next;
      });

      const refreshed = await loadCustomerOrders();
      setCustomerOrdersFeedback({
        type: refreshed ? "success" : "error",
        message: refreshed
          ? "تم تحديث حالة الطلب."
          : "تم التحديث، لكن تعذر إعادة تحميل قائمة الطلبات.",
      });
    } catch (error: unknown) {
      setCustomerOrdersFeedback({
        type: "error",
        message:
          error instanceof Error
            ? "تعذر تحديث حالة الطلب: " + error.message
            : "تعذر تحديث حالة الطلب.",
      });
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function saveLoyaltySettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoyaltySettingsFeedback(null);

    if (role !== "owner") {
      setLoyaltySettingsFeedback({
        type: "error",
        message: "إعدادات الولاء متاحة للمالك فقط.",
      });
      return;
    }

    if (!loyaltySettingsLoaded || loyaltySettingsLoading) return;

    const spendUnitLsy = Number(loyaltySettingsDraft.spendUnitLsy);
    const pointsPerUnit = Number(loyaltySettingsDraft.pointsPerUnit);

    if (
      !Number.isSafeInteger(spendUnitLsy) ||
      spendUnitLsy < 1 ||
      !Number.isSafeInteger(pointsPerUnit) ||
      pointsPerUnit < 1
    ) {
      setLoyaltySettingsFeedback({
        type: "error",
        message: "أدخل قيمة إنفاق وعدد نقاط صحيحين وأكبر من صفر.",
      });
      return;
    }

    setLoyaltySettingsSaving(true);
    try {
      const { error } = await supabase.rpc("update_loyalty_settings", {
        p_spend_unit_lsy: spendUnitLsy,
        p_points_per_unit: pointsPerUnit,
        p_reward_description: loyaltySettingsDraft.rewardDescription.trim(),
      });

      if (error) {
        setLoyaltySettingsFeedback({
          type: "error",
          message: "تعذر تحديث إعدادات الولاء: " + error.message,
        });
        return;
      }

      const updatedSettings = await loadLoyaltySettings();
      if (!updatedSettings) {
        setLoyaltySettingsFeedback({
          type: "error",
          message:
            "تم إرسال التحديث، لكن تعذر إعادة تحميل الإعدادات للتحقق منها.",
        });
        return;
      }

      setLoyaltySettingsFeedback({
        type: "success",
        message: "تم تحديث إعدادات الولاء.",
      });
    } catch (error: unknown) {
      console.error("Could not update loyalty settings:", error);
      setLoyaltySettingsFeedback({
        type: "error",
        message:
          error instanceof Error
            ? "تعذر تحديث إعدادات الولاء: " + error.message
            : "تعذر تحديث إعدادات الولاء.",
      });
    } finally {
      setLoyaltySettingsSaving(false);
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

          {loyaltySettingsActive !== null && (
            <div className="mb-4">
              <Badge variant={loyaltySettingsActive ? "available" : "neutral"}>
                {loyaltySettingsActive ? "إعدادات مفعّلة" : "إعدادات غير مفعّلة"}
              </Badge>
            </div>
          )}

          {loyaltySettingsError && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm leading-6 text-status-danger"
            >
              {loyaltySettingsError}
            </p>
          )}

          {loyaltySettingsLoading && (
            <p role="status" className="mb-4 text-sm text-text-muted">
              جارٍ تحميل إعدادات الولاء...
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

          {loyaltySettingsLoaded && (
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
                  value={loyaltySettingsDraft.spendUnitLsy}
                  onChange={(event) =>
                    setLoyaltySettingsDraft({
                      ...loyaltySettingsDraft,
                      spendUnitLsy: event.target.value,
                    })
                  }
                  disabled={loyaltySettingsSaving}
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
                  value={loyaltySettingsDraft.pointsPerUnit}
                  onChange={(event) =>
                    setLoyaltySettingsDraft({
                      ...loyaltySettingsDraft,
                      pointsPerUnit: event.target.value,
                    })
                  }
                  disabled={loyaltySettingsSaving}
                  required
                />
              </label>

              <label className="grid gap-2 text-sm font-medium text-text-muted sm:col-span-2">
                وصف المكافأة أو العرض (نص فقط)
                <textarea
                  className="admin-input min-h-24 w-full resize-y rounded-[10px] border px-4 py-3 text-foreground outline-none placeholder:text-text-muted/70 disabled:opacity-50"
                  value={loyaltySettingsDraft.rewardDescription}
                  maxLength={240}
                  onChange={(event) =>
                    setLoyaltySettingsDraft({
                      ...loyaltySettingsDraft,
                      rewardDescription: event.target.value,
                    })
                  }
                  disabled={loyaltySettingsSaving}
                  placeholder="وصف اختياري للعرض أو المكافأة"
                />
              </label>

              <p className="text-xs leading-6 text-text-muted sm:col-span-2">
                الوصف توضيحي فقط ولا ينفّذ خصمًا أو استبدالًا. يقتصر التغيير
                على الإعدادات الحالية، ولا يُعدّل النقاط أو العمليات السابقة.
              </p>

              <div className="sm:col-span-2 sm:flex sm:justify-end">
                <Button
                  type="submit"
                  className="w-full sm:w-auto"
                  disabled={loyaltySettingsSaving}
                >
                  {loyaltySettingsSaving
                    ? "جارٍ الحفظ..."
                    : "حفظ إعدادات الولاء"}
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {["owner", "admin", "cashier"].includes(role) && (
        <section className="mb-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm text-text-muted">طلبات الزبائن</p>
              <h2 className="admin-gradient-text mt-1 font-heading text-xl font-bold">
                الطلبات الواردة
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="gold">{customerOrders.length} طلب</Badge>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void loadCustomerOrders()}
                disabled={
                  customerOrdersLoading || updatingOrderId !== null
                }
              >
                {customerOrdersLoading ? "جارٍ التحديث..." : "تحديث القائمة"}
              </Button>
            </div>
          </div>

          {customerOrdersError && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm leading-6 text-status-danger"
            >
              {customerOrdersError}
            </p>
          )}

          {customerOrdersFeedback && (
            <p
              role={
                customerOrdersFeedback.type === "error" ? "alert" : "status"
              }
              className={`mb-4 rounded-lg border px-4 py-3 text-sm leading-6 ${
                customerOrdersFeedback.type === "error"
                  ? "border-status-danger/30 bg-status-danger/10 text-status-danger"
                  : "border-status-available/30 bg-status-available/10 text-status-available"
              }`}
            >
              {customerOrdersFeedback.message}
            </p>
          )}

          {customerOrdersLoading ? (
            <Card className="text-center text-sm text-text-muted">
              جارٍ تحميل الطلبات الواردة...
            </Card>
          ) : customerOrdersError ? null : customerOrders.length === 0 ? (
            <EmptyState
              title="لا توجد طلبات واردة."
              description="ستظهر طلبات الزبائن هنا عند إرسالها."
            />
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {customerOrders.map((order) => {
                const linkedBooking = bookings.find(
                  (booking) => booking.id === order.reservation_id
                );
                const linkedStation = stations.find(
                  (station) => station.id === linkedBooking?.station_id
                );
                const selectedStatus =
                  orderStatusDrafts[order.id] || order.status;

                return (
                  <Card key={order.id} className="grid gap-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-heading font-bold text-foreground">
                          طلب #{order.id.slice(0, 8)}
                        </h3>
                        <p className="mt-1 text-xs text-text-muted">
                          {new Date(order.created_at).toLocaleString("ar")}
                        </p>
                      </div>
                      <Badge variant={customerOrderStatusVariant(order.status)}>
                        {customerOrderStatusLabel(order.status)}
                      </Badge>
                    </div>

                    <p className="text-xs text-text-muted">
                      معرّف الزبون: {order.customer_id.slice(0, 8)}
                    </p>

                    <ul className="space-y-2 border-y border-diamond-gold/15 py-3 text-sm">
                      {order.items.map((item) => (
                        <li
                          key={`${order.id}-${item.product_id}`}
                          className="flex justify-between gap-3 text-text-muted"
                        >
                          <span>
                            {item.name} × {item.quantity}
                          </span>
                          <span className="shrink-0 text-foreground">
                            {(item.unit_price * item.quantity).toLocaleString(
                              "en-US"
                            )}{" "}
                            ل.س
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex flex-wrap justify-between gap-3">
                      <p className="font-bold text-diamond-gold">
                        الإجمالي:{" "}
                        {Number(order.total_amount).toLocaleString("en-US")} ل.س
                      </p>
                      {order.reservation_id && (
                        <p className="text-sm text-text-muted">
                          الحجز: {linkedStation?.name || "حجز مرتبط"}
                        </p>
                      )}
                    </div>

                    {order.notes && (
                      <p className="rounded-lg bg-white/[0.04] p-3 text-sm leading-6 text-text-muted">
                        ملاحظة: {order.notes}
                      </p>
                    )}

                    <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                      <label className="grid gap-2 text-sm font-medium text-text-muted">
                        تحديث حالة الطلب
                        <Select
                          value={selectedStatus}
                          onChange={(event) => {
                            const nextStatus = event.target.value;
                            if (isCustomerOrderStatus(nextStatus)) {
                              setOrderStatusDrafts((current) => ({
                                ...current,
                                [order.id]: nextStatus,
                              }));
                            }
                          }}
                          disabled={updatingOrderId !== null}
                        >
                          {customerOrderStatuses.map((status) => (
                            <option key={status} value={status}>
                              {customerOrderStatusLabel(status)}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => void updateCustomerOrderStatus(order)}
                        disabled={
                          updatingOrderId !== null ||
                          selectedStatus === order.status
                        }
                      >
                        {updatingOrderId === order.id
                          ? "جارٍ الحفظ..."
                          : "حفظ الحالة"}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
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

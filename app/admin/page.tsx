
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
  loyaltyRewardSelect,
  parseLoyaltyReward,
  parseLoyaltyRewardFields,
  parseLoyaltyRewards,
  type LoyaltyReward,
} from "@/lib/loyalty-rewards";
import {
  createTournament,
  createTournamentMatch,
  deleteTournament,
  getTournamentMatches,
  getTournamentParticipantName,
  getTournamentParticipants,
  getTournamentStandings,
  getTournaments,
  isTournamentFormat,
  isTournamentStatus,
  recordTournamentMatchResult,
  tournamentFormats,
  tournamentFormatLabel,
  tournamentStatuses,
  tournamentStatusLabel,
  updateTournamentAwards,
  updateTournamentStatus,
  type Tournament,
  type TournamentFormat,
  type TournamentMatch,
  type TournamentParticipant,
  type TournamentStatus,
} from "@/lib/tournaments";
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

type LoyaltyRewardDraft = {
  title: string;
  description: string;
  pointsCost: string;
  isActive: boolean;
};

type TournamentDraft = {
  title: string;
  game: string;
  format: TournamentFormat;
  maxParticipants: string;
  pointsWin: string;
  pointsDraw: string;
  pointsLoss: string;
  prize: string;
  entryFee: string;
  prizeFirst: string;
  prizeSecond: string;
  prizeThird: string;
  scheduledAt: string;
};

type TournamentAwardDraft = {
  entryFee: string;
  prizeFirst: string;
  prizeSecond: string;
  prizeThird: string;
};

const emptyLoyaltyRewardDraft: LoyaltyRewardDraft = {
  title: "",
  description: "",
  pointsCost: "10",
  isActive: true,
};

const emptyTournamentDraft: TournamentDraft = {
  title: "",
  game: "",
  format: "points",
  maxParticipants: "16",
  pointsWin: "3",
  pointsDraw: "1",
  pointsLoss: "0",
  prize: "",
  entryFee: "0",
  prizeFirst: "0",
  prizeSecond: "0",
  prizeThird: "0",
  scheduledAt: "",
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
  const [loyaltyRewards, setLoyaltyRewards] = useState<LoyaltyReward[]>([]);
  const [loyaltyRewardsLoading, setLoyaltyRewardsLoading] = useState(false);
  const [loyaltyRewardsLoaded, setLoyaltyRewardsLoaded] = useState(false);
  const [loyaltyRewardsError, setLoyaltyRewardsError] = useState("");
  const [loyaltyRewardsFeedback, setLoyaltyRewardsFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [loyaltyRewardSavingId, setLoyaltyRewardSavingId] = useState<
    string | null
  >(null);
  const [newLoyaltyRewardDraft, setNewLoyaltyRewardDraft] =
    useState<LoyaltyRewardDraft>(emptyLoyaltyRewardDraft);
  const [editingLoyaltyRewardId, setEditingLoyaltyRewardId] = useState<
    string | null
  >(null);
  const [editingLoyaltyRewardDraft, setEditingLoyaltyRewardDraft] =
    useState<LoyaltyRewardDraft>(emptyLoyaltyRewardDraft);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentsLoading, setTournamentsLoading] = useState(false);
  const [tournamentsLoaded, setTournamentsLoaded] = useState(false);
  const [tournamentsError, setTournamentsError] = useState("");
  const [tournamentsFeedback, setTournamentsFeedback] = useState("");
  const [tournamentSaving, setTournamentSaving] = useState(false);
  const [tournamentBusyId, setTournamentBusyId] = useState<string | null>(null);
  const [tournamentDraft, setTournamentDraft] =
    useState<TournamentDraft>(emptyTournamentDraft);
  const [editingTournamentAwardsId, setEditingTournamentAwardsId] = useState<
    string | null
  >(null);
  const [tournamentAwardDraft, setTournamentAwardDraft] =
    useState<TournamentAwardDraft>({
      entryFee: "0",
      prizeFirst: "0",
      prizeSecond: "0",
      prizeThird: "0",
    });
  const [matchTournamentId, setMatchTournamentId] = useState("");
  const [tournamentParticipants, setTournamentParticipants] = useState<
    TournamentParticipant[]
  >([]);
  const [tournamentMatches, setTournamentMatches] = useState<
    TournamentMatch[]
  >([]);
  const [tournamentDetailsLoading, setTournamentDetailsLoading] =
    useState(false);
  const [tournamentDetailsError, setTournamentDetailsError] = useState("");
  const [participantAId, setParticipantAId] = useState("");
  const [participantBId, setParticipantBId] = useState("");
  const [matchResultDrafts, setMatchResultDrafts] = useState<
    Record<string, { scoreA: string; scoreB: string }>
  >({});

  const canManageStations = role === "owner" || role === "admin";
  const canManageLoyaltyRewards = role === "owner" || role === "admin";
  const canManageTournaments =
    role === "owner" || role === "admin" || role === "cashier";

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

  async function loadLoyaltyRewards(): Promise<boolean> {
    setLoyaltyRewardsLoading(true);
    setLoyaltyRewardsError("");

    try {
      const { data, error } = await supabase
        .from("loyalty_rewards")
        .select(loyaltyRewardSelect)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      if (error) throw error;

      const rewards = parseLoyaltyRewards(data);
      if (!rewards) {
        throw new Error("تعذر قراءة قائمة المكافآت.");
      }

      setLoyaltyRewards(rewards);
      setLoyaltyRewardsLoaded(true);
      return true;
    } catch (error: unknown) {
      setLoyaltyRewardsLoaded(false);
      setLoyaltyRewardsError(
        error instanceof Error
          ? "تعذر تحميل المكافآت: " + error.message
          : "تعذر تحميل المكافآت."
      );
      return false;
    } finally {
      setLoyaltyRewardsLoading(false);
    }
  }

  async function loadTournaments(): Promise<boolean> {
    setTournamentsLoading(true);
    setTournamentsError("");

    try {
      const loadedTournaments = await getTournaments();
      setTournaments(loadedTournaments);
      setTournamentsLoaded(true);
      return true;
    } catch (error: unknown) {
      setTournamentsLoaded(false);
      setTournamentsError(
        error instanceof Error
          ? error.message
          : "تعذر تحميل البطولات."
      );
      return false;
    } finally {
      setTournamentsLoading(false);
    }
  }

  async function loadTournamentDetails(tournamentId: string): Promise<boolean> {
    setTournamentDetailsLoading(true);
    setTournamentDetailsError("");
    setTournamentParticipants([]);
    setTournamentMatches([]);

    try {
      const [participants, matches] = await Promise.all([
        getTournamentParticipants(tournamentId),
        getTournamentMatches(tournamentId),
      ]);
      setTournamentParticipants(participants);
      setTournamentMatches(matches);
      return true;
    } catch (error: unknown) {
      setTournamentDetailsError(
        error instanceof Error
          ? error.message
          : "تعذر تحميل مشاركي البطولة ومبارياتها."
      );
      return false;
    } finally {
      setTournamentDetailsLoading(false);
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
      if (profile.role === "owner" || profile.role === "admin") {
        await loadLoyaltyRewards();
      }
      if (["owner", "admin", "cashier"].includes(profile.role)) {
        await loadTournaments();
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

  async function addLoyaltyReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoyaltyRewardsFeedback(null);

    if (!canManageLoyaltyRewards || !loyaltyRewardsLoaded) return;

    const title = newLoyaltyRewardDraft.title.trim();
    const description = newLoyaltyRewardDraft.description.trim() || null;
    const pointsCost = Number(newLoyaltyRewardDraft.pointsCost);
    if (
      !title ||
      !Number.isSafeInteger(pointsCost) ||
      pointsCost < 10
    ) {
      setLoyaltyRewardsFeedback({
        type: "error",
        message: "أدخل اسم المكافأة وعدداً صحيحاً من النقاط لا يقل عن 10.",
      });
      return;
    }

    setLoyaltyRewardSavingId("new");
    try {
      const sortOrder =
        Math.max(0, ...loyaltyRewards.map((reward) => reward.sort_order)) + 1;
      const { data, error } = await supabase
        .from("loyalty_rewards")
        .insert({
          title,
          description,
          points_cost: pointsCost,
          is_active: newLoyaltyRewardDraft.isActive,
          sort_order: sortOrder,
        })
        .select(loyaltyRewardSelect)
        .single();

      if (error) throw error;

      const reward = parseLoyaltyReward(data);
      if (!reward) {
        throw new Error("تمت الإضافة لكن تعذر قراءة بيانات المكافأة.");
      }

      setLoyaltyRewards((current) =>
        [...current, reward].sort(
          (left, right) =>
            left.sort_order - right.sort_order ||
            left.created_at.localeCompare(right.created_at)
        )
      );
      setNewLoyaltyRewardDraft(emptyLoyaltyRewardDraft);
      setLoyaltyRewardsFeedback({
        type: "success",
        message: "تمت إضافة المكافأة.",
      });
    } catch (error: unknown) {
      setLoyaltyRewardsFeedback({
        type: "error",
        message:
          error instanceof Error
            ? "تعذرت إضافة المكافأة: " + error.message
            : "تعذرت إضافة المكافأة.",
      });
    } finally {
      setLoyaltyRewardSavingId(null);
    }
  }

  async function saveLoyaltyReward(
    rewardId: string,
    draft: LoyaltyRewardDraft
  ): Promise<boolean> {
    setLoyaltyRewardsFeedback(null);

    if (!canManageLoyaltyRewards || !loyaltyRewardsLoaded) return false;

    const title = draft.title.trim();
    const description = draft.description.trim() || null;
    const pointsCost = Number(draft.pointsCost);
    if (
      !title ||
      !Number.isSafeInteger(pointsCost) ||
      pointsCost < 10
    ) {
      setLoyaltyRewardsFeedback({
        type: "error",
        message: "أدخل اسم المكافأة وعدداً صحيحاً من النقاط لا يقل عن 10.",
      });
      return false;
    }

    setLoyaltyRewardSavingId(rewardId);
    try {
      const { data, error } = await supabase.rpc("update_loyalty_reward", {
        p_reward_id: rewardId,
        p_title: title,
        p_points_cost: pointsCost,
        p_description: description,
        p_is_active: draft.isActive,
      });

      if (error) throw error;

      const updatedReward = parseLoyaltyRewardFields(data);
      if (!updatedReward || updatedReward.id !== rewardId) {
        throw new Error("تعذر قراءة المكافأة المحدّثة من قاعدة البيانات.");
      }

      setLoyaltyRewards((current) =>
        current.map((reward) =>
          reward.id === rewardId ? { ...reward, ...updatedReward } : reward
        )
      );
      setLoyaltyRewardsFeedback({
        type: "success",
        message: "تم تحديث المكافأة.",
      });
      return true;
    } catch (error: unknown) {
      setLoyaltyRewardsFeedback({
        type: "error",
        message:
          error instanceof Error
            ? "تعذر تحديث المكافأة: " + error.message
            : "تعذر تحديث المكافأة.",
      });
      return false;
    } finally {
      setLoyaltyRewardSavingId(null);
    }
  }

  async function toggleLoyaltyReward(reward: LoyaltyReward) {
    const saved = await saveLoyaltyReward(reward.id, {
      title: reward.title,
      description: reward.description || "",
      pointsCost: String(reward.points_cost),
      isActive: !reward.is_active,
    });

    if (saved) {
      setLoyaltyRewardsFeedback({
        type: "success",
        message: reward.is_active
          ? "تم تعطيل المكافأة."
          : "تم تفعيل المكافأة.",
      });
    }
  }

  async function deleteLoyaltyReward(reward: LoyaltyReward) {
    setLoyaltyRewardsFeedback(null);
    if (!canManageLoyaltyRewards || !loyaltyRewardsLoaded) return;
    if (
      !window.confirm(
        `هل تريد حذف مكافأة "${reward.title}"؟ لا يمكن التراجع عن هذا الإجراء.`
      )
    ) {
      return;
    }

    setLoyaltyRewardSavingId(reward.id);
    try {
      const { data, error } = await supabase
        .from("loyalty_rewards")
        .delete()
        .eq("id", reward.id)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      if (data?.id !== reward.id) {
        throw new Error("لم يتم العثور على المكافأة أو لم تُحذف.");
      }

      setLoyaltyRewards((current) =>
        current.filter((item) => item.id !== reward.id)
      );
      if (editingLoyaltyRewardId === reward.id) {
        setEditingLoyaltyRewardId(null);
      }
      setLoyaltyRewardsFeedback({
        type: "success",
        message: "تم حذف المكافأة.",
      });
    } catch (error: unknown) {
      setLoyaltyRewardsFeedback({
        type: "error",
        message:
          error instanceof Error
            ? "تعذر حذف المكافأة: " + error.message
            : "تعذر حذف المكافأة.",
      });
    } finally {
      setLoyaltyRewardSavingId(null);
    }
  }

  async function createTournamentHandler(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTournamentsFeedback("");
    setTournamentsError("");

    if (!canManageTournaments || !tournamentsLoaded) return;

    const title = tournamentDraft.title.trim();
    const game = tournamentDraft.game.trim();
    const maxParticipants = Number(tournamentDraft.maxParticipants);
    const pointsWin = Number(tournamentDraft.pointsWin);
    const pointsDraw = Number(tournamentDraft.pointsDraw);
    const pointsLoss = Number(tournamentDraft.pointsLoss);
    const entryFee = Number(tournamentDraft.entryFee);
    const prizeFirst = Number(tournamentDraft.prizeFirst);
    const prizeSecond = Number(tournamentDraft.prizeSecond);
    const prizeThird = Number(tournamentDraft.prizeThird);
    const scheduledAt = new Date(tournamentDraft.scheduledAt);
    const pointValues = [pointsWin, pointsDraw, pointsLoss];
    const moneyValues = [entryFee, prizeFirst, prizeSecond, prizeThird];

    if (
      !title ||
      !game ||
      !Number.isSafeInteger(maxParticipants) ||
      maxParticipants < 2 ||
      pointValues.some(
        (value) => !Number.isSafeInteger(value) || value < 0
      ) ||
      moneyValues.some((value) => !Number.isFinite(value) || value < 0) ||
      !tournamentDraft.scheduledAt ||
      Number.isNaN(scheduledAt.getTime())
    ) {
      setTournamentsError(
        "أكمل بيانات البطولة، وتأكد من عدد مشاركين لا يقل عن 2 وقيم صحيحة للنقاط والرسوم والجوائز."
      );
      return;
    }

    setTournamentSaving(true);
    try {
      const tournament = await createTournament({
        title,
        game,
        format: tournamentDraft.format,
        max_participants: maxParticipants,
        points_win: pointsWin,
        points_draw: pointsDraw,
        points_loss: pointsLoss,
        prize: tournamentDraft.prize.trim() || null,
        entry_fee: entryFee,
        prize_first: prizeFirst,
        prize_second: prizeSecond,
        prize_third: prizeThird,
        scheduled_at: scheduledAt.toISOString(),
        status: "upcoming",
      });

      setTournaments((current) =>
        [...current, tournament].sort(
          (left, right) =>
            Date.parse(left.scheduled_at) - Date.parse(right.scheduled_at)
        )
      );
      setTournamentDraft(emptyTournamentDraft);
      setTournamentsFeedback("تم إنشاء البطولة.");
    } catch (error: unknown) {
      setTournamentsError(
        error instanceof Error ? error.message : "تعذر إنشاء البطولة."
      );
    } finally {
      setTournamentSaving(false);
    }
  }

  async function changeTournamentStatus(
    tournamentId: string,
    status: TournamentStatus
  ) {
    setTournamentsError("");
    setTournamentsFeedback("");
    setTournamentBusyId(tournamentId);

    try {
      await updateTournamentStatus(tournamentId, status);
      setTournaments((current) =>
        current.map((tournament) =>
          tournament.id === tournamentId
            ? { ...tournament, status }
            : tournament
        )
      );
      setTournamentsFeedback("تم تحديث حالة البطولة.");
    } catch (error: unknown) {
      setTournamentsError(
        error instanceof Error
          ? error.message
          : "تعذر تحديث حالة البطولة."
      );
    } finally {
      setTournamentBusyId(null);
    }
  }

  async function saveTournamentAwards(
    tournament: Tournament,
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setTournamentsError("");
    setTournamentsFeedback("");

    const entryFee = Number(tournamentAwardDraft.entryFee);
    const prizeFirst = Number(tournamentAwardDraft.prizeFirst);
    const prizeSecond = Number(tournamentAwardDraft.prizeSecond);
    const prizeThird = Number(tournamentAwardDraft.prizeThird);
    const amounts = [entryFee, prizeFirst, prizeSecond, prizeThird];
    if (amounts.some((amount) => !Number.isFinite(amount) || amount < 0)) {
      setTournamentsError("أدخل رسوماً وجوائز صحيحة، صفراً أو أكبر.");
      return;
    }

    setTournamentBusyId(tournament.id);
    try {
      await updateTournamentAwards(
        tournament.id,
        entryFee,
        prizeFirst,
        prizeSecond,
        prizeThird
      );
      setTournaments((current) =>
        current.map((item) =>
          item.id === tournament.id
            ? {
                ...item,
                entry_fee: entryFee,
                prize_first: prizeFirst,
                prize_second: prizeSecond,
                prize_third: prizeThird,
              }
            : item
        )
      );
      setEditingTournamentAwardsId(null);
      setTournamentsFeedback("تم تحديث رسوم الاشتراك والجوائز.");
    } catch (error: unknown) {
      setTournamentsError(
        error instanceof Error
          ? error.message
          : "تعذر تحديث رسوم الاشتراك والجوائز."
      );
    } finally {
      setTournamentBusyId(null);
    }
  }

  async function deleteTournamentHandler(tournament: Tournament) {
    if (
      !window.confirm(
        `هل تريد حذف بطولة "${tournament.title}"؟ قد تُحذف معها بياناتها المرتبطة.`
      )
    ) {
      return;
    }

    setTournamentsError("");
    setTournamentsFeedback("");
    setTournamentBusyId(tournament.id);
    try {
      await deleteTournament(tournament.id);
      setTournaments((current) =>
        current.filter((item) => item.id !== tournament.id)
      );
      if (matchTournamentId === tournament.id) {
        setMatchTournamentId("");
        setTournamentParticipants([]);
        setTournamentMatches([]);
        setParticipantAId("");
        setParticipantBId("");
      }
      setTournamentsFeedback("تم حذف البطولة.");
    } catch (error: unknown) {
      setTournamentsError(
        error instanceof Error ? error.message : "تعذر حذف البطولة."
      );
    } finally {
      setTournamentBusyId(null);
    }
  }

  async function selectTournamentForMatches(tournamentId: string) {
    setMatchTournamentId(tournamentId);
    setParticipantAId("");
    setParticipantBId("");
    setTournamentDetailsError("");
    if (!tournamentId) {
      setTournamentParticipants([]);
      setTournamentMatches([]);
      return;
    }
    await loadTournamentDetails(tournamentId);
  }

  async function createTournamentMatchHandler(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setTournamentDetailsError("");
    setTournamentsFeedback("");

    if (
      !matchTournamentId ||
      !participantAId ||
      !participantBId ||
      participantAId === participantBId
    ) {
      setTournamentDetailsError(
        "اختر مشاركين مسجلين مختلفين في البطولة."
      );
      return;
    }

    setTournamentSaving(true);
    try {
      const match = await createTournamentMatch(
        matchTournamentId,
        participantAId,
        participantBId
      );
      setTournamentMatches((current) => [...current, match]);
      setParticipantAId("");
      setParticipantBId("");
      setTournamentsFeedback("تم إنشاء المباراة.");
    } catch (error: unknown) {
      setTournamentDetailsError(
        error instanceof Error ? error.message : "تعذر إنشاء المباراة."
      );
    } finally {
      setTournamentSaving(false);
    }
  }

  async function saveTournamentMatchResult(match: TournamentMatch) {
    setTournamentDetailsError("");
    setTournamentsFeedback("");

    const draft = matchResultDrafts[match.id];
    const scoreA = Number(draft?.scoreA);
    const scoreB = Number(draft?.scoreB);
    if (
      !draft?.scoreA ||
      !draft.scoreB ||
      !Number.isSafeInteger(scoreA) ||
      scoreA < 0 ||
      !Number.isSafeInteger(scoreB) ||
      scoreB < 0
    ) {
      setTournamentDetailsError("أدخل نتيجتين صحيحتين، صفراً أو أكبر.");
      return;
    }

    setTournamentBusyId(match.id);
    try {
      await recordTournamentMatchResult(match.id, scoreA, scoreB);
      setTournamentMatches((current) =>
        current.map((item) =>
          item.id === match.id
            ? {
                ...item,
                score_a: scoreA,
                score_b: scoreB,
                status: "completed",
              }
            : item
        )
      );
      setTournamentsFeedback("تم تسجيل النتيجة وتحديث لوحة الترتيب.");

      try {
        const refreshedMatches =
          await getTournamentMatches(match.tournament_id);
        setTournamentMatches(refreshedMatches);
      } catch (error: unknown) {
        setTournamentDetailsError(
          error instanceof Error
            ? "تم حفظ النتيجة محلياً، لكن تعذر تحديث قائمة المباريات: " +
                error.message
            : "تم حفظ النتيجة محلياً، لكن تعذر تحديث قائمة المباريات."
        );
      }
    } catch (error: unknown) {
      setTournamentDetailsError(
        error instanceof Error
          ? error.message
          : "تعذر تسجيل نتيجة المباراة."
      );
    } finally {
      setTournamentBusyId(null);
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

  const selectedMatchTournament = tournaments.find(
    (tournament) => tournament.id === matchTournamentId
  );
  const tournamentStandings = selectedMatchTournament
    ? getTournamentStandings(
        selectedMatchTournament,
        tournamentParticipants,
        tournamentMatches
      )
    : [];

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

      {canManageLoyaltyRewards && (
        <Card className="mb-8">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm text-diamond-gold">
                للمالك والمدير
              </p>
              <h2 className="admin-gradient-text mt-1 font-heading text-xl font-bold">
                إدارة مكافآت الولاء
              </h2>
              <p className="mt-2 text-sm leading-6 text-text-muted">
                أضف المكافآت وعدّل اسمها ووصفها وتكلفتها أو حالتها.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadLoyaltyRewards()}
              disabled={loyaltyRewardsLoading || loyaltyRewardSavingId !== null}
            >
              {loyaltyRewardsLoading ? "جارٍ التحديث..." : "تحديث المكافآت"}
            </Button>
          </div>

          <p className="mb-4 rounded-lg border border-status-reserved/30 bg-status-reserved/10 px-4 py-3 text-sm leading-6 text-status-reserved">
            الواجهة جاهزة، لكنها تنتظر تطبيق SQL للجداول والدوال وسياسات RLS في Supabase.
          </p>

          {loyaltyRewardsError && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm leading-6 text-status-danger"
            >
              {loyaltyRewardsError}
            </p>
          )}

          {loyaltyRewardsFeedback && (
            <p
              role={
                loyaltyRewardsFeedback.type === "error" ? "alert" : "status"
              }
              className={`mb-4 rounded-lg border px-4 py-3 text-sm leading-6 ${
                loyaltyRewardsFeedback.type === "error"
                  ? "border-status-danger/30 bg-status-danger/10 text-status-danger"
                  : "border-status-available/30 bg-status-available/10 text-status-available"
              }`}
            >
              {loyaltyRewardsFeedback.message}
            </p>
          )}

          <form
            onSubmit={addLoyaltyReward}
            className="mb-6 grid gap-4 rounded-xl border border-diamond-gold/20 bg-white/[0.03] p-4 sm:grid-cols-2"
          >
            <h3 className="font-heading font-bold text-foreground sm:col-span-2">
              إضافة مكافأة
            </h3>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              اسم المكافأة
              <Input
                value={newLoyaltyRewardDraft.title}
                onChange={(event) =>
                  setNewLoyaltyRewardDraft({
                    ...newLoyaltyRewardDraft,
                    title: event.target.value,
                  })
                }
                disabled={
                  !loyaltyRewardsLoaded || loyaltyRewardSavingId !== null
                }
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              النقاط المطلوبة (10 كحد أدنى)
              <Input
                type="number"
                min="10"
                step="1"
                inputMode="numeric"
                value={newLoyaltyRewardDraft.pointsCost}
                onChange={(event) =>
                  setNewLoyaltyRewardDraft({
                    ...newLoyaltyRewardDraft,
                    pointsCost: event.target.value,
                  })
                }
                disabled={
                  !loyaltyRewardsLoaded || loyaltyRewardSavingId !== null
                }
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted sm:col-span-2">
              الوصف
              <textarea
                className="admin-input min-h-20 w-full resize-y rounded-[10px] border px-4 py-3 text-foreground outline-none placeholder:text-text-muted/70 disabled:opacity-50"
                value={newLoyaltyRewardDraft.description}
                onChange={(event) =>
                  setNewLoyaltyRewardDraft({
                    ...newLoyaltyRewardDraft,
                    description: event.target.value,
                  })
                }
                disabled={
                  !loyaltyRewardsLoaded || loyaltyRewardSavingId !== null
                }
                placeholder="وصف اختياري للمكافأة"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-text-muted sm:col-span-2">
              <input
                type="checkbox"
                checked={newLoyaltyRewardDraft.isActive}
                onChange={(event) =>
                  setNewLoyaltyRewardDraft({
                    ...newLoyaltyRewardDraft,
                    isActive: event.target.checked,
                  })
                }
                disabled={
                  !loyaltyRewardsLoaded || loyaltyRewardSavingId !== null
                }
                className="size-4 accent-diamond-gold"
              />
              مفعّلة للزبائن
            </label>
            <div className="sm:col-span-2 sm:flex sm:justify-end">
              <Button
                type="submit"
                className="w-full sm:w-auto"
                disabled={
                  !loyaltyRewardsLoaded || loyaltyRewardSavingId !== null
                }
              >
                {loyaltyRewardSavingId === "new"
                  ? "جارٍ الإضافة..."
                  : "إضافة المكافأة"}
              </Button>
            </div>
          </form>

          {loyaltyRewardsLoading ? (
            <p role="status" className="py-4 text-center text-sm text-text-muted">
              جارٍ تحميل المكافآت...
            </p>
          ) : loyaltyRewardsLoaded && loyaltyRewards.length === 0 ? (
            <EmptyState
              title="لا توجد مكافآت بعد."
              description="أضف أول مكافأة للبدء."
            />
          ) : loyaltyRewardsLoaded ? (
            <div className="grid gap-3">
              {loyaltyRewards.map((reward) => {
                const isEditing = editingLoyaltyRewardId === reward.id;
                const isSaving = loyaltyRewardSavingId === reward.id;

                return (
                  <article
                    key={reward.id}
                    className="rounded-xl border border-diamond-gold/20 bg-white/[0.03] p-4"
                  >
                    {isEditing ? (
                      <form
                        onSubmit={async (event) => {
                          event.preventDefault();
                          const saved = await saveLoyaltyReward(
                            reward.id,
                            editingLoyaltyRewardDraft
                          );
                          if (saved) setEditingLoyaltyRewardId(null);
                        }}
                        className="grid gap-4 sm:grid-cols-2"
                      >
                        <label className="grid gap-2 text-sm font-medium text-text-muted">
                          اسم المكافأة
                          <Input
                            value={editingLoyaltyRewardDraft.title}
                            onChange={(event) =>
                              setEditingLoyaltyRewardDraft({
                                ...editingLoyaltyRewardDraft,
                                title: event.target.value,
                              })
                            }
                            disabled={loyaltyRewardSavingId !== null}
                            required
                          />
                        </label>
                        <label className="grid gap-2 text-sm font-medium text-text-muted">
                          النقاط المطلوبة
                          <Input
                            type="number"
                            min="10"
                            step="1"
                            inputMode="numeric"
                            value={editingLoyaltyRewardDraft.pointsCost}
                            onChange={(event) =>
                              setEditingLoyaltyRewardDraft({
                                ...editingLoyaltyRewardDraft,
                                pointsCost: event.target.value,
                              })
                            }
                            disabled={loyaltyRewardSavingId !== null}
                            required
                          />
                        </label>
                        <label className="grid gap-2 text-sm font-medium text-text-muted sm:col-span-2">
                          الوصف
                          <textarea
                            className="admin-input min-h-20 w-full resize-y rounded-[10px] border px-4 py-3 text-foreground outline-none placeholder:text-text-muted/70 disabled:opacity-50"
                            value={editingLoyaltyRewardDraft.description}
                            onChange={(event) =>
                              setEditingLoyaltyRewardDraft({
                                ...editingLoyaltyRewardDraft,
                                description: event.target.value,
                              })
                            }
                            disabled={loyaltyRewardSavingId !== null}
                          />
                        </label>
                        <label className="flex items-center gap-2 text-sm text-text-muted sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={editingLoyaltyRewardDraft.isActive}
                            onChange={(event) =>
                              setEditingLoyaltyRewardDraft({
                                ...editingLoyaltyRewardDraft,
                                isActive: event.target.checked,
                              })
                            }
                            disabled={loyaltyRewardSavingId !== null}
                            className="size-4 accent-diamond-gold"
                          />
                          مفعّلة للزبائن
                        </label>
                        <div className="flex flex-wrap gap-3 sm:col-span-2 sm:justify-end">
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setEditingLoyaltyRewardId(null)}
                            disabled={loyaltyRewardSavingId !== null}
                          >
                            إلغاء
                          </Button>
                          <Button
                            type="submit"
                            disabled={loyaltyRewardSavingId !== null}
                          >
                            {isSaving ? "جارٍ الحفظ..." : "حفظ التعديلات"}
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-heading font-bold text-foreground">
                              {reward.title}
                            </h3>
                            <Badge
                              variant={reward.is_active ? "available" : "neutral"}
                            >
                              {reward.is_active ? "مفعّلة" : "معطّلة"}
                            </Badge>
                            <Badge variant="gold">
                              {reward.points_cost} نقطة
                            </Badge>
                          </div>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-text-muted">
                            {reward.description || "لا يوجد وصف."}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                              setEditingLoyaltyRewardId(reward.id);
                              setEditingLoyaltyRewardDraft({
                                title: reward.title,
                                description: reward.description || "",
                                pointsCost: String(reward.points_cost),
                                isActive: reward.is_active,
                              });
                              setLoyaltyRewardsFeedback(null);
                            }}
                            disabled={
                              !loyaltyRewardsLoaded ||
                              loyaltyRewardSavingId !== null
                            }
                          >
                            تعديل
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => void toggleLoyaltyReward(reward)}
                            disabled={loyaltyRewardSavingId !== null}
                          >
                            {reward.is_active ? "تعطيل" : "تفعيل"}
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            onClick={() => void deleteLoyaltyReward(reward)}
                            disabled={loyaltyRewardSavingId !== null}
                          >
                            حذف
                          </Button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : null}
        </Card>
      )}

      {canManageTournaments && (
        <Card className="mb-8">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm text-diamond-gold">
                للمالك والإدارة والكاشير
              </p>
              <h2 className="admin-gradient-text mt-1 font-heading text-xl font-bold">
                البطولات ولوحات الترتيب
              </h2>
              <p className="mt-2 text-sm leading-6 text-text-muted">
                أنشئ البطولات، أدر المشاركين والمباريات، وسجّل النتائج.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadTournaments()}
              disabled={tournamentsLoading || tournamentSaving}
            >
              {tournamentsLoading ? "جارٍ التحديث..." : "تحديث البطولات"}
            </Button>
          </div>

          <p className="mb-4 rounded-lg border border-status-reserved/30 bg-status-reserved/10 px-4 py-3 text-sm leading-6 text-status-reserved">
            عقد الواجهة مؤقت؛ يلزم تطبيق SQL للجداول والدوال وسياسات RLS في Supabase قبل الاستخدام.
          </p>

          {tournamentsError && (
            <p
              role="alert"
              className="mb-4 break-words rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm leading-6 text-status-danger"
            >
              {tournamentsError}
            </p>
          )}
          {tournamentsFeedback && (
            <p
              role="status"
              className="mb-4 rounded-lg border border-status-available/30 bg-status-available/10 px-4 py-3 text-sm leading-6 text-status-available"
            >
              {tournamentsFeedback}
            </p>
          )}

          <form
            onSubmit={createTournamentHandler}
            className="mb-6 grid gap-4 rounded-xl border border-diamond-gold/20 bg-white/[0.03] p-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <h3 className="font-heading font-bold text-foreground sm:col-span-2 lg:col-span-3">
              إنشاء بطولة
            </h3>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              عنوان البطولة
              <Input
                value={tournamentDraft.title}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    title: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              اللعبة
              <Input
                value={tournamentDraft.game}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    game: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              النظام
              <Select
                value={tournamentDraft.format}
                onChange={(event) => {
                  if (isTournamentFormat(event.target.value)) {
                    setTournamentDraft({
                      ...tournamentDraft,
                      format: event.target.value,
                    });
                  }
                }}
                disabled={!tournamentsLoaded || tournamentSaving}
              >
                {tournamentFormats.map((format) => (
                  <option key={format} value={format}>
                    {tournamentFormatLabel(format)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              الحد الأقصى للمشاركين
              <Input
                type="number"
                min="2"
                step="1"
                inputMode="numeric"
                value={tournamentDraft.maxParticipants}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    maxParticipants: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              نقاط الفوز
              <Input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={tournamentDraft.pointsWin}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    pointsWin: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              نقاط التعادل
              <Input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={tournamentDraft.pointsDraw}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    pointsDraw: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              نقاط الخسارة
              <Input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={tournamentDraft.pointsLoss}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    pointsLoss: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              رسوم الاشتراك (ل.س)
              <Input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={tournamentDraft.entryFee}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    entryFee: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              جائزة المركز الأول (ل.س)
              <Input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={tournamentDraft.prizeFirst}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    prizeFirst: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              جائزة المركز الثاني (ل.س)
              <Input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={tournamentDraft.prizeSecond}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    prizeSecond: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              جائزة المركز الثالث (ل.س)
              <Input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={tournamentDraft.prizeThird}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    prizeThird: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              موعد البطولة
              <Input
                type="datetime-local"
                value={tournamentDraft.scheduledAt}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    scheduledAt: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium text-text-muted sm:col-span-2 lg:col-span-3">
              تفاصيل الجائزة (اختياري)
              <Input
                value={tournamentDraft.prize}
                onChange={(event) =>
                  setTournamentDraft({
                    ...tournamentDraft,
                    prize: event.target.value,
                  })
                }
                disabled={!tournamentsLoaded || tournamentSaving}
              />
            </label>
            <div className="sm:col-span-2 lg:col-span-3 sm:flex sm:justify-end">
              <Button
                type="submit"
                className="w-full sm:w-auto"
                disabled={!tournamentsLoaded || tournamentSaving}
              >
                {tournamentSaving ? "جارٍ الإنشاء..." : "إنشاء البطولة"}
              </Button>
            </div>
          </form>

          {tournamentsLoading ? (
            <p role="status" className="py-4 text-center text-sm text-text-muted">
              جارٍ تحميل البطولات...
            </p>
          ) : tournamentsLoaded && tournaments.length === 0 ? (
            <EmptyState
              title="لا توجد بطولات بعد."
              description="أضف بطولة لتبدأ إدارة المشاركين والمباريات."
            />
          ) : tournamentsLoaded ? (
            <div className="grid gap-4">
              {tournaments.map((tournament) => {
                const editingAwards =
                  editingTournamentAwardsId === tournament.id;
                const busy = tournamentBusyId === tournament.id;

                return (
                  <article
                    key={tournament.id}
                    className="rounded-xl border border-diamond-gold/20 bg-white/[0.03] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-heading font-bold text-foreground">
                            {tournament.title}
                          </h3>
                          <Badge variant="gold">
                            {tournamentFormatLabel(tournament.format)}
                          </Badge>
                          <Badge
                            variant={
                              tournament.status === "ongoing"
                                ? "available"
                                : tournament.status === "cancelled"
                                  ? "danger"
                                  : tournament.status === "completed"
                                    ? "neutral"
                                    : "reserved"
                            }
                          >
                            {tournamentStatusLabel(tournament.status)}
                          </Badge>
                        </div>
                        <p className="mt-2 text-sm text-text-muted">
                          {tournament.game} ·{" "}
                          {new Date(tournament.scheduled_at).toLocaleString(
                            "ar-SY"
                          )}
                        </p>
                        <p className="mt-1 text-xs leading-6 text-text-muted">
                          {matchTournamentId === tournament.id
                            ? `${tournamentParticipants.length} / ${tournament.max_participants} مشارك`
                            : `الحد الأقصى ${tournament.max_participants} مشارك`}
                          {" · "}الاشتراك {tournament.entry_fee.toLocaleString("en-US")} ل.س
                        </p>
                        <p className="mt-1 text-xs leading-6 text-diamond-gold">
                          الأول {tournament.prize_first.toLocaleString("en-US")} ·
                          الثاني {tournament.prize_second.toLocaleString("en-US")} ·
                          الثالث {tournament.prize_third.toLocaleString("en-US")} ل.س
                        </p>
                        {tournament.prize && (
                          <p className="mt-1 text-sm text-text-muted">
                            {tournament.prize}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="sr-only" htmlFor={`tournament-status-${tournament.id}`}>
                          حالة بطولة {tournament.title}
                        </label>
                        <Select
                          id={`tournament-status-${tournament.id}`}
                          value={tournament.status}
                          onChange={(event) => {
                            if (isTournamentStatus(event.target.value)) {
                              void changeTournamentStatus(
                                tournament.id,
                                event.target.value
                              );
                            }
                          }}
                          disabled={tournamentBusyId !== null}
                        >
                          {tournamentStatuses.map((status) => (
                            <option key={status} value={status}>
                              {tournamentStatusLabel(status)}
                            </option>
                          ))}
                        </Select>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            if (matchTournamentId === tournament.id) {
                              void selectTournamentForMatches("");
                            } else {
                              void selectTournamentForMatches(tournament.id);
                            }
                          }}
                          disabled={tournamentDetailsLoading}
                        >
                          {matchTournamentId === tournament.id
                            ? "إخفاء المباريات"
                            : "المشاركون والمباريات"}
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          onClick={() => void deleteTournamentHandler(tournament)}
                          disabled={tournamentBusyId !== null}
                        >
                          حذف
                        </Button>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-diamond-gold/15 pt-4">
                      {editingAwards ? (
                        <form
                          onSubmit={(event) =>
                            void saveTournamentAwards(tournament, event)
                          }
                          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                        >
                          {(
                            [
                              ["entryFee", "رسوم الاشتراك"],
                              ["prizeFirst", "جائزة الأول"],
                              ["prizeSecond", "جائزة الثاني"],
                              ["prizeThird", "جائزة الثالث"],
                            ] as const
                          ).map(([key, label]) => (
                            <label
                              key={key}
                              className="grid gap-2 text-sm font-medium text-text-muted"
                            >
                              {label} (ل.س)
                              <Input
                                type="number"
                                min="0"
                                step="1"
                                inputMode="numeric"
                                value={tournamentAwardDraft[key]}
                                onChange={(event) =>
                                  setTournamentAwardDraft({
                                    ...tournamentAwardDraft,
                                    [key]: event.target.value,
                                  })
                                }
                                disabled={tournamentBusyId !== null}
                                required
                              />
                            </label>
                          ))}
                          <div className="flex gap-2 sm:col-span-2 lg:col-span-4 sm:justify-end">
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() =>
                                setEditingTournamentAwardsId(null)
                              }
                              disabled={tournamentBusyId !== null}
                            >
                              إلغاء
                            </Button>
                            <Button
                              type="submit"
                              disabled={tournamentBusyId !== null}
                            >
                              {busy ? "جارٍ الحفظ..." : "حفظ الرسوم والجوائز"}
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            setEditingTournamentAwardsId(tournament.id);
                            setTournamentAwardDraft({
                              entryFee: String(tournament.entry_fee),
                              prizeFirst: String(tournament.prize_first),
                              prizeSecond: String(tournament.prize_second),
                              prizeThird: String(tournament.prize_third),
                            });
                          }}
                          disabled={tournamentBusyId !== null}
                        >
                          تعديل الرسوم والجوائز
                        </Button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : null}

          <div className="mt-8 border-t border-diamond-gold/15 pt-6">
            <h3 className="font-heading text-lg font-bold text-foreground">
              المباريات ولوحة الترتيب
            </h3>
            <label className="mt-4 grid max-w-xl gap-2 text-sm font-medium text-text-muted">
              اختر بطولة لإدارة مبارياتها
              <Select
                value={matchTournamentId}
                onChange={(event) =>
                  void selectTournamentForMatches(event.target.value)
                }
                disabled={!tournamentsLoaded || tournamentDetailsLoading}
              >
                <option value="">اختر بطولة</option>
                {tournaments
                  .filter((tournament) => tournament.status !== "cancelled")
                  .map((tournament) => (
                    <option key={tournament.id} value={tournament.id}>
                      {tournament.title}
                    </option>
                  ))}
              </Select>
            </label>

            {tournamentDetailsError && (
              <p
                role="alert"
                className="mt-4 break-words rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm leading-6 text-status-danger"
              >
                {tournamentDetailsError}
              </p>
            )}
            {tournamentDetailsLoading && (
              <p role="status" className="mt-4 text-sm text-text-muted">
                جارٍ تحميل المشاركين والمباريات...
              </p>
            )}

            {matchTournamentId && !tournamentDetailsLoading && (
              <>
                <form
                  onSubmit={createTournamentMatchHandler}
                  className="mt-5 grid gap-3 rounded-xl border border-diamond-gold/20 bg-white/[0.03] p-4 sm:grid-cols-2"
                >
                  <h4 className="font-bold text-foreground sm:col-span-2">
                    إنشاء مباراة بين مشاركين مسجلين
                  </h4>
                  <label className="grid gap-2 text-sm font-medium text-text-muted">
                    المشارك الأول
                    <Select
                      value={participantAId}
                      onChange={(event) => setParticipantAId(event.target.value)}
                      disabled={
                        tournamentSaving || tournamentParticipants.length < 2
                      }
                    >
                      <option value="">اختر المشارك الأول</option>
                      {tournamentParticipants.map((participant) => (
                        <option key={participant.id} value={participant.id}>
                          {participant.participant_name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="grid gap-2 text-sm font-medium text-text-muted">
                    المشارك الثاني
                    <Select
                      value={participantBId}
                      onChange={(event) => setParticipantBId(event.target.value)}
                      disabled={
                        tournamentSaving || tournamentParticipants.length < 2
                      }
                    >
                      <option value="">اختر المشارك الثاني</option>
                      {tournamentParticipants
                        .filter(
                          (participant) => participant.id !== participantAId
                        )
                        .map((participant) => (
                          <option key={participant.id} value={participant.id}>
                            {participant.participant_name}
                          </option>
                        ))}
                    </Select>
                  </label>
                  {tournamentParticipants.length < 2 && (
                    <p className="text-xs text-text-muted sm:col-span-2">
                      يلزم تسجيل مشاركين اثنين على الأقل لإنشاء مباراة.
                    </p>
                  )}
                  <div className="sm:col-span-2 sm:flex sm:justify-end">
                    <Button
                      type="submit"
                      disabled={
                        tournamentSaving ||
                        tournamentParticipants.length < 2
                      }
                    >
                      {tournamentSaving ? "جارٍ الإنشاء..." : "إنشاء المباراة"}
                    </Button>
                  </div>
                </form>

                <div className="mt-5 grid gap-3">
                  {tournamentMatches.length === 0 ? (
                    <p className="text-sm text-text-muted">
                      لا توجد مباريات مسجلة لهذه البطولة.
                    </p>
                  ) : (
                    tournamentMatches.map((match) => {
                      const resultDraft = matchResultDrafts[match.id] || {
                        scoreA: "",
                        scoreB: "",
                      };
                      const completed = match.status === "completed";
                      const busy = tournamentBusyId === match.id;

                      return (
                        <article
                          key={match.id}
                          className="rounded-xl border border-diamond-gold/15 bg-white/[0.03] p-4"
                        >
                          <div className="grid gap-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                            <p className="font-bold text-foreground">
                              {getTournamentParticipantName(
                                match.participant_a_id,
                                tournamentParticipants
                              )}
                            </p>
                            {completed ? (
                              <Badge variant="gold">
                                {match.score_a} - {match.score_b}
                              </Badge>
                            ) : (
                              <span className="text-center text-xs text-text-muted">
                                مباراة مجدولة
                              </span>
                            )}
                            <p className="font-bold text-foreground sm:text-end">
                              {getTournamentParticipantName(
                                match.participant_b_id,
                                tournamentParticipants
                              )}
                            </p>
                          </div>

                          {!completed && (
                            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                              <label className="grid gap-2 text-sm text-text-muted">
                                نتيجة المشارك الأول
                                <Input
                                  type="number"
                                  min="0"
                                  step="1"
                                  inputMode="numeric"
                                  value={resultDraft.scoreA}
                                  onChange={(event) =>
                                    setMatchResultDrafts((current) => ({
                                      ...current,
                                      [match.id]: {
                                        ...resultDraft,
                                        scoreA: event.target.value,
                                      },
                                    }))
                                  }
                                  disabled={tournamentBusyId !== null}
                                  required
                                />
                              </label>
                              <label className="grid gap-2 text-sm text-text-muted">
                                نتيجة المشارك الثاني
                                <Input
                                  type="number"
                                  min="0"
                                  step="1"
                                  inputMode="numeric"
                                  value={resultDraft.scoreB}
                                  onChange={(event) =>
                                    setMatchResultDrafts((current) => ({
                                      ...current,
                                      [match.id]: {
                                        ...resultDraft,
                                        scoreB: event.target.value,
                                      },
                                    }))
                                  }
                                  disabled={tournamentBusyId !== null}
                                  required
                                />
                              </label>
                              <Button
                                type="button"
                                onClick={() =>
                                  void saveTournamentMatchResult(match)
                                }
                                disabled={tournamentBusyId !== null}
                              >
                                {busy ? "جارٍ الحفظ..." : "تسجيل النتيجة"}
                              </Button>
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>

                {selectedMatchTournament && (
                  <div className="mt-8">
                    <h4 className="font-heading text-lg font-bold text-foreground">
                      لوحة ترتيب {selectedMatchTournament.title}
                    </h4>
                    {tournamentStandings.length === 0 ? (
                      <p className="mt-3 text-sm text-text-muted">
                        ستظهر لوحة الترتيب بعد تسجيل المشاركين أو نتائج المباريات.
                      </p>
                    ) : (
                      <div className="mt-4 overflow-x-auto rounded-xl border border-diamond-gold/20">
                        <table className="w-full min-w-[780px] text-sm">
                          <thead className="bg-white/[0.04] text-text-muted">
                            <tr>
                              <th className="p-3 text-start">الترتيب</th>
                              <th className="p-3 text-start">اللاعب</th>
                              <th className="p-3 text-center">لعب</th>
                              <th className="p-3 text-center">فوز</th>
                              <th className="p-3 text-center">تعادل</th>
                              <th className="p-3 text-center">خسارة</th>
                              <th className="p-3 text-center">الفارق</th>
                              <th className="p-3 text-center">النقاط</th>
                            </tr>
                          </thead>
                          <tbody>
                            {tournamentStandings.map((standing) => (
                              <tr
                                key={standing.participant_id}
                                className="border-t border-diamond-gold/10"
                              >
                                <td className="p-3 font-bold text-diamond-gold">
                                  {standing.rank}
                                </td>
                                <td className="p-3 text-foreground">
                                  {standing.player}
                                </td>
                                <td className="p-3 text-center">
                                  {standing.played}
                                </td>
                                <td className="p-3 text-center">
                                  {standing.wins}
                                </td>
                                <td className="p-3 text-center">
                                  {standing.draws}
                                </td>
                                <td className="p-3 text-center">
                                  {standing.losses}
                                </td>
                                <td className="p-3 text-center">
                                  {standing.diff}
                                </td>
                                <td className="p-3 text-center font-bold">
                                  {standing.points}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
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

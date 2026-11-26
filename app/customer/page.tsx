
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  parseLoyaltySettings,
  type LoyaltySettings,
} from "@/lib/loyalty-settings";
import {
  parseCustomerOrders,
  type CustomerOrder,
  type CustomerOrderItem,
} from "@/lib/customer-orders";
import {
  loyaltyRewardSelect,
  parseLoyaltyRedemptionResult,
  parseLoyaltyRedemptions,
  parseLoyaltyRewards,
  type LoyaltyRedemption,
  type LoyaltyReward,
} from "@/lib/loyalty-rewards";
import {
  getTournamentMatches,
  getTournamentParticipantName,
  getTournamentParticipants,
  getTournamentStandings,
  getTournaments,
  toggleTournamentRegistration,
  tournamentMatchStatuses,
  tournamentFormatLabel,
  tournamentStatusLabel,
  type Tournament,
  type TournamentMatch,
  type TournamentParticipant,
} from "@/lib/tournaments";
import { Button } from "@/components/ui/button";
import { DiamondLogo } from "@/components/ui/diamond-logo";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type CustomerProfile = {
  id: string;
  full_name: string;
  phone: string | null;
  points: number;
  created_at: string;
};

type Booking = {
  id: string;
  station_id: string;
  station_name: string;
  station_type: string;
  start_at: string;
  end_at: string;
  status: string;
  created_at: string;
};

type Station = {
  id: string;
  name: string;
  type: string;
  hourly_rate: number;
};

type LoyaltyTransaction = {
  id: string;
  points: number;
  transaction_type: string;
  description: string | null;
  created_at: string;
};

type MenuProduct = {
  id: string;
  name: string;
  category: string | null;
  selling_price: number;
  stock_quantity: number;
};

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: "بانتظار التأكيد",
    confirmed: "مؤكد",
    cancelled: "ملغي",
    completed: "مكتمل",
  };

  return labels[status] || status;
}

function statusClass(status: string) {
  const classes: Record<string, string> = {
    pending: "admin-badge-reserved",
    confirmed: "admin-badge-available",
    cancelled: "admin-badge-danger",
    completed: "admin-badge-gold",
  };

  return classes[status] || "admin-badge-neutral";
}

function productCategoryLabel(category: string | null) {
  if (category === "ساخنة") return "مشروبات ساخنة";
  if (category === "مأكولات") return "مأكولات وسناكات";
  if (category === "مشروبات") return "مشروبات";
  if (category === "أخرى") return "أخرى";
  return category?.trim() || "غير محدد";
}

function customerOrderStatusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: "بانتظار التجهيز",
    preparing: "قيد التجهيز",
    delivered: "تم التسليم",
    cancelled: "ملغي",
  };

  return labels[status] || status;
}

function customerOrderStatusClass(status: string) {
  const classes: Record<string, string> = {
    pending: "admin-badge-reserved",
    preparing: "admin-badge-gold",
    delivered: "admin-badge-available",
    cancelled: "admin-badge-danger",
  };

  return classes[status] || "admin-badge-neutral";
}

function transactionLabel(transaction: LoyaltyTransaction) {
  const description = transaction.description?.trim();

  if (description) return description;

  if (transaction.transaction_type === "earn") {
    return "نقاط مكتسبة";
  }

  if (transaction.transaction_type === "redeem") {
    return "استخدام نقاط";
  }

  return "تعديل نقاط";
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("ar", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function CustomerDashboard() {
  const router = useRouter();

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [menuProducts, setMenuProducts] = useState<MenuProduct[]>([]);
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [orderQuantities, setOrderQuantities] = useState<
    Record<string, string>
  >({});
  const [loyaltySettings, setLoyaltySettings] =
    useState<LoyaltySettings | null>(null);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<
    LoyaltyTransaction[]
  >([]);
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [loyaltyRewards, setLoyaltyRewards] = useState<LoyaltyReward[]>([]);
  const [loyaltyRedemptions, setLoyaltyRedemptions] = useState<
    LoyaltyRedemption[]
  >([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentParticipants, setTournamentParticipants] = useState<
    TournamentParticipant[]
  >([]);
  const [tournamentMatches, setTournamentMatches] = useState<
    TournamentMatch[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [menuLoading, setMenuLoading] = useState(true);
  const [loyaltySettingsLoading, setLoyaltySettingsLoading] = useState(true);
  const [loyaltyPointsLoading, setLoyaltyPointsLoading] = useState(false);
  const [loyaltyRewardsLoading, setLoyaltyRewardsLoading] = useState(true);
  const [loyaltyRedemptionsLoading, setLoyaltyRedemptionsLoading] =
    useState(true);
  const [redeemingRewardId, setRedeemingRewardId] = useState<string | null>(
    null
  );
  const [tournamentsLoading, setTournamentsLoading] = useState(true);
  const [tournamentDataError, setTournamentDataError] = useState("");
  const [registrationBusyId, setRegistrationBusyId] = useState<string | null>(
    null
  );
  const [tournamentFeedback, setTournamentFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [customerOrdersLoading, setCustomerOrdersLoading] = useState(true);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [pageError, setPageError] = useState("");
  const [menuError, setMenuError] = useState("");
  const [loyaltySettingsError, setLoyaltySettingsError] = useState("");
  const [loyaltyPointsError, setLoyaltyPointsError] = useState("");
  const [loyaltyRewardsError, setLoyaltyRewardsError] = useState("");
  const [loyaltyRedemptionsError, setLoyaltyRedemptionsError] = useState("");
  const [redemptionFeedback, setRedemptionFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [customerOrdersError, setCustomerOrdersError] = useState("");
  const [orderFeedback, setOrderFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [bookingMessage, setBookingMessage] = useState("");
  const [stationId, setStationId] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [orderReservationId, setOrderReservationId] = useState("");
  const [orderNotes, setOrderNotes] = useState("");

  const selectedOrderItems = menuProducts.flatMap((product) => {
    const quantity = Number(orderQuantities[product.id] || "0");
    return Number.isSafeInteger(quantity) && quantity > 0
      ? [{ product, quantity }]
      : [];
  });
  const orderTotal = selectedOrderItems.reduce(
    (total, item) => total + Number(item.product.selling_price) * item.quantity,
    0
  );
  const orderableBookings = bookings.filter((booking) =>
    ["pending", "confirmed"].includes(booking.status)
  );

  const loadCustomerMenu = useCallback(async () => {
    setMenuLoading(true);
    setMenuError("");

    try {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, category, selling_price, stock_quantity")
        .eq("is_active", true)
        .gt("stock_quantity", 0)
        .order("category")
        .order("name");

      if (error) {
        setMenuProducts([]);
        setMenuError("تعذر تحميل قائمة المأكولات والمشروبات: " + error.message);
        return;
      }

      setMenuProducts((data || []) as MenuProduct[]);
    } catch (error: unknown) {
      setMenuProducts([]);
      setMenuError(
        error instanceof Error
          ? `تعذر تحميل قائمة المأكولات والمشروبات: ${error.message}`
          : "تعذر تحميل قائمة المأكولات والمشروبات."
      );
    } finally {
      setMenuLoading(false);
    }
  }, []);

  const loadLoyaltyPoints = useCallback(async (customerId: string) => {
    setLoyaltyPointsLoading(true);
    setLoyaltyPointsError("");

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("loyalty_points")
        .eq("id", customerId)
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error("لم يُعثر على ملف حسابك.");

      const points = data.loyalty_points === null
        ? 0
        : Number(data.loyalty_points);
      if (!Number.isSafeInteger(points) || points < 0) {
        throw new Error("قيمة رصيد النقاط غير صالحة.");
      }

      setLoyaltyPoints(points);
    } catch (error: unknown) {
      setLoyaltyPoints(0);
      setLoyaltyPointsError(
        error instanceof Error
          ? `تعذر تحميل رصيد نقاط الولاء: ${error.message}`
          : "تعذر تحميل رصيد نقاط الولاء."
      );
    } finally {
      setLoyaltyPointsLoading(false);
    }
  }, []);

  const loadLoyaltyRewards = useCallback(async () => {
    setLoyaltyRewardsLoading(true);
    setLoyaltyRewardsError("");

    try {
      const { data, error } = await supabase
        .from("loyalty_rewards")
        .select(loyaltyRewardSelect)
        .eq("is_active", true)
        .gte("points_cost", 10)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      if (error) throw error;

      const rewards = parseLoyaltyRewards(data);
      if (!rewards) throw new Error("تعذر قراءة قائمة المكافآت.");

      setLoyaltyRewards(rewards);
      return true;
    } catch (error: unknown) {
      setLoyaltyRewards([]);
      setLoyaltyRewardsError(
        error instanceof Error
          ? "تعذر تحميل المكافآت: " + error.message
          : "تعذر تحميل المكافآت."
      );
      return false;
    } finally {
      setLoyaltyRewardsLoading(false);
    }
  }, []);

  const loadLoyaltyRedemptions = useCallback(
    async (customerId: string): Promise<boolean> => {
      setLoyaltyRedemptionsLoading(true);
      setLoyaltyRedemptionsError("");

      try {
        const { data, error } = await supabase
          .from("loyalty_redemptions")
          .select(
            "id, customer_id, reward_id, reward_title, points_spent, status, created_at"
          )
          .eq("customer_id", customerId)
          .order("created_at", { ascending: false });

        if (error) throw error;

        const redemptions = parseLoyaltyRedemptions(data);
        if (!redemptions) throw new Error("تعذر قراءة سجل التبديلات.");

        setLoyaltyRedemptions(redemptions);
        return true;
      } catch (error: unknown) {
        setLoyaltyRedemptions([]);
        setLoyaltyRedemptionsError(
          error instanceof Error
            ? "تعذر تحميل سجل التبديلات: " + error.message
            : "تعذر تحميل سجل التبديلات."
        );
        return false;
      } finally {
        setLoyaltyRedemptionsLoading(false);
      }
    },
    []
  );

  const loadTournamentData = useCallback(async (): Promise<boolean> => {
    setTournamentsLoading(true);
    setTournamentDataError("");

    try {
      const [loadedTournaments, participants, matches] = await Promise.all([
        getTournaments(),
        getTournamentParticipants(),
        getTournamentMatches(),
      ]);
      setTournaments(loadedTournaments);
      setTournamentParticipants(participants);
      setTournamentMatches(matches);
      return true;
    } catch (error: unknown) {
      setTournaments([]);
      setTournamentParticipants([]);
      setTournamentMatches([]);
      setTournamentDataError(
        error instanceof Error
          ? error.message
          : "تعذر تحميل بيانات البطولات."
      );
      return false;
    } finally {
      setTournamentsLoading(false);
    }
  }, []);

  const loadCustomerOrders = useCallback(
    async (customerId: string): Promise<boolean> => {
      setCustomerOrdersLoading(true);
      setCustomerOrdersError("");

      try {
        const { data, error } = await supabase
          .from("customer_orders")
          .select(
            "id, customer_id, reservation_id, items, total_amount, notes, status, created_at"
          )
          .eq("customer_id", customerId)
          .order("created_at", { ascending: false });

        if (error) {
          setCustomerOrders([]);
          setCustomerOrdersError(
            "تعذر تحميل طلباتك: " + error.message
          );
          return false;
        }

        const orders = parseCustomerOrders(data);
        if (!orders) {
          setCustomerOrders([]);
          setCustomerOrdersError("تعذر قراءة بيانات الطلبات.");
          return false;
        }

        setCustomerOrders(orders);
        return true;
      } catch (error: unknown) {
        setCustomerOrders([]);
        setCustomerOrdersError(
          error instanceof Error
            ? "تعذر تحميل طلباتك: " + error.message
            : "تعذر تحميل طلباتك."
        );
        return false;
      } finally {
        setCustomerOrdersLoading(false);
      }
    },
    []
  );

  const loadLoyaltySettings = useCallback(async () => {
    setLoyaltySettingsLoading(true);
    setLoyaltySettingsError("");

    try {
      const { data, error } = await supabase.rpc("get_loyalty_settings");

      if (error) {
        setLoyaltySettings(null);
        setLoyaltySettingsError(
          "تعذر تحميل وصف مكافأة الولاء: " + error.message
        );
        return;
      }

      const settings = parseLoyaltySettings(data);
      if (!settings) {
        setLoyaltySettings(null);
        setLoyaltySettingsError(
          "تعذر قراءة وصف مكافأة الولاء من قاعدة البيانات."
        );
        return;
      }

      setLoyaltySettings(settings);
    } catch (error: unknown) {
      setLoyaltySettings(null);
      setLoyaltySettingsError(
        error instanceof Error
          ? "تعذر تحميل وصف مكافأة الولاء: " + error.message
          : "تعذر تحميل وصف مكافأة الولاء."
      );
    } finally {
      setLoyaltySettingsLoading(false);
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setPageError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        router.replace("/customer/login");
        return;
      }

      const { data: profileData, error: profileError } =
        await supabase.rpc("get_my_customer_profile");

      if (profileError || !profileData || profileData.length === 0) {
        await supabase.auth.signOut();
        router.replace("/customer/login");
        return;
      }

      setProfile(profileData[0] as CustomerProfile);
      setAuthUserId(authData.user.id);
      void loadCustomerMenu();
      void loadLoyaltyPoints(authData.user.id);
      void loadLoyaltyRewards();
      void loadLoyaltyRedemptions(authData.user.id);
      void loadLoyaltySettings();
      void loadCustomerOrders(authData.user.id);
      void loadTournamentData();

      const [
        bookingsResult,
        stationsResult,
        loyaltyResult,
      ] = await Promise.all([
        supabase.rpc("get_my_customer_bookings"),
        supabase.rpc("get_customer_available_stations"),
        supabase.rpc("get_my_customer_loyalty_transactions"),
      ]);

      if (bookingsResult.error) throw bookingsResult.error;
      if (stationsResult.error) throw stationsResult.error;
      if (loyaltyResult.error) throw loyaltyResult.error;

      setBookings((bookingsResult.data || []) as Booking[]);
      setStations((stationsResult.data || []) as Station[]);
      setLoyaltyTransactions(
        (loyaltyResult.data || []) as LoyaltyTransaction[]
      );
    } catch (error: unknown) {
      setPageError(
        error instanceof Error
          ? error.message
          : "حدث خطأ أثناء تحميل بيانات الحساب."
      );
    } finally {
      setLoading(false);
    }
  }, [
    loadCustomerMenu,
    loadCustomerOrders,
    loadLoyaltyPoints,
    loadLoyaltyRedemptions,
    loadLoyaltyRewards,
    loadLoyaltySettings,
    loadTournamentData,
    router,
  ]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function redeemLoyaltyReward(reward: LoyaltyReward) {
    setRedemptionFeedback(null);

    if (!authUserId) {
      setRedemptionFeedback({
        type: "error",
        message: "تعذر التحقق من حسابك لتبديل المكافأة.",
      });
      return;
    }

    if (loyaltyPoints < reward.points_cost) {
      setRedemptionFeedback({
        type: "error",
        message: "رصيدك الحالي لا يكفي لتبديل هذه المكافأة.",
      });
      return;
    }

    if (
      !window.confirm(
        `هل تريد تبديل "${reward.title}" مقابل ${reward.points_cost} نقطة؟`
      )
    ) {
      return;
    }

    setRedeemingRewardId(reward.id);
    try {
      const { data, error } = await supabase.rpc("redeem_loyalty_reward", {
        p_reward_id: reward.id,
      });

      if (error) throw error;

      const redemption = parseLoyaltyRedemptionResult(data);
      if (!redemption) {
        throw new Error("تعذر قراءة نتيجة تبديل المكافأة.");
      }

      setLoyaltyPoints(redemption.remaining_points);
      const historyLoaded = await loadLoyaltyRedemptions(authUserId);
      setRedemptionFeedback({
        type: historyLoaded ? "success" : "error",
        message: historyLoaded
          ? `تم تبديل "${redemption.reward_title}" وخصم ${redemption.points_spent} نقطة.`
          : "تم التبديل وتحديث الرصيد، لكن تعذر تحديث سجل التبديلات.",
      });
    } catch (error: unknown) {
      if (authUserId) {
        await Promise.all([
          loadLoyaltyPoints(authUserId),
          loadLoyaltyRedemptions(authUserId),
        ]);
      }
      setRedemptionFeedback({
        type: "error",
        message:
          error instanceof Error
            ? "تعذر تبديل المكافأة: " + error.message
            : "تعذر تبديل المكافأة.",
      });
    } finally {
      setRedeemingRewardId(null);
    }
  }

  async function changeTournamentRegistration(
    tournament: Tournament,
    join: boolean
  ) {
    setTournamentFeedback(null);

    if (!authUserId) {
      setTournamentFeedback({
        type: "error",
        message: "تعذر التحقق من حسابك للتسجيل في البطولة.",
      });
      return;
    }

    const registeredCount = tournamentParticipants.filter(
      (participant) => participant.tournament_id === tournament.id
    ).length;
    if (
      join &&
      tournament.status !== "upcoming"
    ) {
      setTournamentFeedback({
        type: "error",
        message: "التسجيل متاح للبطولات القادمة فقط.",
      });
      return;
    }
    if (join && registeredCount >= tournament.max_participants) {
      setTournamentFeedback({
        type: "error",
        message: "اكتمل العدد الأقصى للمشاركين في هذه البطولة.",
      });
      return;
    }
    if (!join && tournament.status !== "upcoming") {
      setTournamentFeedback({
        type: "error",
        message: "لا يمكن الانسحاب بعد بدء البطولة.",
      });
      return;
    }
    if (
      !join &&
      !window.confirm(`هل تريد الانسحاب من بطولة "${tournament.title}"؟`)
    ) {
      return;
    }

    setRegistrationBusyId(tournament.id);
    try {
      await toggleTournamentRegistration(tournament.id, join);
      const refreshed = await loadTournamentData();
      setTournamentFeedback({
        type: refreshed ? "success" : "error",
        message: refreshed
          ? join
            ? "تم تسجيلك في البطولة."
            : "تم انسحابك من البطولة."
          : "تم إرسال التغيير، لكن تعذر تحديث قائمة البطولات.",
      });
    } catch (error: unknown) {
      setTournamentFeedback({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "تعذر تحديث التسجيل في البطولة.",
      });
    } finally {
      setRegistrationBusyId(null);
    }
  }

  async function handleBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBookingMessage("");

    if (!stationId || !startAt || !endAt) {
      setBookingMessage("يرجى اختيار الجهاز وتحديد وقت البداية والنهاية.");
      return;
    }

    const start = new Date(startAt);
    const end = new Date(endAt);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setBookingMessage("يرجى إدخال موعد صحيح.");
      return;
    }

    if (start.getTime() <= Date.now()) {
      setBookingMessage("يجب اختيار موعد في المستقبل.");
      return;
    }

    if (end.getTime() <= start.getTime()) {
      setBookingMessage("وقت النهاية يجب أن يكون بعد وقت البداية.");
      return;
    }

    setBookingLoading(true);

    try {
      const { error } = await supabase.rpc(
        "create_my_customer_booking",
        {
          p_station_id: stationId,
          p_start_at: start.toISOString(),
          p_end_at: end.toISOString(),
        }
      );

      if (error) throw error;

      setBookingMessage(
        "تم إرسال طلب الحجز بنجاح. سيظهر في قائمة حجوزاتك بانتظار التأكيد."
      );

      setStationId("");
      setStartAt("");
      setEndAt("");

      await loadDashboard();
    } catch (error: unknown) {
      setBookingMessage(
        error instanceof Error
          ? error.message
          : "تعذر إنشاء الحجز. يرجى المحاولة مرة أخرى."
      );
    } finally {
      setBookingLoading(false);
    }
  }

  async function submitCustomerOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOrderFeedback(null);

    const invalidQuantityProduct = menuProducts.find((product) => {
      const rawQuantity = orderQuantities[product.id];
      if (rawQuantity === undefined || rawQuantity.trim() === "") return false;

      const quantity = Number(rawQuantity);
      return !Number.isSafeInteger(quantity) || quantity < 0;
    });
    if (invalidQuantityProduct) {
      setOrderFeedback({
        type: "error",
        message: `أدخل كمية صحيحة غير سالبة للصنف "${invalidQuantityProduct.name}".`,
      });
      return;
    }

    if (!authUserId) {
      setOrderFeedback({
        type: "error",
        message: "تعذر التحقق من حسابك. أعد تسجيل الدخول ثم حاول مجددًا.",
      });
      return;
    }

    if (selectedOrderItems.length === 0) {
      setOrderFeedback({
        type: "error",
        message: "اختر صنفًا واحدًا على الأقل وحدد كميته.",
      });
      return;
    }

    const unavailableItem = selectedOrderItems.find(
      ({ product, quantity }) =>
        !Number.isSafeInteger(Number(product.stock_quantity)) ||
        Number(product.stock_quantity) < quantity
    );
    if (unavailableItem) {
      setOrderFeedback({
        type: "error",
        message: `الكمية المطلوبة من "${unavailableItem.product.name}" تتجاوز المتاح.`,
      });
      return;
    }

    const invalidPriceItem = selectedOrderItems.find(
      ({ product }) =>
        !Number.isFinite(Number(product.selling_price)) ||
        Number(product.selling_price) < 0
    );
    if (invalidPriceItem) {
      setOrderFeedback({
        type: "error",
        message: `سعر الصنف "${invalidPriceItem.product.name}" غير صالح. أعد تحميل القائمة وحاول مجددًا.`,
      });
      return;
    }

    const items: CustomerOrderItem[] = selectedOrderItems.map(
      ({ product, quantity }) => ({
        product_id: product.id,
        name: product.name,
        quantity,
        unit_price: Number(product.selling_price),
      })
    );
    const calculatedTotal = items.reduce(
      (total, item) => total + item.unit_price * item.quantity,
      0
    );
    if (
      !Number.isFinite(calculatedTotal) ||
      calculatedTotal < 0 ||
      !Number.isSafeInteger(Math.round(calculatedTotal * 100))
    ) {
      setOrderFeedback({
        type: "error",
        message: "إجمالي الطلب غير صالح. راجع الكميات وحاول مجددًا.",
      });
      return;
    }

    setOrderSubmitting(true);
    try {
      const { error } = await supabase.from("customer_orders").insert({
        customer_id: authUserId,
        reservation_id: orderReservationId || null,
        items,
        total_amount: Number(calculatedTotal.toFixed(2)),
        notes: orderNotes.trim() || null,
      });

      if (error) {
        setOrderFeedback({
          type: "error",
          message: "تعذر إرسال الطلب: " + error.message,
        });
        return;
      }

      setOrderQuantities({});
      setOrderReservationId("");
      setOrderNotes("");

      const refreshed = await loadCustomerOrders(authUserId);
      setOrderFeedback({
        type: "success",
        message: refreshed
          ? "تم إرسال طلبك بنجاح."
          : "تم إرسال الطلب، لكن تعذر تحديث قائمة الطلبات. أعد تحميل الصفحة.",
      });
    } catch (error: unknown) {
      setOrderFeedback({
        type: "error",
        message:
          error instanceof Error
            ? "تعذر إرسال الطلب: " + error.message
            : "تعذر إرسال الطلب. حاول مجددًا.",
      });
    } finally {
      setOrderSubmitting(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/customer/login");
  }

  if (loading) {
    return (
      <main
        dir="rtl"
        className="admin-shell admin-safe-bottom flex min-h-screen items-center justify-center px-4 text-text-muted"
      >
        <div className="admin-panel text-center">جارٍ تحميل حسابك...</div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main
        dir="rtl"
        className="admin-shell admin-safe-bottom flex min-h-screen items-center justify-center px-4 text-foreground"
      >
        <p className="admin-panel max-w-lg text-center leading-7">
          {pageError || "جارٍ تحويلك إلى صفحة الدخول..."}
        </p>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom min-h-screen px-4 py-6 text-foreground sm:px-7 lg:px-10 lg:py-10"
    >
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-diamond-gold/20 pb-6">
          <div className="flex items-center gap-3">
            <DiamondLogo className="h-auto w-12 drop-shadow-[0_0_10px_rgba(212,164,49,0.24)]" />
            <div>
            <h1 className="admin-gradient-text text-2xl font-extrabold tracking-[0.08em]">
              DIAMOND GAMING HUB
            </h1>
            <p className="mt-2 text-sm text-text-muted">
              لوحة حساب الزبون
            </p>
            </div>
          </div>

          <Button
            type="button"
            variant="danger"
            onClick={handleLogout}
            className="rounded-xl px-5 py-3 text-sm"
          >
            تسجيل الخروج
          </Button>
        </header>

        {pageError && (
          <div role="alert" className="mt-5 break-words rounded-xl border border-status-danger/40 bg-status-danger/10 p-4 text-sm leading-7 text-status-danger">
            {pageError}
          </div>
        )}

        <section className="admin-panel mt-8">
          <p className="text-sm text-text-muted">مرحباً بك</p>
          <h2 className="admin-gradient-text mt-2 text-3xl font-bold">
            {profile.full_name}
          </h2>
          <p className="mt-3 text-sm text-text-muted">
            حسابك الشخصي في DIAMOND GAMING HUB
          </p>
        </section>

        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="admin-stat-card rounded-xl border border-diamond-gold/20">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-text-muted">
                  رصيد نقاط الولاء الحالي
                </p>
                <p className="admin-gradient-text mt-3 text-4xl font-extrabold tabular-nums">
                  {loyaltyPointsLoading ? "…" : loyaltyPoints}
                  <span className="ms-2 text-base font-semibold text-text-muted">
                    نقطة
                  </span>
                </p>
              </div>
              <span className="admin-badge admin-badge-gold">الرصيد الحالي</span>
            </div>
            <p className="mt-3 text-xs leading-6 text-text-muted">
              الرصيد الفعلي من حسابك، ويظهر 0 عند عدم وجود نقاط.
            </p>
            {loyaltyPointsError && (
              <p
                role="alert"
                className="mt-3 text-xs leading-6 text-status-danger"
              >
                {loyaltyPointsError}
              </p>
            )}
          </div>

          <div className="admin-stat-card rounded-xl border border-diamond-gold/20">
            <p className="text-sm text-text-muted">إجمالي حجوزاتك</p>
            <p className="admin-gradient-text mt-3 text-4xl font-extrabold">
              {bookings.length}
            </p>
            <p className="mt-2 text-xs text-text-muted">
              الحجوزات المسجلة في حسابك
            </p>
          </div>
        </section>

        <section className="admin-panel mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="admin-gradient-text text-xl font-bold">
              وصف مكافأة الولاء
            </h2>
            {loyaltySettings && (
              <span
                className={`admin-badge ${
                  loyaltySettings.is_active
                    ? "admin-badge-available"
                    : "admin-badge-neutral"
                }`}
              >
                {loyaltySettings.is_active ? "مفعّلة" : "غير مفعّلة"}
              </span>
            )}
          </div>

          {loyaltySettingsLoading ? (
            <p role="status" className="mt-4 text-sm text-text-muted">
              جارٍ تحميل وصف المكافأة...
            </p>
          ) : loyaltySettingsError ? (
            <p
              role="alert"
              className="mt-4 break-words rounded-xl border border-status-danger/40 bg-status-danger/10 p-4 text-sm leading-7 text-status-danger"
            >
              {loyaltySettingsError}
            </p>
          ) : (
            <>
              <p className="mt-4 whitespace-pre-wrap text-base leading-7 text-foreground">
                {loyaltySettings?.reward_description.trim() ||
                  "لا يوجد وصف مكافأة مسجّل حاليًا."}
              </p>
              <p className="mt-3 text-xs leading-6 text-text-muted">
                الوصف للتعريف فقط؛ لا يعني خصمًا أو استبدالًا للنقاط.
              </p>
            </>
          )}
        </section>

        <section className="admin-panel mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="admin-gradient-text text-2xl font-bold">
                سجل نقاط الولاء
              </h2>
              <p className="mt-2 text-sm text-text-muted">
                تفاصيل النقاط المكتسبة من جلسات اللعب ومشتريات المنتجات.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="admin-badge admin-badge-gold">
                {loyaltyTransactions.length} عملية
              </span>
            </div>
          </div>

          {loyaltyTransactions.length === 0 ? (
            <div className="admin-empty-state mt-5 p-6 text-center text-sm text-text-muted">
              لا توجد عمليات نقاط مسجلة في حسابك حتى الآن.
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {loyaltyTransactions.map((transaction) => (
                <article
                  key={transaction.id}
                  className="rounded-xl border border-diamond-gold/20 bg-white/[0.03] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="font-bold text-foreground">
                        {transactionLabel(transaction)}
                      </h3>
                      <p className="mt-2 text-xs text-text-muted">
                        {formatDate(transaction.created_at)}
                      </p>
                    </div>

                    <div className="shrink-0 text-end">
                      <p
                        className={`text-xl font-black ${
                          transaction.points > 0
                            ? "text-status-available"
                            : "text-status-danger"
                        }`}
                      >
                        {transaction.points > 0 ? "+" : ""}
                        {transaction.points}
                      </p>
                      <p className="mt-1 text-xs text-text-muted">نقطة</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section
          className="admin-panel mt-8"
          aria-labelledby="loyalty-rewards-title"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="loyalty-rewards-title"
                className="admin-gradient-text text-2xl font-bold"
              >
                مكافآت الولاء
              </h2>
              <p className="mt-2 text-sm leading-6 text-text-muted">
                المكافآت الفعالة التي تتطلب 10 نقاط أو أكثر.
              </p>
            </div>
            {!loyaltyRewardsLoading && !loyaltyRewardsError && (
              <span className="admin-badge admin-badge-gold">
                {loyaltyRewards.length} مكافأة
              </span>
            )}
          </div>

          {redemptionFeedback && (
            <p
              role={redemptionFeedback.type === "error" ? "alert" : "status"}
              className={`mt-4 rounded-lg border px-4 py-3 text-sm leading-6 ${
                redemptionFeedback.type === "error"
                  ? "border-status-danger/30 bg-status-danger/10 text-status-danger"
                  : "border-status-available/30 bg-status-available/10 text-status-available"
              }`}
            >
              {redemptionFeedback.message}
            </p>
          )}

          {loyaltyRewardsLoading ? (
            <p role="status" className="mt-5 text-sm text-text-muted">
              جارٍ تحميل المكافآت...
            </p>
          ) : loyaltyRewardsError ? (
            <p
              role="alert"
              className="mt-5 break-words rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm leading-6 text-status-danger"
            >
              {loyaltyRewardsError}
            </p>
          ) : loyaltyRewards.length === 0 ? (
            <div className="admin-empty-state mt-5 p-6 text-center text-sm text-text-muted">
              لا توجد مكافآت فعالة متاحة حالياً.
            </div>
          ) : (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {loyaltyRewards.map((reward) => {
                const insufficientPoints = loyaltyPoints < reward.points_cost;
                const redeemDisabled =
                  loyaltyPointsLoading ||
                  Boolean(loyaltyPointsError) ||
                  loyaltyRewardsLoading ||
                  Boolean(loyaltyRewardsError) ||
                  redeemingRewardId !== null ||
                  insufficientPoints;

                return (
                  <article
                    key={reward.id}
                    className="admin-stat-card flex flex-col gap-4 rounded-xl border border-diamond-gold/20"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-heading font-bold text-foreground">
                        {reward.title}
                      </h3>
                      <span className="admin-badge admin-badge-gold shrink-0">
                        {reward.points_cost} نقطة
                      </span>
                    </div>
                    <p className="min-h-12 flex-1 text-sm leading-6 text-text-muted">
                      {reward.description || "لا يوجد وصف إضافي."}
                    </p>
                    {!loyaltyPointsLoading &&
                      !loyaltyPointsError &&
                      insufficientPoints && (
                      <p className="text-xs text-text-muted">
                        رصيدك {loyaltyPoints} نقطة؛ تحتاج {reward.points_cost} نقطة.
                      </p>
                      )}
                    <Button
                      type="button"
                      className="w-full"
                      onClick={() => void redeemLoyaltyReward(reward)}
                      disabled={redeemDisabled}
                      aria-label={`تبديل ${reward.title} مقابل ${reward.points_cost} نقطة`}
                    >
                      {redeemingRewardId === reward.id
                        ? "جارٍ التبديل..."
                        : "تبديل المكافأة"}
                    </Button>
                  </article>
                );
              })}
            </div>
          )}

          <div className="mt-8 border-t border-diamond-gold/15 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-heading text-lg font-bold text-foreground">
                سجل التبديلات
              </h3>
              <span className="admin-badge admin-badge-neutral">
                {loyaltyRedemptionsLoading
                  ? "جارٍ التحميل..."
                  : loyaltyRedemptionsError
                    ? "تعذر التحميل"
                    : `${loyaltyRedemptions.length} عملية`}
              </span>
            </div>

            {loyaltyRedemptionsLoading ? (
              <p role="status" className="mt-4 text-sm text-text-muted">
                جارٍ تحميل سجل التبديلات...
              </p>
            ) : loyaltyRedemptionsError ? (
              <p
                role="alert"
                className="mt-4 break-words rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm leading-6 text-status-danger"
              >
                {loyaltyRedemptionsError}
              </p>
            ) : loyaltyRedemptions.length === 0 ? (
              <p className="mt-4 text-sm text-text-muted">
                لا توجد تبديلات سابقة.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {loyaltyRedemptions.map((redemption) => (
                  <li
                    key={redemption.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-diamond-gold/15 bg-white/[0.03] p-4"
                  >
                    <div>
                      <p className="font-bold text-foreground">
                        {redemption.reward_title}
                      </p>
                      <p className="mt-1 text-xs text-text-muted">
                        {formatDate(redemption.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-status-danger">
                        -{redemption.points_spent} نقطة
                      </span>
                      <span className="admin-badge admin-badge-neutral">
                        {redemption.status}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section
          className="admin-panel mt-8"
          aria-labelledby="customer-tournaments-title"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm text-text-muted">المنافسات المباشرة</p>
              <h2
                id="customer-tournaments-title"
                className="admin-gradient-text mt-1 text-2xl font-bold"
              >
                البطولات ولوحات الترتيب
              </h2>
            </div>
            {!tournamentsLoading && !tournamentDataError && (
              <span className="admin-badge admin-badge-gold">
                {tournaments.filter((item) => item.status !== "cancelled").length}{" "}
                بطولة
              </span>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadTournamentData()}
              disabled={tournamentsLoading || registrationBusyId !== null}
            >
              {tournamentsLoading ? "جارٍ التحديث..." : "تحديث الترتيب"}
            </Button>
          </div>
          <p className="mt-3 text-xs leading-6 text-text-muted">
            تتحدث بيانات البطولات والترتيب من Supabase.
          </p>

          {tournamentFeedback && (
            <p
              role={tournamentFeedback.type === "error" ? "alert" : "status"}
              className={`mt-4 rounded-lg border px-4 py-3 text-sm leading-6 ${
                tournamentFeedback.type === "error"
                  ? "border-status-danger/30 bg-status-danger/10 text-status-danger"
                  : "border-status-available/30 bg-status-available/10 text-status-available"
              }`}
            >
              {tournamentFeedback.message}
            </p>
          )}

          {tournamentsLoading ? (
            <p role="status" className="mt-5 text-sm text-text-muted">
              جارٍ تحميل البطولات...
            </p>
          ) : tournamentDataError ? (
            <p
              role="alert"
              className="mt-5 break-words rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm leading-6 text-status-danger"
            >
              {tournamentDataError}
            </p>
          ) : tournaments.filter((item) => item.status !== "cancelled").length ===
            0 ? (
            <div className="admin-empty-state mt-5 p-6 text-center text-sm text-text-muted">
              لا توجد بطولات متاحة حالياً.
            </div>
          ) : (
            <div className="mt-5 grid gap-5">
              {tournaments
                .filter((item) => item.status !== "cancelled")
                .map((tournament) => {
                  const participants = tournamentParticipants.filter(
                    (participant) =>
                      participant.tournament_id === tournament.id
                  );
                  const matches = tournamentMatches.filter(
                    (match) => match.tournament_id === tournament.id
                  );
                  const standings = getTournamentStandings(
                    tournament,
                    tournamentParticipants,
                    tournamentMatches
                  );
                  const isRegistered = participants.some(
                    (participant) =>
                      participant.customer_id === authUserId
                  );
                  const isFull =
                    participants.length >= tournament.max_participants;
                  const canRegister = tournament.status === "upcoming";

                  return (
                    <article
                      key={tournament.id}
                      className="rounded-xl border border-diamond-gold/20 bg-white/[0.03] p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-heading text-lg font-bold text-foreground">
                              {tournament.title}
                            </h3>
                            <span className="admin-badge admin-badge-gold">
                              {tournamentFormatLabel(tournament.format)}
                            </span>
                            <span
                              className={`admin-badge ${
                                tournament.status === "ongoing"
                                  ? "admin-badge-available"
                                  : tournament.status === "completed"
                                    ? "admin-badge-neutral"
                                    : "admin-badge-reserved"
                              }`}
                            >
                              {tournamentStatusLabel(tournament.status)}
                            </span>
                          </div>
                          <p className="mt-2 text-sm text-text-muted">
                            {tournament.game} ·{" "}
                            {new Date(tournament.scheduled_at).toLocaleString(
                              "ar-SY"
                            )}
                          </p>
                          <p className="mt-1 text-xs leading-6 text-text-muted">
                            المشاركون {participants.length}/
                            {tournament.max_participants} · رسوم الاشتراك{" "}
                            {tournament.entry_fee.toLocaleString("en-US")} ل.س
                          </p>
                          <p className="mt-1 text-xs leading-6 text-diamond-gold">
                            الجوائز: الأول{" "}
                            {tournament.prize_first.toLocaleString("en-US")}، الثاني{" "}
                            {tournament.prize_second.toLocaleString("en-US")}، الثالث{" "}
                            {tournament.prize_third.toLocaleString("en-US")} ل.س
                          </p>
                          {tournament.prize && (
                            <p className="mt-1 text-sm leading-6 text-text-muted">
                              {tournament.prize}
                            </p>
                          )}
                        </div>

                        {canRegister ? (
                          <Button
                            type="button"
                            variant={isRegistered ? "secondary" : "primary"}
                            onClick={() =>
                              void changeTournamentRegistration(
                                tournament,
                                !isRegistered
                              )
                            }
                            disabled={
                              registrationBusyId !== null ||
                              tournamentsLoading ||
                              (!isRegistered && isFull)
                            }
                          >
                            {registrationBusyId === tournament.id
                              ? "جارٍ التحديث..."
                              : isRegistered
                                ? "انسحاب"
                                : isFull
                                  ? "اكتمل العدد"
                                  : "انضمام"}
                          </Button>
                        ) : (
                          <span className="admin-badge admin-badge-neutral">
                            التسجيل مغلق
                          </span>
                        )}
                      </div>

                      <div className="mt-6 border-t border-diamond-gold/15 pt-5">
                        <h4 className="font-heading font-bold text-foreground">
                          لوحة الترتيب
                        </h4>
                        {standings.length === 0 ? (
                          <p className="mt-3 text-sm text-text-muted">
                            لم يُسجّل مشاركون في هذه البطولة بعد.
                          </p>
                        ) : (
                          <div className="mt-3 overflow-x-auto rounded-xl border border-diamond-gold/20">
                            <table className="w-full min-w-[720px] text-sm">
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
                                {standings.map((standing) => (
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

                      <div className="mt-6 border-t border-diamond-gold/15 pt-5">
                        <h4 className="font-heading font-bold text-foreground">
                          جدول المباريات
                        </h4>
                        {matches.length === 0 ? (
                          <p className="mt-3 text-sm text-text-muted">
                            لم تُجدول مباريات لهذه البطولة بعد.
                          </p>
                        ) : (
                          <ul className="mt-3 space-y-2">
                            {matches.map((match) => (
                              <li
                                key={match.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-diamond-gold/10 px-3 py-3 text-sm"
                              >
                                <span className="text-foreground">
                                  {getTournamentParticipantName(
                                    match.participant_a_id,
                                    tournamentParticipants
                                  )}
                                </span>
                                <span className="admin-badge admin-badge-gold">
                                  {match.status ===
                                  tournamentMatchStatuses.completed
                                    ? `${match.score_a} - ${match.score_b}`
                                    : "مجدولة"}
                                </span>
                                <span className="text-foreground">
                                  {getTournamentParticipantName(
                                    match.participant_b_id,
                                    tournamentParticipants
                                  )}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </article>
                  );
                })}
            </div>
          )}
        </section>

        <section
          className="admin-panel mt-8"
          aria-labelledby="customer-menu-title"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="customer-menu-title"
                className="admin-gradient-text text-2xl font-bold"
              >
                المأكولات والمشروبات
              </h2>
              <p className="mt-2 text-sm leading-6 text-text-muted">
                الأصناف المتاحة وأسعارها في الصالة — للعرض فقط.
              </p>
            </div>
            {!menuLoading && !menuError && (
              <span className="admin-badge admin-badge-available">
                {menuProducts.length} صنف متاح
              </span>
            )}
          </div>

          {menuLoading ? (
            <p role="status" className="mt-5 text-sm text-text-muted">
              جارٍ تحميل القائمة...
            </p>
          ) : menuError ? (
            <p
              role="alert"
              className="mt-5 break-words rounded-xl border border-status-danger/40 bg-status-danger/10 p-4 text-sm leading-7 text-status-danger"
            >
              {menuError}
            </p>
          ) : menuProducts.length === 0 ? (
            <div className="admin-empty-state mt-5 p-6 text-center text-sm text-text-muted">
              لا توجد مأكولات أو مشروبات متاحة حالياً.
            </div>
          ) : (
            <form onSubmit={submitCustomerOrder} className="mt-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {menuProducts.map((product) => (
                  <article
                    key={product.id}
                    className="admin-stat-card rounded-xl border border-diamond-gold/20 p-4"
                  >
                    <span className="admin-badge admin-badge-gold">
                      {productCategoryLabel(product.category)}
                    </span>
                    <h3 className="mt-3 font-bold text-foreground">
                      {product.name}
                    </h3>
                    <p className="mt-3 text-sm text-text-muted">السعر</p>
                    <p className="admin-gradient-text mt-1 text-xl font-extrabold tabular-nums">
                      {Number(product.selling_price).toLocaleString("en-US")} ل.س
                    </p>
                    <label className="mt-4 grid gap-2 text-sm font-semibold text-text-muted">
                      الكمية
                      <Input
                        type="number"
                        min="0"
                        max={product.stock_quantity}
                        step="1"
                        inputMode="numeric"
                        value={orderQuantities[product.id] ?? ""}
                        onChange={(event) =>
                          setOrderQuantities((current) => ({
                            ...current,
                            [product.id]: event.target.value,
                          }))
                        }
                        disabled={orderSubmitting}
                        placeholder="0"
                      />
                    </label>
                  </article>
                ))}
              </div>

              <div className="mt-5 grid gap-4 rounded-xl border border-diamond-gold/20 bg-white/[0.03] p-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-semibold text-text-muted">
                  ربط اختياري بحجز قائم
                  <Select
                    value={orderReservationId}
                    onChange={(event) =>
                      setOrderReservationId(event.target.value)
                    }
                    disabled={orderSubmitting}
                  >
                    <option value="">بدون ربط بحجز</option>
                    {orderableBookings.map((booking) => (
                      <option key={booking.id} value={booking.id}>
                        {booking.station_name} — {formatDate(booking.start_at)}
                      </option>
                    ))}
                  </Select>
                </label>

                <label className="grid gap-2 text-sm font-semibold text-text-muted">
                  ملاحظة اختيارية
                  <textarea
                    className="admin-input min-h-12 w-full rounded-[10px] border px-4 py-3 text-foreground outline-none placeholder:text-text-muted/70 disabled:opacity-50"
                    value={orderNotes}
                    onChange={(event) => setOrderNotes(event.target.value)}
                    disabled={orderSubmitting}
                    maxLength={500}
                    placeholder="أضف ملاحظة للطلب"
                  />
                </label>

                <div className="flex items-center justify-between gap-3 sm:col-span-2">
                  <div className="text-sm text-text-muted">
                    <p>
                      الأصناف المختارة:{" "}
                      <strong className="text-foreground">
                        {selectedOrderItems.reduce(
                          (count, item) => count + item.quantity,
                          0
                        )}
                      </strong>
                    </p>
                    <p className="mt-1">
                      الإجمالي:{" "}
                      <strong className="text-lg text-diamond-gold">
                        {orderTotal.toLocaleString("en-US")} ل.س
                      </strong>
                    </p>
                  </div>
                  <Button
                    type="submit"
                    disabled={orderSubmitting || selectedOrderItems.length === 0}
                    className="min-h-12 px-5"
                  >
                    {orderSubmitting ? "جارٍ إرسال الطلب..." : "إرسال الطلب"}
                  </Button>
                </div>
              </div>

              {orderFeedback && (
                <p
                  role={
                    orderFeedback.type === "error" ? "alert" : "status"
                  }
                  className={`mt-4 rounded-xl border p-4 text-sm leading-7 ${
                    orderFeedback.type === "error"
                      ? "border-status-danger/40 bg-status-danger/10 text-status-danger"
                      : "border-status-available/40 bg-status-available/10 text-status-available"
                  }`}
                >
                  {orderFeedback.message}
                </p>
              )}
              <p className="mt-3 text-xs leading-6 text-text-muted">
                إرسال الطلب لا يخصم المخزون أو نقاط الولاء تلقائيًا.
              </p>
            </form>
          )}
        </section>

        <section className="admin-panel mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="admin-gradient-text text-2xl font-bold">
              طلباتي
            </h2>
            <span className="admin-badge admin-badge-gold">
              {customerOrders.length} طلب
            </span>
          </div>

          {customerOrdersLoading ? (
            <p role="status" className="mt-5 text-sm text-text-muted">
              جارٍ تحميل طلباتك...
            </p>
          ) : customerOrdersError ? (
            <p
              role="alert"
              className="mt-5 break-words rounded-xl border border-status-danger/40 bg-status-danger/10 p-4 text-sm leading-7 text-status-danger"
            >
              {customerOrdersError}
            </p>
          ) : customerOrders.length === 0 ? (
            <div className="admin-empty-state mt-5 p-6 text-center text-sm text-text-muted">
              لا توجد طلبات مسجلة حتى الآن.
            </div>
          ) : (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {customerOrders.map((order) => {
                const linkedBooking = bookings.find(
                  (booking) => booking.id === order.reservation_id
                );

                return (
                  <article
                    key={order.id}
                    className="rounded-xl border border-diamond-gold/20 bg-white/[0.03] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-bold text-foreground">
                          طلب #{order.id.slice(0, 8)}
                        </h3>
                        <p className="mt-1 text-xs text-text-muted">
                          {formatDate(order.created_at)}
                        </p>
                      </div>
                      <span
                        className={`admin-badge ${customerOrderStatusClass(order.status)}`}
                      >
                        {customerOrderStatusLabel(order.status)}
                      </span>
                    </div>

                    <ul className="mt-4 space-y-2 text-sm text-text-muted">
                      {order.items.map((item) => (
                        <li
                          key={`${order.id}-${item.product_id}`}
                          className="flex justify-between gap-3"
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

                    {linkedBooking && (
                      <p className="mt-3 text-xs text-text-muted">
                        الحجز المرتبط: {linkedBooking.station_name} —{" "}
                        {formatDate(linkedBooking.start_at)}
                      </p>
                    )}
                    {order.notes && (
                      <p className="mt-3 rounded-lg bg-white/[0.04] p-3 text-sm leading-6 text-text-muted">
                        ملاحظة: {order.notes}
                      </p>
                    )}
                    <p className="mt-4 border-t border-diamond-gold/15 pt-3 text-end font-bold text-diamond-gold">
                      الإجمالي:{" "}
                      {Number(order.total_amount).toLocaleString("en-US")} ل.س
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="admin-panel mt-8">
          <h2 className="admin-gradient-text text-2xl font-bold">
            احجز جهازك
          </h2>
          <p className="mt-2 text-sm text-text-muted">
            اختر جهازاً متاحاً وحدد موعد الحجز.
          </p>

          <div className="mt-6">
            <h3 className="mb-3 text-lg font-bold text-foreground">
              الأجهزة المتاحة
            </h3>
            {stations.length === 0 ? (
              <div className="admin-empty-state p-5 text-center text-sm text-text-muted">
                لا توجد أجهزة متاحة حالياً.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {stations.map((station) => (
                  <article
                    key={station.id}
                    className="admin-device-card admin-device-card-available grid gap-2 rounded-[14px] border p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold text-foreground">
                        {station.name}
                      </h4>
                      <span className="admin-badge admin-badge-available">
                        متاح
                      </span>
                    </div>
                    <p className="text-sm text-text-muted">
                      نوع الجهاز: {station.type}
                    </p>
                    <p className="text-sm font-semibold text-diamond-gold">
                      {station.hourly_rate} ل.س / ساعة
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleBooking}
            className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2"
          >
            <div className="md:col-span-2">
              <label htmlFor="customer-booking-station" className="mb-2 block text-sm font-semibold text-text-muted">
                اختر الجهاز
              </label>
              <Select
                id="customer-booking-station"
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                required
                className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
              >
                <option value="">اختر جهازاً متاحاً</option>
                {stations.map((station) => (
                  <option key={station.id} value={station.id}>
                    {station.name} - {station.type} - {station.hourly_rate} ل.س / ساعة
                  </option>
                ))}
              </Select>

              {stations.length === 0 && (
                <p className="mt-2 text-sm text-status-reserved">
                  لا توجد أجهزة متاحة حالياً.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="customer-booking-start" className="mb-2 block text-sm font-semibold text-text-muted">
                وقت بداية الحجز
              </label>
              <Input
                id="customer-booking-start"
                type="datetime-local"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                required
                className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
              />
            </div>

            <div>
              <label htmlFor="customer-booking-end" className="mb-2 block text-sm font-semibold text-text-muted">
                وقت نهاية الحجز
              </label>
              <Input
                id="customer-booking-end"
                type="datetime-local"
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                required
                className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
              />
            </div>

            {bookingMessage && (
              <div role="status" className="md:col-span-2 break-words rounded-xl border border-diamond-gold/30 bg-diamond-gold/5 p-4 text-sm leading-7 text-foreground">
                {bookingMessage}
              </div>
            )}

            <div className="md:col-span-2">
              <Button
                type="submit"
                disabled={bookingLoading || stations.length === 0}
                className="min-h-14 w-full rounded-xl px-5 py-3 text-base disabled:opacity-50"
              >
                {bookingLoading
                  ? "جارٍ إرسال طلب الحجز..."
                  : "تأكيد طلب الحجز"}
              </Button>
            </div>
          </form>
        </section>

        <section className="mt-8">
          <h2 className="admin-gradient-text text-2xl font-bold">
            حجوزاتي
          </h2>

          {bookings.length === 0 ? (
            <div className="admin-empty-state mt-5 p-8 text-center text-text-muted">
              لا توجد حجوزات في حسابك حتى الآن.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {bookings.map((booking) => (
                <article
                  key={booking.id}
                  className="admin-panel border border-diamond-gold/20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-bold text-foreground">
                      {booking.station_name}
                    </h3>
                    <span
                      className={`admin-badge ${statusClass(booking.status)}`}
                    >
                      {statusLabel(booking.status)}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <p className="rounded-lg bg-white/[0.03] p-3 text-sm text-text-muted">
                      نوع الجهاز:{" "}
                      <strong className="text-foreground">
                        {booking.station_type}
                      </strong>
                    </p>
                    <p className="rounded-lg bg-white/[0.03] p-3 text-sm text-text-muted">
                      البداية:{" "}
                      <strong className="text-foreground">
                        {formatDate(booking.start_at)}
                      </strong>
                    </p>
                    <p className="rounded-lg bg-white/[0.03] p-3 text-sm text-text-muted sm:col-span-2">
                      النهاية:{" "}
                      <strong className="text-foreground">
                        {formatDate(booking.end_at)}
                      </strong>
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="mt-10 border-t border-diamond-gold/20 py-6 text-center text-xs text-text-muted">
          DIAMOND GAMING HUB © 2026
        </footer>
      </div>
    </main>
  );
}


"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: "بانتظار التأكيد",
    confirmed: "مؤكد",
    cancelled: "ملغي",
    completed: "مكتمل",
  };

  return labels[status] || status;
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
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<
    LoyaltyTransaction[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [bookingMessage, setBookingMessage] = useState("");
  const [stationId, setStationId] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");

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
  }, [router]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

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

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/customer/login");
  }

  if (loading) {
    return (
      <main
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-[#090A12] text-[#F5C451]"
      >
        جارٍ تحميل حسابك...
      </main>
    );
  }

  if (!profile) {
    return (
      <main
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-[#090A12] px-5 text-white"
      >
        <p>{pageError || "جارٍ تحويلك إلى صفحة الدخول..."}</p>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-[#090A12] px-4 py-8 text-white md:px-10"
    >
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#393044] pb-6">
          <div>
            <h1 className="text-2xl font-black text-[#F5C451]">
              DIAMOND GAMING HUB
            </h1>
            <p className="mt-2 text-sm text-gray-400">
              لوحة حساب الزبون
            </p>
          </div>

          <button
            onClick={handleLogout}
            className="rounded-xl border border-red-800 px-5 py-3 text-sm font-bold text-red-300 hover:bg-red-950/40"
          >
            تسجيل الخروج
          </button>
        </header>

        {pageError && (
          <div className="mt-5 rounded-xl border border-red-800 bg-red-950/40 p-4 text-sm leading-7 text-red-300">
            {pageError}
          </div>
        )}

        <section className="mt-8 rounded-2xl border border-[#51432B] bg-gradient-to-l from-[#282018] to-[#171625] p-6">
          <p className="text-sm text-gray-400">مرحباً بك</p>
          <h2 className="mt-2 text-3xl font-black text-[#F5C451]">
            {profile.full_name}
          </h2>
          <p className="mt-3 text-sm text-gray-400">
            حسابك الشخصي في DIAMOND GAMING HUB
          </p>
        </section>

        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#393044] bg-[#151625] p-6">
            <p className="text-sm text-gray-400">نقاط الولاء</p>
            <p className="mt-3 text-4xl font-black text-[#F5C451]">
              {profile.points ?? 0}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              مجموع نقاط حسابك
            </p>
          </div>

          <div className="rounded-2xl border border-[#393044] bg-[#151625] p-6">
            <p className="text-sm text-gray-400">إجمالي حجوزاتك</p>
            <p className="mt-3 text-4xl font-black text-purple-300">
              {bookings.length}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              الحجوزات المسجلة في حسابك
            </p>
          </div>
        </section>

        <section className="mt-10 rounded-2xl border border-[#393044] bg-[#151625] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-black text-[#F5C451]">
                سجل نقاط الولاء
              </h2>
              <p className="mt-2 text-sm text-gray-400">
                تفاصيل النقاط المكتسبة من جلسات اللعب ومشتريات المنتجات.
              </p>
            </div>
            <span className="rounded-xl bg-[#282018] px-4 py-2 text-sm font-bold text-[#F5C451]">
              {loyaltyTransactions.length} عملية
            </span>
          </div>

          {loyaltyTransactions.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#393044] bg-[#090A12] p-6 text-center text-sm text-gray-400">
              لا توجد عمليات نقاط مسجلة في حسابك حتى الآن.
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              {loyaltyTransactions.map((transaction) => (
                <article
                  key={transaction.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#393044] bg-[#090A12] p-4"
                >
                  <div className="min-w-0">
                    <h3 className="font-bold text-white">
                      {transactionLabel(transaction)}
                    </h3>
                    <p className="mt-2 text-xs text-gray-500">
                      {formatDate(transaction.created_at)}
                    </p>
                  </div>

                  <div className="shrink-0 text-left">
                    <p
                      className={`text-xl font-black ${
                        transaction.points > 0
                          ? "text-[#F5C451]"
                          : "text-red-300"
                      }`}
                    >
                      {transaction.points > 0 ? "+" : ""}
                      {transaction.points}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      نقطة
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-10 rounded-2xl border border-[#393044] bg-[#151625] p-6">
          <h2 className="text-2xl font-black text-[#F5C451]">
            احجز جهازك
          </h2>
          <p className="mt-2 text-sm text-gray-400">
            اختر جهازاً متاحاً وحدد موعد الحجز.
          </p>

          <form
            onSubmit={handleBooking}
            className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2"
          >
            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-bold">
                اختر الجهاز
              </label>
              <select
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                required
                className="w-full rounded-xl border border-[#45405A] bg-[#090A12] px-4 py-3 text-white outline-none focus:border-[#F5C451]"
              >
                <option value="">اختر جهازاً متاحاً</option>
                {stations.map((station) => (
                  <option key={station.id} value={station.id}>
                    {station.name} - {station.type} - {station.hourly_rate} ل.س / ساعة
                  </option>
                ))}
              </select>

              {stations.length === 0 && (
                <p className="mt-2 text-sm text-yellow-300">
                  لا توجد أجهزة متاحة حالياً.
                </p>
              )}
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">
                وقت بداية الحجز
              </label>
              <input
                type="datetime-local"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                required
                className="w-full rounded-xl border border-[#45405A] bg-[#090A12] px-4 py-3 text-white outline-none focus:border-[#F5C451]"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">
                وقت نهاية الحجز
              </label>
              <input
                type="datetime-local"
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                required
                className="w-full rounded-xl border border-[#45405A] bg-[#090A12] px-4 py-3 text-white outline-none focus:border-[#F5C451]"
              />
            </div>

            {bookingMessage && (
              <div className="md:col-span-2 rounded-xl border border-[#65539A] bg-purple-950/30 p-4 text-sm leading-7 text-purple-200">
                {bookingMessage}
              </div>
            )}

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={bookingLoading || stations.length === 0}
                className="w-full rounded-xl bg-gradient-to-l from-[#F5B82E] to-[#FFE08A] py-4 font-black text-[#241A2C] transition hover:opacity-90 disabled:opacity-50"
              >
                {bookingLoading
                  ? "جارٍ إرسال طلب الحجز..."
                  : "تأكيد طلب الحجز"}
              </button>
            </div>
          </form>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-black text-[#F5C451]">
            حجوزاتي
          </h2>

          {bookings.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-[#393044] bg-[#151625] p-8 text-center text-gray-400">
              لا توجد حجوزات في حسابك حتى الآن.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {bookings.map((booking) => (
                <article
                  key={booking.id}
                  className="rounded-2xl border border-[#393044] bg-[#151625] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-black text-white">
                      {booking.station_name}
                    </h3>
                    <span className="rounded-full bg-purple-950/60 px-3 py-1 text-xs text-purple-200">
                      {statusLabel(booking.status)}
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-gray-400">
                    نوع الجهاز: {booking.station_type}
                  </p>
                  <p className="mt-2 text-sm text-gray-300">
                    البداية: {formatDate(booking.start_at)}
                  </p>
                  <p className="mt-2 text-sm text-gray-300">
                    النهاية: {formatDate(booking.end_at)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="mt-12 border-t border-[#393044] py-6 text-center text-xs text-gray-500">
          DIAMOND GAMING HUB © 2026
        </footer>
      </div>
    </main>
  );
}

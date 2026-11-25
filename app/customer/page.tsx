
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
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
            <p className="text-sm text-text-muted">نقاط الولاء</p>
            <p className="admin-gradient-text mt-3 text-4xl font-extrabold">
              {profile.points ?? 0}
            </p>
            <p className="mt-2 text-xs text-text-muted">
              مجموع نقاط حسابك
            </p>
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
            <div>
              <h2 className="admin-gradient-text text-2xl font-bold">
                سجل نقاط الولاء
              </h2>
              <p className="mt-2 text-sm text-text-muted">
                تفاصيل النقاط المكتسبة من جلسات اللعب ومشتريات المنتجات.
              </p>
            </div>
            <span className="admin-badge admin-badge-gold">
              {loyaltyTransactions.length} عملية
            </span>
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
                <article key={booking.id} className="admin-panel">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-bold text-foreground">
                      {booking.station_name}
                    </h3>
                    <span
                      className={`admin-badge ${
                        booking.status === "cancelled"
                          ? "admin-badge-danger"
                          : booking.status === "pending"
                            ? "admin-badge-reserved"
                            : "admin-badge-available"
                      }`}
                    >
                      {statusLabel(booking.status)}
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-text-muted">
                    نوع الجهاز: {booking.station_type}
                  </p>
                  <p className="mt-2 text-sm text-text-muted">
                    البداية: {formatDate(booking.start_at)}
                  </p>
                  <p className="mt-2 text-sm text-text-muted">
                    النهاية: {formatDate(booking.end_at)}
                  </p>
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

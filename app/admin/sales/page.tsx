
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table } from "@/components/ui/table";

type Sale = {
  id: string;
  session_id: string | null;
  total_amount: number;
  payment_method: string;
  currency: string;
  created_at: string;
};

type Session = {
  id: string;
  station_id: string;
  started_at: string;
  ended_at: string | null;
};

type Station = {
  id: string;
  name: string;
};

type SaleItem = {
  id: string;
  sale_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
};

const BUSINESS_TIME_ZONE = "Asia/Damascus";

function getSyriaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values: Record<string, string> = {};

  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }

  return {
    year: values.year,
    month: values.month,
    day: values.day,
  };
}

function getSyriaDayKey(date: string | Date) {
  const parts = getSyriaDateParts(new Date(date));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getSyriaMonthKey(date: string | Date) {
  const parts = getSyriaDateParts(new Date(date));
  return `${parts.year}-${parts.month}`;
}

export default function SalesPage() {
  const router = useRouter();

  const [sales, setSales] = useState<Sale[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [todayKey, setTodayKey] = useState("");
  const [monthKey, setMonthKey] = useState("");

  async function loadSales() {
    setError("");

    const { data: authData } = await supabase.auth.getUser();

    if (!authData.user) {
      router.replace("/login");
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", authData.user.id)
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

    const { data: salesData, error: salesError } = await supabase
      .from("sales")
      .select("id,session_id,total_amount,payment_method,currency,created_at")
      .order("created_at", { ascending: false });

    if (salesError) {
      setError("تعذر تحميل الفواتير: " + salesError.message);
      return;
    }

    // تحميل الجلسات المرتبطة بالفواتير الظاهرة فقط
    const sessionIds = (salesData || [])
      .map((sale) => sale.session_id)
      .filter((id): id is string => Boolean(id));

    let sessionsData: Session[] = [];

    if (sessionIds.length > 0) {
      const { data, error: sessionsError } = await supabase
        .from("sessions")
        .select("id,station_id,started_at,ended_at")
        .in("id", sessionIds);

      if (sessionsError) {
        setError("تعذر تحميل الجلسات: " + sessionsError.message);
        return;
      }

      sessionsData = (data || []) as Session[];
    }

    // تحميل الأجهزة المرتبطة بهذه الجلسات فقط
    const stationIds = [
      ...new Set(
        sessionsData
          .map((session) => session.station_id)
          .filter(Boolean)
      ),
    ];

    let stationsData: Station[] = [];

    if (stationIds.length > 0) {
      const { data, error: stationsError } = await supabase
        .from("stations")
        .select("id,name")
        .in("id", stationIds);

      if (stationsError) {
        setError("تعذر تحميل الأجهزة: " + stationsError.message);
        return;
      }

      stationsData = (data || []) as Station[];
    }

    const { data: itemsData, error: itemsError } = await supabase
      .from("sale_items")
      .select("id,sale_id,product_id,product_name,quantity,unit_price,subtotal");

    if (itemsError) {
      setError("تعذر تحميل تفاصيل المنتجات: " + itemsError.message);
      return;
    }

    setSales((salesData || []) as Sale[]);
    setSessions(sessionsData);
    setStations(stationsData);
    setSaleItems((itemsData || []) as SaleItem[]);
  }

  useEffect(() => {
    async function initialize() {
      await loadSales();
      setLoading(false);
    }

    initialize();
  }, []);

  useEffect(() => {
    const now = new Date();
    setTodayKey(getSyriaDayKey(now));
    setMonthKey(getSyriaMonthKey(now));
  }, []);

  async function refreshSales() {
    setRefreshing(true);
    await loadSales();
    setRefreshing(false);
  }

  const todaySales = sales.filter(
    (sale) => getSyriaDayKey(sale.created_at) === todayKey
  );

  const monthSales = sales.filter(
    (sale) => getSyriaMonthKey(sale.created_at) === monthKey
  );

  function sumSales(list: Sale[]) {
    return list.reduce(
      (sum, sale) => sum + Number(sale.total_amount || 0),
      0
    );
  }

  const todayRevenue = sumSales(todaySales);
  const monthRevenue = sumSales(monthSales);
  const totalRevenue = sumSales(sales);

  const sessionSales = sales.filter((sale) => sale.session_id !== null);
  const productSales = sales.filter((sale) => sale.session_id === null);

  const todaySessionRevenue = sumSales(
    todaySales.filter((sale) => sale.session_id !== null)
  );

  const todayProductRevenue = sumSales(
    todaySales.filter((sale) => sale.session_id === null)
  );

  const monthSessionRevenue = sumSales(
    monthSales.filter((sale) => sale.session_id !== null)
  );

  const monthProductRevenue = sumSales(
    monthSales.filter((sale) => sale.session_id === null)
  );

  const paymentMethods = [
    { key: "cash", label: "نقدي" },
    { key: "card", label: "بطاقة" },
    { key: "sham_cash", label: "شام كاش" },
    { key: "other", label: "أخرى" },
  ];

  function paymentTotal(list: Sale[], method: string) {
    return sumSales(
      list.filter((sale) => sale.payment_method === method)
    );
  }

  function getSession(sale: Sale) {
    return sessions.find((session) => session.id === sale.session_id);
  }

  function getStationName(sale: Sale) {
    const session = getSession(sale);
    if (!session) return "غير محدد";

    const station = stations.find(
      (item) => item.id === session.station_id
    );

    return station?.name || "غير محدد";
  }

  function getDuration(sale: Sale) {
    const session = getSession(sale);
    if (!session?.ended_at) return "غير متوفر";

    const milliseconds =
      new Date(session.ended_at).getTime() -
      new Date(session.started_at).getTime();

    const minutes = Math.max(0, Math.ceil(milliseconds / 60000));
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return `${hours} ساعة و ${remainingMinutes} دقيقة`;
  }

  function getItemsForSale(saleId: string) {
    return saleItems.filter((item) => item.sale_id === saleId);
  }

  function paymentLabel(method: string) {
    const found = paymentMethods.find((item) => item.key === method);
    return found?.label || method || "غير محدد";
  }

  function formatMoney(amount: number) {
    return `${Number(amount).toLocaleString("en-US")} ل.س`;
  }

  function formatDate(date: string) {
    return new Intl.DateTimeFormat("ar-SY", {
      timeZone: BUSINESS_TIME_ZONE,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(date));
  }

  function getSaleType(sale: Sale) {
    return sale.session_id ? "جلسة لعب" : "بيع منتجات";
  }

  function renderPaymentBreakdown(list: Sale[]) {
    return (
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {paymentMethods.map((method) => (
          <Card key={method.key} className="admin-stat-card">
            <p className="text-sm text-text-muted">{method.label}</p>
            <h3 className="admin-gradient-text mt-2 text-xl font-bold">
              {formatMoney(paymentTotal(list, method.key))}
            </h3>
            <small className="mt-2 block text-text-muted">
              عدد الفواتير:{" "}
              {list.filter((sale) => sale.payment_method === method.key).length}
            </small>
          </Card>
        ))}
      </div>
    );
  }

  function renderSaleDetails(sale: Sale) {
    if (sale.session_id) {
      return (
        <>
          <p>الجهاز: {getStationName(sale)}</p>
          <p>مدة اللعب: {getDuration(sale)}</p>
        </>
      );
    }

    const items = getItemsForSale(sale.id);

    return (
      <div>
        <p><strong>المنتجات المباعة:</strong></p>

        {items.length === 0 ? (
          <p>لا توجد تفاصيل أصناف مسجلة لهذه الفاتورة.</p>
        ) : (
          <div className="grid gap-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-diamond-gold/15 bg-white/5 p-3"
              >
                <strong className="text-foreground">{item.product_name}</strong>
                <p className="mt-1 text-sm text-text-muted">الكمية: {item.quantity}</p>
                <p className="text-sm text-text-muted">
                  سعر القطعة: {formatMoney(item.unit_price)}
                </p>
                <p className="text-sm text-diamond-gold">
                  الإجمالي: {formatMoney(item.subtotal)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderSaleCard(sale: Sale, index: number, prefix: string) {
    return (
      <tr key={sale.id}>
        <td>
          <strong>{prefix} #{index + 1}</strong>
          <p className="mt-1 text-xs text-text-muted">
            #{sale.id.slice(0, 8)}
          </p>
        </td>
        <td>
          <Badge variant={sale.session_id ? "gold" : "neutral"}>
            {getSaleType(sale)}
          </Badge>
          <div className="mt-2 grid gap-1 text-sm text-text-muted">
            {renderSaleDetails(sale)}
          </div>
        </td>
        <td className="font-bold text-diamond-gold">
          {formatMoney(sale.total_amount)}
        </td>
        <td>{paymentLabel(sale.payment_method)}</td>
        <td>{formatDate(sale.created_at)}</td>
      </tr>
    );
  }

  if (loading) {
    return (
      <main
        dir="rtl"
        className="admin-shell admin-safe-bottom min-h-screen px-4 py-10 text-foreground sm:px-7"
      >
        <div className="admin-panel mx-auto max-w-6xl text-center text-text-muted">
          جاري تحميل التقارير المالية...
        </div>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom min-h-screen px-4 pb-10 pt-6 text-foreground sm:px-7 lg:px-10 lg:py-10"
    >
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-diamond-gold/20 pb-6">
          <div>
            <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
              DIAMOND GAMING HUB
            </p>
            <h1 className="admin-gradient-text text-3xl font-bold sm:text-4xl">
              التقارير المالية وسجل المبيعات
            </h1>
            <p className="mt-3 leading-7 text-text-muted">
              متابعة إيرادات الصالة اليومية والشهرية وطرق الدفع
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            onClick={refreshSales}
            disabled={refreshing}
          >
            {refreshing ? "جاري التحديث..." : "تحديث التقارير"}
          </Button>
        </header>

        <nav className="mb-7 flex flex-wrap gap-3">
          <Button type="button" variant="secondary" onClick={() => router.push("/admin")}>
            الرئيسية
          </Button>
          <Button type="button" variant="secondary" onClick={() => router.push("/admin/sessions")}>
            الجلسات
          </Button>
          <Button type="button" variant="secondary" onClick={() => router.push("/admin/pos")}>
            الكاشير والبيع
          </Button>
          <Button type="button" variant="secondary" onClick={() => router.push("/admin/products")}>
            المخزون
          </Button>
        </nav>

        {error && (
          <p className="mb-5 rounded-xl border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-status-danger">
            {error}
          </p>
        )}

        <section className="mb-8">
          <h2 className="admin-gradient-text text-2xl font-bold">
            ملخص الإيرادات الموحد
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Card className="admin-stat-card">
              <p className="text-sm text-text-muted">إيرادات اليوم</p>
              <h3 className="admin-gradient-text mt-2 text-2xl font-extrabold">
                {formatMoney(todayRevenue)}
              </h3>
              <p className="mt-2 text-sm text-text-muted">
                عدد الفواتير: {todaySales.length}
              </p>
            </Card>

            <Card className="admin-stat-card">
              <p className="text-sm text-text-muted">إيرادات الشهر الحالي</p>
              <h3 className="admin-gradient-text mt-2 text-2xl font-extrabold">
                {formatMoney(monthRevenue)}
              </h3>
              <p className="mt-2 text-sm text-text-muted">
                عدد الفواتير: {monthSales.length}
              </p>
            </Card>

            <Card className="admin-stat-card">
              <p className="text-sm text-text-muted">إجمالي الإيرادات</p>
              <h3 className="admin-gradient-text mt-2 text-2xl font-extrabold">
                {formatMoney(totalRevenue)}
              </h3>
              <p className="mt-2 text-sm text-text-muted">
                إجمالي الفواتير: {sales.length}
              </p>
            </Card>
          </div>
        </section>

        <section className="mb-8 border-t border-diamond-gold/15 pt-6">
          <h2 className="admin-gradient-text text-xl font-bold">
            تفصيل الإيرادات حسب طريقة الدفع - اليوم
          </h2>
          {renderPaymentBreakdown(todaySales)}

          <h2 className="mt-7 text-xl font-bold text-foreground">
            تفصيل الإيرادات حسب طريقة الدفع - الشهر
          </h2>
          {renderPaymentBreakdown(monthSales)}

          <h2 className="mt-7 text-xl font-bold text-foreground">
            تفصيل الإيرادات حسب طريقة الدفع - الإجمالي
          </h2>
          {renderPaymentBreakdown(sales)}
        </section>

        <section className="mb-8 border-t border-diamond-gold/15 pt-6">
          <h2 className="admin-gradient-text text-xl font-bold">
            تفصيل الإيرادات حسب المصدر
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Card className="admin-stat-card">
              <p className="text-sm text-text-muted">إيرادات جلسات اللعب</p>
              <h3 className="admin-gradient-text mt-2 text-2xl font-extrabold">
                {formatMoney(sumSales(sessionSales))}
              </h3>
              <p className="mt-2 text-sm text-text-muted">
                عدد الفواتير: {sessionSales.length}
              </p>
            </Card>

            <Card className="admin-stat-card">
              <p className="text-sm text-text-muted">إيرادات بيع المنتجات</p>
              <h3 className="admin-gradient-text mt-2 text-2xl font-extrabold">
                {formatMoney(sumSales(productSales))}
              </h3>
              <p className="mt-2 text-sm text-text-muted">
                عدد الفواتير: {productSales.length}
              </p>
            </Card>
          </div>
        </section>

        <section className="mb-8 grid gap-4 border-t border-diamond-gold/15 pt-6 md:grid-cols-2">
          <Card>
            <h2 className="admin-gradient-text mb-4 text-xl font-bold">
              تفصيل إيرادات اليوم
            </h2>
            <p className="text-text-muted">
              جلسات اللعب: {formatMoney(todaySessionRevenue)}
            </p>
            <p className="mt-1 text-text-muted">
              بيع المنتجات: {formatMoney(todayProductRevenue)}
            </p>
            <p className="mt-3 border-t border-diamond-gold/15 pt-3 font-bold text-diamond-gold">
              الإجمالي: {formatMoney(todayRevenue)}
            </p>
          </Card>

          <Card>
            <h2 className="admin-gradient-text mb-4 text-xl font-bold">
              تفصيل إيرادات الشهر
            </h2>
            <p className="text-text-muted">
              جلسات اللعب: {formatMoney(monthSessionRevenue)}
            </p>
            <p className="mt-1 text-text-muted">
              بيع المنتجات: {formatMoney(monthProductRevenue)}
            </p>
            <p className="mt-3 border-t border-diamond-gold/15 pt-3 font-bold text-diamond-gold">
              الإجمالي: {formatMoney(monthRevenue)}
            </p>
          </Card>
        </section>

        <section className="mb-8 border-t border-diamond-gold/15 pt-6">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="admin-gradient-text text-xl font-bold">
              فواتير اليوم ({todaySales.length})
            </h2>
            <Badge variant="gold">اليوم</Badge>
          </div>

          {todaySales.length === 0 ? (
            <Card className="text-center text-text-muted">
              لا توجد فواتير اليوم.
            </Card>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>الفاتورة</th>
                  <th>النوع والتفاصيل</th>
                  <th>المبلغ</th>
                  <th>طريقة الدفع</th>
                  <th>التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {todaySales.map((sale, index) =>
                  renderSaleCard(sale, index, "فاتورة اليوم")
                )}
              </tbody>
            </Table>
          )}
        </section>

        <section className="mb-8 border-t border-diamond-gold/15 pt-6">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="admin-gradient-text text-xl font-bold">
              جميع الفواتير ({sales.length})
            </h2>
            <Badge variant="neutral">كل الفترات</Badge>
          </div>

          {sales.length === 0 ? (
            <Card className="text-center text-text-muted">
              لا توجد فواتير مسجلة حتى الآن.
            </Card>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>الفاتورة</th>
                  <th>النوع والتفاصيل</th>
                  <th>المبلغ</th>
                  <th>طريقة الدفع</th>
                  <th>التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((sale, index) =>
                  renderSaleCard(sale, index, "فاتورة")
                )}
              </tbody>
            </Table>
          )}
        </section>
      </div>
    </main>
  );
}

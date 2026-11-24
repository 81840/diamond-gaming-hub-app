
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))",
          gap: 12,
          marginTop: 12,
        }}
      >
        {paymentMethods.map((method) => (
          <article
            key={method.key}
            style={{
              border: "1px solid #888",
              borderRadius: 10,
              padding: 14,
            }}
          >
            <strong>{method.label}</strong>
            <h3>{formatMoney(paymentTotal(list, method.key))}</h3>
            <small>
              عدد الفواتير: {
                list.filter((sale) => sale.payment_method === method.key).length
              }
            </small>
          </article>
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
          <div style={{ display: "grid", gap: 8 }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: 10,
                  border: "1px solid #ccc",
                  borderRadius: 8,
                }}
              >
                <strong>{item.product_name}</strong>
                <p>الكمية: {item.quantity}</p>
                <p>سعر القطعة: {formatMoney(item.unit_price)}</p>
                <p>الإجمالي: {formatMoney(item.subtotal)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderSaleCard(sale: Sale, index: number, prefix: string) {
    return (
      <article
        key={sale.id}
        style={{
          border: "1px solid #888",
          borderRadius: 12,
          padding: 16,
          display: "grid",
          gap: 8,
        }}
      >
        <h3>{prefix} #{index + 1}</h3>
        <p><strong>نوع الفاتورة:</strong> {getSaleType(sale)}</p>

        {renderSaleDetails(sale)}

        <p>المبلغ: {formatMoney(sale.total_amount)}</p>
        <p>طريقة الدفع: <strong>{paymentLabel(sale.payment_method)}</strong></p>
        <p>التاريخ: {formatDate(sale.created_at)}</p>
        <p>رقم الفاتورة: {sale.id.slice(0, 8)}</p>
      </article>
    );
  }

  if (loading) {
    return (
      <main dir="rtl" style={{ padding: 30 }}>
        جاري تحميل التقارير المالية...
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
        <h2>التقارير المالية وسجل المبيعات</h2>
        <p>متابعة إيرادات الصالة اليومية والشهرية وطرق الدفع</p>

        <button
          type="button"
          onClick={refreshSales}
          disabled={refreshing}
          style={{
            padding: 12,
            marginTop: 12,
            cursor: "pointer",
            borderRadius: 8,
          }}
        >
          {refreshing ? "جاري التحديث..." : "تحديث التقارير"}
        </button>
      </header>

      <nav
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 25,
        }}
      >
        <button onClick={() => router.push("/admin")}>الرئيسية</button>
        <button onClick={() => router.push("/admin/sessions")}>الجلسات</button>
        <button onClick={() => router.push("/admin/pos")}>الكاشير والبيع</button>
        <button onClick={() => router.push("/admin/products")}>المخزون</button>
      </nav>

      {error && (
        <p style={{ color: "red", marginBottom: 20 }}>{error}</p>
      )}

      <section style={{ marginBottom: 30 }}>
        <h2>ملخص الإيرادات الموحد</h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
            gap: 15,
            marginTop: 15,
          }}
        >
          <article style={{ border: "1px solid #888", borderRadius: 12, padding: 20 }}>
            <h3>إيرادات اليوم</h3>
            <h2>{formatMoney(todayRevenue)}</h2>
            <p>عدد الفواتير: {todaySales.length}</p>
          </article>

          <article style={{ border: "1px solid #888", borderRadius: 12, padding: 20 }}>
            <h3>إيرادات الشهر الحالي</h3>
            <h2>{formatMoney(monthRevenue)}</h2>
            <p>عدد الفواتير: {monthSales.length}</p>
          </article>

          <article style={{ border: "1px solid #888", borderRadius: 12, padding: 20 }}>
            <h3>إجمالي الإيرادات</h3>
            <h2>{formatMoney(totalRevenue)}</h2>
            <p>إجمالي الفواتير: {sales.length}</p>
          </article>
        </div>
      </section>

      <hr />

      <section style={{ marginTop: 25, marginBottom: 30 }}>
        <h2>تفصيل الإيرادات حسب طريقة الدفع - اليوم</h2>
        {renderPaymentBreakdown(todaySales)}

        <h2 style={{ marginTop: 25 }}>تفصيل الإيرادات حسب طريقة الدفع - الشهر</h2>
        {renderPaymentBreakdown(monthSales)}

        <h2 style={{ marginTop: 25 }}>تفصيل الإيرادات حسب طريقة الدفع - الإجمالي</h2>
        {renderPaymentBreakdown(sales)}
      </section>

      <hr />

      <section style={{ marginTop: 25, marginBottom: 30 }}>
        <h2>تفصيل الإيرادات حسب المصدر</h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
            gap: 15,
            marginTop: 15,
          }}
        >
          <article style={{ border: "1px solid #888", borderRadius: 12, padding: 20 }}>
            <h3>إيرادات جلسات اللعب</h3>
            <h2>{formatMoney(sumSales(sessionSales))}</h2>
            <p>عدد الفواتير: {sessionSales.length}</p>
          </article>

          <article style={{ border: "1px solid #888", borderRadius: 12, padding: 20 }}>
            <h3>إيرادات بيع المنتجات</h3>
            <h2>{formatMoney(sumSales(productSales))}</h2>
            <p>عدد الفواتير: {productSales.length}</p>
          </article>
        </div>
      </section>

      <hr />

      <section style={{ marginTop: 25, marginBottom: 30 }}>
        <h2>تفصيل إيرادات اليوم</h2>
        <p>جلسات اللعب: {formatMoney(todaySessionRevenue)}</p>
        <p>بيع المنتجات: {formatMoney(todayProductRevenue)}</p>
        <p><strong>الإجمالي: {formatMoney(todayRevenue)}</strong></p>

        <h2 style={{ marginTop: 20 }}>تفصيل إيرادات الشهر</h2>
        <p>جلسات اللعب: {formatMoney(monthSessionRevenue)}</p>
        <p>بيع المنتجات: {formatMoney(monthProductRevenue)}</p>
        <p><strong>الإجمالي: {formatMoney(monthRevenue)}</strong></p>
      </section>

      <hr />

      <section style={{ marginTop: 25 }}>
        <h2>فواتير اليوم ({todaySales.length})</h2>

        {todaySales.length === 0 ? (
          <p>لا توجد فواتير اليوم.</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {todaySales.map((sale, index) =>
              renderSaleCard(sale, index, "فاتورة اليوم")
            )}
          </div>
        )}
      </section>

      <hr />

      <section style={{ marginTop: 25 }}>
        <h2>جميع الفواتير ({sales.length})</h2>

        {sales.length === 0 ? (
          <p>لا توجد فواتير مسجلة حتى الآن.</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {sales.map((sale, index) =>
              renderSaleCard(sale, index, "فاتورة")
            )}
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={() => router.push("/admin")}
        style={{
          padding: 13,
          marginTop: 25,
          cursor: "pointer",
          borderRadius: 8,
        }}
      >
        العودة إلى لوحة الإدارة
      </button>
    </main>
  );
}

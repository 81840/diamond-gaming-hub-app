
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Purchase = {
  id: string;
  supplier_name: string | null;
  total_amount: number;
  payment_method: string;
  currency: string;
  notes: string | null;
  created_at: string;
};

type PurchaseItem = {
  id: string;
  purchase_id: string;
  product_name: string;
  quantity: number;
  unit_cost: number;
  subtotal: number;
};

export default function PurchaseHistoryPage() {
  const router = useRouter();

  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedPurchase, setSelectedPurchase] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setError("");
    setRefreshing(true);

    try {
      const purchaseRequest = await supabase
        .from("purchases")
        .select(
          "id, supplier_name, total_amount, payment_method, currency, notes, created_at"
        )
        .order("created_at", { ascending: false });

      if (purchaseRequest.error) {
        throw new Error(
          "تعذر تحميل الفواتير: " + purchaseRequest.error.message
        );
      }

      const itemRequest = await supabase
        .from("purchase_items")
        .select("id, purchase_id, product_name, quantity, unit_cost, subtotal");

      if (itemRequest.error) {
        throw new Error(
          "تعذر تحميل تفاصيل الفواتير: " + itemRequest.error.message
        );
      }

      setPurchases((purchaseRequest.data || []) as Purchase[]);
      setPurchaseItems((itemRequest.data || []) as PurchaseItem[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "حدث خطأ غير معروف أثناء تحميل السجل."
      );
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (!mounted) return;

        if (authError || !user) {
          router.replace("/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();

        if (!mounted) return;

        if (profileError || !profile) {
          router.replace("/login");
          return;
        }

        if (!["owner", "admin"].includes(profile.role)) {
          router.replace("/admin");
          return;
        }

        await loadHistory();
      } catch (err) {
        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "تعذر الاتصال بقاعدة البيانات."
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initialize();

    return () => {
      mounted = false;
    };
  }, [router, loadHistory]);

  function formatMoney(value: number) {
    return Number(value).toLocaleString("en-US") + " ل.س";
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleString("ar-SY", {
      timeZone: "Asia/Damascus",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function paymentLabel(value: string) {
    if (value === "cash") return "نقداً";
    if (value === "card") return "بطاقة";
    return "أخرى";
  }

  const totalPurchases = purchases.reduce(
    (sum, purchase) => sum + Number(purchase.total_amount),
    0
  );

  const totalItems = purchaseItems.reduce(
    (sum, item) => sum + Number(item.quantity),
    0
  );

  if (loading) {
    return (
      <main dir="rtl" style={{ padding: 25 }}>
        جاري تحميل سجل المشتريات...
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      style={{
        maxWidth: 1100,
        margin: "auto",
        padding: 24,
        minHeight: "100vh",
      }}
    >
      <header style={{ marginBottom: 25 }}>
        <h1>DIAMOND GAMING HUB</h1>
        <h2>سجل فواتير المشتريات</h2>
        <p>جميع فواتير شراء البضاعة المسجلة في النظام</p>
      </header>

      {error && (
        <div
          style={{
            border: "1px solid red",
            borderRadius: 8,
            padding: 15,
            marginBottom: 15,
            color: "red",
          }}
        >
          {error}
        </div>
      )}

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 15,
          marginBottom: 25,
        }}
      >
        <article style={{ border: "1px solid #888", borderRadius: 10, padding: 18 }}>
          <h3>عدد الفواتير</h3>
          <h2>{purchases.length}</h2>
        </article>

        <article style={{ border: "1px solid #888", borderRadius: 10, padding: 18 }}>
          <h3>إجمالي المشتريات</h3>
          <h2>{formatMoney(totalPurchases)}</h2>
        </article>

        <article style={{ border: "1px solid #888", borderRadius: 10, padding: 18 }}>
          <h3>إجمالي القطع المشتراة</h3>
          <h2>{totalItems}</h2>
        </article>
      </section>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
        <button
          onClick={loadHistory}
          disabled={refreshing}
          style={{ padding: 12, cursor: "pointer" }}
        >
          {refreshing ? "جاري التحديث..." : "تحديث السجل"}
        </button>

        <button
          onClick={() => router.push("/admin/purchases")}
          style={{ padding: 12, cursor: "pointer" }}
        >
          تسجيل فاتورة شراء جديدة
        </button>
      </div>

      <section>
        <h2>الفواتير ({purchases.length})</h2>

        {purchases.length === 0 ? (
          <p>لا توجد فواتير شراء مسجلة حالياً.</p>
        ) : (
          <div style={{ display: "grid", gap: 15 }}>
            {purchases.map((purchase) => {
              const items = purchaseItems.filter(
                (item) => item.purchase_id === purchase.id
              );

              const expanded = selectedPurchase === purchase.id;

              return (
                <article
                  key={purchase.id}
                  style={{
                    border: "1px solid #888",
                    borderRadius: 10,
                    padding: 18,
                    display: "grid",
                    gap: 10,
                  }}
                >
                  <h3>
                    فاتورة شراء — {purchase.supplier_name || "مورد غير محدد"}
                  </h3>

                  <p>رقم الفاتورة: {purchase.id}</p>
                  <p>التاريخ: {formatDate(purchase.created_at)}</p>
                  <p>طريقة الدفع: {paymentLabel(purchase.payment_method)}</p>
                  <p>عدد أنواع المنتجات: {items.length}</p>

                  <h3>
                    الإجمالي: {formatMoney(Number(purchase.total_amount))}
                  </h3>

                  {purchase.notes && <p>ملاحظات: {purchase.notes}</p>}

                  <button
                    onClick={() =>
                      setSelectedPurchase(expanded ? null : purchase.id)
                    }
                    style={{ padding: 12, cursor: "pointer" }}
                  >
                    {expanded ? "إخفاء التفاصيل" : "عرض تفاصيل الفاتورة"}
                  </button>

                  {expanded && (
                    <div
                      style={{
                        borderTop: "1px solid #888",
                        paddingTop: 15,
                        display: "grid",
                        gap: 12,
                      }}
                    >
                      <h4>المنتجات الموجودة في الفاتورة</h4>

                      {items.length === 0 ? (
                        <p>لا توجد تفاصيل لهذه الفاتورة.</p>
                      ) : (
                        items.map((item) => (
                          <div
                            key={item.id}
                            style={{
                              border: "1px solid #888",
                              borderRadius: 8,
                              padding: 12,
                            }}
                          >
                            <h4>{item.product_name}</h4>
                            <p>الكمية: {item.quantity}</p>
                            <p>
                              سعر شراء القطعة: {formatMoney(Number(item.unit_cost))}
                            </p>
                            <p>
                              الإجمالي: {formatMoney(Number(item.subtotal))}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <button
        onClick={() => router.push("/admin")}
        style={{ padding: 12, marginTop: 25, cursor: "pointer" }}
      >
        العودة إلى لوحة الإدارة
      </button>
    </main>
  );
}

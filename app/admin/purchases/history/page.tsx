
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table } from "@/components/ui/table";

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
      <main dir="rtl" className="admin-shell admin-safe-bottom min-h-screen px-4 py-10 text-foreground">
        <div className="admin-panel mx-auto max-w-6xl text-center text-text-muted">
          جاري تحميل سجل المشتريات...
        </div>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom min-h-screen px-4 py-6 text-foreground sm:px-7 lg:px-10 lg:py-10"
    >
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 border-b border-diamond-gold/20 pb-6">
          <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
            DIAMOND GAMING HUB
          </p>
          <h1 className="admin-gradient-text text-3xl font-bold sm:text-4xl">
            سجل فواتير المشتريات
          </h1>
          <p className="mt-3 leading-7 text-text-muted">
            جميع فواتير شراء البضاعة المسجلة في النظام
          </p>
        </header>

        {error && (
          <div className="mb-5 rounded-xl border border-status-danger/30 bg-status-danger/10 p-4 text-status-danger">
            {error}
          </div>
        )}

        <section className="mb-8 grid gap-4 sm:grid-cols-3">
          <Card className="admin-stat-card">
            <p className="text-sm text-text-muted">عدد الفواتير</p>
            <h2 className="admin-gradient-text mt-2 text-3xl font-bold">
              {purchases.length}
            </h2>
          </Card>

          <Card className="admin-stat-card">
            <p className="text-sm text-text-muted">إجمالي المشتريات</p>
            <h2 className="admin-gradient-text mt-2 text-xl font-bold">
              {formatMoney(totalPurchases)}
            </h2>
          </Card>

          <Card className="admin-stat-card">
            <p className="text-sm text-text-muted">إجمالي القطع المشتراة</p>
            <h2 className="admin-gradient-text mt-2 text-3xl font-bold">
              {totalItems}
            </h2>
          </Card>
        </section>

        <div className="mb-6 flex flex-wrap gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={loadHistory}
            disabled={refreshing}
          >
            {refreshing ? "جاري التحديث..." : "تحديث السجل"}
          </Button>

          <Button
            type="button"
            onClick={() => router.push("/admin/purchases")}
          >
            تسجيل فاتورة شراء جديدة
          </Button>
        </div>

        <section>
          <h2 className="admin-gradient-text mb-4 text-2xl font-bold">
            الفواتير ({purchases.length})
          </h2>

          {purchases.length === 0 ? (
            <Card className="text-center text-text-muted">
              لا توجد فواتير شراء مسجلة حالياً.
            </Card>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>رقم الفاتورة</th>
                  <th>المورد والتاريخ</th>
                  <th>الدفع</th>
                  <th>الأصناف</th>
                  <th>الإجمالي والتفاصيل</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((purchase) => {
                  const items = purchaseItems.filter(
                    (item) => item.purchase_id === purchase.id
                  );

                  const expanded = selectedPurchase === purchase.id;

                  return (
                    <tr key={purchase.id}>
                      <td className="font-mono text-xs text-text-muted">
                        {purchase.id}
                      </td>
                      <td>
                        <strong className="text-foreground">
                          {purchase.supplier_name || "مورد غير محدد"}
                        </strong>
                        <p className="mt-1 text-xs text-text-muted">
                          {formatDate(purchase.created_at)}
                        </p>
                      </td>
                      <td>
                        <Badge variant="gold">
                          {paymentLabel(purchase.payment_method)}
                        </Badge>
                      </td>
                      <td>{items.length}</td>
                      <td>
                        <strong className="text-diamond-gold">
                          {formatMoney(Number(purchase.total_amount))}
                        </strong>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() =>
                            setSelectedPurchase(expanded ? null : purchase.id)
                          }
                          className="mt-1 min-h-11 px-3 py-2 text-xs"
                        >
                          {expanded ? "إخفاء التفاصيل" : "عرض تفاصيل الفاتورة"}
                        </Button>

                        {purchase.notes && (
                          <p className="mt-1 text-xs text-text-muted">
                            ملاحظات: {purchase.notes}
                          </p>
                        )}

                        {expanded && (
                          <div className="mt-3 grid gap-2 border-t border-diamond-gold/15 pt-3">
                            <strong className="text-sm text-text-muted">
                              المنتجات الموجودة في الفاتورة
                            </strong>

                            {items.length === 0 ? (
                              <p className="text-sm text-text-muted">
                                لا توجد تفاصيل لهذه الفاتورة.
                              </p>
                            ) : (
                              items.map((item) => (
                                <div
                                  key={item.id}
                                  className="rounded-lg border border-diamond-gold/15 bg-white/5 p-3"
                                >
                                  <strong>{item.product_name}</strong>
                                  <p className="mt-1 text-sm text-text-muted">
                                    الكمية: {item.quantity}
                                  </p>
                                  <p className="text-sm text-text-muted">
                                    سعر شراء القطعة:{" "}
                                    {formatMoney(Number(item.unit_cost))}
                                  </p>
                                  <p className="text-sm text-diamond-gold">
                                    الإجمالي: {formatMoney(Number(item.subtotal))}
                                  </p>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </section>

        <Button
          type="button"
          variant="secondary"
          onClick={() => router.push("/admin")}
          className="mt-6"
        >
          العودة إلى لوحة الإدارة
        </Button>
      </div>
    </main>
  );
}

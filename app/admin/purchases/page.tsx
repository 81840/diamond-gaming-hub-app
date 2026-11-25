
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type Product = {
  id: string;
  name: string;
  purchase_price: number;
  stock_quantity: number;
};

type PurchaseLine = {
  product_id: string;
  quantity: string;
  unit_cost: string;
};

export default function PurchasesPage() {
  const router = useRouter();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [supplier, setSupplier] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [notes, setNotes] = useState("");

  const [items, setItems] = useState<PurchaseLine[]>([
    { product_id: "", quantity: "1", unit_cost: "" },
  ]);

  useEffect(() => {
    async function initialize() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (
        profileError ||
        !profile ||
        !["owner", "admin"].includes(profile.role)
      ) {
        router.replace("/admin");
        return;
      }

      await loadProducts();
      setLoading(false);
    }

    initialize();
  }, [router]);

  async function loadProducts() {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, purchase_price, stock_quantity")
      .eq("is_active", true)
      .order("name");

    if (error) {
      setError("تعذر تحميل المنتجات: " + error.message);
      return;
    }

    setProducts((data || []) as Product[]);
  }

  function updateItem(
    index: number,
    field: keyof PurchaseLine,
    value: string
  ) {
    setItems((previous) =>
      previous.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  }

  function addLine() {
    setItems((previous) => [
      ...previous,
      { product_id: "", quantity: "1", unit_cost: "" },
    ]);
  }

  function removeLine(index: number) {
    setItems((previous) =>
      previous.length === 1
        ? previous
        : previous.filter((_, i) => i !== index)
    );
  }

  const total = items.reduce((sum, item) => {
    const quantity = Number(item.quantity);
    const cost = Number(item.unit_cost);

    if (
      !Number.isFinite(quantity) ||
      !Number.isFinite(cost) ||
      quantity <= 0 ||
      cost < 0
    ) {
      return sum;
    }

    return sum + quantity * cost;
  }, 0);

  function formatMoney(value: number) {
    return Math.round(value).toLocaleString("en-US") + " ل.س";
  }

  async function savePurchase(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");

    for (const item of items) {
      if (
        !item.product_id ||
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) <= 0 ||
        item.unit_cost.trim() === "" ||
        !Number.isFinite(Number(item.unit_cost)) ||
        Number(item.unit_cost) < 0
      ) {
        setError("تأكد من اختيار كل المنتجات وإدخال الكميات والأسعار بشكل صحيح.");
        return;
      }
    }

    const uniqueProducts = new Set(items.map((item) => item.product_id));

    if (uniqueProducts.size !== items.length) {
      setError("لا تكرر المنتج نفسه في أكثر من سطر. اجمع كميته في سطر واحد.");
      return;
    }

    setSaving(true);

    const { data, error } = await supabase.rpc(
      "receive_product_purchase",
      {
        p_supplier_name: supplier.trim() || null,
        p_payment_method: paymentMethod,
        p_notes: notes.trim() || null,
        p_items: items.map((item) => ({
          product_id: item.product_id,
          quantity: Number(item.quantity),
          unit_cost: Number(item.unit_cost),
        })),
      }
    );

    if (error) {
      setError("تعذر تسجيل فاتورة الشراء: " + error.message);
      setSaving(false);
      return;
    }

    setSuccess(
      "تم تسجيل فاتورة الشراء بنجاح. الإجمالي: " +
        formatMoney(Number(data?.total_amount || total))
    );

    setSupplier("");
    setNotes("");
    setPaymentMethod("cash");
    setItems([{ product_id: "", quantity: "1", unit_cost: "" }]);

    await loadProducts();
    setSaving(false);
  }

  if (loading) {
    return (
      <main dir="rtl" className="admin-shell admin-safe-bottom min-h-screen px-4 py-10 text-foreground">
        <div className="admin-panel mx-auto max-w-6xl text-center text-text-muted">
          جاري تحميل صفحة المشتريات...
        </div>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom min-h-screen px-4 py-6 text-foreground sm:px-7 lg:px-10 lg:py-10"
    >
      <div className="mx-auto max-w-6xl">
      <header className="mb-8 border-b border-diamond-gold/20 pb-6">
        <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
          DIAMOND GAMING HUB
        </p>
        <h1 className="admin-gradient-text text-3xl font-bold sm:text-4xl">
          فواتير شراء البضاعة
        </h1>
        <p className="mt-3 leading-7 text-text-muted">
          تسجيل مشتريات الصالة وتحديث المخزون تلقائياً
        </p>
      </header>

      {error && (
        <p className="mb-5 rounded-xl border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-status-danger">
          {error}
        </p>
      )}

      {success && (
        <p className="mb-5 rounded-xl border border-status-available/30 bg-status-available/10 px-4 py-3 text-status-available">
          {success}
        </p>
      )}

      {products.length === 0 ? (
        <Card>
          <h2 className="admin-gradient-text text-xl font-bold">
            لا توجد منتجات حالياً
          </h2>
          <p className="mt-2 text-text-muted">
            أضف المنتجات أولاً من صفحة إدارة المنتجات، وبعدها يمكنك تسجيل
            فواتير شرائها.
          </p>
          <Button
            type="button"
            variant="secondary"
            className="mt-4"
            onClick={() => router.push("/admin/products")}
          >
            الذهاب إلى المنتجات
          </Button>
        </Card>
      ) : (
        <form onSubmit={savePurchase}>
          <Card className="mb-5 grid gap-4">
            <h2 className="admin-gradient-text text-xl font-bold">
              معلومات الفاتورة
            </h2>

            <label className="grid gap-2 text-sm font-medium text-text-muted">
              اسم التاجر أو المورد
              <Input
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="اسم التاجر (اختياري)"
              />
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted">
              طريقة الدفع
              <Select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="cash">نقداً</option>
                <option value="card">بطاقة</option>
                <option value="other">أخرى</option>
              </Select>
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted">
              ملاحظات
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظات عن الفاتورة..."
                rows={3}
                className="admin-input w-full rounded-[10px] border p-3"
              />
            </label>
          </Card>

          <section className="mb-5">
            <h2 className="admin-gradient-text mb-4 text-xl font-bold">
              المنتجات المشتراة
            </h2>
            {items.map((item, index) => {
              const product = products.find(
                (p) => p.id === item.product_id
              );

              const lineTotal =
                Number(item.quantity) * Number(item.unit_cost);

              return (
                <Card key={index} className="mb-3 grid gap-4">
                  <h3 className="font-bold text-foreground">
                    المنتج رقم {index + 1}
                  </h3>

                  <label className="grid gap-2 text-sm font-medium text-text-muted">
                    اختيار المنتج
                    <Select
                      value={item.product_id}
                      onChange={(e) => {
                        const selected = products.find(
                          (p) => p.id === e.target.value
                        );

                        updateItem(index, "product_id", e.target.value);

                        if (selected) {
                          updateItem(
                            index,
                            "unit_cost",
                            String(selected.purchase_price)
                          );
                        }
                      }}
                      required
                    >
                      <option value="">اختر المنتج</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — المخزون الحالي: {p.stock_quantity}
                        </option>
                      ))}
                    </Select>
                  </label>

                  {product && (
                    <p className="text-sm text-text-muted">
                      الكمية الموجودة حالياً: {product.stock_quantity}
                    </p>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-2 text-sm font-medium text-text-muted">
                      الكمية المشتراة
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(index, "quantity", e.target.value)
                        }
                        required
                      />
                    </label>

                    <label className="grid gap-2 text-sm font-medium text-text-muted">
                      سعر شراء القطعة الواحدة
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unit_cost}
                        onChange={(e) =>
                          updateItem(index, "unit_cost", e.target.value)
                        }
                        required
                      />
                    </label>
                  </div>

                  <p className="font-semibold text-diamond-gold">
                    إجمالي هذا المنتج: {formatMoney(lineTotal)}
                  </p>

                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => removeLine(index)}
                    disabled={items.length === 1}
                    className="w-full sm:w-auto"
                  >
                    حذف هذا السطر
                  </Button>
                </Card>
              );
            })}

            <Button
              type="button"
              variant="secondary"
              onClick={addLine}
            >
              + إضافة منتج آخر
            </Button>
          </section>

          <Card className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-semibold">إجمالي فاتورة الشراء</h2>
            <p className="admin-gradient-text text-2xl font-extrabold">
              {formatMoney(total)}
            </p>
          </Card>

          <Button
            type="submit"
            disabled={saving || products.length === 0}
            className="min-h-14 w-full text-base"
          >
            {saving ? "جاري تسجيل الفاتورة..." : "حفظ فاتورة الشراء وتحديث المخزون"}
          </Button>
        </form>
      )}

      <Button
        type="button"
        variant="secondary"
        className="mt-5"
        onClick={() => router.push("/admin")}
      >
        العودة إلى لوحة الإدارة
      </Button>
      </div>
    </main>
  );
}

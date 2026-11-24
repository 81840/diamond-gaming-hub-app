
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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
      <main dir="rtl" style={{ padding: 25 }}>
        جاري تحميل صفحة المشتريات...
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      style={{
        maxWidth: 1000,
        margin: "auto",
        padding: 24,
        minHeight: "100vh",
      }}
    >
      <header style={{ marginBottom: 25 }}>
        <h1>DIAMOND GAMING HUB</h1>
        <h2>فواتير شراء البضاعة</h2>
        <p>تسجيل مشتريات الصالة وتحديث المخزون تلقائياً</p>
      </header>

      {error && (
        <p style={{ color: "red", marginBottom: 15 }}>{error}</p>
      )}

      {success && (
        <p style={{ color: "green", marginBottom: 15 }}>{success}</p>
      )}

      {products.length === 0 ? (
        <section style={{ border: "1px solid #888", padding: 18, borderRadius: 10 }}>
          <h3>لا توجد منتجات حالياً</h3>
          <p>
            أضف المنتجات أولاً من صفحة إدارة المنتجات، وبعدها يمكنك تسجيل
            فواتير شرائها.
          </p>
          <button
            onClick={() => router.push("/admin/products")}
            style={{ padding: 12, cursor: "pointer" }}
          >
            الذهاب إلى المنتجات
          </button>
        </section>
      ) : (
        <form onSubmit={savePurchase}>
          <section
            style={{
              border: "1px solid #888",
              borderRadius: 10,
              padding: 18,
              marginBottom: 20,
              display: "grid",
              gap: 12,
            }}
          >
            <h3>معلومات الفاتورة</h3>

            <label>اسم التاجر أو المورد</label>
            <input
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="اسم التاجر (اختياري)"
              style={{ padding: 12 }}
            />

            <label>طريقة الدفع</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              style={{ padding: 12 }}
            >
              <option value="cash">نقداً</option>
              <option value="card">بطاقة</option>
              <option value="other">أخرى</option>
            </select>

            <label>ملاحظات</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات عن الفاتورة..."
              rows={3}
              style={{ padding: 12 }}
            />
          </section>

          <section style={{ marginBottom: 20 }}>
            <h3>المنتجات المشتراة</h3>

            {items.map((item, index) => {
              const product = products.find(
                (p) => p.id === item.product_id
              );

              const lineTotal =
                Number(item.quantity) * Number(item.unit_cost);

              return (
                <article
                  key={index}
                  style={{
                    border: "1px solid #888",
                    borderRadius: 10,
                    padding: 16,
                    marginBottom: 12,
                    display: "grid",
                    gap: 10,
                  }}
                >
                  <h4>المنتج رقم {index + 1}</h4>

                  <label>اختيار المنتج</label>
                  <select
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
                    style={{ padding: 12 }}
                    required
                  >
                    <option value="">اختر المنتج</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — المخزون الحالي: {p.stock_quantity}
                      </option>
                    ))}
                  </select>

                  {product && (
                    <p>الكمية الموجودة حالياً: {product.stock_quantity}</p>
                  )}

                  <label>الكمية المشتراة</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem(index, "quantity", e.target.value)
                    }
                    required
                    style={{ padding: 12 }}
                  />

                  <label>سعر شراء القطعة الواحدة</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unit_cost}
                    onChange={(e) =>
                      updateItem(index, "unit_cost", e.target.value)
                    }
                    required
                    style={{ padding: 12 }}
                  />

                  <p>
                    إجمالي هذا المنتج: {formatMoney(lineTotal)}
                  </p>

                  <button
                    type="button"
                    onClick={() => removeLine(index)}
                    disabled={items.length === 1}
                    style={{ padding: 10, cursor: "pointer" }}
                  >
                    حذف هذا السطر
                  </button>
                </article>
              );
            })}

            <button
              type="button"
              onClick={addLine}
              style={{ padding: 12, cursor: "pointer" }}
            >
              + إضافة منتج آخر
            </button>
          </section>

          <section
            style={{
              border: "1px solid #888",
              borderRadius: 10,
              padding: 18,
              marginBottom: 20,
            }}
          >
            <h2>إجمالي فاتورة الشراء</h2>
            <h2>{formatMoney(total)}</h2>
          </section>

          <button
            type="submit"
            disabled={saving || products.length === 0}
            style={{
              padding: 15,
              width: "100%",
              cursor: "pointer",
            }}
          >
            {saving ? "جاري تسجيل الفاتورة..." : "حفظ فاتورة الشراء وتحديث المخزون"}
          </button>
        </form>
      )}

      <button
        type="button"
        onClick={() => router.push("/admin")}
        style={{ padding: 12, marginTop: 25, cursor: "pointer" }}
      >
        العودة إلى لوحة الإدارة
      </button>
    </main>
  );
}

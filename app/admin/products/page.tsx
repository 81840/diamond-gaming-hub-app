
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  purchase_price: number;
  selling_price: number;
  stock_quantity: number;
  is_active: boolean;
};

const emptyForm = {
  name: "",
  category: "مشروبات",
  sku: "",
  purchasePrice: "",
  sellingPrice: "",
  stockQuantity: "",
};

export default function ProductsPage() {
  const router = useRouter();

  const [products, setProducts] = useState<Product[]>([]);
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);

  const canManage = role === "owner" || role === "admin";

  async function loadProducts() {
    const { data, error } = await supabase
      .from("products")
      .select(
        "id, name, sku, category, purchase_price, selling_price, stock_quantity, is_active"
      )
      .order("name");

    if (error) {
      setError("تعذر تحميل المنتجات: " + error.message);
      return;
    }

    setProducts((data || []) as Product[]);
  }

  useEffect(() => {
    async function initialize() {
      try {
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

        setRole(profile.role);
        await loadProducts();
      } catch {
        setError("حدث خطأ أثناء تحميل الصفحة.");
      } finally {
        setLoading(false);
      }
    }

    initialize();
  }, [router]);

  function updateForm(field: keyof typeof emptyForm, value: string) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  function startEditing(product: Product) {
    setError("");
    setSuccess("");

    setEditingId(product.id);

    setForm({
      name: product.name,
      category: product.category || "أخرى",
      sku: product.sku || "",
      purchasePrice: String(product.purchase_price),
      sellingPrice: String(product.selling_price),
      stockQuantity: String(product.stock_quantity),
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!canManage) {
      setError("ليس لديك صلاحية لإدارة المنتجات.");
      return;
    }

    setError("");
    setSuccess("");

    const purchase = Number(form.purchasePrice);
    const selling = Number(form.sellingPrice);
    const quantity = Number(form.stockQuantity);

    if (
      !form.name.trim() ||
      form.purchasePrice === "" ||
      form.sellingPrice === "" ||
      form.stockQuantity === "" ||
      !Number.isFinite(purchase) ||
      !Number.isFinite(selling) ||
      !Number.isInteger(quantity) ||
      purchase < 0 ||
      selling < 0 ||
      quantity < 0
    ) {
      setError(
        "تأكد من إدخال البيانات والأسعار والكميات بشكل صحيح."
      );
      return;
    }

    setSaving(true);

    try {
      if (editingId) {
        const { error } = await supabase.rpc("update_product_safely", {
          p_product_id: editingId,
          p_name: form.name.trim(),
          p_sku: form.sku.trim(),
          p_category: form.category,
          p_purchase_price: purchase,
          p_selling_price: selling,
          p_new_stock_quantity: quantity,
          p_notes: "تعديل الكمية من إدارة المنتجات",
        });

        if (error) throw error;

        setSuccess("تم تعديل المنتج وتحديث المخزون بنجاح.");
      } else {
        const { error } = await supabase.from("products").insert({
          name: form.name.trim(),
          category: form.category,
          sku: form.sku.trim() || null,
          purchase_price: purchase,
          selling_price: selling,
          stock_quantity: quantity,
          is_active: true,
        });

        if (error) throw error;

        setSuccess("تمت إضافة المنتج بنجاح.");
      }

      resetForm();
      await loadProducts();
    } catch (err) {
      setError(
        "تعذر حفظ المنتج: " +
          (err instanceof Error ? err.message : "خطأ غير معروف")
      );
    } finally {
      setSaving(false);
    }
  }

  async function deactivateProduct(product: Product) {
    if (!canManage) {
      setError("ليس لديك صلاحية لإيقاف المنتجات.");
      return;
    }

    const confirmed = window.confirm(
      `هل تريد إيقاف المنتج "${product.name}"؟\nلن يتم حذف فواتيره أو سجلاته السابقة.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const { error } = await supabase.rpc("deactivate_product", {
        p_product_id: product.id,
      });

      if (error) throw error;

      setSuccess("تم إيقاف المنتج مع الحفاظ على سجلاته.");
      await loadProducts();
    } catch (err) {
      setError(
        "تعذر إيقاف المنتج: " +
          (err instanceof Error ? err.message : "خطأ غير معروف")
      );
    } finally {
      setSaving(false);
    }
  }

  function formatMoney(value: number) {
    return Number(value).toLocaleString("en-US") + " ل.س";
  }

  const totalProducts = products.filter((p) => p.is_active).length;

  const totalStockValue = products
    .filter((p) => p.is_active)
    .reduce(
      (total, product) =>
        total +
        Number(product.purchase_price) * Number(product.stock_quantity),
      0
    );

  if (loading) {
    return (
      <main dir="rtl" style={{ padding: 30 }}>
        جاري تحميل المنتجات...
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      style={{
        minHeight: "100vh",
        padding: 24,
        maxWidth: 1100,
        margin: "auto",
      }}
    >
      <header style={{ marginBottom: 25 }}>
        <h1>DIAMOND GAMING HUB</h1>
        <h2>إدارة المنتجات والمخزون</h2>
        <p>إضافة وتعديل المنتجات ومراقبة المخزون</p>
      </header>

      {error && (
        <p style={{ color: "red", marginBottom: 15 }}>
          {error}
        </p>
      )}

      {success && (
        <p style={{ color: "green", marginBottom: 15 }}>
          {success}
        </p>
      )}

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 15,
          marginBottom: 30,
        }}
      >
        <article
          style={{
            border: "1px solid #888",
            borderRadius: 10,
            padding: 18,
          }}
        >
          <h3>المنتجات النشطة</h3>
          <h2>{totalProducts}</h2>
        </article>

        <article
          style={{
            border: "1px solid #888",
            borderRadius: 10,
            padding: 18,
          }}
        >
          <h3>قيمة المخزون بسعر الشراء</h3>
          <h2>{formatMoney(totalStockValue)}</h2>
        </article>
      </section>

      {canManage && (
        <section style={{ marginBottom: 35 }}>
          <h2>
            {editingId
              ? "تعديل بيانات المنتج"
              : "إضافة منتج جديد"}
          </h2>

          <form
            onSubmit={saveProduct}
            style={{
              display: "grid",
              gap: 12,
              maxWidth: 550,
            }}
          >
            <label>اسم المنتج</label>
            <input
              value={form.name}
              onChange={(e) => updateForm("name", e.target.value)}
              placeholder="مثلاً: متة"
              required
              style={{ padding: 12 }}
            />

            <label>التصنيف</label>
            <select
              value={form.category}
              onChange={(e) => updateForm("category", e.target.value)}
              style={{ padding: 12 }}
            >
              <option value="مشروبات">مشروبات</option>
              <option value="ساخنة">مشروبات ساخنة</option>
              <option value="مأكولات">مأكولات وسناكات</option>
              <option value="أخرى">أخرى</option>
            </select>

            <label>رمز المنتج (اختياري)</label>
            <input
              value={form.sku}
              onChange={(e) => updateForm("sku", e.target.value)}
              placeholder="DRINK001"
              style={{ padding: 12 }}
            />

            <label>سعر الشراء بالليرة السورية</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.purchasePrice}
              onChange={(e) =>
                updateForm("purchasePrice", e.target.value)
              }
              required
              style={{ padding: 12 }}
            />

            <label>سعر البيع بالليرة السورية</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.sellingPrice}
              onChange={(e) =>
                updateForm("sellingPrice", e.target.value)
              }
              required
              style={{ padding: 12 }}
            />

            <label>الكمية الموجودة بالمخزون</label>
            <input
              type="number"
              min="0"
              step="1"
              value={form.stockQuantity}
              onChange={(e) =>
                updateForm("stockQuantity", e.target.value)
              }
              required
              style={{ padding: 12 }}
            />

            <button
              type="submit"
              disabled={saving}
              style={{ padding: 14, cursor: "pointer" }}
            >
              {saving
                ? "جاري الحفظ..."
                : editingId
                  ? "حفظ التعديلات"
                  : "إضافة المنتج"}
            </button>

            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                style={{ padding: 12, cursor: "pointer" }}
              >
                إلغاء التعديل
              </button>
            )}
          </form>
        </section>
      )}

      <hr />

      <section style={{ marginTop: 25 }}>
        <h2>جميع المنتجات ({products.length})</h2>

        {products.length === 0 ? (
          <p>لا توجد منتجات حالياً.</p>
        ) : (
          <div style={{ display: "grid", gap: 14 }}>
            {products.map((product) => (
              <article
                key={product.id}
                style={{
                  border: "1px solid #888",
                  borderRadius: 10,
                  padding: 16,
                  display: "grid",
                  gap: 8,
                }}
              >
                <h3>{product.name}</h3>

                <p>
                  التصنيف: {product.category || "غير محدد"}
                </p>

                <p>
                  رمز المنتج: {product.sku || "لا يوجد"}
                </p>

                <p>
                  سعر الشراء: {formatMoney(product.purchase_price)}
                </p>

                <p>
                  سعر البيع: {formatMoney(product.selling_price)}
                </p>

                <p>
                  الكمية المتوفرة: {product.stock_quantity}
                </p>

                <p>
                  الربح المتوقع للقطعة:{" "}
                  {formatMoney(
                    Number(product.selling_price) -
                      Number(product.purchase_price)
                  )}
                </p>

                <p>
                  الحالة: {product.is_active ? "نشط" : "متوقف"}
                </p>

                {canManage && product.is_active && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 10,
                      marginTop: 8,
                    }}
                  >
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => startEditing(product)}
                      style={{ padding: 12, cursor: "pointer" }}
                    >
                      تعديل المنتج
                    </button>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => deactivateProduct(product)}
                      style={{ padding: 12, cursor: "pointer" }}
                    >
                      إيقاف المنتج
                    </button>
                  </div>
                )}
              </article>
            ))}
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
        }}
      >
        العودة إلى لوحة الإدارة
      </button>
    </main>
  );
}

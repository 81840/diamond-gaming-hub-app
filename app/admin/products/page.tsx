
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table } from "@/components/ui/table";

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
      <main
        dir="rtl"
        className="admin-shell admin-safe-bottom min-h-screen px-4 py-10 text-foreground sm:px-7"
      >
        <div className="admin-panel mx-auto max-w-6xl text-center text-text-muted">
          جاري تحميل المنتجات...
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
        <header className="mb-8 border-b border-diamond-gold/20 pb-6">
          <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
            DIAMOND GAMING HUB
          </p>
          <h1 className="admin-gradient-text text-3xl font-bold sm:text-4xl">
            إدارة المنتجات والمخزون
          </h1>
          <p className="mt-3 leading-7 text-text-muted">
            إضافة وتعديل المنتجات ومراقبة المخزون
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

        <section className="mb-8 grid gap-4 sm:grid-cols-2">
          <Card className="admin-stat-card">
            <p className="text-sm text-text-muted">المنتجات النشطة</p>
            <h2 className="admin-gradient-text mt-2 text-3xl font-extrabold tabular-nums">
              {totalProducts}
            </h2>
          </Card>

          <Card className="admin-stat-card">
            <p className="text-sm text-text-muted">قيمة المخزون بسعر الشراء</p>
            <h2 className="admin-gradient-text mt-2 text-2xl font-extrabold">
              {formatMoney(totalStockValue)}
            </h2>
          </Card>
        </section>

        {canManage && (
          <section
            className={
              editingId
                ? "fixed inset-0 z-40 overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
                : "mb-8"
            }
          >
            <div
              className={
                editingId
                  ? "admin-modal mx-auto mt-5 w-full max-w-3xl p-5 sm:mt-10 sm:p-7"
                  : "admin-panel"
              }
            >
              <div className="mb-5">
                <p className="text-sm text-diamond-gold">
                  {editingId ? "إدارة المخزون" : "إضافة إلى المخزون"}
                </p>
                <h2 className="admin-gradient-text mt-1 text-xl font-bold">
                  {editingId ? "تعديل بيانات المنتج" : "إضافة منتج جديد"}
                </h2>
              </div>

              <form onSubmit={saveProduct} className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium text-text-muted">
                  اسم المنتج
                  <Input
                    value={form.name}
                    onChange={(e) => updateForm("name", e.target.value)}
                    placeholder="مثلاً: متة"
                    required
                  />
                </label>

                <label className="grid gap-2 text-sm font-medium text-text-muted">
                  التصنيف
                  <Select
                    value={form.category}
                    onChange={(e) => updateForm("category", e.target.value)}
                  >
                    <option value="مشروبات">مشروبات</option>
                    <option value="ساخنة">مشروبات ساخنة</option>
                    <option value="مأكولات">مأكولات وسناكات</option>
                    <option value="أخرى">أخرى</option>
                  </Select>
                </label>

                <label className="grid gap-2 text-sm font-medium text-text-muted">
                  رمز المنتج (اختياري)
                  <Input
                    value={form.sku}
                    onChange={(e) => updateForm("sku", e.target.value)}
                    placeholder="DRINK001"
                  />
                </label>

                <label className="grid gap-2 text-sm font-medium text-text-muted">
                  سعر الشراء بالليرة السورية
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.purchasePrice}
                    onChange={(e) =>
                      updateForm("purchasePrice", e.target.value)
                    }
                    required
                  />
                </label>

                <label className="grid gap-2 text-sm font-medium text-text-muted">
                  سعر البيع بالليرة السورية
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.sellingPrice}
                    onChange={(e) =>
                      updateForm("sellingPrice", e.target.value)
                    }
                    required
                  />
                </label>

                <label className="grid gap-2 text-sm font-medium text-text-muted">
                  الكمية الموجودة بالمخزون
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={form.stockQuantity}
                    onChange={(e) =>
                      updateForm("stockQuantity", e.target.value)
                    }
                    required
                  />
                </label>

                <div className="flex flex-wrap gap-3 sm:col-span-2 sm:justify-end">
                  <Button
                    type="submit"
                    disabled={saving}
                    className="w-full sm:w-auto"
                  >
                    {saving
                      ? "جاري الحفظ..."
                      : editingId
                        ? "حفظ التعديلات"
                        : "إضافة المنتج"}
                  </Button>

                  {editingId && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={resetForm}
                      disabled={saving}
                      className="w-full sm:w-auto"
                    >
                      إلغاء التعديل
                    </Button>
                  )}
                </div>
              </form>
            </div>
          </section>
        )}

        <section className="mt-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <h2 className="admin-gradient-text text-2xl font-bold">
              جميع المنتجات ({products.length})
            </h2>
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.push("/admin")}
              className="min-h-11"
            >
              العودة إلى لوحة الإدارة
            </Button>
          </div>

          {products.length === 0 ? (
            <Card className="text-center text-text-muted">
              لا توجد منتجات حالياً.
            </Card>
          ) : (
            <>
              <div className="hidden md:block">
                <Table className="min-w-[900px]">
                  <thead>
                    <tr>
                      <th>المنتج</th>
                      <th>التصنيف والرمز</th>
                      <th>سعر الشراء</th>
                      <th>سعر البيع</th>
                      <th>الكمية والحالة</th>
                      <th>الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => (
                      <tr
                        key={product.id}
                        className={
                          product.is_active && product.stock_quantity <= 5
                            ? "!bg-status-reserved/5"
                            : ""
                        }
                      >
                        <td>
                          <strong className="text-foreground">
                            {product.name}
                          </strong>
                          <p className="mt-1 text-xs text-text-muted">
                            ربح القطعة:{" "}
                            {formatMoney(
                              Number(product.selling_price) -
                                Number(product.purchase_price)
                            )}
                          </p>
                        </td>
                        <td>
                          {product.category || "غير محدد"}
                          <p className="mt-1 text-xs text-text-muted">
                            {product.sku || "لا يوجد"}
                          </p>
                        </td>
                        <td>{formatMoney(product.purchase_price)}</td>
                        <td className="font-semibold text-diamond-gold">
                          {formatMoney(product.selling_price)}
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-2">
                            <Badge
                              variant={
                                product.stock_quantity === 0
                                  ? "danger"
                                  : product.stock_quantity <= 5
                                    ? "reserved"
                                    : "neutral"
                              }
                            >
                              {product.stock_quantity === 0
                                ? "نفد المخزون"
                                : product.stock_quantity <= 5
                                  ? `مخزون منخفض: ${product.stock_quantity}`
                                  : `الكمية: ${product.stock_quantity}`}
                            </Badge>
                            <Badge
                              variant={
                                product.is_active ? "available" : "neutral"
                              }
                            >
                              {product.is_active ? "نشط" : "متوقف"}
                            </Badge>
                          </div>
                        </td>
                        <td>
                          {canManage && product.is_active && (
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                variant="secondary"
                                disabled={saving}
                                onClick={() => startEditing(product)}
                                className="min-h-11 px-3 py-2"
                              >
                                تعديل
                              </Button>
                              <Button
                                type="button"
                                variant="danger"
                                disabled={saving}
                                onClick={() => deactivateProduct(product)}
                                className="min-h-11 px-3 py-2"
                              >
                                إيقاف
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>

              <div className="grid gap-3 md:hidden">
                {products.map((product) => (
                  <Card
                    key={product.id}
                    className={
                      product.is_active && product.stock_quantity <= 5
                        ? "!border-status-reserved/60"
                        : ""
                    }
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-bold text-foreground">
                          {product.name}
                        </h3>
                        <p className="mt-1 text-sm text-text-muted">
                          {product.category || "غير محدد"} ·{" "}
                          {product.sku || "لا يوجد"}
                        </p>
                      </div>
                      <Badge variant={product.is_active ? "available" : "neutral"}>
                        {product.is_active ? "نشط" : "متوقف"}
                      </Badge>
                    </div>

                    <div className="my-4 grid grid-cols-2 gap-3 text-sm">
                      <p className="text-text-muted">
                        سعر الشراء
                        <strong className="mt-1 block text-foreground">
                          {formatMoney(product.purchase_price)}
                        </strong>
                      </p>
                      <p className="text-text-muted">
                        سعر البيع
                        <strong className="mt-1 block text-diamond-gold">
                          {formatMoney(product.selling_price)}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-diamond-gold/15 pt-3">
                      <Badge
                        variant={
                          product.stock_quantity === 0
                            ? "danger"
                            : product.stock_quantity <= 5
                              ? "reserved"
                              : "neutral"
                        }
                      >
                        {product.stock_quantity === 0
                          ? "نفد المخزون"
                          : product.stock_quantity <= 5
                            ? `مخزون منخفض: ${product.stock_quantity}`
                            : `الكمية: ${product.stock_quantity}`}
                      </Badge>
                      <span className="text-xs text-text-muted">
                        ربح القطعة:{" "}
                        {formatMoney(
                          Number(product.selling_price) -
                            Number(product.purchase_price)
                        )}
                      </span>
                    </div>

                    {canManage && product.is_active && (
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={saving}
                          onClick={() => startEditing(product)}
                          className="min-h-11 px-2"
                        >
                          تعديل المنتج
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          disabled={saving}
                          onClick={() => deactivateProduct(product)}
                          className="min-h-11 px-2"
                        >
                          إيقاف المنتج
                        </Button>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

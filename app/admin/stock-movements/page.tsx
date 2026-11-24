
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import { supabase } from "@/lib/supabase";

type Movement = {
  id: string;
  product_id: string;
  movement_type: string;
  quantity_change: number;
  unit_cost: number | null;
  reference_id: string | null;
  notes: string | null;
  created_at: string;
};

type Product = {
  id: string;
  name: string;
};

const movementLabels: Record<string, string> = {
  purchase: "شراء",
  sale: "بيع",
  adjustment: "تعديل مخزون",
};

export default function StockMovementsPage() {
  const router = useRouter();

  const [movements, setMovements] = useState<Movement[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError("");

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

        if (profileError) throw profileError;

        if (!profile) {
          router.replace("/login");
          return;
        }

        if (!["owner", "admin"].includes(profile.role)) {
          router.replace("/admin");
          return;
        }

        const [movementsResult, productsResult] = await Promise.all([
          supabase
            .from("stock_movements")
            .select(
              "id, product_id, movement_type, quantity_change, unit_cost, reference_id, notes, created_at"
            )
            .order("created_at", { ascending: false }),

          supabase.from("products").select("id, name"),
        ]);

        if (movementsResult.error) throw movementsResult.error;
        if (productsResult.error) throw productsResult.error;

        setMovements(movementsResult.data || []);
        setProducts(productsResult.data || []);
      } catch (err: any) {
        setError(err.message || "حدث خطأ أثناء تحميل حركات المخزون");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [router]);

  const productNames = useMemo(() => {
    return Object.fromEntries(products.map((p) => [p.id, p.name]));
  }, [products]);

  function getDamascusDate(value: string) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Damascus",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(value));

    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;

    return `${year}-${month}-${day}`;
  }

  const filteredMovements = useMemo(() => {
    return movements.filter((movement) => {
      const matchesType =
        filter === "all" || movement.movement_type === filter;

      const productName =
        productNames[movement.product_id] || "منتج غير معروف";

      const matchesSearch = productName
        .toLowerCase()
        .includes(search.trim().toLowerCase());

      const movementDate = getDamascusDate(movement.created_at);

      const matchesStart =
        !startDate || movementDate >= startDate;

      const matchesEnd =
        !endDate || movementDate <= endDate;

      return (
        matchesType &&
        matchesSearch &&
        matchesStart &&
        matchesEnd
      );
    });
  }, [movements, filter, search, startDate, endDate, productNames]);

  const totalPurchases = filteredMovements
    .filter((m) => m.movement_type === "purchase")
    .reduce(
      (sum, m) => sum + Math.abs(Number(m.quantity_change)),
      0
    );

  const totalSales = filteredMovements
    .filter((m) => m.movement_type === "sale")
    .reduce(
      (sum, m) => sum + Math.abs(Number(m.quantity_change)),
      0
    );

  const totalAdjustments = filteredMovements.filter(
    (m) => m.movement_type === "adjustment"
  ).length;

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

  function exportToExcel() {
    if (filteredMovements.length === 0) {
      alert("لا توجد حركات لتصديرها");
      return;
    }

    const excelData = filteredMovements.map((movement) => ({
      "المنتج":
        productNames[movement.product_id] || "منتج غير معروف",
      "نوع الحركة":
        movementLabels[movement.movement_type] ||
        movement.movement_type,
      "الكمية": Number(movement.quantity_change),
      "تكلفة الوحدة (ل.س)":
        movement.unit_cost === null
          ? ""
          : Number(movement.unit_cost),
      "ملاحظات": movement.notes || "",
      "التاريخ": formatDate(movement.created_at),
      "رقم الحركة": movement.id,
      "الرقم المرجعي": movement.reference_id || "",
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);

    worksheet["!cols"] = [
      { wch: 25 },
      { wch: 20 },
      { wch: 12 },
      { wch: 22 },
      { wch: 35 },
      { wch: 25 },
      { wch: 38 },
      { wch: 38 },
    ];

    worksheet["!views"] = [{ rightToLeft: true }];

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "حركات المخزون"
    );

    const today = getDamascusDate(new Date().toISOString());

    XLSX.writeFile(
      workbook,
      `DIAMOND-stock-movements-${today}.xlsx`
    );
  }

  function clearFilters() {
    setFilter("all");
    setSearch("");
    setStartDate("");
    setEndDate("");
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-950 p-4 text-white md:p-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-yellow-400 md:text-3xl">
              حركات المخزون
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              متابعة جميع عمليات الشراء والبيع وتعديلات الكميات
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportToExcel}
              disabled={loading || filteredMovements.length === 0}
              className="rounded-xl bg-green-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              📊 تصدير Excel
            </button>

            <Link
              href="/admin"
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm transition hover:bg-slate-800"
            >
              العودة للوحة الإدارة
            </Link>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-800 bg-red-950/50 p-4 text-red-300">
            {error}
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              إجمالي الكميات المشتراة
            </p>
            <p className="mt-2 text-3xl font-bold text-green-400">
              {totalPurchases}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              إجمالي الكميات المباعة
            </p>
            <p className="mt-2 text-3xl font-bold text-red-400">
              {totalSales}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              عدد تعديلات المخزون
            </p>
            <p className="mt-2 text-3xl font-bold text-yellow-400">
              {totalAdjustments}
            </p>
          </div>
        </div>

        <div className="mb-5 rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-4 font-bold">البحث والتصفية</h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-2 block text-sm text-slate-300">
                البحث باسم المنتج
              </label>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="اكتب اسم المنتج..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-white outline-none focus:border-yellow-400"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-slate-300">
                من تاريخ
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-white"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-slate-300">
                إلى تاريخ
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-white"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { value: "all", label: "الكل" },
              { value: "purchase", label: "المشتريات" },
              { value: "sale", label: "المبيعات" },
              { value: "adjustment", label: "التعديلات" },
            ].map((item) => (
              <button
                key={item.value}
                onClick={() => setFilter(item.value)}
                className={`rounded-xl px-4 py-2 text-sm transition ${
                  filter === item.value
                    ? "bg-yellow-400 font-bold text-black"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={clearFilters}
              className="rounded-xl border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              مسح الفلاتر
            </button>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
          <span>نتائج البحث: {filteredMovements.length}</span>
          <span>إجمالي الحركات المسجلة: {movements.length}</span>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
          {loading ? (
            <div className="p-10 text-center text-slate-400">
              جاري تحميل حركات المخزون...
            </div>
          ) : filteredMovements.length === 0 ? (
            <div className="p-10 text-center text-slate-400">
              لا توجد حركات تطابق البحث أو الفلاتر المحددة
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-right text-sm">
                <thead className="bg-slate-800 text-slate-300">
                  <tr>
                    <th className="p-4">المنتج</th>
                    <th className="p-4">نوع الحركة</th>
                    <th className="p-4">الكمية</th>
                    <th className="p-4">تكلفة الوحدة</th>
                    <th className="p-4">ملاحظات</th>
                    <th className="p-4">التاريخ</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredMovements.map((movement) => (
                    <tr
                      key={movement.id}
                      className="border-t border-slate-800 hover:bg-slate-800/50"
                    >
                      <td className="p-4 font-semibold">
                        {productNames[movement.product_id] ||
                          "منتج غير معروف"}
                      </td>

                      <td className="p-4">
                        <span
                          className={`rounded-lg px-3 py-1 text-xs font-bold ${
                            movement.movement_type === "purchase"
                              ? "bg-green-950 text-green-400"
                              : movement.movement_type === "sale"
                                ? "bg-red-950 text-red-400"
                                : "bg-yellow-950 text-yellow-400"
                          }`}
                        >
                          {movementLabels[movement.movement_type] ||
                            movement.movement_type}
                        </span>
                      </td>

                      <td
                        className={`p-4 font-bold ${
                          Number(movement.quantity_change) > 0
                            ? "text-green-400"
                            : Number(movement.quantity_change) < 0
                              ? "text-red-400"
                              : "text-slate-300"
                        }`}
                      >
                        {Number(movement.quantity_change) > 0 ? "+" : ""}
                        {movement.quantity_change}
                      </td>

                      <td className="p-4">
                        {movement.unit_cost === null
                          ? "—"
                          : `${Number(movement.unit_cost).toLocaleString("en-US")} ل.س`}
                      </td>

                      <td className="max-w-xs p-4 text-slate-400">
                        {movement.notes || "—"}
                      </td>

                      <td className="whitespace-nowrap p-4 text-slate-400">
                        {formatDate(movement.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

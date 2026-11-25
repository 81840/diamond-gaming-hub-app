
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table } from "@/components/ui/table";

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
      className="admin-shell admin-safe-bottom min-h-screen px-4 py-6 text-foreground sm:px-7 lg:px-10 lg:py-10"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-diamond-gold/20 pb-6">
          <div>
            <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
              DIAMOND GAMING HUB
            </p>
            <h1 className="admin-gradient-text text-2xl font-bold md:text-3xl">
              حركات المخزون
            </h1>
            <p className="mt-2 text-sm text-text-muted">
              متابعة جميع عمليات الشراء والبيع وتعديلات الكميات
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={exportToExcel}
              disabled={loading || filteredMovements.length === 0}
              className="disabled:cursor-not-allowed disabled:opacity-40"
            >
              تصدير Excel
            </Button>

            <Link
              href="/admin"
              className="admin-button admin-button-secondary inline-flex min-h-11 items-center justify-center px-4 py-2 text-sm"
            >
              العودة للوحة الإدارة
            </Link>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-status-danger/30 bg-status-danger/10 p-4 text-status-danger">
            {error}
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="admin-stat-card">
            <p className="text-sm text-text-muted">
              إجمالي الكميات المشتراة
            </p>
            <p className="admin-gradient-text mt-2 text-3xl font-bold">
              {totalPurchases}
            </p>
          </Card>

          <Card className="admin-stat-card">
            <p className="text-sm text-text-muted">
              إجمالي الكميات المباعة
            </p>
            <p className="mt-2 text-3xl font-bold text-status-danger">
              {totalSales}
            </p>
          </Card>

          <Card className="admin-stat-card">
            <p className="text-sm text-text-muted">
              عدد تعديلات المخزون
            </p>
            <p className="mt-2 text-3xl font-bold text-diamond-gold">
              {totalAdjustments}
            </p>
          </Card>
        </div>

        <div className="admin-panel mb-5">
          <h2 className="admin-gradient-text mb-4 text-xl font-bold">
            البحث والتصفية
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-2 block text-sm text-text-muted">
                البحث باسم المنتج
              </label>
              <Input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="اكتب اسم المنتج..."
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-text-muted">
                من تاريخ
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-text-muted">
                إلى تاريخ
              </label>
              <Input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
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
              <Button
                key={item.value}
                type="button"
                variant={filter === item.value ? "primary" : "secondary"}
                onClick={() => setFilter(item.value)}
                className="min-h-11 px-4 py-2 text-sm"
              >
                {item.label}
              </Button>
            ))}

            <Button
              type="button"
              variant="ghost"
              onClick={clearFilters}
              className="min-h-11 px-4 py-2 text-sm"
            >
              مسح الفلاتر
            </Button>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-text-muted">
          <span>نتائج البحث: {filteredMovements.length}</span>
          <span>إجمالي الحركات المسجلة: {movements.length}</span>
        </div>

        <div className="admin-panel overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-text-muted">
              جاري تحميل حركات المخزون...
            </div>
          ) : filteredMovements.length === 0 ? (
            <div className="p-10 text-center text-text-muted">
              لا توجد حركات تطابق البحث أو الفلاتر المحددة
            </div>
          ) : (
            <Table className="min-w-[850px]">
                <thead>
                  <tr>
                    <th>المنتج</th>
                    <th>نوع الحركة</th>
                    <th>الكمية</th>
                    <th>تكلفة الوحدة</th>
                    <th>ملاحظات</th>
                    <th>التاريخ</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredMovements.map((movement) => (
                    <tr
                      key={movement.id}
                      className="hover:bg-white/5"
                    >
                      <td className="font-semibold">
                        {productNames[movement.product_id] ||
                          "منتج غير معروف"}
                      </td>

                      <td>
                        <Badge
                          variant={
                            movement.movement_type === "purchase"
                              ? "available"
                              : movement.movement_type === "sale"
                                ? "danger"
                                : "gold"
                          }
                        >
                          {movementLabels[movement.movement_type] ||
                            movement.movement_type}
                        </Badge>
                      </td>

                      <td
                        className={`font-bold ${
                          Number(movement.quantity_change) > 0
                            ? "text-status-available"
                            : Number(movement.quantity_change) < 0
                              ? "text-status-danger"
                              : "text-text-muted"
                        }`}
                      >
                        {Number(movement.quantity_change) > 0 ? "+" : ""}
                        {movement.quantity_change}
                      </td>

                      <td>
                        {movement.unit_cost === null
                          ? "—"
                          : `${Number(movement.unit_cost).toLocaleString("en-US")} ل.س`}
                      </td>

                      <td className="max-w-xs text-text-muted">
                        {movement.notes || "—"}
                      </td>

                      <td className="whitespace-nowrap text-text-muted">
                        {formatDate(movement.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
            </Table>
          )}
        </div>
      </div>
    </main>
  );
}

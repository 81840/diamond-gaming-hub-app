
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Closing = {
  id: string;
  business_date: string;
  currency: string;
  total_sales: number;
  cash_sales: number;
  card_sales: number;
  sham_cash_sales: number;
  other_sales: number;
  total_expenses: number;
  net_total: number;
  notes: string | null;
  closed_at: string;
};

type CashSummary = {
  total_sales: number;
  cash_sales: number;
  card_sales: number;
  sham_cash_sales: number;
  other_sales: number;
  total_expenses: number;
  net_total: number;
};

const currency = "SYP";

const emptySummary: CashSummary = {
  total_sales: 0,
  cash_sales: 0,
  card_sales: 0,
  sham_cash_sales: 0,
  other_sales: 0,
  total_expenses: 0,
  net_total: 0,
};

function getDamascusDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Damascus",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatMoney(value: number) {
  return (
    new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 2,
    }).format(value) + " ل.س"
  );
}

function StatCard({
  title,
  value,
}: {
  title: string;
  value: number;
}) {
  return (
    <Card className="admin-stat-card">
      <p className="mb-2 text-sm text-text-muted">{title}</p>
      <p className="admin-gradient-text text-xl font-bold">
        {formatMoney(value)}
      </p>
    </Card>
  );
}

export default function CashClosingPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<CashSummary>(emptySummary);
  const [closing, setClosing] = useState<Closing | null>(null);
  const [notes, setNotes] = useState("");
  const [businessDate, setBusinessDate] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        router.replace("/login");
        return;
      }

      if (!["owner", "admin"].includes(profile.role)) {
        router.replace("/admin");
        return;
      }

      const { data, error: summaryError } = await supabase.rpc(
        "get_cash_closing_summary",
        {
          p_business_date: businessDate,
          p_currency: currency,
        }
      );

      if (summaryError) throw summaryError;

      const row = Array.isArray(data) ? data[0] : data;

      if (!row) {
        throw new Error("لم يتم إرجاع ملخص الصندوق");
      }

      const newSummary: CashSummary = {
        total_sales: Number(row.total_sales || 0),
        cash_sales: Number(row.cash_sales || 0),
        card_sales: Number(row.card_sales || 0),
        sham_cash_sales: Number(row.sham_cash_sales || 0),
        other_sales: Number(row.other_sales || 0),
        total_expenses: Number(row.total_expenses || 0),
        net_total: Number(row.net_total || 0),
      };

      setSummary(newSummary);

      if (row.closing_id) {
        setClosing({
          id: row.closing_id,
          business_date: row.business_date,
          currency: row.currency,
          ...newSummary,
          notes: row.notes ?? null,
          closed_at: row.closed_at ?? "",
        });
      } else {
        setClosing(null);
      }

      setNotes(row.notes ?? "");
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "حدث خطأ أثناء تحميل بيانات الصندوق"
      );
    } finally {
      setLoading(false);
    }
  }, [businessDate, router]);

  useEffect(() => {
    setBusinessDate(getDamascusDate());
  }, []);

  useEffect(() => {
    if (!businessDate) return;
    loadData();
  }, [businessDate, loadData]);

  const {
    total_sales: totalSales,
    cash_sales: cashSales,
    card_sales: cardSales,
    sham_cash_sales: shamSales,
    other_sales: otherSales,
    total_expenses: totalExpenses,
    net_total: netTotal,
  } = summary;

  async function closeCashRegister() {
    const confirmed = window.confirm(
      (closing
        ? "سيتم تحديث إغلاق الصندوق المحفوظ بالأرقام الحالية. هل تريد المتابعة؟"
        : "هل أنت متأكد من إغلاق صندوق اليوم؟") +
        "\n\n" +
        "إجمالي المبيعات: " + formatMoney(totalSales) + "\n" +
        "المبيعات النقدية: " + formatMoney(cashSales) + "\n" +
        "إجمالي المصروفات: " + formatMoney(totalExpenses) + "\n" +
        "الصافي: " + formatMoney(netTotal)
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "close_daily_cash_register",
        {
          p_business_date: businessDate,
          p_currency: currency,
          p_notes: notes.trim() || null,
        }
      );

      if (rpcError) throw rpcError;

      if (!data) {
        throw new Error("لم يتم إرجاع رقم عملية الإغلاق");
      }

      alert(
        closing
          ? "تم تحديث إغلاق الصندوق بنجاح"
          : "تم إغلاق الصندوق وحفظ التقرير بنجاح"
      );

      await loadData();
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "تعذر حفظ إغلاق الصندوق"
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main
        dir="rtl"
        className="admin-shell admin-safe-bottom min-h-screen p-8 text-center text-foreground"
      >
        جاري تحميل بيانات الصندوق...
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom min-h-screen px-4 py-6 text-foreground sm:px-7 lg:px-10 lg:py-10"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-diamond-gold/20 pb-6">
          <div>
            <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
              DIAMOND GAMING HUB
            </p>
            <h1 className="admin-gradient-text text-2xl font-bold sm:text-3xl">
              إغلاق الصندوق اليومي
            </h1>
            <p className="mt-2 text-sm text-text-muted">
              التاريخ: {businessDate}
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            onClick={() => router.push("/admin")}
          >
            العودة للوحة الإدارة
          </Button>
        </div>

        {error && (
          <div className="rounded-xl border border-status-danger/30 bg-status-danger/10 p-4 text-status-danger">
            {error}
          </div>
        )}

        {closing && (
          <div className="rounded-xl border border-status-available/30 bg-status-available/10 p-4 text-status-available">
            تم إغلاق صندوق هذا اليوم مسبقاً.
            <p className="mt-2 text-sm text-text-muted">
              وقت آخر تحديث للإغلاق:{" "}
              {closing.closed_at
                ? new Date(closing.closed_at).toLocaleString("ar-SY", {
                    timeZone: "Asia/Damascus",
                  })
                : "غير متوفر"}
            </p>
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard title="إجمالي المبيعات" value={totalSales} />
          <StatCard title="المبيعات النقدية" value={cashSales} />
          <StatCard title="مبيعات البطاقة" value={cardSales} />
          <StatCard title="مبيعات شام كاش" value={shamSales} />
          <StatCard title="طرق دفع أخرى" value={otherSales} />
          <StatCard title="إجمالي المصروفات" value={totalExpenses} />
        </section>

        <section className="admin-panel">
          <h2 className="admin-gradient-text mb-4 text-lg font-bold">
            ملخص الصندوق
          </h2>

          <div className="flex items-center justify-between border-b border-diamond-gold/15 py-3">
            <span className="text-text-muted">إجمالي المبيعات</span>
            <strong>{formatMoney(totalSales)}</strong>
          </div>

          <div className="flex items-center justify-between border-b border-diamond-gold/15 py-3">
            <span className="text-text-muted">إجمالي المصروفات</span>
            <strong className="text-status-danger">
              - {formatMoney(totalExpenses)}
            </strong>
          </div>

          <div className="flex items-center justify-between gap-4 py-4">
            <span className="font-bold">الصافي بعد المصروفات</span>
            <strong className="admin-gradient-text text-2xl font-extrabold">
              {formatMoney(netTotal)}
            </strong>
          </div>
        </section>

        <section className="admin-panel">
          <label className="mb-2 block font-semibold text-text-muted">
            ملاحظات الإغلاق (اختياري)
          </label>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="اكتب أي ملاحظات عن الصندوق..."
            rows={3}
            className="admin-input w-full rounded-[10px] border p-3 outline-none"
          />

          <Button
            type="button"
            onClick={closeCashRegister}
            disabled={saving}
            className="mt-4 min-h-14 w-full text-base disabled:cursor-not-allowed"
          >
            {saving
              ? "جاري الحفظ..."
              : closing
                ? "تحديث إغلاق الصندوق"
                : "تأكيد إغلاق الصندوق"}
          </Button>

          <p className="mt-3 text-xs text-text-muted">
            {closing
              ? "يمكنك تحديث الإغلاق عند إضافة فواتير أو مصروفات جديدة."
              : "سيتم حفظ تقرير إغلاق اليوم، ويمكن تحديثه لاحقاً عند الحاجة."}
          </p>
        </section>

        <Button
          type="button"
          variant="secondary"
          onClick={loadData}
          disabled={loading}
          className="min-h-12 w-full disabled:opacity-50"
        >
          تحديث البيانات
        </Button>
      </div>
    </main>
  );
}

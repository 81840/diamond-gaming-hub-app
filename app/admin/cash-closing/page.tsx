
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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
    <div className="rounded-xl border border-gray-700 bg-gray-900 p-4">
      <p className="mb-2 text-sm text-gray-400">{title}</p>
      <p className="text-xl font-bold text-white">
        {formatMoney(value)}
      </p>
    </div>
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
        className="min-h-screen bg-gray-950 p-8 text-center text-white"
      >
        جاري تحميل بيانات الصندوق...
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-gray-950 p-4 text-white md:p-8"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">
              إغلاق الصندوق اليومي
            </h1>
            <p className="mt-2 text-sm text-gray-400">
              التاريخ: {businessDate}
            </p>
          </div>

          <button
            onClick={() => router.push("/admin")}
            className="rounded-lg bg-gray-800 px-4 py-2 hover:bg-gray-700"
          >
            العودة للوحة الإدارة
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-700 bg-red-950 p-4 text-red-200">
            {error}
          </div>
        )}

        {closing && (
          <div className="rounded-xl border border-green-700 bg-green-950 p-4 text-green-200">
            تم إغلاق صندوق هذا اليوم مسبقاً.
            <p className="mt-2 text-sm">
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

        <section className="rounded-xl border border-gray-700 bg-gray-900 p-5">
          <h2 className="mb-4 text-lg font-bold">ملخص الصندوق</h2>

          <div className="flex items-center justify-between border-b border-gray-700 py-3">
            <span className="text-gray-300">إجمالي المبيعات</span>
            <strong>{formatMoney(totalSales)}</strong>
          </div>

          <div className="flex items-center justify-between border-b border-gray-700 py-3">
            <span className="text-gray-300">إجمالي المصروفات</span>
            <strong className="text-red-400">
              - {formatMoney(totalExpenses)}
            </strong>
          </div>

          <div className="flex items-center justify-between py-4">
            <span className="font-bold">الصافي بعد المصروفات</span>
            <strong className="text-2xl text-green-400">
              {formatMoney(netTotal)}
            </strong>
          </div>
        </section>

        <section className="rounded-xl border border-gray-700 bg-gray-900 p-5">
          <label className="mb-2 block font-semibold">
            ملاحظات الإغلاق (اختياري)
          </label>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="اكتب أي ملاحظات عن الصندوق..."
            rows={3}
            className="w-full rounded-lg border border-gray-700 bg-gray-950 p-3 text-white outline-none focus:border-blue-500"
          />

          <button
            onClick={closeCashRegister}
            disabled={saving}
            className="mt-4 w-full rounded-lg bg-blue-600 px-5 py-3 font-bold hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving
              ? "جاري الحفظ..."
              : closing
                ? "تحديث إغلاق الصندوق"
                : "تأكيد إغلاق الصندوق"}
          </button>

          <p className="mt-3 text-xs text-gray-400">
            {closing
              ? "يمكنك تحديث الإغلاق عند إضافة فواتير أو مصروفات جديدة."
              : "سيتم حفظ تقرير إغلاق اليوم، ويمكن تحديثه لاحقاً عند الحاجة."}
          </p>
        </section>

        <button
          onClick={loadData}
          disabled={loading}
          className="w-full rounded-lg bg-gray-800 px-5 py-3 font-semibold hover:bg-gray-700 disabled:opacity-50"
        >
          تحديث البيانات
        </button>
      </div>
    </main>
  );
}

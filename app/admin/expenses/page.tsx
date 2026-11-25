
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table } from "@/components/ui/table";

type Expense = {
  id: string;
  title: string;
  category: string | null;
  amount: number;
  currency: string;
  notes: string | null;
  created_at: string;
};

export default function ExpensesPage() {
  const router = useRouter();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("SYP");
  const [notes, setNotes] = useState("");

  const loadExpenses = useCallback(async () => {
    setError("");
    setRefreshing(true);

    try {
      const { data, error: requestError } = await supabase.rpc(
        "get_expenses_history"
      );

      if (requestError) {
        console.error("Expenses history error:", requestError);
        throw requestError;
      }

      setExpenses((data || []) as Expense[]);
    } catch (err) {
      console.error("Expenses history error:", err);

      const message =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "تعذر تحميل سجل المصروفات.";

      setError("خطأ تحميل المصروفات: " + message);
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

        if (
          profileError ||
          !profile ||
          !["owner", "admin"].includes(profile.role)
        ) {
          router.replace("/admin");
          return;
        }

        await loadExpenses();
      } catch (err) {
        console.error("Expenses initialization error:", err);

        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "تعذر الاتصال بقاعدة البيانات."
          );
          setLoading(false);
        }
      }
    }

    initialize();

    return () => {
      mounted = false;
    };
  }, [router, loadExpenses]);

  async function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const numericAmount = Number(amount);

    if (!title.trim()) {
      setError("يرجى كتابة عنوان المصروف.");
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("يرجى إدخال مبلغ صحيح أكبر من صفر.");
      return;
    }

    if (!currency.trim()) {
      setError("يرجى تحديد العملة.");
      return;
    }

    setSaving(true);

    try {
      const { error: requestError } = await supabase.rpc("add_expense", {
        p_title: title.trim(),
        p_category: category.trim() || null,
        p_amount: numericAmount,
        p_currency: currency.trim(),
        p_notes: notes.trim() || null,
      });

      if (requestError) {
        console.error("Add expense error:", requestError);
        throw requestError;
      }

      setTitle("");
      setCategory("");
      setAmount("");
      setNotes("");
      setSuccess("تم تسجيل المصروف بنجاح.");

      await loadExpenses();
    } catch (err) {
      console.error("Add expense error:", err);

      const message =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "حدث خطأ أثناء تسجيل المصروف.";

      setError("خطأ تسجيل المصروف: " + message);
    } finally {
      setSaving(false);
    }
  }

  function formatMoney(value: number, currencyCode: string) {
    return `${Number(value).toLocaleString("en-US")} ${currencyCode}`;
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

  const totals = expenses.reduce<Record<string, number>>((result, expense) => {
    result[expense.currency] =
      (result[expense.currency] || 0) + Number(expense.amount);
    return result;
  }, {});

  if (loading) {
    return (
      <main dir="rtl" className="admin-shell admin-safe-bottom min-h-screen px-4 py-10 text-foreground">
        <div className="admin-panel mx-auto max-w-6xl text-center text-text-muted">
          جاري تحميل صفحة المصروفات...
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
            إدارة المصروفات
          </h1>
          <p className="mt-3 leading-7 text-text-muted">
            تسجيل المصروفات ومراجعة سجلها
          </p>
        </header>

        {error && (
          <div className="mb-5 break-words rounded-xl border border-status-danger/30 bg-status-danger/10 p-4 text-status-danger">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-xl border border-status-available/30 bg-status-available/10 p-4 text-status-available">
            {success}
          </div>
        )}

        <Card className="mb-7">
          <h2 className="admin-gradient-text mb-5 text-xl font-bold">
            تسجيل مصروف جديد
          </h2>

        <form onSubmit={saveExpense} className="grid gap-4">
          <label className="grid gap-2 text-sm font-medium text-text-muted">
            عنوان المصروف *
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: فاتورة كهرباء"
              required
            />
          </label>

          <label className="grid gap-2 text-sm font-medium text-text-muted">
            التصنيف
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="مثلاً: كهرباء، إنترنت، صيانة"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              المبلغ *
              <Input
                type="number"
                min="0.01"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="أدخل المبلغ"
                required
              />
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted">
              العملة *
              <Input
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                placeholder="SYP"
                required
              />
            </label>
          </div>

          <label className="grid gap-2 text-sm font-medium text-text-muted">
            ملاحظات
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات إضافية (اختياري)"
              rows={3}
              className="admin-input w-full rounded-[10px] border p-3"
            />
          </label>

          <Button
            type="submit"
            disabled={saving}
            className="min-h-12 w-full sm:w-auto"
          >
            {saving ? "جاري تسجيل المصروف..." : "حفظ المصروف"}
          </Button>
        </form>
        </Card>

        <section className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Card className="admin-stat-card">
            <p className="text-sm text-text-muted">عدد المصروفات المعروضة</p>
            <h2 className="admin-gradient-text mt-2 text-3xl font-bold">
              {expenses.length}
            </h2>
          </Card>

          {Object.entries(totals).map(([code, total]) => (
            <Card key={code} className="admin-stat-card">
              <p className="text-sm text-text-muted">
                إجمالي المصروفات - {code}
              </p>
              <h2 className="admin-gradient-text mt-2 text-xl font-bold">
                {formatMoney(total, code)}
              </h2>
            </Card>
          ))}
        </section>

        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <h2 className="admin-gradient-text text-2xl font-bold">
            سجل المصروفات
          </h2>
          <Button
            type="button"
            variant="secondary"
            onClick={loadExpenses}
            disabled={refreshing}
          >
            {refreshing ? "جاري التحديث..." : "تحديث السجل"}
          </Button>
        </div>

        <section>
          {expenses.length === 0 ? (
            <Card className="text-center text-text-muted">
              لا توجد مصروفات مسجلة حالياً.
            </Card>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>المصروف</th>
                  <th>التصنيف</th>
                  <th>المبلغ</th>
                  <th>ملاحظات</th>
                  <th>التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td className="font-semibold text-foreground">
                      {expense.title}
                    </td>
                    <td>{expense.category || "غير محدد"}</td>
                    <td className="font-bold text-diamond-gold">
                      {formatMoney(Number(expense.amount), expense.currency)}
                    </td>
                    <td className="max-w-xs text-text-muted">
                      {expense.notes || "—"}
                    </td>
                    <td className="whitespace-nowrap text-text-muted">
                      {formatDate(expense.created_at)}
                    </td>
                  </tr>
                ))}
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

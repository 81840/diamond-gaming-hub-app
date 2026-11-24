
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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

  const inputStyle = {
    width: "100%",
    padding: 12,
    border: "1px solid #888",
    borderRadius: 8,
    background: "transparent",
    color: "inherit",
    boxSizing: "border-box" as const,
  };

  if (loading) {
    return (
      <main dir="rtl" style={{ padding: 25 }}>
        جاري تحميل صفحة المصروفات...
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      style={{
        maxWidth: 1100,
        margin: "auto",
        padding: 24,
        minHeight: "100vh",
      }}
    >
      <header style={{ marginBottom: 25 }}>
        <h1>DIAMOND GAMING HUB</h1>
        <h2>إدارة المصروفات</h2>
        <p>تسجيل المصروفات ومراجعة سجلها</p>
      </header>

      {error && (
        <div
          style={{
            border: "1px solid #dc2626",
            borderRadius: 8,
            padding: 14,
            marginBottom: 15,
            color: "#dc2626",
            overflowWrap: "anywhere",
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          style={{
            border: "1px solid #16a34a",
            borderRadius: 8,
            padding: 14,
            marginBottom: 15,
            color: "#16a34a",
          }}
        >
          {success}
        </div>
      )}

      <section
        style={{
          border: "1px solid #888",
          borderRadius: 12,
          padding: 20,
          marginBottom: 25,
        }}
      >
        <h2>تسجيل مصروف جديد</h2>

        <form onSubmit={saveExpense} style={{ display: "grid", gap: 14 }}>
          <label>
            عنوان المصروف *
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: فاتورة كهرباء"
              required
              style={inputStyle}
            />
          </label>

          <label>
            التصنيف
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="مثلاً: كهرباء، إنترنت، صيانة"
              style={inputStyle}
            />
          </label>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 14,
            }}
          >
            <label>
              المبلغ *
              <input
                type="number"
                min="0.01"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="أدخل المبلغ"
                required
                style={inputStyle}
              />
            </label>

            <label>
              العملة *
              <input
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                placeholder="SYP"
                required
                style={inputStyle}
              />
            </label>
          </div>

          <label>
            ملاحظات
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات إضافية (اختياري)"
              rows={3}
              style={inputStyle}
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            style={{
              padding: 14,
              borderRadius: 8,
              cursor: saving ? "not-allowed" : "pointer",
              fontWeight: "bold",
            }}
          >
            {saving ? "جاري تسجيل المصروف..." : "حفظ المصروف"}
          </button>
        </form>
      </section>

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 15,
          marginBottom: 25,
        }}
      >
        <article
          style={{ border: "1px solid #888", borderRadius: 10, padding: 18 }}
        >
          <h3>عدد المصروفات المعروضة</h3>
          <h2>{expenses.length}</h2>
        </article>

        {Object.entries(totals).map(([code, total]) => (
          <article
            key={code}
            style={{ border: "1px solid #888", borderRadius: 10, padding: 18 }}
          >
            <h3>إجمالي المصروفات - {code}</h3>
            <h2>{formatMoney(total, code)}</h2>
          </article>
        ))}
      </section>

      <div style={{ marginBottom: 20 }}>
        <button
          onClick={loadExpenses}
          disabled={refreshing}
          style={{ padding: 12, cursor: "pointer" }}
        >
          {refreshing ? "جاري التحديث..." : "تحديث السجل"}
        </button>
      </div>

      <section>
        <h2>سجل المصروفات</h2>

        {expenses.length === 0 ? (
          <p>لا توجد مصروفات مسجلة حالياً.</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {expenses.map((expense) => (
              <article
                key={expense.id}
                style={{
                  border: "1px solid #888",
                  borderRadius: 10,
                  padding: 18,
                  display: "grid",
                  gap: 8,
                }}
              >
                <h3>{expense.title}</h3>
                <p>التصنيف: {expense.category || "غير محدد"}</p>
                <h3>
                  المبلغ: {formatMoney(Number(expense.amount), expense.currency)}
                </h3>
                <p>التاريخ: {formatDate(expense.created_at)}</p>
                {expense.notes && <p>ملاحظات: {expense.notes}</p>}
              </article>
            ))}
          </div>
        )}
      </section>

      <button
        onClick={() => router.push("/admin")}
        style={{ padding: 12, marginTop: 25, cursor: "pointer" }}
      >
        العودة إلى لوحة الإدارة
      </button>
    </main>
  );
}

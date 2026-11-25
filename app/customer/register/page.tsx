"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { DiamondLogo } from "@/components/ui/diamond-logo";
import { Input } from "@/components/ui/input";

export default function CustomerRegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSuccess(false);

    if (!fullName.trim() || !email.trim() || !password) {
      setMessage("يرجى تعبئة جميع الحقول.");
      return;
    }

    if (password.length < 8) {
      setMessage("كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("كلمتا المرور غير متطابقتين.");
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            account_type: "customer",
            full_name: fullName.trim(),
          },
        },
      });

      if (error) throw error;

      if (data.session) {
        router.replace("/customer");
        return;
      }

      setSuccess(true);
      setMessage(
        "تم إنشاء الحساب. تحقق من بريدك الإلكتروني إذا طُلب منك تأكيد الحساب، ثم سجّل الدخول."
      );
    } catch (error: unknown) {
      setMessage(
        error instanceof Error
          ? error.message
          : "حدث خطأ أثناء إنشاء الحساب."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom flex min-h-screen items-center justify-center px-4 py-10 text-foreground sm:px-6"
    >
      <div className="admin-panel w-full max-w-md p-6 sm:p-8">
        <Link
          href="/"
          className="inline-flex min-h-11 w-full items-center justify-center text-center text-sm text-text-muted hover:text-diamond-gold"
        >
          العودة إلى الرئيسية
        </Link>

        <div className="mt-6 flex flex-col items-center text-center">
          <DiamondLogo className="h-auto w-24 drop-shadow-[0_0_16px_rgba(212,164,49,0.28)]" />
          <h1 className="admin-gradient-text mt-3 text-3xl font-extrabold tracking-[0.16em]">
            DIAMOND
          </h1>
          <p className="mt-2 text-xs tracking-[0.5em] text-text-muted">
            GAMING HUB
          </p>
        </div>

        <h2 className="mt-7 text-center text-2xl font-bold">
          إنشاء حساب زبون
        </h2>
        <p className="mt-3 text-center text-sm leading-7 text-text-muted">
          أنشئ حسابك لتتمكن من حجز الأجهزة ومتابعة نقاطك.
        </p>

        <form onSubmit={handleSubmit} className="mt-7 grid gap-5">
          <div>
            <label htmlFor="customer-register-name" className="mb-2 block text-sm font-semibold text-text-muted">الاسم الكامل</label>
            <Input
              id="customer-register-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
              required
              className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
              placeholder="أدخل اسمك الكامل"
            />
          </div>

          <div>
            <label htmlFor="customer-register-email" className="mb-2 block text-sm font-semibold text-text-muted">البريد الإلكتروني</label>
            <Input
              id="customer-register-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
              placeholder="name@example.com"
              dir="ltr"
            />
          </div>

          <div>
            <label htmlFor="customer-register-password" className="mb-2 block text-sm font-semibold text-text-muted">كلمة المرور</label>
            <Input
              id="customer-register-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
              className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
              placeholder="8 أحرف على الأقل"
            />
          </div>

          <div>
            <label htmlFor="customer-register-confirm-password" className="mb-2 block text-sm font-semibold text-text-muted">تأكيد كلمة المرور</label>
            <Input
              id="customer-register-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
              className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
              placeholder="أعد كتابة كلمة المرور"
            />
          </div>

          {message && (
            <div role={success ? "status" : "alert"} className={`break-words rounded-xl border p-4 text-sm leading-7 ${
              success
                ? "border-status-available/40 bg-status-available/10 text-status-available"
                : "border-status-danger/40 bg-status-danger/10 text-status-danger"
            }`}>
              {message}
            </div>
          )}

          <Button
            type="submit"
            disabled={loading}
            className="min-h-14 w-full rounded-xl px-5 py-3 text-base disabled:opacity-50"
          >
            {loading ? "جارٍ إنشاء الحساب..." : "إنشاء الحساب"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-text-muted">
          لديك حساب بالفعل؟{" "}
          <Link href="/customer/login" className="inline-flex min-h-11 items-center font-bold text-diamond-gold hover:underline">
            تسجيل الدخول
          </Link>
        </p>
      </div>
    </main>
  );
}
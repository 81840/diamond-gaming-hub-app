"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { DiamondLogo } from "@/components/ui/diamond-logo";
import { Input } from "@/components/ui/input";

export default function CustomerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) throw loginError;

      const { data, error: profileError } = await supabase.rpc(
        "get_my_customer_profile"
      );

      if (profileError || !data || data.length === 0) {
        await supabase.auth.signOut();
        setMessage(
          "هذا الحساب ليس حساب زبون. إذا كنت من الإدارة أو الموظفين، استخدم صفحة دخول الإدارة."
        );
        return;
      }

      router.replace("/customer");
    } catch (error: unknown) {
      setMessage(
        error instanceof Error
          ? error.message
          : "تعذر تسجيل الدخول. تحقق من بياناتك."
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
          دخول الزبائن
        </h2>
        <p className="mt-3 text-center text-sm leading-7 text-text-muted">
          سجّل الدخول لمتابعة حسابك وحجوزاتك ونقاطك.
        </p>

        <form onSubmit={handleSubmit} className="mt-7 grid gap-5">
          <div>
            <label htmlFor="customer-login-email" className="mb-2 block text-sm font-semibold text-text-muted">
              البريد الإلكتروني
            </label>
            <Input
              id="customer-login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              dir="ltr"
              className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label htmlFor="customer-login-password" className="mb-2 block text-sm font-semibold text-text-muted">
              كلمة المرور
            </label>
            <Input
              id="customer-login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
              placeholder="أدخل كلمة المرور"
            />
          </div>

          {message && (
            <div
              role="alert"
              className="break-words rounded-xl border border-status-danger/40 bg-status-danger/10 p-4 text-sm leading-7 text-status-danger"
            >
              {message}
            </div>
          )}

          <Button
            type="submit"
            disabled={loading}
            className="min-h-14 w-full rounded-xl px-5 py-3 text-base disabled:opacity-50"
          >
            {loading ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-text-muted">
          ليس لديك حساب؟{" "}
          <Link href="/customer/register" className="inline-flex min-h-11 items-center font-bold text-diamond-gold hover:underline">
            إنشاء حساب جديد
          </Link>
        </p>

        <div className="mt-6 border-t border-diamond-gold/20 pt-5 text-center">
          <Link href="/login" className="inline-flex min-h-11 items-center text-sm text-text-muted hover:text-diamond-gold hover:underline">
            دخول المالك والإدارة والموظفين
          </Link>
        </div>
      </div>
    </main>
  );
}
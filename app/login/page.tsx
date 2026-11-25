
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { DiamondLogo } from "@/components/ui/diamond-logo";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        throw new Error("فشل تسجيل الدخول: " + loginError.message);
      }

      if (!data.user) {
        throw new Error("لم يتم العثور على بيانات الحساب.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .single();

      if (profileError) {
        throw new Error("تم تسجيل الدخول، لكن تعذر قراءة الصلاحيات: " + profileError.message);
      }

      if (!profile || !["owner", "admin", "cashier"].includes(profile.role)) {
        await supabase.auth.signOut();
        throw new Error("هذا الحساب غير مخوّل لدخول لوحة الإدارة.");
      }

      router.replace("/admin");
      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "حدث خطأ غير معروف أثناء تسجيل الدخول."
      );
      setLoading(false);
    }
  }

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom flex min-h-screen items-center justify-center px-4 py-10 text-foreground sm:px-6"
    >
      <form
        onSubmit={handleLogin}
        className="admin-panel grid w-full max-w-md gap-5 p-6 sm:gap-6 sm:p-8"
      >
        <div className="flex flex-col items-center text-center">
          <DiamondLogo className="h-auto w-24 drop-shadow-[0_0_16px_rgba(212,164,49,0.28)]" />
          <h1 className="admin-gradient-text mt-3 text-3xl font-extrabold tracking-[0.16em]">
            DIAMOND
          </h1>
          <p className="mt-2 text-xs tracking-[0.5em] text-text-muted">
            GAMING HUB
          </p>
        </div>

        <div className="text-center">
          <h2 className="text-xl font-bold text-foreground sm:text-2xl">
            تسجيل دخول الإدارة
          </h2>
          <p className="mt-2 text-sm text-text-muted">
            أدخل بيانات حسابك للمتابعة.
          </p>
        </div>

        <label className="grid gap-2 text-sm font-semibold text-text-muted">
          البريد الإلكتروني
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            dir="ltr"
            placeholder="example@email.com"
            className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
          />
        </label>

        <label className="grid gap-2 text-sm font-semibold text-text-muted">
          كلمة المرور
          <Input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="أدخل كلمة المرور"
            className="admin-input min-h-14 w-full rounded-[10px] border px-4 py-3 text-base outline-none"
          />
        </label>

        {error && (
          <p
            role="alert"
            className="break-words rounded-xl border border-status-danger/40 bg-status-danger/10 p-4 text-sm leading-7 text-status-danger"
          >
            {error}
          </p>
        )}

        <Button
          type="submit"
          disabled={loading}
          className="min-h-14 w-full rounded-xl px-5 py-3 text-base disabled:cursor-wait disabled:opacity-60"
        >
          {loading ? "جاري تسجيل الدخول..." : "دخول"}
        </Button>
      </form>
    </main>
  );
}

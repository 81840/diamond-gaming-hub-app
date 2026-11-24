"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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
    <main dir="rtl" className="flex min-h-screen items-center justify-center bg-[#090A12] px-4 py-10 text-white">
      <div className="w-full max-w-md rounded-3xl border border-[#393044] bg-[#151625] p-7 shadow-2xl md:p-9">
        <Link href="/" className="block text-center text-sm text-gray-400 hover:text-[#F5C451]">
          العودة إلى الرئيسية
        </Link>

        <h1 className="mt-7 text-center text-3xl font-black text-[#F5C451]">
          DIAMOND
        </h1>
        <p className="mt-2 text-center text-sm tracking-[4px] text-purple-300">
          GAMING HUB
        </p>

        <h2 className="mt-8 text-center text-2xl font-black">
          دخول الزبائن
        </h2>
        <p className="mt-3 text-center text-sm text-gray-400">
          سجّل الدخول لمتابعة حسابك وحجوزاتك ونقاطك.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-bold">
              البريد الإلكتروني
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              dir="ltr"
              className="w-full rounded-xl border border-[#45405A] bg-[#090A12] px-4 py-3 outline-none focus:border-[#F5C451]"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-bold">
              كلمة المرور
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="w-full rounded-xl border border-[#45405A] bg-[#090A12] px-4 py-3 outline-none focus:border-[#F5C451]"
              placeholder="أدخل كلمة المرور"
            />
          </div>

          {message && (
            <div className="rounded-xl border border-red-800 bg-red-950/40 p-3 text-sm leading-7 text-red-300">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-l from-[#F5B82E] to-[#FFE08A] py-4 font-black text-[#241A2C] transition hover:opacity-90 disabled:opacity-50"
          >
            {loading ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}
          </button>
        </form>

        <p className="mt-7 text-center text-sm text-gray-400">
          ليس لديك حساب؟{" "}
          <Link href="/customer/register" className="font-bold text-[#F5C451] hover:underline">
            إنشاء حساب جديد
          </Link>
        </p>

        <div className="mt-6 border-t border-[#393044] pt-5 text-center">
          <Link href="/login" className="text-sm text-purple-300 hover:underline">
            دخول المالك والإدارة والموظفين
          </Link>
        </div>
      </div>
    </main>
  );
}
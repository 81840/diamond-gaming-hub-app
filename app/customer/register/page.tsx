"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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
          إنشاء حساب زبون
        </h2>
        <p className="mt-3 text-center text-sm text-gray-400">
          أنشئ حسابك لتتمكن من حجز الأجهزة ومتابعة نقاطك.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-bold">الاسم الكامل</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
              required
              className="w-full rounded-xl border border-[#45405A] bg-[#090A12] px-4 py-3 outline-none focus:border-[#F5C451]"
              placeholder="أدخل اسمك الكامل"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-bold">البريد الإلكتروني</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="w-full rounded-xl border border-[#45405A] bg-[#090A12] px-4 py-3 outline-none focus:border-[#F5C451]"
              placeholder="name@example.com"
              dir="ltr"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-bold">كلمة المرور</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
              className="w-full rounded-xl border border-[#45405A] bg-[#090A12] px-4 py-3 outline-none focus:border-[#F5C451]"
              placeholder="8 أحرف على الأقل"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-bold">تأكيد كلمة المرور</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
              className="w-full rounded-xl border border-[#45405A] bg-[#090A12] px-4 py-3 outline-none focus:border-[#F5C451]"
              placeholder="أعد كتابة كلمة المرور"
            />
          </div>

          {message && (
            <div className={`rounded-xl border p-3 text-sm leading-7 ${
              success
                ? "border-green-700 bg-green-950/40 text-green-300"
                : "border-red-800 bg-red-950/40 text-red-300"
            }`}>
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-l from-[#F5B82E] to-[#FFE08A] py-4 font-black text-[#241A2C] transition hover:opacity-90 disabled:opacity-50"
          >
            {loading ? "جارٍ إنشاء الحساب..." : "إنشاء الحساب"}
          </button>
        </form>

        <p className="mt-7 text-center text-sm text-gray-400">
          لديك حساب بالفعل؟{" "}
          <Link href="/customer/login" className="font-bold text-[#F5C451] hover:underline">
            تسجيل الدخول
          </Link>
        </p>
      </div>
    </main>
  );
}
import Link from "next/link";

export default function Home() {
  return (
    <main dir="rtl" className="min-h-screen overflow-hidden bg-[#090A12] text-white">
      <header className="flex flex-wrap items-center justify-between gap-5 border-b border-[#393044] bg-[#10111D] px-6 py-5 md:px-12">
        <div>
          <h1 className="text-3xl font-black tracking-[3px] text-[#F5C451]">
            DIAMOND
          </h1>
          <p className="mt-1 text-xs tracking-[5px] text-purple-300">
            GAMING HUB
          </p>
        </div>

        <Link
          href="/login"
          className="rounded-xl border border-[#65539A] px-5 py-3 text-sm font-bold text-purple-200 transition hover:bg-purple-900/30"
        >
          دخول الإدارة
        </Link>
      </header>

      <section className="mx-auto flex max-w-6xl flex-col items-center px-6 py-20 text-center md:py-28">
        <div className="mb-6 rounded-full border border-[#8061B5] bg-purple-950/40 px-5 py-2 text-sm text-purple-200">
          مرحباً بك في عالم DIAMOND
        </div>

        <h2 className="max-w-4xl text-4xl font-black leading-tight md:text-6xl">
          عِش تجربة اللعب
          <span className="block bg-gradient-to-l from-[#FFE08A] via-[#F5C451] to-purple-400 bg-clip-text text-transparent">
            بطريقة مختلفة
          </span>
        </h2>

        <p className="mt-7 max-w-2xl text-base leading-8 text-gray-300 md:text-lg">
          احجز جهازك بسهولة، تابع حجوزاتك، واجمع نقاط الولاء مع كل تجربة لعب
          في DIAMOND GAMING HUB.
        </p>

        <div className="mt-10 flex w-full max-w-xl flex-col justify-center gap-4 sm:flex-row">
          <Link
            href="/customer/register"
            className="rounded-xl bg-gradient-to-l from-[#F5B82E] to-[#FFE08A] px-8 py-4 font-black text-[#241A2C] shadow-lg shadow-yellow-500/10 transition hover:scale-105"
          >
            إنشاء حساب جديد
          </Link>

          <Link
            href="/customer/login"
            className="rounded-xl border border-purple-400 bg-purple-950/40 px-8 py-4 font-bold text-white transition hover:bg-purple-900/60"
          >
            تسجيل دخول الزبائن
          </Link>
        </div>

        <div className="mt-20 grid w-full grid-cols-1 gap-5 text-right sm:grid-cols-3">
          <div className="rounded-2xl border border-[#34304B] bg-[#151625] p-7">
            <div className="text-3xl">🎮</div>
            <h3 className="mt-4 text-xl font-black text-[#F5C451]">
              حجز الأجهزة
            </h3>
            <p className="mt-3 text-sm leading-7 text-gray-400">
              اختر جهازك والموعد المناسب واحجز جلستك بسهولة.
            </p>
          </div>

          <div className="rounded-2xl border border-[#34304B] bg-[#151625] p-7">
            <div className="text-3xl">⭐</div>
            <h3 className="mt-4 text-xl font-black text-purple-300">
              نقاط الولاء
            </h3>
            <p className="mt-3 text-sm leading-7 text-gray-400">
              تابع نقاطك ومكافآتك من حسابك الشخصي.
            </p>
          </div>

          <div className="rounded-2xl border border-[#34304B] bg-[#151625] p-7">
            <div className="text-3xl">📅</div>
            <h3 className="mt-4 text-xl font-black text-sky-300">
              متابعة حجوزاتك
            </h3>
            <p className="mt-3 text-sm leading-7 text-gray-400">
              اعرف مواعيد حجوزاتك وحالتها في أي وقت.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#34304B] px-6 py-8 text-center">
        <p className="font-black tracking-[3px] text-[#F5C451]">
          DIAMOND GAMING HUB
        </p>
        <p className="mt-3 text-xs text-gray-500">
          PLAY • COMPETE • WIN
        </p>
        <p className="mt-5 text-xs text-gray-600">
          © 2026 DIAMOND GAMING HUB
        </p>
      </footer>
    </main>
  );
}
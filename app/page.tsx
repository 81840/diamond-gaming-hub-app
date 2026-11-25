import Link from "next/link";
import { DiamondLogo } from "@/components/ui/diamond-logo";

export default function Home() {
  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom flex min-h-screen flex-col px-5 py-8 text-foreground sm:px-8 sm:py-12"
    >
      <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center py-14 text-center sm:py-20">
        <div className="mb-7 flex flex-col items-center">
          <DiamondLogo className="h-auto w-28 drop-shadow-[0_0_18px_rgba(212,164,49,0.3)] sm:w-32" />
          <h1 className="admin-gradient-text mt-4 text-3xl font-extrabold tracking-[0.16em] sm:text-4xl">
            DIAMOND
          </h1>
          <p className="mt-2 text-xs tracking-[0.5em] text-text-muted sm:text-sm">
            GAMING HUB
          </p>
        </div>

        <p className="max-w-xl text-lg leading-8 text-text-muted sm:text-xl">
          مساحة تجمعك بتجربة اللعب.
        </p>

        <div className="mt-10 grid w-full max-w-3xl gap-5 sm:grid-cols-2">
          <article className="admin-panel flex flex-col items-center text-center">
            <h2 className="admin-gradient-text text-2xl font-bold">
              الموظفون
            </h2>
            <p className="mt-3 text-sm leading-7 text-text-muted">
              الدخول إلى لوحة الإدارة.
            </p>
            <Link
              href="/login"
              className="admin-button admin-button-primary mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl px-5 py-3 font-bold"
            >
              دخول الموظفين
            </Link>
          </article>

          <article className="admin-panel flex flex-col items-center text-center">
            <h2 className="admin-gradient-text text-2xl font-bold">الزبائن</h2>
            <p className="mt-3 text-sm leading-7 text-text-muted">
              الدخول إلى حسابك.
            </p>
            <Link
              href="/customer/login"
              className="admin-button admin-button-primary mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl px-5 py-3 font-bold"
            >
              دخول الزبائن
            </Link>
          </article>
        </div>
      </section>

      <footer className="border-t border-diamond-gold/20 pt-5 text-center text-xs text-text-muted">
        DIAMOND GAMING HUB
      </footer>
    </main>
  );
}

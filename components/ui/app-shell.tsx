import type { ReactNode } from "react";
import { DiamondLogo } from "@/components/ui/diamond-logo";

type UserRole = "owner" | "admin" | "cashier";

type AppShellProps = {
  name: string;
  role: UserRole;
  navigation: ReactNode;
  children: ReactNode;
};

export function AppShell({ name, role, navigation, children }: AppShellProps) {
  const roleLabel =
    role === "owner" ? "المالك" : role === "admin" ? "مدير" : "كاشير";

  return (
    <div className="admin-shell min-h-screen font-sans text-foreground">
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-72 flex-col border-s border-diamond-gold/20 bg-black/20 px-5 py-7 backdrop-blur-lg lg:flex">
        <div className="mb-10 flex flex-col items-center border-b border-diamond-gold/20 pb-6 text-center">
          <DiamondLogo className="admin-brand-logo" />
          <p className="admin-brand-name admin-gradient-text mt-2 text-xl">
            DIAMOND
          </p>
          <p className="admin-brand-subtitle mt-1 text-[0.6rem]">
            GAMING HUB
          </p>
        </div>
        <p className="mb-3 px-3 text-xs font-bold text-text-muted">القائمة الرئيسية</p>
        <nav aria-label="القائمة الرئيسية" className="flex flex-col gap-2">
          {navigation}
        </nav>
        <div className="mt-auto border-t border-white/10 pt-5">
          <p className="truncate font-semibold text-foreground">{name}</p>
          <p className="mt-1 text-sm text-diamond-gold">{roleLabel}</p>
        </div>
      </aside>

      <main className="mx-auto min-h-screen w-full max-w-7xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] pt-6 sm:px-7 lg:ms-72 lg:px-10 lg:pb-10 lg:pt-10">
        {children}
      </main>

      <nav
        aria-label="التنقل الرئيسي"
        className="admin-mobile-nav fixed inset-x-0 bottom-0 z-40 flex gap-2 overflow-x-auto border-t border-diamond-gold/20 bg-[#07070a]/95 p-3 backdrop-blur-lg lg:hidden"
      >
        {navigation}
      </nav>
    </div>
  );
}

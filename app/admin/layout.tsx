"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/spinner";
import { supabase } from "@/lib/supabase";

const allowedRoles = new Set(["owner", "admin", "cashier"]);

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkAccess() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          console.error("Admin layout auth check failed:", authError);
          router.replace("/login");
          return;
        }

        if (!user) {
          router.replace("/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();

        if (profileError) {
          console.error("Admin layout profile check failed:", profileError);
        }

        if (
          profileError ||
          !profile ||
          typeof profile.role !== "string" ||
          !allowedRoles.has(profile.role)
        ) {
          const { error: signOutError } = await supabase.auth.signOut();

          if (signOutError) {
            console.error("Admin layout sign-out failed:", signOutError);
          }

          router.replace("/login");
          return;
        }

        if (active) {
          setAuthorized(true);
        }
      } catch (error) {
        console.error("Unexpected admin layout access error:", error);

        if (active) {
          router.replace("/login");
        }
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    }

    void checkAccess();

    return () => {
      active = false;
    };
  }, [router]);

  if (checking) {
    return (
      <main className="admin-shell admin-safe-bottom min-h-screen px-4 text-foreground">
        <Spinner label="جارٍ التحقق من صلاحياتك..." />
      </main>
    );
  }

  if (!authorized) return null;

  return children;
}

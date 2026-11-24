
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
      setLoading(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .single();

    if (profileError || !profile || !["owner", "admin", "cashier"].includes(profile.role)) {
      await supabase.auth.signOut();
      setError("هذا الحساب غير مخوّل لدخول لوحة الإدارة.");
      setLoading(false);
      return;
    }

    router.push("/admin");
    router.refresh();
  }

  return (
    <main dir="rtl" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
      <form onSubmit={handleLogin} style={{ width: "100%", maxWidth: 420, display: "grid", gap: 16 }}>
        <h1 style={{ textAlign: "center", fontSize: 30, fontWeight: 800 }}>
          DIAMOND GAMING HUB
        </h1>

        <h2 style={{ textAlign: "center", fontSize: 22 }}>
          تسجيل دخول الإدارة
        </h2>

        <label>البريد الإلكتروني</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="example@email.com"
          style={{ padding: 14, border: "1px solid #888", borderRadius: 8 }}
        />

        <label>كلمة المرور</label>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="أدخل كلمة المرور"
          style={{ padding: 14, border: "1px solid #888", borderRadius: 8 }}
        />

        {error && <p style={{ color: "red" }}>{error}</p>}

        <button
          type="submit"
          disabled={loading}
          style={{ padding: 14, borderRadius: 8, cursor: "pointer" }}
        >
          {loading ? "جاري تسجيل الدخول..." : "دخول"}
        </button>
      </form>
    </main>
  );
}

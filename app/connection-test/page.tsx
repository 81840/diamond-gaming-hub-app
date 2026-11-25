"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function ConnectionTest() {
  const [status, setStatus] = useState("جاري اختبار الاتصال...");

  useEffect(() => {
    async function testConnection() {
      const { error } = await supabase
        .from("connection_test")
        .select("*")
        .limit(1);

      if (error) {
        setStatus("الاتصال وصل، لكن الجدول غير موجود أو توجد مشكلة: " + error.message);
      } else {
        setStatus("الاتصال بقاعدة البيانات ناجح!");
      }
    }

    testConnection();
  }, []);

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom flex min-h-screen items-center justify-center px-4 py-10 text-foreground"
    >
      <section className="admin-panel w-full max-w-2xl">
        <h1 className="admin-gradient-text text-2xl font-bold">
          DIAMOND - Connection Test
        </h1>
        <p role="status" className="mt-4 break-words leading-7 text-text-muted">
          {status}
        </p>
      </section>
    </main>
  );
}
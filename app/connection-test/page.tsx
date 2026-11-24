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
    <main style={{ padding: 40, fontSize: 22 }}>
      <h1>DIAMOND - Connection Test</h1>
      <p>{status}</p>
    </main>
  );
}
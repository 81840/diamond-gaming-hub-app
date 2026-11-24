"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type StaffRole = "admin" | "cashier";

type StaffMember = {
  id: string;
  full_name: string;
  role: StaffRole;
  created_at: string;
  email: string | null;
  is_banned: boolean;
};

export default function UsersPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [staffLoading, setStaffLoading] = useState(false);

  const [staff, setStaff] = useState<StaffMember[]>([]);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("cashier");

  const [selectedUser, setSelectedUser] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function getAccessToken() {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    return session?.access_token || "";
  }

  async function apiRequest(
    method: "GET" | "POST" | "PATCH",
    body?: Record<string, string>
  ) {
    const token = await getAccessToken();

    if (!token) {
      router.replace("/login");
      throw new Error("انتهت جلسة الدخول، يرجى تسجيل الدخول مجدداً");
    }

    const response = await fetch("/api/admin/users", {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "حدث خطأ أثناء تنفيذ العملية");
    }

    return result;
  }

  async function loadStaff() {
    setStaffLoading(true);
    setError("");

    try {
      const result = await apiRequest("GET");
      setStaff(result.staff || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "تعذر تحميل الموظفين"
      );
    } finally {
      setStaffLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function checkOwner() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (error || profile?.role !== "owner") {
        router.replace("/admin");
        return;
      }

      if (active) {
        setChecking(false);
      }
    }

    checkOwner();

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!checking) {
      loadStaff();
    }
  }, [checking]);

  async function handleCreateUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      await apiRequest("POST", {
        full_name: fullName,
        email,
        password,
        role,
      });

      setSuccess("تم إنشاء حساب الموظف بنجاح");
      setFullName("");
      setEmail("");
      setPassword("");
      setRole("cashier");

      await loadStaff();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "تعذر إنشاء الحساب"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleChangePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!selectedUser) {
      setError("اختر الموظف أولاً");
      return;
    }

    if (newPassword.length < 8) {
      setError("كلمة المرور يجب أن تكون 8 أحرف على الأقل");
      return;
    }

    setError("");
    setSuccess("");
    setPasswordLoading(true);

    try {
      await apiRequest("PATCH", {
        user_id: selectedUser,
        action: "password",
        new_password: newPassword,
      });

      setSuccess("تم تغيير كلمة مرور الموظف بنجاح");
      setNewPassword("");
      setSelectedUser("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "تعذر تغيير كلمة المرور"
      );
    } finally {
      setPasswordLoading(false);
    }
  }

  async function handleStatusChange(member: StaffMember) {
    const action = member.is_banned ? "unban" : "ban";

    const confirmed = window.confirm(
      member.is_banned
        ? `هل تريد إعادة تفعيل حساب ${member.full_name}؟`
        : `هل تريد تعطيل حساب ${member.full_name}؟`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await apiRequest("PATCH", {
        user_id: member.id,
        action,
      });

      setSuccess(
        member.is_banned
          ? "تم تفعيل حساب الموظف بنجاح"
          : "تم تعطيل حساب الموظف بنجاح"
      );

      await loadStaff();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "تعذر تعديل حالة الحساب"
      );
    }
  }

  if (checking) {
    return (
      <main dir="rtl" style={{ padding: 30 }}>
        جارٍ التحقق من الصلاحيات...
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      style={{
        maxWidth: 900,
        margin: "auto",
        padding: 24,
        minHeight: "100vh",
      }}
    >
      <button
        type="button"
        onClick={() => router.push("/admin")}
        style={{
          padding: 10,
          cursor: "pointer",
          borderRadius: 8,
        }}
      >
        العودة إلى لوحة الإدارة
      </button>

      <h1 style={{ marginTop: 25 }}>إدارة حسابات الموظفين</h1>

      <p style={{ color: "#777" }}>
        إنشاء حسابات الموظفين، متابعة حساباتهم، وتغيير كلمات المرور
        وتعطيل الحسابات أو تفعيلها.
      </p>

      {error && (
        <p
          style={{
            color: "#991b1b",
            background: "#fee2e2",
            padding: 12,
            borderRadius: 8,
          }}
        >
          {error}
        </p>
      )}

      {success && (
        <p
          style={{
            color: "#166534",
            background: "#dcfce7",
            padding: 12,
            borderRadius: 8,
          }}
        >
          {success}
        </p>
      )}

      <section
        style={{
          marginTop: 25,
          padding: 20,
          border: "1px solid #ccc",
          borderRadius: 12,
        }}
      >
        <h2>إنشاء حساب موظف جديد</h2>

        <form
          onSubmit={handleCreateUser}
          style={{ display: "grid", gap: 12, marginTop: 15 }}
        >
          <label>الاسم الكامل</label>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            maxLength={100}
            placeholder="اسم الموظف"
            style={{ padding: 12, borderRadius: 6 }}
          />

          <label>البريد الإلكتروني</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="employee@example.com"
            style={{ padding: 12, borderRadius: 6 }}
          />

          <label>كلمة المرور</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            maxLength={128}
            placeholder="8 أحرف على الأقل"
            style={{ padding: 12, borderRadius: 6 }}
          />

          <label>صلاحية الحساب</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as StaffRole)}
            style={{ padding: 12, borderRadius: 6 }}
          >
            <option value="cashier">كاشير</option>
            <option value="admin">أدمن</option>
          </select>

          <button
            type="submit"
            disabled={loading}
            style={{
              padding: 14,
              background: "#166534",
              color: "white",
              border: "none",
              borderRadius: 8,
              cursor: loading ? "wait" : "pointer",
              fontWeight: "bold",
            }}
          >
            {loading ? "جارٍ إنشاء الحساب..." : "إنشاء حساب الموظف"}
          </button>
        </form>
      </section>

      <section
        style={{
          marginTop: 30,
          padding: 20,
          border: "1px solid #ccc",
          borderRadius: 12,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <h2>قائمة الموظفين</h2>

          <button
            type="button"
            onClick={loadStaff}
            disabled={staffLoading}
            style={{ padding: 10, cursor: "pointer" }}
          >
            {staffLoading ? "جارٍ التحديث..." : "تحديث القائمة"}
          </button>
        </div>

        {staffLoading ? (
          <p>جارٍ تحميل الموظفين...</p>
        ) : staff.length === 0 ? (
          <p style={{ color: "#777" }}>لا يوجد موظفون مسجلون حالياً.</p>
        ) : (
          <div style={{ display: "grid", gap: 12, marginTop: 15 }}>
            {staff.map((member) => (
              <article
                key={member.id}
                style={{
                  border: "1px solid #ddd",
                  borderRadius: 10,
                  padding: 15,
                  background: member.is_banned ? "#fff7ed" : "transparent",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                    gap: 12,
                  }}
                >
                  <div>
                    <h3 style={{ margin: "0 0 8px" }}>
                      {member.full_name}
                    </h3>

                    <p style={{ margin: "5px 0", color: "#666" }}>
                      {member.email || "لا يوجد بريد إلكتروني"}
                    </p>

                    <p style={{ margin: "5px 0" }}>
                      الصلاحية:{" "}
                      <strong>
                        {member.role === "admin" ? "أدمن" : "كاشير"}
                      </strong>
                    </p>

                    <p style={{ margin: "5px 0" }}>
                      الحالة:{" "}
                      <strong
                        style={{
                          color: member.is_banned ? "#b45309" : "#15803d",
                        }}
                      >
                        {member.is_banned ? "معطّل" : "نشط"}
                      </strong>
                    </p>

                    <p style={{ margin: "5px 0", color: "#777" }}>
                      تاريخ الإنشاء:{" "}
                      {new Date(member.created_at).toLocaleDateString(
                        "ar-SY"
                      )}
                    </p>
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUser(member.id);
                        setNewPassword("");
                        setError("");
                        setSuccess("");
                      }}
                      style={{
                        padding: 9,
                        borderRadius: 7,
                        cursor: "pointer",
                      }}
                    >
                      تغيير كلمة المرور
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStatusChange(member)}
                      style={{
                        padding: 9,
                        borderRadius: 7,
                        cursor: "pointer",
                        color: "white",
                        background: member.is_banned ? "#166534" : "#b91c1c",
                        border: "none",
                      }}
                    >
                      {member.is_banned ? "تفعيل الحساب" : "تعطيل الحساب"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {selectedUser && (
        <section
          style={{
            marginTop: 25,
            padding: 20,
            border: "1px solid #1d4ed8",
            borderRadius: 12,
          }}
        >
          <h2>تغيير كلمة مرور الموظف</h2>

          <form
            onSubmit={handleChangePassword}
            style={{ display: "grid", gap: 12, marginTop: 15 }}
          >
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              maxLength={128}
              placeholder="كلمة المرور الجديدة"
              style={{ padding: 12, borderRadius: 6 }}
            />

            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="submit"
                disabled={passwordLoading}
                style={{
                  padding: 12,
                  background: "#1d4ed8",
                  color: "white",
                  border: "none",
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              >
                {passwordLoading ? "جارٍ الحفظ..." : "حفظ كلمة المرور"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedUser("");
                  setNewPassword("");
                }}
                style={{ padding: 12, cursor: "pointer" }}
              >
                إلغاء
              </button>
            </div>
          </form>
        </section>
      )}
    </main>
  );
}
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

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
      <main dir="rtl" className="admin-shell admin-safe-bottom min-h-screen px-4 py-10 text-foreground">
        <div className="admin-panel mx-auto max-w-6xl text-center text-text-muted">
          جارٍ التحقق من الصلاحيات...
        </div>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="admin-shell admin-safe-bottom min-h-screen px-4 py-6 text-foreground sm:px-7 lg:px-10 lg:py-10"
    >
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-diamond-gold/20 pb-6">
          <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
            DIAMOND GAMING HUB
          </p>
          <h1 className="admin-gradient-text text-3xl font-bold sm:text-4xl">
            إدارة حسابات الموظفين
          </h1>
          <p className="mt-3 leading-7 text-text-muted">
            إنشاء حسابات الموظفين، متابعة حساباتهم، وتغيير كلمات المرور
            وتعطيل الحسابات أو تفعيلها.
          </p>
        </header>

        <Button
          type="button"
          variant="secondary"
          onClick={() => router.push("/admin")}
          className="mb-6"
        >
          العودة إلى لوحة الإدارة
        </Button>

        {error && (
          <p className="mb-4 break-words rounded-xl border border-status-danger/30 bg-status-danger/10 p-4 text-status-danger">
            {error}
          </p>
        )}

        {success && (
          <p className="mb-4 rounded-xl border border-status-available/30 bg-status-available/10 p-4 text-status-available">
            {success}
          </p>
        )}

        <Card className="mb-7">
          <h2 className="admin-gradient-text text-xl font-bold">
            إنشاء حساب موظف جديد
          </h2>

          <form onSubmit={handleCreateUser} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium text-text-muted">
              الاسم الكامل
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                maxLength={100}
                placeholder="اسم الموظف"
              />
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted">
              البريد الإلكتروني
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="employee@example.com"
              />
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted">
              كلمة المرور
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                maxLength={128}
                placeholder="8 أحرف على الأقل"
              />
            </label>

            <label className="grid gap-2 text-sm font-medium text-text-muted">
              صلاحية الحساب
              <Select
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
              >
                <option value="cashier">كاشير</option>
                <option value="admin">أدمن</option>
              </Select>
            </label>

            <Button
              type="submit"
              disabled={loading}
              className="min-h-12 w-full sm:col-span-2"
            >
              {loading ? "جارٍ إنشاء الحساب..." : "إنشاء حساب الموظف"}
            </Button>
          </form>
        </Card>

        <Card>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="admin-gradient-text text-xl font-bold">
              قائمة الموظفين
            </h2>

            <Button
              type="button"
              variant="secondary"
              onClick={loadStaff}
              disabled={staffLoading}
            >
              {staffLoading ? "جارٍ التحديث..." : "تحديث القائمة"}
            </Button>
          </div>

          {staffLoading ? (
            <p className="py-5 text-center text-text-muted">
              جارٍ تحميل الموظفين...
            </p>
          ) : staff.length === 0 ? (
            <p className="admin-empty-state p-5 text-center text-text-muted">
              لا يوجد موظفون مسجلون حالياً.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {staff.map((member) => (
                <article
                  key={member.id}
                  className={`admin-panel grid gap-4 border ${
                    member.is_banned
                      ? "border-status-danger/40"
                      : "border-diamond-gold/20"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words text-lg font-bold text-foreground">
                        {member.full_name}
                      </h3>
                      <p className="mt-1 break-all text-sm text-text-muted">
                        {member.email || "لا يوجد بريد إلكتروني"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Badge variant="gold">
                        الصلاحية: {member.role === "admin" ? "أدمن" : "كاشير"}
                      </Badge>
                      <Badge variant={member.is_banned ? "danger" : "available"}>
                        الحالة: {member.is_banned ? "معطّل" : "نشط"}
                      </Badge>
                    </div>
                  </div>

                  <p className="text-sm text-text-muted">
                    تاريخ الإنشاء:{" "}
                    {new Date(member.created_at).toLocaleDateString("ar-SY")}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setSelectedUser(member.id);
                        setNewPassword("");
                        setError("");
                        setSuccess("");
                      }}
                    >
                      تغيير كلمة المرور
                    </Button>

                    <Button
                      type="button"
                      variant={member.is_banned ? "primary" : "danger"}
                      onClick={() => handleStatusChange(member)}
                    >
                      {member.is_banned ? "تفعيل الحساب" : "تعطيل الحساب"}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </Card>

        {selectedUser && (
          <Card className="mt-6">
            <h2 className="admin-gradient-text text-xl font-bold">
              تغيير كلمة مرور الموظف
            </h2>

            <form onSubmit={handleChangePassword} className="mt-4 grid gap-4">
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                maxLength={128}
                placeholder="كلمة المرور الجديدة"
              />

              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={passwordLoading}>
                  {passwordLoading ? "جارٍ الحفظ..." : "حفظ كلمة المرور"}
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setSelectedUser("");
                    setNewPassword("");
                  }}
                >
                  إلغاء
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </main>
  );
}
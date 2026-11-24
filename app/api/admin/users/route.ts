import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

async function verifyOwner(request: Request) {
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : "";

  if (!token) {
    return { error: "يجب تسجيل الدخول أولاً", status: 401 };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

  const userClient = createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: { Authorization: `Bearer ${token}` },
    },
  });

  const { data, error } = await userClient.auth.getUser(token);

  if (error || !data.user) {
    return { error: "جلسة الدخول غير صالحة", status: 401 };
  }

  const { data: profile, error: profileError } = await userClient
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();

  if (profileError || profile?.role !== "owner") {
    return { error: "هذه العملية متاحة للمالك فقط", status: 403 };
  }

  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!secretKey) {
    return { error: "إعداد مفتاح الخدمة غير مكتمل", status: 500 };
  }

  const adminClient = createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return { adminClient };
}

// عرض جميع حسابات الأدمن والكاشير
export async function GET(request: Request) {
  try {
    const auth = await verifyOwner(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const { data: profiles, error: profilesError } =
      await auth.adminClient
        .from("profiles")
        .select("id, full_name, role, created_at")
        .in("role", ["admin", "cashier"])
        .order("created_at", { ascending: false });

    if (profilesError) {
      return NextResponse.json(
        { error: profilesError.message },
        { status: 500 }
      );
    }

    const authUsers = [];
    let page = 1;

    while (page <= 50) {
      const { data, error } =
        await auth.adminClient.auth.admin.listUsers({
          page,
          perPage: 100,
        });

      if (error) {
        return NextResponse.json(
          { error: "تعذر جلب حسابات تسجيل الدخول: " + error.message },
          { status: 500 }
        );
      }

      authUsers.push(...data.users);

      if (data.users.length < 100) {
        break;
      }

      page++;
    }

    const usersById = new Map(
      authUsers.map((user) => [user.id, user])
    );

    const staff = (profiles || []).map((profile) => {
      const authUser = usersById.get(profile.id);

      const bannedUntil = authUser?.banned_until || null;
      const isBanned =
        !!bannedUntil &&
        new Date(bannedUntil).getTime() > Date.now();

      return {
        id: profile.id,
        full_name: profile.full_name,
        role: profile.role,
        created_at: profile.created_at,
        email: authUser?.email || null,
        is_banned: isBanned,
      };
    });

    return NextResponse.json({ staff });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع أثناء جلب الموظفين" },
      { status: 500 }
    );
  }
}

// إنشاء حساب موظف جديد
export async function POST(request: Request) {
  try {
    const auth = await verifyOwner(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const fullName =
      typeof body.full_name === "string"
        ? body.full_name.trim()
        : "";

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body.password === "string"
        ? body.password
        : "";

    const role = body.role;

    if (
      !fullName ||
      fullName.length > 100 ||
      !email ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 8 ||
      password.length > 128 ||
      !["admin", "cashier"].includes(role)
    ) {
      return NextResponse.json(
        { error: "تحقق من الاسم والبريد وكلمة المرور والصلاحية" },
        { status: 400 }
      );
    }

    const { data: created, error: createError } =
      await auth.adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          account_type: "staff",
        },
      });

    if (createError || !created.user) {
      return NextResponse.json(
        { error: createError?.message || "تعذر إنشاء الحساب" },
        { status: 400 }
      );
    }

    const { error: insertError } = await auth.adminClient
      .from("profiles")
      .insert({
        id: created.user.id,
        full_name: fullName,
        role,
      });

    if (insertError) {
      await auth.adminClient.auth.admin.deleteUser(
        created.user.id
      );

      return NextResponse.json(
        { error: "تعذر حفظ بيانات الموظف: " + insertError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "تم إنشاء حساب الموظف بنجاح",
    });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء إنشاء الحساب" },
      { status: 500 }
    );
  }
}

// تغيير كلمة المرور أو تعطيل/تفعيل حساب موظف
export async function PATCH(request: Request) {
  try {
    const auth = await verifyOwner(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const userId =
      typeof body.user_id === "string"
        ? body.user_id.trim()
        : "";

    const action = body.action;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        userId
      )
    ) {
      return NextResponse.json(
        { error: "معرّف الحساب غير صالح" },
        { status: 400 }
      );
    }

    const { data: target, error: targetError } =
      await auth.adminClient
        .from("profiles")
        .select("id, role")
        .eq("id", userId)
        .maybeSingle();

    if (targetError || !target) {
      return NextResponse.json(
        { error: "لم يتم العثور على حساب الموظف" },
        { status: 404 }
      );
    }

    if (!["admin", "cashier"].includes(target.role)) {
      return NextResponse.json(
        { error: "لا يمكن تعديل هذا الحساب" },
        { status: 403 }
      );
    }

    if (action === "password") {
      const newPassword =
        typeof body.new_password === "string"
          ? body.new_password
          : "";

      if (
        newPassword.length < 8 ||
        newPassword.length > 128
      ) {
        return NextResponse.json(
          { error: "كلمة المرور يجب أن تكون بين 8 و128 حرفاً" },
          { status: 400 }
        );
      }

      const { error } =
        await auth.adminClient.auth.admin.updateUserById(
          userId,
          { password: newPassword }
        );

      if (error) {
        return NextResponse.json(
          { error: error.message },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "تم تغيير كلمة المرور بنجاح",
      });
    }

    if (action === "ban" || action === "unban") {
      const { error } =
        await auth.adminClient.auth.admin.updateUserById(
          userId,
          {
            ban_duration:
              action === "ban" ? "876000h" : "none",
          }
        );

      if (error) {
        return NextResponse.json(
          { error: error.message },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message:
          action === "ban"
            ? "تم تعطيل حساب الموظف"
            : "تم تفعيل حساب الموظف",
      });
    }

    return NextResponse.json(
      { error: "العملية المطلوبة غير معروفة" },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء تعديل حساب الموظف" },
      { status: 500 }
    );
  }
}
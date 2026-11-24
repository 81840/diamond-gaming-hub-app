
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  name: string;
  category: string | null;
  selling_price: number;
  stock_quantity: number;
  is_active: boolean;
};

type CartItem = {
  product: Product;
  quantity: number;
};

export default function POSPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [category, setCategory] = useState("الكل");
  const [search, setSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState("");

  async function loadProducts() {
    setLoading(true);

    const { data, error } = await supabase.rpc("get_pos_products");

    if (error) {
      setMessage("خطأ في تحميل المنتجات: " + error.message);
    } else {
      setProducts((data || []) as Product[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    async function checkAccess() {
      const { data: authData } = await supabase.auth.getUser();

      if (!authData.user) {
        window.location.href = "/login";
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .single();

      if (
        error ||
        !profile ||
        !["owner", "admin", "cashier"].includes(profile.role)
      ) {
        window.location.href = "/login";
        return;
      }

      await loadProducts();
    }

    checkAccess();
  }, []);

  const categories = useMemo(() => {
    return [
      "الكل",
      ...Array.from(new Set(products.map((p) => p.category || "أخرى"))),
    ];
  }, [products]);

  const filteredProducts = products.filter((product) => {
    const matchesCategory =
      category === "الكل" || (product.category || "أخرى") === category;

    const matchesSearch = product.name
      .toLowerCase()
      .includes(search.toLowerCase());

    return matchesCategory && matchesSearch;
  });

  const total = cart.reduce(
    (sum, item) => sum + item.product.selling_price * item.quantity,
    0
  );

  function addToCart(product: Product) {
    setMessage("");

    if (product.stock_quantity <= 0) {
      setMessage("هذا المنتج نفد من المخزون");
      return;
    }

    setCart((current) => {
      const existing = current.find(
        (item) => item.product.id === product.id
      );

      if (existing) {
        if (existing.quantity >= product.stock_quantity) {
          setMessage("لا توجد كمية إضافية كافية في المخزون");
          return current;
        }

        return current.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...current, { product, quantity: 1 }];
    });
  }

  function changeQuantity(productId: string, amount: number) {
    setCart((current) =>
      current
        .map((item) => {
          if (item.product.id !== productId) return item;

          const quantity = item.quantity + amount;

          if (quantity <= 0) return null;

          if (quantity > item.product.stock_quantity) {
            setMessage("الكمية المطلوبة أكبر من المخزون المتوفر");
            return item;
          }

          return { ...item, quantity };
        })
        .filter((item): item is CartItem => item !== null)
    );
  }

  async function completeSale() {
    if (cart.length === 0) {
      setMessage("أضف منتجاً واحداً على الأقل");
      return;
    }

    if (paymentMethod === "sham_cash") {
      const confirmed = window.confirm(
        "هل تأكدت من استلام مبلغ شام كاش من الزبون؟"
      );

      if (!confirmed) return;
    }

    setProcessing(true);
    setMessage("");

    const items = cart.map((item) => ({
      product_id: item.product.id,
      quantity: item.quantity,
    }));

    const { data, error } = await supabase.rpc("create_product_sale", {
      p_items: items,
      p_payment_method: paymentMethod,
      p_customer_id: null,
    });

    if (error) {
      setMessage("فشلت عملية البيع: " + error.message);
      setProcessing(false);
      return;
    }

    setMessage(
      `تم إنشاء الفاتورة بنجاح! المبلغ: ${Number(
        data.total_amount
      ).toLocaleString("en-US")} ل.س`
    );

    setCart([]);
    await loadProducts();
    setProcessing(false);
  }

  return (
    <main
      dir="rtl"
      style={{
        padding: 20,
        maxWidth: 1200,
        margin: "auto",
        color: "#fff",
        background: "#0f172a",
        minHeight: "100vh",
      }}
    >
      <h1>الكاشير الذكي - DIAMOND</h1>
      <p>نظام بيع المنتجات وإدارة الفواتير</p>

      <hr />

      <h2>المنتجات</h2>

      <input
        placeholder="ابحث عن منتج..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{
          padding: 12,
          width: "100%",
          marginBottom: 12,
          color: "#111",
        }}
      />

      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        {categories.map((item) => (
          <button
            key={item}
            onClick={() => setCategory(item)}
            style={{
              padding: "9px 14px",
              border: "1px solid #999",
              borderRadius: 8,
              background: category === item ? "#facc15" : "white",
              color: "#111",
              cursor: "pointer",
            }}
          >
            {item}
          </button>
        ))}
      </div>

      {loading ? (
        <p>جاري تحميل المنتجات...</p>
      ) : filteredProducts.length === 0 ? (
        <p>
          لا توجد منتجات حالياً. ستظهر المنتجات بعد إضافتها للمخزون.
        </p>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill,minmax(190px,1fr))",
            gap: 12,
          }}
        >
          {filteredProducts.map((product) => (
            <button
              key={product.id}
              onClick={() => addToCart(product)}
              disabled={product.stock_quantity <= 0}
              style={{
                padding: 16,
                border: "1px solid #bbb",
                borderRadius: 12,
                textAlign: "right",
                cursor: "pointer",
                background: "white",
                color: "#111",
                opacity: product.stock_quantity <= 0 ? 0.5 : 1,
              }}
            >
              <strong>{product.name}</strong>
              <p>{product.category || "أخرى"}</p>
              <p>
                {Number(product.selling_price).toLocaleString("en-US")} ل.س
              </p>
              <small>المخزون: {product.stock_quantity}</small>
            </button>
          ))}
        </div>
      )}

      <hr style={{ margin: "25px 0" }} />

      <h2>سلة المشتريات</h2>

      {cart.length === 0 ? (
        <p>السلة فارغة</p>
      ) : (
        <div>
          {cart.map((item) => (
            <div
              key={item.product.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                padding: 12,
                borderBottom: "1px solid #475569",
                flexWrap: "wrap",
              }}
            >
              <div>
                <strong>{item.product.name}</strong>
                <p>
                  {Number(item.product.selling_price).toLocaleString("en-US")} ل.س
                </p>
              </div>

              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button onClick={() => changeQuantity(item.product.id, -1)}>
                  -
                </button>

                <strong>{item.quantity}</strong>

                <button onClick={() => changeQuantity(item.product.id, 1)}>
                  +
                </button>
              </div>

              <strong>
                {(
                  item.product.selling_price * item.quantity
                ).toLocaleString("en-US")}{" "}
                ل.س
              </strong>
            </div>
          ))}
        </div>
      )}

      <h2>
        الإجمالي: {total.toLocaleString("en-US")} ليرة سورية
      </h2>

      <label style={{ display: "block", marginTop: 15 }}>
        طريقة الدفع
      </label>

      <select
        value={paymentMethod}
        onChange={(e) => setPaymentMethod(e.target.value)}
        style={{
          display: "block",
          padding: 12,
          margin: "10px 0",
          width: "100%",
          maxWidth: 350,
          color: "#111",
          borderRadius: 8,
        }}
      >
        <option value="cash">نقداً</option>
        <option value="card">بطاقة</option>
        <option value="sham_cash">شام كاش</option>
        <option value="other">أخرى</option>
      </select>

      {paymentMethod === "sham_cash" && (
        <div
          style={{
            marginTop: 20,
            marginBottom: 20,
            padding: 20,
            border: "2px solid #16a34a",
            borderRadius: 16,
            background: "#fff",
            color: "#111",
            maxWidth: 420,
            textAlign: "center",
          }}
        >
          <h2 style={{ color: "#15803d", marginBottom: 10 }}>
            الدفع عبر شام كاش
          </h2>

          <p style={{ marginBottom: 15 }}>
            خلي الزبون يمسح رمز QR التالي لإتمام عملية الدفع
          </p>

          <img
            src="/sham-cash/qr.jpg"
            alt="رمز الدفع عبر شام كاش"
            style={{
              display: "block",
              width: "100%",
              maxWidth: 300,
              height: "auto",
              margin: "auto",
              objectFit: "contain",
            }}
          />

          <div
            style={{
              marginTop: 15,
              padding: 12,
              background: "#dcfce7",
              borderRadius: 10,
              fontWeight: "bold",
              color: "#166534",
            }}
          >
            المبلغ المطلوب: {total.toLocaleString("en-US")} ل.س
          </div>

          <p style={{ marginTop: 12, fontSize: 13, color: "#555" }}>
            تأكد من وصول المبلغ إلى حساب الصالة قبل تأكيد البيع.
          </p>
        </div>
      )}

      <button
        onClick={completeSale}
        disabled={processing || cart.length === 0}
        style={{
          padding: 14,
          width: "100%",
          maxWidth: 350,
          background: "#222",
          color: "white",
          borderRadius: 10,
          cursor: "pointer",
          opacity: processing || cart.length === 0 ? 0.5 : 1,
        }}
      >
        {processing
          ? "جاري تسجيل الفاتورة..."
          : "تأكيد البيع وإنشاء الفاتورة"}
      </button>

      {message && (
        <p style={{ marginTop: 18, fontWeight: "bold" }}>{message}</p>
      )}

      <button
        onClick={loadProducts}
        style={{ display: "block", marginTop: 15, padding: 10 }}
      >
        تحديث المنتجات
      </button>
    </main>
  );
}

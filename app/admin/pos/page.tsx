
"use client";

import {
  type TouchEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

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
  const [isMobileCartExpanded, setIsMobileCartExpanded] = useState(true);
  const cartTouchStartY = useRef<number | null>(null);
  const suppressCartHandleClick = useRef(false);

  function handleCartHandleClick() {
    if (suppressCartHandleClick.current) {
      suppressCartHandleClick.current = false;
      return;
    }

    setIsMobileCartExpanded((expanded) => !expanded);
  }

  function handleCartTouchStart(event: TouchEvent<HTMLButtonElement>) {
    cartTouchStartY.current = event.touches[0]?.clientY ?? null;
    suppressCartHandleClick.current = false;
  }

  function handleCartTouchEnd(event: TouchEvent<HTMLButtonElement>) {
    const startY = cartTouchStartY.current;
    const touch = event.changedTouches[0];
    cartTouchStartY.current = null;

    if (startY === null || !touch) return;

    const distance = touch.clientY - startY;
    if (Math.abs(distance) < 40) return;

    suppressCartHandleClick.current = true;
    setIsMobileCartExpanded(distance < 0);
  }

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
      className="admin-shell min-h-screen px-4 pb-[50vh] pt-6 text-foreground sm:px-7 lg:px-10 lg:pb-10 lg:pt-10"
    >
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 border-b border-diamond-gold/20 pb-6">
          <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
            DIAMOND GAMING HUB
          </p>
          <h1 className="admin-gradient-text text-3xl font-bold sm:text-4xl">
            الكاشير الذكي
          </h1>
          <p className="mt-3 leading-7 text-text-muted">
            نظام بيع المنتجات وإدارة الفواتير
          </p>
        </header>

        {message && (
          <p className="mb-5 rounded-xl border border-diamond-gold/30 bg-diamond-gold/10 px-4 py-3 font-semibold text-diamond-gold">
            {message}
          </p>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="min-w-0">
            <div className="mb-4 flex items-end justify-between gap-3">
              <h2 className="admin-gradient-text text-2xl font-bold">
                المنتجات
              </h2>
              <Badge variant="neutral">{filteredProducts.length} منتج</Badge>
            </div>

            <Input
              aria-label="البحث عن منتج"
              placeholder="ابحث عن منتج..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="mb-4"
            />

            <div className="mb-5 flex gap-2 overflow-x-auto pb-2">
              {categories.map((item) => (
                <Button
                  key={item}
                  type="button"
                  variant={category === item ? "primary" : "secondary"}
                  onClick={() => setCategory(item)}
                  className="min-h-11 shrink-0 px-4 py-2"
                >
                  {item}
                </Button>
              ))}
            </div>

            {loading ? (
              <Card className="text-center text-text-muted">
                جاري تحميل المنتجات...
              </Card>
            ) : filteredProducts.length === 0 ? (
              <Card className="text-center text-text-muted">
                لا توجد منتجات حالياً. ستظهر المنتجات بعد إضافتها للمخزون.
              </Card>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((product) => (
                  <Card key={product.id} className="p-0">
                    <button
                      type="button"
                      onClick={() => addToCart(product)}
                      disabled={product.stock_quantity <= 0}
                      className="flex min-h-40 w-full flex-col items-start gap-2 p-4 text-start disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <strong className="text-base text-foreground">
                        {product.name}
                      </strong>
                      <span className="text-sm text-text-muted">
                        {product.category || "أخرى"}
                      </span>
                      <span className="mt-auto text-lg font-bold text-diamond-gold">
                        {Number(product.selling_price).toLocaleString("en-US")} ل.س
                      </span>
                      <Badge
                        variant={
                          product.stock_quantity <= 5 ? "reserved" : "neutral"
                        }
                      >
                        المخزون: {product.stock_quantity}
                      </Badge>
                    </button>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <aside className="admin-panel fixed inset-x-0 bottom-0 z-30 max-h-[72dvh] resize-y overflow-y-auto rounded-b-none border-b-0 bg-[#07070a] p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:sticky lg:top-5 lg:max-h-[calc(100vh-2.5rem)] lg:rounded-[20px] lg:border-b lg:bg-transparent lg:pb-4 lg:resize-none">
            <button
              type="button"
              aria-label={
                isMobileCartExpanded
                  ? "طي سلة المشتريات"
                  : "فتح سلة المشتريات"
              }
              aria-expanded={isMobileCartExpanded}
              aria-controls="pos-mobile-cart-content"
              onClick={handleCartHandleClick}
              onTouchStart={handleCartTouchStart}
              onTouchEnd={handleCartTouchEnd}
              onTouchCancel={() => {
                cartTouchStartY.current = null;
              }}
              className="mx-auto mb-2 flex min-h-11 w-full touch-none items-center justify-center rounded-xl lg:hidden"
            >
              <span
                aria-hidden="true"
                className="h-1 w-12 rounded-full bg-diamond-gold/60"
              />
            </button>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="admin-gradient-text text-xl font-bold">
                سلة المشتريات
              </h2>
              <Badge variant="gold">
                {cart.reduce((count, item) => count + item.quantity, 0)}
              </Badge>
            </div>

            <div
              id="pos-mobile-cart-content"
              className={isMobileCartExpanded ? "block" : "hidden lg:block"}
            >
              {cart.length === 0 ? (
                <p className="rounded-xl border border-diamond-gold/15 bg-white/5 p-4 text-sm text-text-muted">
                  السلة فارغة
                </p>
              ) : (
                <div className="mb-4 grid gap-2">
                  {cart.map((item) => (
                    <div
                      key={item.product.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-diamond-gold/15 bg-white/5 p-3"
                    >
                      <div className="min-w-0">
                        <strong className="block truncate text-foreground">
                          {item.product.name}
                        </strong>
                        <p className="mt-1 text-sm text-text-muted">
                          {Number(item.product.selling_price).toLocaleString(
                            "en-US"
                          )}{" "}
                          ل.س
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => changeQuantity(item.product.id, -1)}
                          aria-label={`تقليل كمية ${item.product.name}`}
                          className="min-h-11 min-w-11 px-2 py-1"
                        >
                          -
                        </Button>
                        <strong className="min-w-5 text-center">
                          {item.quantity}
                        </strong>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => changeQuantity(item.product.id, 1)}
                          aria-label={`زيادة كمية ${item.product.name}`}
                          className="min-h-11 min-w-11 px-2 py-1"
                        >
                          +
                        </Button>
                      </div>
                      <strong className="col-span-2 text-end text-diamond-gold">
                        {(
                          item.product.selling_price * item.quantity
                        ).toLocaleString("en-US")}{" "}
                        ل.س
                      </strong>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-diamond-gold/20 pt-4">
                <p className="text-sm text-text-muted">الإجمالي</p>
                <p className="admin-gradient-text mt-1 text-2xl font-extrabold tabular-nums">
                  {total.toLocaleString("en-US")} ليرة سورية
                </p>
              </div>

              <fieldset className="mt-4">
                <legend className="mb-2 text-sm font-semibold text-text-muted">
                  طريقة الدفع
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: "cash", label: "نقداً" },
                    { value: "card", label: "بطاقة" },
                    { value: "sham_cash", label: "شام كاش" },
                    { value: "other", label: "أخرى" },
                  ].map((method) => (
                    <Button
                      key={method.value}
                      type="button"
                      variant={
                        paymentMethod === method.value ? "primary" : "secondary"
                      }
                      onClick={() => setPaymentMethod(method.value)}
                      className="min-h-11 px-2"
                    >
                      {method.label}
                    </Button>
                  ))}
                </div>
              </fieldset>

              {paymentMethod === "sham_cash" && (
                <div className="mt-4 rounded-[18px] border border-status-available/40 bg-white/5 p-4 text-center">
                  <h3 className="mb-2 font-bold text-status-available">
                    الدفع عبر شام كاش
                  </h3>
                  <p className="mb-4 text-sm text-text-muted">
                    خلي الزبون يمسح رمز QR التالي لإتمام عملية الدفع
                  </p>
                  <img
                    src="/sham-cash/qr.jpg"
                    alt="رمز الدفع عبر شام كاش"
                    className="mx-auto h-auto w-full max-w-64 rounded-xl object-contain"
                  />
                  <div className="mt-4 rounded-xl bg-status-available/10 p-3 font-bold text-status-available">
                    المبلغ المطلوب: {total.toLocaleString("en-US")} ل.س
                  </div>
                  <p className="mt-3 text-xs text-text-muted">
                    تأكد من وصول المبلغ إلى حساب الصالة قبل تأكيد البيع.
                  </p>
                </div>
              )}

              <Button
                type="button"
                variant="primary"
                onClick={completeSale}
                disabled={processing || cart.length === 0}
                className="mt-4 min-h-14 w-full text-base disabled:cursor-not-allowed"
              >
                {processing ? "جاري تسجيل الفاتورة..." : "إتمام البيع"}
              </Button>

              <Button
                type="button"
                variant="ghost"
                onClick={loadProducts}
                className="mt-2 min-h-11 w-full"
              >
                تحديث المنتجات
              </Button>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

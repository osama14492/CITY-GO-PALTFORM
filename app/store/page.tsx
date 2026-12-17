"use client";

import "./store.css";
import { CITY_GO_LOCALES, readCityGoLocale, saveCityGoLocale, translateCityGoText, type CityGoLocale } from "../lib/locale";

import { useEffect, useMemo, useState } from "react";

type Merchant = { id: string; displayName: string; slug: string; logoUrl?: string | null };
type Category = { id: string; nameAr: string; nameEn: string; sortOrder: number };
type Product = {
  id: string; categoryId: string | null; nameAr: string; nameEn: string;
  description: string | null; priceMinor: string; currency: string;
};
type CartLine = { product: Product; quantity: number };
type Catalog = { deliveryAvailable?: boolean; merchant: Merchant & { coverUrl?: string | null; openingHours?: { day: string; closed: boolean; open: string; close: string }[] | null; serviceAreas?: { id: string; name: string; city: string }[] }; categories: Category[]; products: Product[] };
type ApiError = { error?: string };
type SavedAddress = { id: string; label: string | null; recipient: string; phone: string; addressLine: string; area: string; city: string; latitude: string | null; longitude: string | null };

function money(minor: string, currency: string, lang: CityGoLocale) {
  const amount = Number(minor) / 100;
  return new Intl.NumberFormat(lang === "ar" ? "ar-EG" : `${lang}-EG`, {
    style: "currency", currency, maximumFractionDigits: 2,
  }).format(amount);
}

function csrfCookie() {
  if (typeof document === "undefined") return "";
  const item = document.cookie.split("; ").find((part) => part.startsWith("citygo_csrf="));
  return item ? decodeURIComponent(item.slice("citygo_csrf=".length)) : "";
}

export default function StorePage() {
  const [lang, setLang] = useState<CityGoLocale>("ar");
  useEffect(() => { const sync = () => setLang(readCityGoLocale()); sync(); window.addEventListener("citygo:locale-change", sync); window.addEventListener("storage", sync); return () => { window.removeEventListener("citygo:locale-change", sync); window.removeEventListener("storage", sync); }; }, []);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [orderCode, setOrderCode] = useState("");
  const [showCart, setShowCart] = useState(false);
  const [fulfillmentType, setFulfillmentType] = useState<"PICKUP" | "DELIVERY">("PICKUP");
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [orderTotal, setOrderTotal] = useState("");
  const ar = lang === "ar";
  const t = (a: string, e: string) => lang === "ar" ? a : translateCityGoText(e, lang);

  useEffect(() => {
    let alive = true;
    fetch("/api/v1/merchants?page=1&pageSize=50", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error((body as ApiError).error || "CATALOG_UNAVAILABLE");
        return body as { data: Merchant[] };
      })
      .then((body) => { if (alive) setMerchants(body.data); })
      .catch(() => { if (alive) setNotice(t("تعذر تحميل المتاجر حالياً. حاول مرة أخرى لاحقاً.", "Stores are temporarily unavailable. Please try again later.")); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const filtered = useMemo(() => merchants.filter((merchant) =>
    merchant.displayName.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  ), [merchants, query]);

  const cartTotal = useMemo(() => cart.reduce(
    (sum, line) => sum + BigInt(line.product.priceMinor) * BigInt(line.quantity), BigInt(0)
  ).toString(), [cart]);
  const cartCurrency = cart[0]?.product.currency ?? "EGP";
  const mixedCurrency = cart.some((line) => line.product.currency !== cartCurrency);

  async function openMerchant(merchant: Merchant) {
    setCatalogLoading(true);
    setNotice("");
    setCart([]);
    setOrderCode("");
    try {
      const response = await fetch(`/api/v1/merchants/${merchant.id}/catalog`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error((body as ApiError).error || "CATALOG_UNAVAILABLE");
      const nextCatalog = body as Catalog & { deliveryAvailable?: boolean };
      setCatalog(nextCatalog);
      setFulfillmentType("PICKUP");
      setCustomerNote("");
      setSelectedAddressId("");
      setOrderTotal("");
      const addressResponse = await fetch("/api/v1/me/addresses", { cache: "no-store", credentials: "same-origin" });
      if (addressResponse.ok) {
        const addressBody = await addressResponse.json() as { data: SavedAddress[] };
        setAddresses(addressBody.data);
        setIsAuthenticated(true);
      } else {
        setAddresses([]);
        setIsAuthenticated(addressResponse.status === 401 ? false : null);
      }
      setGuestName("");
      setGuestPhone("");
      setShowCart(false);
    } catch {
      setNotice(t("تعذر تحميل قائمة المتجر.", "Could not load this store's catalog."));
    } finally { setCatalogLoading(false); }
  }

  function changeQuantity(product: Product, delta: number) {
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (!existing && delta > 0) return [...current, { product, quantity: 1 }];
      return current.flatMap((line) => {
        if (line.product.id !== product.id) return [line];
        const quantity = line.quantity + delta;
        return quantity > 0 ? [{ ...line, quantity }] : [];
      });
    });
  }

  async function checkout() {
    if (!catalog || cart.length === 0 || mixedCurrency) return;
    if (isAuthenticated === null) { setNotice(t("تعذر التحقق من حالة الدخول. حدّث الصفحة وحاول مجدداً.", "Could not verify sign-in status. Refresh and try again.")); return; }
    if (!isAuthenticated && (guestName.trim().length < 2 || !/^(?:0|\+20)1[0125][0-9]{8}$/.test(guestPhone.replace(/[\s()-]/g, "")))) {
      setNotice(t("أدخل الاسم ورقم هاتف مصري صحيح لإتمام الطلب كضيف.", "Enter your name and a valid Egyptian mobile number to check out as a guest.")); return;
    }
    if (fulfillmentType === "DELIVERY" && (!selectedAddressId || !addresses.some((address) => address.id === selectedAddressId && address.latitude !== null && address.longitude !== null))) {
      setNotice(t("اختر عنواناً محفوظاً يحتوي على موقع جغرافي دقيق، أو أضف موقعك من صفحة حسابي.", "Choose a saved address with GPS coordinates, or add your location from My Account."));
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/v1/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfCookie(),
          "Idempotency-Key": crypto.randomUUID().replace(/-/g, ""),
        },
        body: JSON.stringify({
          merchantId: catalog.merchant.id,
          fulfillmentType,
          ...(fulfillmentType === "DELIVERY" ? { addressId: selectedAddressId } : {}),
          ...(customerNote.trim() ? { customerNote: customerNote.trim() } : {}),
          ...(!isAuthenticated ? { guestContact: { name: guestName.trim(), phone: guestPhone.replace(/[\s()-]/g, "") } } : {}),
          items: cart.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
        }),
      });
      const body = await response.json();
      if (response.status === 401) {
        setNotice(t("تعذر إتمام الطلب. حدّث الصفحة أو سجّل الدخول ثم حاول مجدداً.", "Could not place the order. Refresh or sign in, then try again."));
        return;
      }
      if (!response.ok) {
        const code = (body as ApiError).error || "ORDER_FAILED";
        const messages: Record<string, string> = {
          AUTH_NOT_CONFIGURED: t("إعداد تسجيل الدخول غير مكتمل بعد.", "Authentication setup is not complete yet."),
          CSRF_VALIDATION_FAILED: t("انتهت صلاحية الجلسة. حدّث الصفحة وسجّل الدخول مجدداً.", "Your session expired. Refresh and sign in again."),
          CUSTOMER_NOT_ACTIVE: t("حساب العميل لم يتم تفعيله بعد.", "Your customer account is not active yet."),
          MERCHANT_UNAVAILABLE: t("المتجر لم يعد متاحاً لاستقبال الطلبات.", "This store is no longer accepting orders."),
          PRODUCT_NOT_FOUND_OR_WRONG_MERCHANT: t("أحد المنتجات لم يعد متاحاً. حدّث القائمة.", "A product is no longer available. Refresh the catalog."),
          DELIVERY_POLICY_NOT_CONFIGURED: t("سياسة التوصيل لم تُفعّل بعد.", "Delivery policy is not enabled yet."),
          DELIVERY_UNAVAILABLE: t("إعدادات رسوم أو مناطق التوصيل غير مكتملة حالياً.", "Delivery fees or service-area settings are incomplete."),
          OUTSIDE_SERVICE_AREA: t("عنوانك خارج نطاق توصيل هذا المتجر.", "Your address is outside this store’s delivery area."),
          DELIVERY_ADDRESS_LOCATION_REQUIRED: t("حدد موقع العنوان باستخدام GPS من صفحة حسابي.", "Set the address GPS location from My Account."),
          DELIVERY_AREA_INACTIVE_OR_MISMATCHED: t("منطقة التوصيل غير متاحة لهذا المتجر حالياً.", "This delivery area is not currently available for this store."),
          ADDRESS_NOT_FOUND: t("عنوان التوصيل غير موجود في حسابك. حدّث العناوين.", "The selected delivery address was not found. Refresh your addresses."),
          NOT_AUTHORIZED: t("هذا الحساب غير مفعّل كحساب عميل.", "This account is not enabled as a customer."),
        };
        throw new Error(messages[code] || t("لم يتم إنشاء الطلب. (" + code + ")", "Order could not be created. (" + code + ")"));
      }
      setOrderCode(body.publicCode);
      setOrderTotal(typeof body.totalMinor === "string" && typeof body.currency === "string" ? money(body.totalMinor, body.currency, lang) : "");
      setCart([]);
      setShowCart(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t("حدث خطأ غير متوقع.", "Something went wrong."));
    } finally { setBusy(false); }
  }

  return (
    <main className="storefront" dir={ar || lang === "ur" ? "rtl" : "ltr"}>
      <header className="store-header">
        <a href="/" className="store-brand"><img src="/city-go-logo.png" alt="CITY GO" /><span>CITY GO<small>YOUR CITY. ONE APP.</small></span></a>
        <div className="store-header-actions">
          <select className="store-lang" aria-label="Language" value={lang} onChange={(event) => saveCityGoLocale(event.target.value as CityGoLocale)}>{CITY_GO_LOCALES.map((code) => <option key={code} value={code}>{code.toUpperCase()}</option>)}</select>
          <a className="store-login" href="/workspace">{t("تسجيل الدخول", "Sign in")}</a>
          <a className="store-login" href="/track">{t("متابعة طلب", "Track order")}</a>
          <button className="store-cart-trigger" onClick={() => setShowCart(!showCart)}>{t("السلة", "Cart")} · {cart.reduce((sum, line) => sum + line.quantity, 0)}</button>
        </div>
      </header>

      <section className="store-hero">
        <div><span className="store-kicker">HURGHADA · RED SEA</span>
          <h1>{t("كل احتياجات مدينتك،", "Your city essentials,")}<br /><em>{t("في مكان واحد.", "all in one place.")}</em></h1>
          <p>{t("اكتشف المتاجر المتاحة، تصفح المنتجات، واجمع طلبك بسهولة.", "Discover available local stores, browse products, and build your order in one place.")}</p>
        </div>
        <div className="store-hero-mark"><span>CG</span><b>YOUR CITY.<br />ONE APP.</b></div>
      </section>

      {notice && <div className="store-notice" role="status">{notice}</div>}
      {orderCode && <div className="store-success"><strong>{t("تم تسجيل طلبك بنجاح", "Your order was placed successfully")}</strong><span>{t("رقم الطلب:", "Order number:")} {orderCode}</span>{orderTotal && <span>{t("الإجمالي المعتمد:", "Confirmed total:")} {orderTotal}</span>}<a href={isAuthenticated ? "/workspace" : "/track"}>{isAuthenticated ? t("متابعة طلباتي", "View my orders") : t("تابع طلبك برقم الطلب والهاتف", "Track this order with your order number and phone")}</a></div>}

      {!catalog ? (
        <section className="store-section">
          <div className="store-section-heading"><div><span className="store-kicker">{t("اكتشف المدينة", "DISCOVER YOUR CITY")}</span><h2>{t("المتاجر المتاحة", "Available stores")}</h2></div>
            <input className="store-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("ابحث عن متجر...", "Search stores...")} /></div>
          {loading ? <div className="store-empty">{t("جارٍ تحميل المتاجر...", "Loading stores...")}</div> :
            filtered.length === 0 ? <div className="store-empty">{t("لا توجد متاجر نشطة ظاهرة حالياً. ستظهر المتاجر بعد اعتمادها وتفعيلها.", "No active stores are listed yet. Stores appear here once approved and activated.")}</div> :
            <div className="store-merchant-grid">{filtered.map((merchant) => <button key={merchant.id} className="store-merchant-card" onClick={() => openMerchant(merchant)}>
              {merchant.logoUrl ? <img className="store-merchant-logo" src={merchant.logoUrl} alt="" /> : <span className="store-merchant-icon">⌂</span>}<strong>{merchant.displayName}</strong><small>{t("متجر معتمد على المنصة", "Active CITY GO store")}</small><span className="store-open">{t("افتح المتجر ←", "Open store →")}</span>
            </button>)}</div>}
        </section>
      ) : (
        <section className="store-section">
          <button className="store-back" onClick={() => { setCatalog(null); setCart([]); }}>{t("← كل المتاجر", "← All stores")}</button>
          {catalog.merchant.coverUrl && <div className="store-merchant-cover" style={{ backgroundImage: `url("${catalog.merchant.coverUrl}")` }} />}
          <div className="store-section-heading"><div className="store-merchant-title">{catalog.merchant.logoUrl && <img src={catalog.merchant.logoUrl} alt="" />}<div><span className="store-kicker">{t("قائمة المتجر", "STORE CATALOG")}</span><h2>{catalog.merchant.displayName}</h2></div></div>
            <button className="store-cart-trigger" onClick={() => setShowCart(!showCart)}>{t("السلة", "Cart")} · {cart.reduce((sum, line) => sum + line.quantity, 0)}</button></div>
          {(catalog.merchant.openingHours?.length || catalog.merchant.serviceAreas?.length) ? <div className="store-business-meta">
            {catalog.merchant.openingHours?.length ? <div><strong>{t("ساعات العمل", "Opening hours")}</strong><span>{catalog.merchant.openingHours.map((day) => day.closed ? `${day.day}: ${t("مغلق", "Closed")}` : `${day.day}: ${day.open}–${day.close}`).join(" · ")}</span></div> : null}
            {catalog.merchant.serviceAreas?.length ? <div><strong>{t("مناطق الخدمة", "Service areas")}</strong><span>{catalog.merchant.serviceAreas.map((area) => `${area.name}، ${area.city}`).join(" · ")}</span></div> : null}
          </div> : null}
          {catalogLoading ? (
            <div className="store-empty">{t("جارٍ تحميل المنتجات...", "Loading products...")}</div>
          ) : catalog.products.length === 0 ? (
            <div className="store-empty">{t("لا توجد منتجات متاحة حالياً.", "No active products are available yet.")}</div>
          ) : (
            <div className="store-product-list">
              {catalog.categories.map((category) => {
                const products = catalog.products.filter((product) => product.categoryId === category.id);
                if (products.length === 0) return null;
                return (
                  <div className="store-category" key={category.id}>
                    <h3>{ar ? category.nameAr : category.nameEn}</h3>
                    <div className="store-product-grid">
                      {products.map((product) => {
                        const quantity = cart.find((line) => line.product.id === product.id)?.quantity ?? 0;
                        return (
                          <article className="store-product-card" key={product.id}>
                            <div className="store-product-symbol">✦</div>
                            <div className="store-product-info">
                              <strong>{ar ? product.nameAr : product.nameEn}</strong>
                              {product.description && <p>{product.description}</p>}
                              <b>{money(product.priceMinor, product.currency, lang)}</b>
                            </div>
                            <div className="store-quantity">
                              <button aria-label={t("تقليل الكمية", "Decrease quantity")} onClick={() => changeQuantity(product, -1)} disabled={quantity === 0}>−</button>
                              <span>{quantity}</span>
                              <button aria-label={t("زيادة الكمية", "Increase quantity")} onClick={() => changeQuantity(product, 1)}>+</button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {catalog.products.some((product) => !product.categoryId) && (
                <div className="store-category">
                  <h3>{t("منتجات أخرى", "Other products")}</h3>
                  <div className="store-product-grid">
                    {catalog.products.filter((product) => !product.categoryId).map((product) => {
                      const quantity = cart.find((line) => line.product.id === product.id)?.quantity ?? 0;
                      return (
                        <article className="store-product-card" key={product.id}>
                          <div className="store-product-symbol">✦</div>
                          <div className="store-product-info">
                            <strong>{ar ? product.nameAr : product.nameEn}</strong>
                            <b>{money(product.priceMinor, product.currency, lang)}</b>
                          </div>
                          <div className="store-quantity">
                            <button onClick={() => changeQuantity(product, -1)} disabled={quantity === 0}>−</button>
                            <span>{quantity}</span>
                            <button onClick={() => changeQuantity(product, 1)}>+</button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          {cart.length > 0 && (
            <div className="store-checkout-bar">
              <span>{t("الإجمالي التقديري", "Estimated subtotal")} <strong>{money(cartTotal, cartCurrency, lang)}</strong></span>
              <button onClick={() => setShowCart(true)}>{t("مراجعة السلة", "Review cart")}</button>
            </div>
          )}
        </section>
      )}

      {showCart && <div className="store-drawer-backdrop" onClick={() => setShowCart(false)}>
        <aside className="store-drawer" onClick={(event) => event.stopPropagation()}>
          <div className="store-drawer-heading"><h2>{t("سلة الطلب", "Your cart")}</h2><button onClick={() => setShowCart(false)}>×</button></div>
          {cart.length === 0 ? <div className="store-empty">{t("السلة فارغة. أضف منتجات للبدء.", "Your cart is empty. Add products to get started.")}</div> :
            <><div className="store-cart-lines">{cart.map((line) => <div className="store-cart-line" key={line.product.id}><div><strong>{ar ? line.product.nameAr : line.product.nameEn}</strong><small>{money(line.product.priceMinor, line.product.currency, lang)}</small></div><div className="store-quantity"><button onClick={() => changeQuantity(line.product, -1)}>−</button><span>{line.quantity}</span><button onClick={() => changeQuantity(line.product, 1)}>+</button></div></div>)}</div>
              {mixedCurrency ? <p className="store-warning">{t("لا يمكن جمع عملات مختلفة في طلب واحد. أفرغ السلة وابدأ بمتجر بعملة واحدة.", "A single order cannot mix currencies. Clear the cart and use one currency.")}</p> :
                <div className="store-cart-total"><span>{t("الإجمالي قبل أي رسوم", "Subtotal before any fees")}</span><strong>{money(cartTotal, cartCurrency, lang)}</strong></div>}
              <div className="store-fulfillment-options">
                <strong>{t("طريقة الاستلام", "Fulfillment")}</strong>
                <label><input type="radio" name="fulfillment" checked={fulfillmentType === "PICKUP"} onChange={() => setFulfillmentType("PICKUP")} /> {t("استلام من المتجر", "Store pickup")}</label>
                {catalog?.deliveryAvailable && (catalog?.merchant?.serviceAreas?.length ?? 0) > 0 ? (
                  <label><input type="radio" name="fulfillment" checked={fulfillmentType === "DELIVERY"} onChange={() => setFulfillmentType("DELIVERY")} disabled={!isAuthenticated} /> {t("توصيل إلى عنواني", "Deliver to my address")}</label>
                ) : (
                  <>
                    <label className="store-fulfillment-disabled"><input type="radio" name="fulfillment" disabled /> {t("توصيل إلى عنواني", "Deliver to my address")}</label>
                    <small>{t("غير متاح حالياً: لم تُعتمد رسوم التوصيل ومناطق الخدمة لهذا المتجر بعد.", "Not available yet: delivery fees and service areas have not been configured for this store.")}</small>
                  </>
                )}
                {!isAuthenticated && catalog?.deliveryAvailable && <small>{t("التوصيل يتطلب تسجيل الدخول وإضافة عنوان محفوظ.", "Delivery requires sign-in and a saved address.")}</small>}
              </div>
              {!isAuthenticated && <div className="store-guest-fields"><strong>{t("إتمام الطلب كضيف", "Guest checkout")}</strong><label>{t("الاسم بالكامل", "Full name")}<input value={guestName} onChange={(event) => setGuestName(event.target.value)} maxLength={100} autoComplete="name" required /></label><label>{t("رقم الهاتف المصري", "Egyptian mobile number")}<input value={guestPhone} onChange={(event) => setGuestPhone(event.target.value)} maxLength={20} inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" required /></label><small>{t("لن تحتاج إلى إنشاء حساب أو تفعيل البريد الإلكتروني. احتفظ برقم الطلب بعد التأكيد.", "No account or email activation is required. Keep your order number after confirmation.")}</small></div>}
              {fulfillmentType === "DELIVERY" && <label className="store-address-select">{t("عنوان التوصيل", "Delivery address")}<select value={selectedAddressId} onChange={(event) => setSelectedAddressId(event.target.value)}><option value="">{t("اختر عنواناً محفوظاً", "Choose a saved address")}</option>{addresses.map((address) => <option key={address.id} value={address.id}>{address.label || address.recipient} — {address.area}، {address.city}{address.latitude && address.longitude ? "" : t(" (بدون موقع GPS)", " (GPS missing)")}</option>)}</select>{addresses.length === 0 && <small>{t("سجّل الدخول وأضف عنواناً وموقعه من صفحة حسابي.", "Sign in and add an address with GPS location from My Account.")}</small>}<a href="/account">{t("إدارة عناويني وتحديد موقعي", "Manage addresses and set my location")}</a></label>}
              <label className="store-address-select">{t("ملاحظة للمتجر أو المندوب (اختياري)", "Note for the store or courier (optional)")}<textarea value={customerNote} onChange={(event) => setCustomerNote(event.target.value)} maxLength={1000} rows={3} /></label>
              <div className="store-pickup-note">{fulfillmentType === "DELIVERY" ? t("سيتم التحقق من موقعك ومنطقة الخدمة وحساب رسوم التوصيل على الخادم قبل تأكيد الطلب.", "Your location, service area, and delivery fee will be validated by the server before the order is confirmed.") : t("الطلب متاح للاستلام من المتجر دون رسوم توصيل.", "Pickup from the store; no delivery fee applies.")}</div>
              <button className="store-place-order" disabled={busy || mixedCurrency} onClick={checkout}>{busy ? t("جارٍ إرسال الطلب...", "Placing order...") : fulfillmentType === "DELIVERY" ? t("تأكيد طلب التوصيل", "Place delivery order") : t("تأكيد طلب الاستلام", "Place pickup order")}</button>
              <a className="store-login-hint" href="/workspace">{t("لديك حساب؟ تسجيل الدخول (اختياري)", "Already have an account? Sign in (optional)")}</a>
            </>}
        </aside>
      </div>}

      <footer className="store-footer"><span>CITY GO · YOUR CITY. ONE APP.</span><a href="/">{t("العودة للرئيسية", "Back to home")}</a><small>{t("الأسعار والإتاحة تُحدد من بيانات المتجر المعتمدة.", "Prices and availability are provided by each active store.")}</small></footer>
    </main>
  );
}

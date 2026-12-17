"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { readCityGoLocale, type CityGoLocale } from "../lib/locale";

type User = {
  id: string; displayName: string; email: string | null; phone: string | null;
  status: string; roles: string[];
  merchants: { id: string; name: string; memberRole: string }[];
  driver: { id: string; status: string } | null;
};
type Order = {
  id: string; publicCode: string; status: string; currency: string; totalMinor: string;
  createdAt: string; fulfillmentType?: string; customerNote?: string | null; guestName?: string | null; guestPhone?: string | null; merchant?: { displayName: string };
  customer?: { displayName: string };
  address?: { recipient: string; phone?: string; addressLine: string; area: string; city: string; instructions?: string | null };
  history?: { fromStatus: string | null; toStatus: string; note: string | null; createdAt: string }[];
  items: { id?: string; productName: string; quantity: number }[];
};

type CatalogCategory = { id: string; nameAr: string; nameEn: string; sortOrder: number };
type CatalogProduct = {
  id: string; categoryId: string | null; nameAr: string; nameEn: string; description: string | null;
  priceMinor: string; currency: string; status: "DRAFT" | "ACTIVE" | "HIDDEN" | "OUT_OF_STOCK";
  updatedAt: string; category: { id: string; nameAr: string; nameEn: string } | null;
};
type CatalogPayload = { merchant: { id: string; displayName: string; slug: string }; categories: CatalogCategory[]; products: CatalogProduct[] };
type ProductDraft = {
  nameAr: string; nameEn: string; description: string; price: string; currency: string;
  status: "DRAFT" | "ACTIVE" | "HIDDEN" | "OUT_OF_STOCK"; categoryId: string;
};
function emptyProductDraft(): ProductDraft {
  return { nameAr: "", nameEn: "", description: "", price: "", currency: "EGP", status: "DRAFT", categoryId: "" };
}
function priceToMinorUnits(value: string): string | null {
  const normalized = value.trim();
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const hundred = BigInt(100);
  const minor = BigInt(whole) * hundred + BigInt((fraction + "00").slice(0, 2));
  return minor > BigInt(0) ? minor.toString() : null;
}
function minorUnitsToPrice(value: string): string {
  const amount = BigInt(value);
  const hundred = BigInt(100);
  return (amount / hundred).toString() + "." + (amount % hundred).toString().padStart(2, "0");
}
function productStatusLabel(status: string) {
  const labels: Record<string, string> = {
    DRAFT: "مسودة", ACTIVE: "نشط ويظهر للعملاء", HIDDEN: "مخفي", OUT_OF_STOCK: "نفد المخزون",
  };
  return labels[status] ?? status;
}

type Merchant = { id: string; displayName: string; permissions: string[]; orderCount: number };
type AdminOverview = { metrics: { totalOrders: number; pendingOrders: number; activeMerchants: number; availableDrivers: number; totalCustomers: number; pendingMerchantApplications: number }; statusCounts: { status: string; count: number }[]; recentOrders: Order[] };
type DispatchQueue = { orders: { id:string; publicCode:string; currency:string; totalMinor:string; createdAt:string; merchant:{displayName:string}; address:{area:string;city:string}|null; items:{productName:string;quantity:number}[] }[]; drivers:{id:string;displayName:string}[] };
type Task = {
  id: string; status: string;
  order: {
    id: string; publicCode: string; status: string; currency: string; totalMinor: string;
    merchant: { displayName: string; phone: string | null };
    customer: { displayName: string };
    address: { recipient: string; phone: string; addressLine: string; area: string; city: string; instructions: string | null; latitude?: string | null; longitude?: string | null } | null;
    items: { productName: string; quantity: number }[];
    customerNote?: string | null;
  };
};

function csrfToken() {
  if (typeof document === "undefined") return "";
  const entry = document.cookie.split("; ").find((part) => part.startsWith("citygo_csrf="));
  return entry ? decodeURIComponent(entry.slice("citygo_csrf=".length)) : "";
}
async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrfToken());
  const response = await fetch(path, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  if (response.status === 401 && retry && !path.includes("/auth/")) {
    const refreshed = await fetch("/api/v1/auth/refresh", {
      method: "POST", credentials: "same-origin", headers: { "X-CSRF-Token": csrfToken() },
    });
    if (refreshed.ok) return request<T>(path, init, false);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "REQUEST_FAILED");
  return payload as T;
}
function money(minor: string, currency: string) {
  const value = Number(minor) / 100;
  return new Intl.NumberFormat("en", { style: "currency", currency: currency || "EGP", maximumFractionDigits: 2 }).format(value);
}
function orderGroup(status: string): "ACTIVE" | "COMPLETED" | "CANCELLED" {
  if (status === "DELIVERED") return "COMPLETED";
  if (status === "CANCELLED" || status === "REJECTED") return "CANCELLED";
  return "ACTIVE";
}
function statusLabel(status: string) {
  const labels: Record<string, string> = {
    PENDING_MERCHANT: "بانتظار قبول المتجر", ACCEPTED: "تم قبول الطلب", PREPARING: "قيد التجهيز",
    READY_FOR_PICKUP: "جاهز للاستلام", ASSIGNED: "تم تعيين مندوب", PICKED_UP: "خرج للتوصيل",
    DELIVERED: "تم التسليم", CANCELLED: "ملغي", REJECTED: "مرفوض",
    ASSIGNED_DRIVER: "مُسند", ACCEPTED_DRIVER: "مقبول",
  };
  return labels[status] ?? status.replaceAll("_", " ");
}
function friendlyError(code: string) {
  const messages: Record<string, string> = {
    INVALID_CREDENTIALS: "بيانات الدخول غير صحيحة.", RATE_LIMITED: "محاولات كثيرة. انتظر قليلاً ثم حاول.",
    AUTH_NOT_CONFIGURED: "إعدادات تسجيل الدخول غير مكتملة على الخادم.",
    TEMPORARY_UNAVAILABLE: "الخدمة غير متاحة مؤقتاً. حاول مرة أخرى.",
    UNAUTHENTICATED: "انتهت الجلسة. سجّل الدخول مجدداً.", FORBIDDEN: "هذا الحساب لا يملك صلاحية هذه الصفحة.",
    CUSTOMER_ORDERS_UNAVAILABLE: "تعذر تحميل الطلبات الآن.", MERCHANT_ORDERS_UNAVAILABLE: "تعذر تحميل طلبات المتجر.",
    DRIVER_TASKS_UNAVAILABLE: "تعذر تحميل مهام التوصيل.",
    MERCHANT_CATALOG_UNAVAILABLE: "تعذر تحميل كتالوج المتجر.",
    PRODUCT_CREATE_UNAVAILABLE: "تعذر إضافة المنتج الآن.",
    PRODUCT_UPDATE_UNAVAILABLE: "تعذر حفظ تعديلات المنتج الآن.",
  };
  return messages[code] ?? "لم نتمكن من إتمام العملية. (" + code + ")";
}

export default function WorkspacePage() {
  const [user, setUser] = useState<User | null>(null);
  const [locale, setLocale] = useState<CityGoLocale>("ar");
  useEffect(() => { const sync = () => setLocale(readCityGoLocale()); sync(); window.addEventListener("citygo:locale-change", sync); window.addEventListener("storage", sync); return () => { window.removeEventListener("citygo:locale-change", sync); window.removeEventListener("storage", sync); }; }, []);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [view, setView] = useState<"customer" | "merchant" | "courier" | "admin">("customer");
  const [orders, setOrders] = useState<Order[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [merchantId, setMerchantId] = useState("");

  const [merchantSection, setMerchantSection] = useState<"orders" | "catalog">("orders");
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [catalogCategories, setCatalogCategories] = useState<CatalogCategory[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productDraft, setProductDraft] = useState<ProductDraft>(emptyProductDraft());

  const [tasks, setTasks] = useState<Task[]>([]);
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [dispatchQueue, setDispatchQueue] = useState<DispatchQueue | null>(null);
  const [selectedDriverIds, setSelectedDriverIds] = useState<Record<string,string>>({});
  const [dispatchSearch, setDispatchSearch] = useState("");
  const [driverStatus, setDriverStatus] = useState("OFFLINE");
  const [health, setHealth] = useState("checking");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [orderFilter, setOrderFilter] = useState<"ALL" | "ACTIVE" | "COMPLETED" | "CANCELLED">("ALL");
  const [orderSearch, setOrderSearch] = useState("");
  const [taskSearch, setTaskSearch] = useState("");
  const [taskFilter, setTaskFilter] = useState<"ALL" | "WAITING" | "IN_PROGRESS">("ALL");

  const loadIdentity = useCallback(async () => {
    const result = await request<{ user: User }>("/api/v1/me");
    setUser(result.user);
    const roles = result.user.roles;
    const next = roles.includes("CUSTOMER") ? "customer"
      : roles.includes("MERCHANT_OWNER") || roles.includes("MERCHANT_STAFF") ? "merchant"
      : roles.includes("DRIVER") ? "courier" : "admin";
    setView(next);
    return result.user;
  }, []);

  const loadData = useCallback(async (activeUser: User, activeView: typeof view, selectedMerchant = merchantId) => {
    setError("");
    try {
      if (activeView === "customer" && activeUser.roles.includes("CUSTOMER")) {
        const data = await request<{ orders: Order[] }>("/api/v1/me/orders?page=1&pageSize=30");
        setOrders(data.orders);
      } else if (activeView === "merchant" && (activeUser.roles.includes("MERCHANT_OWNER") || activeUser.roles.includes("MERCHANT_STAFF"))) {
        const data = await request<{ merchants: Merchant[] }>("/api/v1/merchant/me");
        setMerchants(data.merchants);
        const chosen = data.merchants.find((m) => m.id === selectedMerchant) ?? data.merchants[0];
        setMerchantId(chosen?.id ?? "");
        if (chosen) {
          const canReadOrders = chosen.permissions.includes("orders:read");
          const canReadCatalogForMerchant = chosen.permissions.includes("catalog:read");
          if (chosen.id !== merchantId) setMerchantSection(canReadOrders ? "orders" : "catalog");
          setCatalogLoading(canReadCatalogForMerchant);
          const [result, catalog] = await Promise.all([
            canReadOrders
              ? request<{ orders: Order[] }>(`/api/v1/merchant/orders?merchantId=${encodeURIComponent(chosen.id)}&page=1&pageSize=30`)
              : Promise.resolve({ orders: [] as Order[] }),
            canReadCatalogForMerchant
              ? request<CatalogPayload>(`/api/v1/merchant/catalog?merchantId=${encodeURIComponent(chosen.id)}`)
              : Promise.resolve(null),
          ]);
          setOrders(result.orders);
          setCatalogProducts(catalog?.products ?? []);
          setCatalogCategories(catalog?.categories ?? []);
          setCatalogLoading(false);
        } else {
          setOrders([]);
          setCatalogProducts([]);
          setCatalogCategories([]);
          setCatalogLoading(false);
        }
      } else if (activeView === "courier" && activeUser.roles.includes("DRIVER")) {
        const [profile, data] = await Promise.all([
          request<{ driver: { status: string } }>("/api/v1/driver/me"),
          request<{ tasks: Task[] }>("/api/v1/driver/tasks"),
        ]);
        setDriverStatus(profile.driver.status);
        setTasks(data.tasks);
      } else if (activeView === "admin" && activeUser.roles.includes("OPERATIONS_ADMIN")) {
        const [data, queue] = await Promise.all([
          request<AdminOverview>("/api/v1/admin/overview"),
          request<DispatchQueue>("/api/v1/admin/dispatch"),
        ]);
        setAdminOverview(data);
        setDispatchQueue(queue);
        setSelectedDriverIds((current) => {
          const next = { ...current };
          for (const order of queue.orders) if (!next[order.id] && queue.drivers[0]) next[order.id] = queue.drivers[0].id;
          return next;
        });
      }
      setLastUpdatedAt(new Date().toISOString());
    } catch (err) {
      setCatalogLoading(false);
      setError(friendlyError(err instanceof Error ? err.message : "REQUEST_FAILED"));
    }
  }, [merchantId, view]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      request<{ status: string }>("/api/health").then((x) => x.status).catch(() => "unavailable"),
      request<{ user: User }>("/api/v1/me").catch(() => null),
    ]).then(([apiStatus, identity]) => {
      if (!mounted) return;
      setHealth(apiStatus);
      if (identity?.user) {
        setUser(identity.user);
        const roles = identity.user.roles;
        const next = roles.includes("CUSTOMER") ? "customer"
          : roles.includes("MERCHANT_OWNER") || roles.includes("MERCHANT_STAFF") ? "merchant"
          : roles.includes("DRIVER") ? "courier" : "admin";
        setView(next);
      }
      setLoading(false);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (user) void loadData(user, view);
  }, [user, view, loadData]);

  useEffect(() => {
    if (!user || view === "admin" || (view === "merchant" && merchantSection !== "orders")) return;
    let inFlight = false;
    const refresh = () => {
      if (document.visibilityState !== "visible" || inFlight) return;
      inFlight = true;
      void loadData(user, view).finally(() => { inFlight = false; });
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user, view, merchantSection, loadData]);

  async function login(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await request("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ identifier, password }) }, false);
      const result = await request<{ user: User }>("/api/v1/me", {}, false);
      setUser(result.user); setPassword("");
    } catch (err) { setError(friendlyError(err instanceof Error ? err.message : "REQUEST_FAILED")); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true);
    try { await request("/api/v1/auth/logout", { method: "POST" }, false); }
    catch (err) { setError(friendlyError(err instanceof Error ? err.message : "REQUEST_FAILED")); }
    setUser(null); setOrders([]); setTasks([]); setMerchants([]); setBusy(false);
  }
  async function changeOrder(orderId: string, status: string, reason?: string) {
    setBusy(true); setError("");
    try {
      await request(`/api/v1/orders/${orderId}/status`, { method: "PATCH", body: JSON.stringify({ status, ...(reason ? { reason } : {}) }) });
      if (user) await loadData(user, view, merchantId);
    } catch (err) { setError(friendlyError(err instanceof Error ? err.message : "REQUEST_FAILED")); }
    finally { setBusy(false); }
  }
  async function taskAction(taskId: string, action: "accept" | "decline") {
    setBusy(true); setError("");
    try {
      await request(`/api/v1/driver/tasks/${taskId}/${action}`, { method: "POST", body: "{}" });
      if (user) await loadData(user, "courier");
    } catch (err) { setError(friendlyError(err instanceof Error ? err.message : "REQUEST_FAILED")); }
    finally { setBusy(false); }
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault();
    if (!merchantId) return;
    const priceMinor = priceToMinorUnits(productDraft.price);
    const currency = productDraft.currency.trim().toUpperCase();
    if (!priceMinor) { setError("أدخل سعراً صحيحاً أكبر من صفر وبحد أقصى منزلتين عشريتين."); return; }
    if (!/^[A-Z]{3}$/.test(currency)) { setError("رمز العملة يجب أن يتكون من ثلاثة أحرف لاتينية."); return; }
    setBusy(true); setError("");
    const payload = {
      nameAr: productDraft.nameAr.trim(),
      nameEn: productDraft.nameEn.trim(),
      description: productDraft.description.trim() || null,
      priceMinor,
      currency,
      categoryId: productDraft.categoryId || null,
      status: productDraft.status,
    };
    try {
      if (editingProductId) {
        await request(`/api/v1/merchant/catalog/${editingProductId}`, {
          method: "PATCH", body: JSON.stringify(payload),
        });
      } else {
        await request("/api/v1/merchant/catalog", {
          method: "POST", body: JSON.stringify({ merchantId, ...payload }),
        });
      }
      setProductDraft(emptyProductDraft());
      setEditingProductId(null);
      if (user) await loadData(user, "merchant", merchantId);
    } catch (err) {
      setError(friendlyError(err instanceof Error ? err.message : "REQUEST_FAILED"));
    } finally {
      setBusy(false);
    }
  }

  function editProduct(product: CatalogProduct) {
    setEditingProductId(product.id);
    setProductDraft({
      nameAr: product.nameAr,
      nameEn: product.nameEn,
      description: product.description ?? "",
      price: minorUnitsToPrice(product.priceMinor),
      currency: product.currency,
      status: product.status,
      categoryId: product.categoryId ?? "",
    });
    setMerchantSection("catalog");
  }

  function resetProductForm() {
    setEditingProductId(null);
    setProductDraft(emptyProductDraft());
  }

  async function assignDriver(orderId: string) {
    const driverProfileId = selectedDriverIds[orderId];
    if (!driverProfileId) { setError("لا يوجد مندوب متاح لإسناد الطلب."); return; }
    setBusy(true); setError("");
    try {
      await request(`/api/v1/admin/orders/${orderId}/assign-driver`, { method: "POST", body: JSON.stringify({ driverProfileId }) });
      if (user) await loadData(user, "admin");
    } catch (err) { setError(friendlyError(err instanceof Error ? err.message : "REQUEST_FAILED")); }
    finally { setBusy(false); }
  }
  async function availability(status: "AVAILABLE" | "OFFLINE") {
    setBusy(true); setError("");
    try {
      await request("/api/v1/driver/me/status", { method: "PATCH", body: JSON.stringify({ status }) });
      setDriverStatus(status);
    } catch (err) { setError(friendlyError(err instanceof Error ? err.message : "REQUEST_FAILED")); }
    finally { setBusy(false); }
  }

  const visibleOrders = useMemo(() => {
    const query = orderSearch.trim().toLocaleLowerCase();
    return orders.filter((order) => {
      if (orderFilter !== "ALL" && orderGroup(order.status) !== orderFilter) return false;
      if (!query) return true;
      const searchable = [order.publicCode, order.merchant?.displayName, order.customer?.displayName, ...order.items.map((item) => item.productName)].filter(Boolean).join(" ").toLocaleLowerCase();
      return searchable.includes(query);
    });
  }, [orders, orderFilter, orderSearch]);
  const merchantOrderStats = useMemo(() => ({
    pending: orders.filter((order) => order.status === "PENDING_MERCHANT").length,
    preparing: orders.filter((order) => order.status === "ACCEPTED" || order.status === "PREPARING").length,
    ready: orders.filter((order) => order.status === "READY_FOR_PICKUP").length,
  }), [orders]);
  const visibleTasks = useMemo(() => {
    const query = taskSearch.trim().toLocaleLowerCase();
    return tasks.filter((task) => {
      if (taskFilter === "WAITING" && task.status !== "ASSIGNED") return false;
      if (taskFilter === "IN_PROGRESS" && task.status !== "ACCEPTED" && task.status !== "PICKED_UP") return false;
      if (!query) return true;
      const address = task.order.address;
      const searchable = [
        task.order.publicCode, task.order.merchant.displayName, task.order.customer.displayName,
        address?.recipient, address?.phone, address?.addressLine, address?.area, address?.city,
        ...task.order.items.map((item) => item.productName),
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      return searchable.includes(query);
    });
  }, [tasks, taskSearch, taskFilter]);
  const visibleDispatchOrders = useMemo(() => {
    const query = dispatchSearch.trim().toLocaleLowerCase();
    const queueOrders = dispatchQueue?.orders ?? [];
    if (!query) return queueOrders;
    return queueOrders.filter((order) => [
      order.publicCode, order.merchant.displayName, order.address?.area, order.address?.city,
      ...order.items.map((item) => item.productName),
    ].filter(Boolean).join(" ").toLocaleLowerCase().includes(query));
  }, [dispatchQueue, dispatchSearch]);
  const waitingTasks = tasks.filter((task) => task.status === "ASSIGNED").length;
  const inProgressTasks = tasks.filter((task) => task.status === "ACCEPTED" || task.status === "PICKED_UP").length;
  const canMerchant = Boolean(user?.roles.some((r) => r === "MERCHANT_OWNER" || r === "MERCHANT_STAFF"));
  const canCourier = Boolean(user?.roles.includes("DRIVER"));
  const canCustomer = Boolean(user?.roles.includes("CUSTOMER"));
  const activeMerchant = merchants.find((merchant) => merchant.id === merchantId) ?? merchants[0];
  const canReadCatalog = Boolean(activeMerchant?.permissions.includes("catalog:read"));
  const canManageCatalog = Boolean(activeMerchant?.permissions.includes("catalog:manage"));

  const availableViews = useMemo(() => [
    ...(canCustomer ? [{ id: "customer" as const, label: "العميل" }] : []),
    ...(canMerchant ? [{ id: "merchant" as const, label: "التاجر" }] : []),
    ...(canCourier ? [{ id: "courier" as const, label: "المندوب" }] : []),
    ...(user?.roles.includes("OPERATIONS_ADMIN") || user?.roles.includes("FINANCE_ADMIN") ? [{ id: "admin" as const, label: "الإدارة" }] : []),
  ], [canCustomer, canMerchant, canCourier, user]);

  if (loading) return <main className="live-workspace" dir={locale === "ar" || locale === "ur" ? "rtl" : "ltr"}><div className="live-loading">جاري التحقق من اتصال CITY GO...</div></main>;

  if (!user) return (
    <main className="live-workspace" dir="rtl">
      <header className="live-header"><a href="/"><Image src="/city-go-logo.png" alt="CITY GO" width={66} height={66} unoptimized /><span><b>CITY GO</b><small>YOUR CITY. ONE APP.</small></span></a><a href="/">العودة للرئيسية ←</a></header>
      <section className="live-login">
        <div className="live-login-copy"><span className="live-eyebrow">CITY GO · HURGHADA</span><h1>كل المدينة، تحت إدارة واحدة.</h1><p>سجّل الدخول للوصول إلى حسابك وبياناتك الحقيقية. لا توجد حسابات تجريبية أو طلبات وهمية في هذه المساحة.</p><div className="live-health"><i className={health === "ready" ? "health-dot ready" : "health-dot"} /> حالة الخادم: {health === "ready" ? "متصل بقاعدة البيانات" : "غير متاح حالياً"}</div></div>
        <form className="live-login-card" onSubmit={login}>
          <span className="live-eyebrow">SECURE SIGN IN</span><h2>تسجيل الدخول</h2><p>استخدم البريد الإلكتروني أو رقم الهاتف المسجل.</p>
          <label>البريد الإلكتروني أو الهاتف<input autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required maxLength={254} /></label>
          <label>كلمة المرور<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required maxLength={256} /></label>
          {error && <div className="live-error" role="alert">{error}</div>}
          <button className="live-primary" disabled={busy}>{busy ? "جارٍ تسجيل الدخول..." : "دخول آمن ←"}</button>
          <div className="live-register-link"><a href="/register">إنشاء حساب عميل جديد</a><a href="/forgot-password">نسيت كلمة المرور؟</a></div>
        </form>
      </section>
    </main>
  );

  return (
    <main className="live-workspace" dir="rtl">
      <header className="live-header"><a href="/"><Image src="/city-go-logo.png" alt="CITY GO" width={58} height={58} unoptimized /><span><b>CITY GO</b><small>YOUR CITY. ONE APP.</small></span></a><div className="live-user"><a className="live-account-link" href="/account">حسابي وعناويني</a>{(user.roles.includes("SUPPORT") || user.roles.includes("OPERATIONS_ADMIN")) && <a className="live-account-link" href="/support/desk">مركز إدارة الدعم</a>}<span>{user.displayName}</span><button onClick={logout} disabled={busy}>تسجيل الخروج</button></div></header>
      <section className="live-welcome"><div><span className="live-eyebrow">CITY GO · مساحة التشغيل</span><h1>أهلاً، {user.displayName}</h1><p>بيانات الحساب والطلبات تُحمّل مباشرة من قاعدة البيانات.</p>{lastUpdatedAt && <small>آخر تحديث: {new Date(lastUpdatedAt).toLocaleTimeString("ar-EG")} · التحديث التلقائي كل 30 ثانية</small>}</div><div className="live-connection"><i className="health-dot ready" /> قاعدة البيانات متصلة</div></section>
      {availableViews.length > 1 && <nav className="live-tabs">{availableViews.map((item) => <button key={item.id} className={view === item.id ? "selected" : ""} onClick={() => setView(item.id)}>{item.label}</button>)}</nav>}
      {error && <div className="live-error live-page-error" role="alert">{error}</div>}

      {view === "customer" && canCustomer && <section className="live-panel">
        <div className="live-panel-heading"><div><span className="live-eyebrow">CUSTOMER ACCOUNT</span><h2>طلباتي</h2></div><div className="live-order-actions"><a className="live-account-link" href="/support">مركز المساعدة</a><button onClick={() => void loadData(user, "customer")} disabled={busy}>تحديث ↻</button></div></div>
        <div className="live-order-toolbar"><label>بحث<input type="search" value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="رقم الطلب أو المتجر أو المنتج" /></label><label>الحالة<select value={orderFilter} onChange={(e) => setOrderFilter(e.target.value as typeof orderFilter)}><option value="ALL">كل الطلبات</option><option value="ACTIVE">قيد التنفيذ</option><option value="COMPLETED">مكتملة</option><option value="CANCELLED">ملغاة / مرفوضة</option></select></label><span>{visibleOrders.length} من {orders.length} طلب</span><button type="button" onClick={() => { setOrderSearch(""); setOrderFilter("ALL"); }}>مسح الفلاتر</button></div>{orders.length === 0 ? <div className="live-empty">لا توجد طلبات مرتبطة بحسابك حتى الآن.</div> : <div className="live-order-list">{visibleOrders.length === 0 && <div className="live-empty">لا توجد طلبات تطابق البحث أو حالة الطلب المحددة.</div>}{visibleOrders.map((order) => <article className="live-order" key={order.id}><div className="live-order-top"><b>{order.publicCode}</b><span>{statusLabel(order.status)}</span></div><p>{order.merchant?.displayName ?? "CITY GO"} · {new Date(order.createdAt).toLocaleString("ar-EG")}</p><div className="live-order-items">{order.items.map((item, i) => <span key={item.id ?? i}>{item.productName} × {item.quantity}</span>)}</div><div className="live-customer-order-meta"><span>{order.fulfillmentType === "DELIVERY" ? "توصيل" : "استلام من المتجر"}</span>{order.address && <span>{[order.address.addressLine,order.address.area,order.address.city].filter(Boolean).join("، ")}</span>}{order.customerNote && <span>ملاحظتك: {order.customerNote}</span>}</div><strong>{money(order.totalMinor, order.currency)}</strong>{order.history && order.history.length>0 && <details className="live-order-history"><summary>سجل تحديثات الطلب ({order.history.length})</summary><ol>{order.history.map((entry,i)=><li key={i}><b>{statusLabel(entry.toStatus)}</b><time>{new Date(entry.createdAt).toLocaleString("ar-EG")}</time>{entry.note&&<small>{entry.note}</small>}</li>)}</ol></details>}{(order.status === "PENDING_MERCHANT" || order.status === "ACCEPTED") && <button className="live-cancel-order" disabled={busy} onClick={()=>{if(window.confirm("هل تريد إلغاء هذا الطلب؟"))void changeOrder(order.id,"CANCELLED","ألغى العميل الطلب من حسابه");}}>إلغاء الطلب</button>}</article>)}</div>}
      </section>}

      {view === "merchant" && canMerchant && <section className="live-panel">
        <div className="live-panel-heading"><div><span className="live-eyebrow">MERCHANT WORKSPACE</span><h2>{merchantSection === "orders" ? "طلبات المتجر" : "إدارة الكتالوج"}</h2></div><div className="live-order-actions">{activeMerchant?.permissions.includes("team:manage") && <a className="live-account-link" href="/merchant-profile">بيانات المتجر</a>}<button onClick={() => user && void loadData(user, "merchant", merchantId)} disabled={busy}>تحديث ↻</button></div></div>
        {merchants.length > 1 && <label className="live-select-label">المتجر<select value={merchantId} onChange={(e) => { setMerchantId(e.target.value); setMerchantSection("orders"); resetProductForm(); if (user) void loadData(user, "merchant", e.target.value); }}>{merchants.map((m) => <option value={m.id} key={m.id}>{m.displayName}</option>)}</select></label>}
        {(activeMerchant?.permissions.includes("orders:read") || canReadCatalog) && <nav className="live-merchant-tabs">{activeMerchant?.permissions.includes("orders:read") && <button className={merchantSection === "orders" ? "selected" : ""} onClick={() => setMerchantSection("orders")}>الطلبات</button>}{canReadCatalog && <button className={merchantSection === "catalog" ? "selected" : ""} onClick={() => setMerchantSection("catalog")}>الكتالوج ({catalogProducts.length})</button>}</nav>}
        {!merchants.length ? <div className="live-empty">لا يوجد متجر نشط مرتبط بهذا الحساب.</div>
          : merchantSection === "orders" && activeMerchant?.permissions.includes("orders:read") ? (<><div className="live-order-toolbar"><label>بحث<input type="search" value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="رقم الطلب أو المتجر أو المنتج" /></label><label>الحالة<select value={orderFilter} onChange={(e) => setOrderFilter(e.target.value as typeof orderFilter)}><option value="ALL">كل الطلبات</option><option value="ACTIVE">قيد التنفيذ</option><option value="COMPLETED">مكتملة</option><option value="CANCELLED">ملغاة / مرفوضة</option></select></label><span>{visibleOrders.length} من {orders.length} طلب</span><button type="button" onClick={() => { setOrderSearch(""); setOrderFilter("ALL"); }}>مسح الفلاتر</button></div><div className="live-merchant-order-stats"><article><small>بانتظار قبول المتجر</small><b>{merchantOrderStats.pending}</b></article><article><small>قيد التجهيز</small><b>{merchantOrderStats.preparing}</b></article><article><small>جاهز للاستلام</small><b>{merchantOrderStats.ready}</b></article></div>{orders.length === 0 ? <div className="live-empty">لا توجد طلبات حالياً لهذا المتجر.</div> : <div className="live-order-list">{visibleOrders.length === 0 && <div className="live-empty">لا توجد طلبات تطابق البحث أو حالة الطلب المحددة.</div>}{visibleOrders.map((order) => <article className="live-order" key={order.id}><div className="live-order-top"><b>{order.publicCode}</b><span>{statusLabel(order.status)}</span></div><p>العميل: {order.guestName ?? order.customer?.displayName ?? "—"} · {new Date(order.createdAt).toLocaleString("ar-EG")}</p>{order.guestPhone && <p><a className="live-contact-link" href={`tel:${order.guestPhone}`}>اتصال بالعميل: {order.guestPhone}</a></p>}<div className="live-order-items">{order.items.map((item, i) => <span key={item.id ?? i}>{item.productName} × {item.quantity}</span>)}</div><div className="live-merchant-order-context"><span className="live-order-tag">{order.fulfillmentType === "DELIVERY" ? "طلب توصيل" : "طلب استلام من المتجر"}</span>{order.fulfillmentType === "DELIVERY" && order.address && <><p><b>المستلم والعنوان:</b> {order.address.recipient} · {[order.address.addressLine, order.address.area, order.address.city].filter(Boolean).join("، ")}</p>{order.address.phone && <a href={`tel:${order.address.phone}`}>اتصال بالعميل: {order.address.phone}</a>}{order.address.instructions && <p><b>تعليمات الوصول:</b> {order.address.instructions}</p>}</>}{order.customerNote && <p><b>ملاحظة العميل:</b> {order.customerNote}</p>}</div><div className="live-order-bottom"><strong>{money(order.totalMinor, order.currency)}</strong><div className="live-order-actions">
          {order.status === "PENDING_MERCHANT" && <><button onClick={() => changeOrder(order.id, "ACCEPTED")} disabled={busy}>قبول الطلب</button><button className="danger" onClick={() => { const reason=window.prompt("اكتب سبب رفض الطلب:"); if(reason&&reason.trim().length>=3) void changeOrder(order.id,"REJECTED",reason.trim()); }} disabled={busy}>رفض</button></>}
          {order.status === "ACCEPTED" && <button onClick={() => changeOrder(order.id, "PREPARING")} disabled={busy}>بدء التجهيز</button>}
          {order.status === "PREPARING" && <button onClick={() => changeOrder(order.id, "READY_FOR_PICKUP")} disabled={busy}>جاهز للاستلام</button>}
        </div></div></article>)}</div>}</>)
          : canReadCatalog ? <div className="live-catalog-workspace">
              {canManageCatalog && <form className="live-product-form" onSubmit={saveProduct}>
                <div className="live-catalog-form-heading"><div><span className="live-eyebrow">PRODUCT MANAGEMENT</span><h3>{editingProductId ? "تعديل المنتج" : "إضافة منتج جديد"}</h3></div>{editingProductId && <button type="button" className="live-secondary-button" onClick={resetProductForm}>إلغاء التعديل</button>}</div>
                <div className="live-product-fields">
                  <label>اسم المنتج بالعربية<input value={productDraft.nameAr} onChange={(e) => setProductDraft((x) => ({ ...x, nameAr: e.target.value }))} required maxLength={120} /></label>
                  <label>اسم المنتج بالإنجليزية<input value={productDraft.nameEn} onChange={(e) => setProductDraft((x) => ({ ...x, nameEn: e.target.value }))} required maxLength={120} /></label>
                  <label>السعر<input value={productDraft.price} onChange={(e) => setProductDraft((x) => ({ ...x, price: e.target.value }))} required inputMode="decimal" placeholder="مثال: 125.50" /></label>
                  <label>العملة (3 أحرف)<input value={productDraft.currency} onChange={(e) => setProductDraft((x) => ({ ...x, currency: e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0,3) }))} required maxLength={3} placeholder="EGP" /></label>
                  <label>التصنيف<select value={productDraft.categoryId} onChange={(e) => setProductDraft((x) => ({ ...x, categoryId: e.target.value }))}><option value="">بدون تصنيف</option>{catalogCategories.map((category) => <option key={category.id} value={category.id}>{category.nameAr} / {category.nameEn}</option>)}</select></label>
                  <label>حالة المنتج<select value={productDraft.status} onChange={(e) => setProductDraft((x) => ({ ...x, status: e.target.value as ProductDraft["status"] }))}><option value="DRAFT">مسودة</option><option value="ACTIVE">نشط ويظهر للعملاء</option><option value="HIDDEN">مخفي</option><option value="OUT_OF_STOCK">نفد المخزون</option></select></label>
                  <label className="wide">الوصف<textarea value={productDraft.description} onChange={(e) => setProductDraft((x) => ({ ...x, description: e.target.value }))} maxLength={2000} rows={3} /></label>
                </div>
                <div className="live-product-form-actions"><button type="submit" disabled={busy}>{busy ? "جارٍ الحفظ..." : editingProductId ? "حفظ التعديلات" : "إضافة المنتج"}</button><small>المنتج الجديد يُحفظ كمسودة ما لم تغيّر حالته إلى نشط.</small></div>
              </form>}
              {catalogLoading ? <div className="live-empty">جاري تحميل الكتالوج...</div>
                : catalogProducts.length === 0 ? <div className="live-empty">لا توجد منتجات في كتالوج هذا المتجر حتى الآن.</div>
                : <div className="live-catalog-list">{catalogProducts.map((product) => <article className="live-catalog-product" key={product.id}>
                    <div><h4>{product.nameAr}</h4><p>{product.nameEn}</p>{product.category && <small>{product.category.nameAr} / {product.category.nameEn}</small>}<span className={"live-product-status " + product.status.toLowerCase()}>{productStatusLabel(product.status)}</span></div>
                    <div className="live-catalog-product-actions"><strong>{money(product.priceMinor, product.currency)}</strong>{canManageCatalog && <button onClick={() => editProduct(product)} disabled={busy}>تعديل</button>}</div>
                  </article>)}</div>}
            </div>
          : <div className="live-empty">هذا الحساب لا يملك صلاحية قراءة كتالوج المنتجات.</div>}
      </section>}

      {view === "courier" && canCourier && <section className="live-panel">
        <div className="live-panel-heading"><div><span className="live-eyebrow">COURIER WORKSPACE</span><h2>مهام التوصيل</h2></div><button onClick={() => user && void loadData(user, "courier")} disabled={busy}>تحديث ↻</button></div>
        <div className="live-availability"><span>حالة التوفر: <b>{driverStatus === "AVAILABLE" ? "متاح لاستلام المهام" : driverStatus}</b></span><button onClick={() => availability(driverStatus === "AVAILABLE" ? "OFFLINE" : "AVAILABLE")} disabled={busy}>{driverStatus === "AVAILABLE" ? "إيقاف التوفر" : "تفعيل التوفر"}</button></div>
        <div className="live-driver-task-toolbar">
          <label>ابحث في المهام<input type="search" value={taskSearch} onChange={(e) => setTaskSearch(e.target.value)} placeholder="رقم الطلب أو العميل أو العنوان أو المنتج" /></label>
          <label>عرض المهام<select value={taskFilter} onChange={(e) => setTaskFilter(e.target.value as typeof taskFilter)}><option value="ALL">كل المهام</option><option value="WAITING">بانتظار قرارك ({waitingTasks})</option><option value="IN_PROGRESS">قيد التنفيذ ({inProgressTasks})</option></select></label>
          <span>{visibleTasks.length} من {tasks.length} مهمة</span>
          <button type="button" onClick={() => { setTaskSearch(""); setTaskFilter("ALL"); }}>مسح البحث</button>
        </div>
        {tasks.length === 0 ? <div className="live-empty">لا توجد مهام مسندة إليك حالياً.</div> : visibleTasks.length === 0 ? <div className="live-empty">لا توجد مهام تطابق البحث أو التصفية المحددة.</div> : <div className="live-order-list">{visibleTasks.map((task) => <article className="live-order" key={task.id}><div className="live-order-top"><b>{task.order.publicCode}</b><span>{statusLabel(task.status)}</span></div><p>المتجر: {task.order.merchant.displayName} · العميل: {task.order.customer.displayName}</p><p>العنوان: {task.order.address ? [task.order.address.addressLine, task.order.address.area, task.order.address.city].filter(Boolean).join("، ") : "غير محدد"}</p>{task.order.address?.recipient && <p>المستلم: {task.order.address.recipient}</p>}{task.order.address && <p><a className="live-contact-link" href={task.order.address.latitude && task.order.address.longitude ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${task.order.address.latitude},${task.order.address.longitude}`)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([task.order.address.addressLine,task.order.address.area,task.order.address.city].filter(Boolean).join(", "))}`} target="_blank" rel="noopener noreferrer">فتح الاتجاهات إلى العميل ↗</a></p>}{task.order.address?.phone && <p><a className="live-contact-link" href={`tel:${task.order.address.phone}`}>اتصال بالعميل: {task.order.address.phone}</a></p>}{task.order.address?.instructions && <p>تعليمات الوصول: {task.order.address.instructions}</p>}{task.order.customerNote && <p>ملاحظة العميل: {task.order.customerNote}</p>}{task.order.merchant.phone && <p><a className="live-contact-link" href={`tel:${task.order.merchant.phone}`}>اتصال بالمتجر: {task.order.merchant.phone}</a></p>}<div className="live-order-items">{task.order.items.map((item, i) => <span key={i}>{item.productName} × {item.quantity}</span>)}</div><div className="live-order-bottom"><strong>{money(task.order.totalMinor, task.order.currency)}</strong><div className="live-order-actions">{task.status === "ASSIGNED" && <><button onClick={() => taskAction(task.id, "accept")} disabled={busy}>قبول المهمة</button><button className="danger" onClick={() => taskAction(task.id, "decline")} disabled={busy}>رفض المهمة</button></>}{task.status === "ACCEPTED" && <button onClick={() => changeOrder(task.order.id, "PICKED_UP")} disabled={busy}>استلام الطلب من المتجر</button>}{task.status === "PICKED_UP" && <button onClick={() => changeOrder(task.order.id, "DELIVERED")} disabled={busy}>تأكيد التسليم للعميل</button>}</div></div></article>)}</div>}
      </section>}

      {view === "admin" && <section className="live-panel">
        <div className="live-panel-heading"><div><span className="live-eyebrow">OPERATIONS CONTROL CENTER</span><h2>لوحة عمليات CITY GO</h2></div><button onClick={() => user && void loadData(user, "admin")} disabled={busy}>تحديث ↻</button></div>
        {!user.roles.includes("OPERATIONS_ADMIN") ? <div className="live-empty">حساب المالية لا يملك صلاحية لوحة العمليات. لوحة المالية والتسويات ستأتي في مسار مستقل.</div>
          : !adminOverview ? <div className="live-empty">يلزم تفعيل والتحقق من المصادقة الثنائية (MFA) لحساب الإدارة قبل عرض البيانات التشغيلية.</div>
          : <>
            <nav aria-label="روابط الإدارة" className="live-order-toolbar" style={{display:"flex",gap:10,flexWrap:"wrap",margin:"12px 0 20px"}}>
              <a href="/admin/customers" style={{display:"inline-flex",alignItems:"center",padding:"10px 14px",borderRadius:10,background:"#e7f4f1",color:"#116a63",fontWeight:700,textDecoration:"none"}}>إدارة العملاء</a>
              <a href="/admin/orders" style={{display:"inline-flex",alignItems:"center",padding:"10px 14px",borderRadius:10,background:"#e7f4f1",color:"#116a63",fontWeight:700,textDecoration:"none"}}>متابعة كل الطلبات</a>
              <a href="/admin/merchants" style={{display:"inline-flex",alignItems:"center",padding:"10px 14px",borderRadius:10,background:"#e7f4f1",color:"#116a63",fontWeight:700,textDecoration:"none"}}>طلبات انضمام التجار</a>
              <a href="/admin/merchants/operations" style={{display:"inline-flex",alignItems:"center",padding:"10px 14px",borderRadius:10,background:"#e7f4f1",color:"#116a63",fontWeight:700,textDecoration:"none"}}>تشغيل المتاجر</a>
            <a href="/admin/drivers" style={{display:"inline-flex",alignItems:"center",padding:"10px 14px",borderRadius:10,background:"#e7f4f1",color:"#116a63",fontWeight:700,textDecoration:"none"}}>إدارة المندوبين</a>
              <a href="/admin/service-areas" style={{display:"inline-flex",alignItems:"center",padding:"10px 14px",borderRadius:10,background:"#e7f4f1",color:"#116a63",fontWeight:700,textDecoration:"none"}}>مناطق التوصيل</a>
              <a href="/admin/dispatch" style={{display:"inline-flex",alignItems:"center",padding:"10px 14px",borderRadius:10,background:"#e7f4f1",color:"#116a63",fontWeight:700,textDecoration:"none"}}>توزيع الطلبات</a>
              <a href="/admin/support-cases" style={{display:"inline-flex",alignItems:"center",padding:"10px 14px",borderRadius:10,background:"#e7f4f1",color:"#116a63",fontWeight:700,textDecoration:"none"}}>مركز الدعم</a>
              </nav>
            <div className="live-admin-metrics">
              <article><small>إجمالي الطلبات</small><b>{adminOverview.metrics.totalOrders}</b></article>
              <article><small>طلبات بانتظار المتجر</small><b>{adminOverview.metrics.pendingOrders}</b></article>
              <article><small>متاجر نشطة</small><b>{adminOverview.metrics.activeMerchants}</b></article>
              <article><small>مندوبون متاحون</small><b>{adminOverview.metrics.availableDrivers}</b></article>
              <article><small>العملاء</small><b>{adminOverview.metrics.totalCustomers}</b></article>
              <article><small>طلبات تجار للمراجعة</small><b>{adminOverview.metrics.pendingMerchantApplications}</b></article>
            </div>
            <div className="live-panel-heading live-admin-subhead"><div><span className="live-eyebrow">ORDER STATUS</span><h2>توزيع الطلبات حسب الحالة</h2></div></div>
            <div className="live-admin-metrics">
              {(adminOverview.statusCounts ?? []).map((entry) => <article key={entry.status}><small>{statusLabel(entry.status)}</small><b>{entry.count}</b></article>)}
            </div>
            <div className="live-panel-heading live-admin-subhead"><div><span className="live-eyebrow">LIVE DISPATCH</span><h2>إسناد طلبات التوصيل</h2></div><span className="live-dispatch-count">{dispatchQueue?.orders.length ?? 0} طلب جاهز</span></div>
            {!dispatchQueue ? <div className="live-empty">تعذر تحميل قائمة الإسناد.</div> : dispatchQueue.orders.length === 0 ? <div className="live-empty">لا توجد طلبات توصيل جاهزة تنتظر مندوباً.</div> : <><div className="live-order-toolbar live-dispatch-toolbar"><label>ابحث عن طلب للتعيين<input type="search" value={dispatchSearch} onChange={(e) => setDispatchSearch(e.target.value)} placeholder="رقم الطلب أو المتجر أو المنطقة أو المنتج" /></label><span>{visibleDispatchOrders.length} من {dispatchQueue.orders.length} طلب</span><button type="button" onClick={() => setDispatchSearch("")}>مسح البحث</button></div>{visibleDispatchOrders.length === 0 ? <div className="live-empty">لا توجد طلبات توصيل تطابق البحث.</div> : <div className="live-order-list">{visibleDispatchOrders.map((order) => <article className="live-order live-dispatch-card" key={order.id}><div className="live-order-top"><b>{order.publicCode}</b><span>جاهز للإسناد</span></div><p>{order.merchant.displayName} · {[order.address?.area,order.address?.city].filter(Boolean).join("، ") || "العنوان غير محدد"}</p><div className="live-order-items">{order.items.map((item,i)=><span key={i}>{item.productName} × {item.quantity}</span>)}</div><div className="live-dispatch-controls"><strong>{money(order.totalMinor,order.currency)}</strong><select aria-label={"اختيار مندوب للطلب "+order.publicCode} value={selectedDriverIds[order.id] ?? ""} onChange={(e)=>setSelectedDriverIds((current)=>({...current,[order.id]:e.target.value}))} disabled={busy||dispatchQueue.drivers.length===0}><option value="">اختر المندوب</option>{dispatchQueue.drivers.map(driver=><option key={driver.id} value={driver.id}>{driver.displayName}</option>)}</select><button onClick={()=>assignDriver(order.id)} disabled={busy||dispatchQueue.drivers.length===0||!selectedDriverIds[order.id]}>إسناد للمندوب</button></div>{dispatchQueue.drivers.length===0&&<small className="live-dispatch-hint">لا يوجد مندوب متاح حالياً. سيظهر هنا عند تفعيل حالة التوفر.</small>}</article>)}</div>}</>}
            <div className="live-panel-heading live-admin-subhead"><div><span className="live-eyebrow">LATEST ACTIVITY</span><h2>أحدث الطلبات</h2></div></div>
            {adminOverview.recentOrders.length === 0 ? <div className="live-empty">لا توجد طلبات مسجلة بعد.</div> :
              <div className="live-order-list">{adminOverview.recentOrders.map((order) => <article className="live-order" key={order.id}>
                <div className="live-order-top"><b>{order.publicCode}</b><span>{statusLabel(order.status)}</span></div>
                <p>{order.customer?.displayName ?? "—"} · {order.merchant?.displayName ?? "—"} · {new Date(order.createdAt).toLocaleString("ar-EG")}</p>
                <strong>{money(order.totalMinor, order.currency)}</strong>
              </article>)}</div>}
          </>}
      </section>}
      <footer className="live-footer">CITY GO · YOUR CITY. ONE APP. <span>Hurghada, Red Sea, Egypt</span></footer>
    </main>
  );
}

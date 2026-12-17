"use client";

import "./track.css";
import { CITY_GO_LOCALES, readCityGoLocale, saveCityGoLocale, translateCityGoText, type CityGoLocale } from "../lib/locale";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type TrackingOrder = {
  publicCode: string;
  status: string;
  fulfillmentType: string;
  currency: string;
  totalMinor: string;
  createdAt: string;
  updatedAt: string;
  merchant: { displayName: string };
  items: { productName: string; quantity: number }[];
  history: { fromStatus: string | null; toStatus: string; createdAt: string }[];
};

function csrfCookie() {
  if (typeof document === "undefined") return "";
  const item = document.cookie.split("; ").find((part) => part.startsWith("citygo_csrf="));
  return item ? decodeURIComponent(item.slice("citygo_csrf=".length)) : "";
}

const statusAr: Record<string, string> = {
  PENDING_MERCHANT: "بانتظار قبول المتجر", ACCEPTED: "تم قبول الطلب",
  PREPARING: "قيد التجهيز", READY_FOR_PICKUP: "جاهز للاستلام",
  ASSIGNED: "تم تعيين مندوب", PICKED_UP: "خرج للتوصيل",
  DELIVERED: "تم التسليم", CANCELLED: "ملغي", REJECTED: "مرفوض",
};

export default function TrackOrderPage() {
  const [lang, setLang] = useState<CityGoLocale>("ar");
  const ar = lang === "ar";
  const t = (arabic: string, english: string) => ar ? arabic : translateCityGoText(english, lang);
  const statusEn: Record<string, string> = { PENDING_MERCHANT: "Waiting for store", ACCEPTED: "Accepted", PREPARING: "Being prepared", READY_FOR_PICKUP: "Ready for pickup", ASSIGNED: "Courier assigned", PICKED_UP: "On the way", DELIVERED: "Delivered", CANCELLED: "Cancelled", REJECTED: "Rejected" };
  const statusText = (status: string) => ar ? (statusAr[status] || status) : translateCityGoText(statusEn[status] || status, lang);
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<TrackingOrder | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const inFlight = useRef(false);

  useEffect(() => { const sync = () => setLang(readCityGoLocale()); sync(); window.addEventListener("citygo:locale-change", sync); window.addEventListener("storage", sync); return () => { window.removeEventListener("citygo:locale-change", sync); window.removeEventListener("storage", sync); }; }, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = ar || lang === "ur" ? "rtl" : "ltr"; }, [lang, ar]);

  const lookupOrder = useCallback(async (silent = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (!silent) { setBusy(true); setError(""); }
    else setRefreshing(true);
    try {
      const response = await fetch("/api/v1/orders/guest-lookup", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfCookie() },
        body: JSON.stringify({ publicCode: code, phone }),
      });
      const payload = await response.json();
      if (!response.ok) {
        const messages: Record<string, string> = {
          ORDER_NOT_FOUND: t("لم نعثر على طلب مطابق. راجع رقم الطلب ورقم الهاتف.", "No matching order found. Check the order number and phone."),
          RATE_LIMITED: t("محاولات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.", "Too many attempts. Wait a moment and try again."),
          AUTH_NOT_CONFIGURED: t("الخدمة غير متاحة مؤقتاً.", "The service is temporarily unavailable."),
          CSRF_VALIDATION_FAILED: t("انتهت صلاحية الصفحة. حدّث الصفحة وحاول مجدداً.", "This page has expired. Refresh and try again."),
        };
        throw new Error(messages[payload.error] || t("تعذر جلب حالة الطلب حالياً.", "Unable to retrieve the order status right now."));
      }
      setOrder(payload.order as TrackingOrder);
      setLastUpdated(new Date());
      if (!silent) setError("");
    } catch (cause) {
      if (!silent) setError(cause instanceof Error ? cause.message : t("حدث خطأ غير متوقع.", "An unexpected error occurred."));
    } finally {
      inFlight.current = false;
      if (!silent) setBusy(false);
      else setRefreshing(false);
    }
  }, [code, phone, lang]);

  async function lookup(event: FormEvent) {
    event.preventDefault();
    setOrder(null);
    setLastUpdated(null);
    await lookupOrder(false);
  }

  useEffect(() => {
    if (!order) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void lookupOrder(true);
    };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [order, lookupOrder]);

  return (
    <main className="track-page" dir={ar || lang === "ur" ? "rtl" : "ltr"}>
      <header className="track-header">
        <a href="/store" className="track-brand"><img src="/city-go-logo.png" alt="CITY GO" /><span>CITY GO<small>YOUR CITY. ONE APP.</small></span></a>
        <div className="track-header-actions"><select aria-label="Language" value={lang} onChange={(event) => saveCityGoLocale(event.target.value as CityGoLocale)}>{CITY_GO_LOCALES.map((code) => <option key={code} value={code}>{code.toUpperCase()}</option>)}</select><a href="/store">{t("العودة إلى المتاجر", "Back to stores")}</a></div>
      </header>
      <section className="track-intro">
        <span>{t("CITY GO · متابعة الطلب", "CITY GO · ORDER TRACKING")}</span>
        <h1>{t("تابع طلبك كضيف", "Track your guest order")}</h1>
        <p>{t("أدخل رقم الطلب ورقم الهاتف المستخدم عند إنشاء الطلب لعرض آخر تحديثات المتجر.", "Enter the order number and the phone used at checkout to see the latest store updates.")}</p>
      </section>
      <form className="track-form" onSubmit={lookup}>
        <label>{t("رقم الطلب", "Order number")}<input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="CG-XXXXXXXXXX" autoComplete="off" required maxLength={13} /></label>
        <label>{t("رقم الهاتف المصري", "Egyptian phone number")}<input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" autoComplete="tel" required /></label>
        <button type="submit" disabled={busy}>{busy ? t("جارٍ البحث...", "Searching...") : t("عرض حالة الطلب", "View order status")}</button>
        {error && <p className="track-error" role="alert">{error}</p>}
      </form>
      {order && (
        <section className="track-result" aria-live="polite">
          <div className="track-result-heading"><div><small>{t("رقم الطلب", "Order number")}</small><strong>{order.publicCode}</strong></div><span>{statusText(order.status)}</span></div>
          <button className="track-refresh" type="button" onClick={() => void lookupOrder(true)} disabled={busy || refreshing}>{refreshing ? t("جارٍ تحديث الحالة...", "Refreshing status...") : t("تحديث الحالة الآن", "Refresh status")}</button>
          <p>{t("المتجر:", "Store:")} <strong>{order.merchant.displayName}</strong></p>
          <p>{t("نوع الاستلام:", "Fulfillment:")} <strong>{order.fulfillmentType === "PICKUP" ? t("استلام من المتجر", "Store pickup") : t("توصيل", "Delivery")}</strong></p>
          <p>{t("الإجمالي:", "Total:")} <strong>{new Intl.NumberFormat(ar ? "ar-EG" : "en-EG", { style: "currency", currency: order.currency, maximumFractionDigits: 2 }).format(Number(order.totalMinor) / 100)}</strong></p>
          <h2>{t("المنتجات", "Items")}</h2>
          <ul>{order.items.map((item, index) => <li key={index}><span>{item.productName}</span><b>× {item.quantity}</b></li>)}</ul>
          <h2>{t("سجل حالة الطلب", "Order status history")}</h2>
          <ol className="track-timeline">{order.history.map((entry, index) => <li key={index}><span>{statusText(entry.toStatus)}</span><time>{new Date(entry.createdAt).toLocaleString(ar ? "ar-EG" : "en-EG")}</time></li>)}</ol>
          <small className="track-updated">{t("آخر تحديث من النظام:", "Last system update:")} {new Date(order.updatedAt).toLocaleString(ar ? "ar-EG" : "en-EG")}{lastUpdated && <> · {t("تم التحقق:", "Checked:")} {lastUpdated.toLocaleTimeString(ar ? "ar-EG" : "en-EG")}</>}</small>
        </section>
      )}
      <footer className="track-footnote">{t("تتحدث الحالة تلقائياً كل 30 ثانية أثناء فتح الصفحة. لا نعرض عنوان التوصيل أو بيانات الاتصال.", "Status refreshes automatically every 30 seconds while this page is open. Delivery address and contact details are not displayed.")}</footer>
    </main>
  );
}

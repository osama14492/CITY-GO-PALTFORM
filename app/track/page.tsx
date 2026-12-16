"use client";

import "./track.css";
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
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<TrackingOrder | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const inFlight = useRef(false);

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
          ORDER_NOT_FOUND: "لم نعثر على طلب مطابق. راجع رقم الطلب ورقم الهاتف.",
          RATE_LIMITED: "محاولات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.",
          AUTH_NOT_CONFIGURED: "الخدمة غير متاحة مؤقتاً.",
          CSRF_VALIDATION_FAILED: "انتهت صلاحية الصفحة. حدّث الصفحة وحاول مجدداً.",
        };
        throw new Error(messages[payload.error] || "تعذر جلب حالة الطلب حالياً.");
      }
      setOrder(payload.order as TrackingOrder);
      setLastUpdated(new Date());
      if (!silent) setError("");
    } catch (cause) {
      if (!silent) setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع.");
    } finally {
      inFlight.current = false;
      if (!silent) setBusy(false);
      else setRefreshing(false);
    }
  }, [code, phone]);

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
    <main className="track-page" dir="rtl">
      <header className="track-header">
        <a href="/store" className="track-brand"><img src="/city-go-logo.png" alt="CITY GO" /><span>CITY GO<small>YOUR CITY. ONE APP.</small></span></a>
        <a href="/store">العودة إلى المتاجر</a>
      </header>
      <section className="track-intro">
        <span>CITY GO · متابعة الطلب</span>
        <h1>تابع طلبك كضيف</h1>
        <p>أدخل رقم الطلب ورقم الهاتف المستخدم عند إنشاء الطلب لعرض آخر تحديثات المتجر.</p>
      </section>
      <form className="track-form" onSubmit={lookup}>
        <label>رقم الطلب<input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="CG-XXXXXXXXXX" autoComplete="off" required maxLength={13} /></label>
        <label>رقم الهاتف المصري<input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" autoComplete="tel" required /></label>
        <button type="submit" disabled={busy}>{busy ? "جارٍ البحث..." : "عرض حالة الطلب"}</button>
        {error && <p className="track-error" role="alert">{error}</p>}
      </form>
      {order && (
        <section className="track-result" aria-live="polite">
          <div className="track-result-heading"><div><small>رقم الطلب</small><strong>{order.publicCode}</strong></div><span>{statusAr[order.status] || order.status}</span></div>
          <button className="track-refresh" type="button" onClick={() => void lookupOrder(true)} disabled={busy || refreshing}>{refreshing ? "جارٍ تحديث الحالة..." : "تحديث الحالة الآن"}</button>
          <p>المتجر: <strong>{order.merchant.displayName}</strong></p>
          <p>نوع الاستلام: <strong>{order.fulfillmentType === "PICKUP" ? "استلام من المتجر" : "توصيل"}</strong></p>
          <p>الإجمالي: <strong>{new Intl.NumberFormat("ar-EG", { style: "currency", currency: order.currency, maximumFractionDigits: 2 }).format(Number(order.totalMinor) / 100)}</strong></p>
          <h2>المنتجات</h2>
          <ul>{order.items.map((item, index) => <li key={index}><span>{item.productName}</span><b>× {item.quantity}</b></li>)}</ul>
          <h2>سجل حالة الطلب</h2>
          <ol className="track-timeline">{order.history.map((entry, index) => <li key={index}><span>{statusAr[entry.toStatus] || entry.toStatus}</span><time>{new Date(entry.createdAt).toLocaleString("ar-EG")}</time></li>)}</ol>
          <small className="track-updated">آخر تحديث من النظام: {new Date(order.updatedAt).toLocaleString("ar-EG")}{lastUpdated && <> · تم التحقق: {lastUpdated.toLocaleTimeString("ar-EG")}</>}</small>
        </section>
      )}
      <footer className="track-footnote">تتحدث الحالة تلقائياً كل 30 ثانية أثناء فتح الصفحة. لا نعرض عنوان التوصيل أو بيانات الاتصال.</footer>
    </main>
  );
}

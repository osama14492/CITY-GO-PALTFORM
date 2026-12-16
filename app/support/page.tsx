"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Order = { id: string; publicCode: string; status: string; createdAt: string };
type Message = { id: string; body: string; createdAt: string; author: { id: string; displayName: string; role: string } };
type SupportCase = {
  id: string; orderId: string; status: string; subject: string;
  createdAt: string; updatedAt: string; resolvedAt: string | null;
  order: { publicCode: string; status: string; currency: string; totalMinor: string; merchant: { displayName: string } };
};

function csrfToken() {
  if (typeof document === "undefined") return "";
  const entry = document.cookie.split("; ").find((part) => part.startsWith("citygo_csrf="));
  return entry ? decodeURIComponent(entry.slice("citygo_csrf=".length)) : "";
}
async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrfToken());
  const response = await fetch(path, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  if (response.status === 401 && retry) {
    const refresh = await fetch("/api/v1/auth/refresh", {
      method: "POST", credentials: "same-origin", headers: { "X-CSRF-Token": csrfToken() },
    });
    if (refresh.ok) return api<T>(path, init, false);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "REQUEST_FAILED");
  return payload as T;
}
function caseStatus(status: string) {
  const labels: Record<string, string> = { OPEN: "مفتوحة", IN_PROGRESS: "قيد المتابعة", RESOLVED: "تم الحل", CLOSED: "مغلقة" };
  return labels[status] ?? status;
}
function friendly(code: string) {
  const labels: Record<string, string> = {
    UNAUTHENTICATED: "سجّل الدخول أولاً للوصول إلى طلبات الدعم.",
    FORBIDDEN: "هذه الصفحة متاحة لحسابات العملاء فقط.",
    AUTH_NOT_CONFIGURED: "خدمة تسجيل الدخول غير مهيأة حالياً.",
    INVALID_ORDER_ID: "اختر طلباً صحيحاً.",
    INVALID_SUBJECT: "اكتب موضوعاً واضحاً من 4 إلى 160 حرفاً.",
    ORDER_NOT_FOUND: "لم يتم العثور على الطلب في حسابك.",
    ACTIVE_CASE_EXISTS: "يوجد طلب دعم مفتوح بالفعل لهذا الطلب.",
    SUPPORT_CASES_UNAVAILABLE: "تعذر تحميل طلبات الدعم حالياً.",
    SUPPORT_CASE_CREATE_UNAVAILABLE: "تعذر فتح طلب الدعم. حاول مرة أخرى.",
    CSRF_INVALID: "انتهت صلاحية الصفحة. حدّث الصفحة وحاول مجدداً.",
  };
  return labels[code] ?? "حدث خطأ مؤقت. (" + code + ")";
}

export default function CustomerSupportPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [caseSearch, setCaseSearch] = useState("");
  const [orderId, setOrderId] = useState("");
  const [subject, setSubject] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedCase, setSelectedCase] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [orderData, caseData] = await Promise.all([
        api<{ orders: Order[] }>("/api/v1/me/orders?page=1&pageSize=50"),
        api<{ cases: SupportCase[] }>("/api/v1/me/support-cases"),
      ]);
      setOrders(orderData.orders);
      setCases(caseData.cases);
      setOrderId((current) => current || orderData.orders[0]?.id || "");
    } catch (err) {
      setError(friendly(err instanceof Error ? err.message : "REQUEST_FAILED"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visibleCases = useMemo(() => {
    const query = caseSearch.trim().toLocaleLowerCase();
    if (!query) return cases;
    return cases.filter((item) => [
      item.order.publicCode, item.subject, item.order.merchant.displayName,
      caseStatus(item.status), item.id,
    ].join(" ").toLocaleLowerCase().includes(query));
  }, [cases, caseSearch]);

  const loadMessages = useCallback(async (caseId: string) => {
    if (!caseId) { setMessages([]); return; }
    try {
      const data = await api<{ messages: Message[] }>("/api/v1/support/cases/" + caseId + "/messages");
      setMessages(data.messages);
    } catch (err) {
      setError(friendly(err instanceof Error ? err.message : "REQUEST_FAILED"));
    }
  }, []);

  useEffect(() => { void loadMessages(selectedCase); }, [selectedCase, loadMessages]);

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!selectedCase || !reply.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/v1/support/cases/" + selectedCase + "/messages", {
        method: "POST", body: JSON.stringify({ message: reply.trim() }),
      });
      setReply("");
      setNotice("تم إرسال رسالتك إلى فريق الدعم.");
      await loadMessages(selectedCase);
      await load();
    } catch (err) {
      setError(friendly(err instanceof Error ? err.message : "REQUEST_FAILED"));
    } finally { setBusy(false); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/v1/me/support-cases", {
        method: "POST", body: JSON.stringify({ orderId, subject: subject.trim() }),
      });
      setSubject("");
      setNotice("تم فتح طلب الدعم بنجاح. سيظهر في قائمة طلباتك.");
      await load();
    } catch (err) {
      setError(friendly(err instanceof Error ? err.message : "REQUEST_FAILED"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="live-workspace" dir="rtl">
      <header className="live-header">
        <a href="/"><span><b>CITY GO</b><small>YOUR CITY. ONE APP.</small></span></a>
        <a className="live-account-link" href="/workspace">العودة إلى مساحة العميل ←</a>
      </header>
      <section className="live-welcome">
        <div><span className="live-eyebrow">CITY GO · CUSTOMER CARE</span><h1>مركز مساعدة العملاء</h1>
          <p>افتح طلب دعم مرتبطاً بأحد طلباتك، وتابع حالته من هنا.</p></div>
      </section>
      {error && <div className="live-error live-page-error" role="alert">{error}</div>}
      {notice && <div className="live-empty" role="status">{notice}</div>}
      <section className="live-panel">
        <div className="live-panel-heading"><div><span className="live-eyebrow">NEW SUPPORT REQUEST</span><h2>فتح طلب دعم جديد</h2></div>
          <button type="button" onClick={() => void load()} disabled={loading || busy}>تحديث ↻</button></div>
        {loading ? <div className="live-empty">جاري تحميل بياناتك...</div> : orders.length === 0
          ? <div className="live-empty">لا توجد طلبات مرتبطة بحسابك. يمكنك فتح طلب دعم بعد إنشاء طلب.</div>
          : <form className="live-product-form" onSubmit={submit}>
              <div className="live-product-fields">
                <label>الطلب<select value={orderId} onChange={(e) => setOrderId(e.target.value)} required>
                  {orders.map((order) => <option key={order.id} value={order.id}>{order.publicCode} · {order.status}</option>)}
                </select></label>
                <label className="wide">موضوع المشكلة أو الاستفسار<input value={subject} onChange={(e) => setSubject(e.target.value)} minLength={4} maxLength={160} required placeholder="مثال: لدي استفسار بخصوص حالة الطلب" /></label>
              </div>
              <div className="live-product-form-actions"><button type="submit" disabled={busy || !orderId}>{busy ? "جارٍ فتح الطلب..." : "إرسال طلب الدعم"}</button>
                <small>يمكن فتح طلب نشط واحد لكل طلب. لا يتم إرسال رسائل خارجية في هذه المرحلة.</small></div>
            </form>}
      </section>
      <section className="live-panel">
        <div className="live-panel-heading"><div><span className="live-eyebrow">MY SUPPORT HISTORY</span><h2>طلبات الدعم السابقة</h2></div>
          {cases.length > 0 && <span className="live-eyebrow">{visibleCases.length} / {cases.length}</span>}</div>
        {cases.length > 0 && <div className="live-product-fields">
          <label className="wide">البحث في طلبات الدعم<input type="search" value={caseSearch} onChange={(e) => setCaseSearch(e.target.value)} placeholder="رقم الطلب أو موضوع المشكلة أو المتجر أو الحالة" /></label>
          {caseSearch && <button type="button" onClick={() => setCaseSearch("")}>مسح البحث</button>}
        </div>}
        {loading ? <div className="live-empty">جاري تحميل طلبات الدعم...</div>
          : cases.length === 0 ? <div className="live-empty">لم تفتح أي طلب دعم حتى الآن.</div>
          : visibleCases.length === 0 ? <div className="live-empty">لا توجد طلبات دعم تطابق البحث. جرّب كلمة أخرى أو امسح البحث.</div>
          : <div className="live-order-list">{visibleCases.map((item) => <article className="live-order" key={item.id}>
              <div className="live-order-top"><b>{item.order.publicCode}</b><span>{caseStatus(item.status)}</span></div>
              <h3>{item.subject}</h3>
              <p>{item.order.merchant.displayName} · آخر تحديث {new Date(item.updatedAt).toLocaleString("ar-EG")}</p>
              <small>رقم الحالة: {item.id}</small>
              <button type="button" onClick={() => setSelectedCase(item.id)}>{selectedCase === item.id ? "المحادثة مفتوحة" : "عرض المحادثة وإرسال رسالة"}</button>
            </article>)}</div>}
        {selectedCase && cases.some((item) => item.id === selectedCase) && <div className="live-order-list">
          <h3>محادثة الدعم</h3>
          {messages.length === 0 ? <div className="live-empty">لا توجد رسائل بعد.</div> : messages.map((message) => <article className="live-order" key={message.id}>
            <div className="live-order-top"><b>{message.author.displayName} · {message.author.role === "SUPPORT" ? "فريق الدعم" : "أنت"}</b><time>{new Date(message.createdAt).toLocaleString("ar-EG")}</time></div><p>{message.body}</p>
          </article>)}
          {cases.find((item) => item.id === selectedCase)?.status !== "CLOSED" && cases.find((item) => item.id === selectedCase)?.status !== "RESOLVED" && <form className="live-product-form" onSubmit={sendReply}>
            <label>إرسال رسالة لفريق الدعم<textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} maxLength={2000} required placeholder="اكتب رسالتك هنا..." /></label>
            <div className="live-product-form-actions"><button type="submit" disabled={busy || !reply.trim()}>إرسال الرسالة</button></div>
          </form>}
        </div>}
      </section>
      <footer className="live-footer">CITY GO · CUSTOMER CARE <span>Hurghada, Red Sea, Egypt</span></footer>
    </main>
  );
}

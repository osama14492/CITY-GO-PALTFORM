"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type SupportCase = {
  id: string; orderId: string; status: string; subject: string; createdAt: string; updatedAt: string;
  assignedToId: string | null; assignedTo: { displayName: string } | null; createdBy: { displayName: string };
  order: { publicCode: string; status: string; createdAt: string; merchant: { displayName: string } };
  _count: { messages: number };
};
type Agent = { id: string; displayName: string };
type Message = { id: string; body: string; createdAt: string; author: { id: string; displayName: string; role: string } };

function csrfToken() {
  if (typeof document === "undefined") return "";
  const item = document.cookie.split("; ").find((part) => part.startsWith("citygo_csrf="));
  return item ? decodeURIComponent(item.slice("citygo_csrf=".length)) : "";
}
async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrfToken());
  const response = await fetch(path, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  if (response.status === 401 && retry) {
    const refresh = await fetch("/api/v1/auth/refresh", { method: "POST", credentials: "same-origin", headers: { "X-CSRF-Token": csrfToken() } });
    if (refresh.ok) return api<T>(path, init, false);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "REQUEST_FAILED");
  return payload as T;
}
const statusLabels: Record<string, string> = { OPEN: "مفتوحة", IN_PROGRESS: "قيد المتابعة", RESOLVED: "تم الحل", CLOSED: "مغلقة" };
const errorLabels: Record<string, string> = {
  UNAUTHENTICATED: "سجّل الدخول أولاً.", FORBIDDEN: "ليس لديك صلاحية مركز الدعم.",
  MFA_REQUIRED: "يلزم تأكيد المصادقة الثنائية لحساب الإدارة.",
  SUPPORT_QUEUE_UNAVAILABLE: "تعذر تحميل قائمة الدعم.", CASE_ALREADY_ASSIGNED: "تم استلام الحالة بواسطة موظف آخر.",
  CLAIM_CASE_FIRST: "استلم الحالة قبل الرد أو تغيير حالتها.", CASE_CLOSED: "الحالة مغلقة ولا تقبل رسائل جديدة.",
};
function friendly(code: string) { return errorLabels[code] ?? "تعذر تنفيذ العملية. (" + code + ")"; }

export default function SupportDeskPage() {
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [filter, setFilter] = useState("ACTIVE");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const data = await api<{ cases: SupportCase[]; supportAgents: Agent[]; viewer: { role: string; canAssign: boolean } }>(
        "/api/v1/support/cases?status=" + encodeURIComponent(filter)
      );
      setCases(data.cases); setAgents(data.supportAgents); setIsAdmin(data.viewer.canAssign);
      setSelected((current) => data.cases.some((item) => item.id === current) ? current : data.cases[0]?.id ?? "");
    } catch (e) { setError(friendly(e instanceof Error ? e.message : "REQUEST_FAILED")); }
    finally { setLoading(false); }
  }, [filter]);

  const loadMessages = useCallback(async (caseId: string) => {
    if (!caseId) { setMessages([]); return; }
    try {
      const data = await api<{ messages: Message[] }>("/api/v1/support/cases/" + caseId + "/messages");
      setMessages(data.messages);
    } catch (e) { setError(friendly(e instanceof Error ? e.message : "REQUEST_FAILED")); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadMessages(selected); }, [selected, loadMessages]);

  async function action(caseId: string, payload: Record<string, string>) {
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/v1/support/cases/" + caseId, { method: "PATCH", body: JSON.stringify(payload) });
      setNotice("تم حفظ التحديث.");
      await load();
      if (selected) await loadMessages(selected);
    } catch (e) { setError(friendly(e instanceof Error ? e.message : "REQUEST_FAILED")); }
    finally { setBusy(false); }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!selected || !draft.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/v1/support/cases/" + selected + "/messages", {
        method: "POST", body: JSON.stringify({ message: draft.trim() }),
      });
      setDraft(""); setNotice("تم إرسال الرد داخل سجل الحالة.");
      await loadMessages(selected); await load();
    } catch (e) { setError(friendly(e instanceof Error ? e.message : "REQUEST_FAILED")); }
    finally { setBusy(false); }
  }

  const visibleCases = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return cases;
    return cases.filter((item) => [
      item.order.publicCode, item.subject, item.order.merchant.displayName,
      item.createdBy.displayName, item.assignedTo?.displayName ?? "",
      statusLabels[item.status] ?? item.status,
    ].join(" ").toLocaleLowerCase().includes(query));
  }, [cases, search]);

  const active = cases.find((item) => item.id === selected) ?? null;

  return (
    <main className="live-workspace" dir="rtl">
      <header className="live-header">
        <a href="/"><span><b>CITY GO</b><small>YOUR CITY. ONE APP.</small></span></a>
        <a className="live-account-link" href="/workspace">مساحة العمل ←</a>
      </header>
      <section className="live-welcome">
        <div><span className="live-eyebrow">CITY GO · OPERATIONS</span><h1>مركز إدارة الدعم</h1>
          <p>استلام الحالات، توزيعها على فريق الدعم، والرد على العملاء وتحديث حالة الطلب.</p></div>
      </section>
      {error && <div className="live-error live-page-error" role="alert">{error}</div>}
      {notice && <div className="live-empty" role="status">{notice}</div>}
      <section className="live-panel">
        <div className="live-panel-heading"><div><span className="live-eyebrow">SUPPORT QUEUE</span><h2>قائمة الحالات</h2></div>
          <div className="live-order-actions">
            <input className="live-support-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث برقم الطلب أو الموضوع أو العميل أو المتجر أو الموظف" aria-label="البحث في حالات الدعم" />
            <span className="live-support-count">{visibleCases.length} / {cases.length}</span>
            {search && <button type="button" onClick={() => setSearch("")}>مسح البحث</button>}
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="ACTIVE">النشطة</option><option value="OPEN">مفتوحة</option><option value="IN_PROGRESS">قيد المتابعة</option><option value="RESOLVED">تم الحل</option><option value="CLOSED">مغلقة</option><option value="ALL">الكل</option>
            </select>
            <button type="button" onClick={() => void load()} disabled={loading || busy}>تحديث ↻</button>
          </div>
        </div>
        {loading ? <div className="live-empty">جاري تحميل الحالات...</div> : cases.length === 0
          ? <div className="live-empty">لا توجد حالات في هذا التصنيف.</div>
          : visibleCases.length === 0
            ? <div className="live-empty">لا توجد حالات تطابق البحث. جرّب كلمة أخرى أو امسح البحث.</div>
            : <div className="live-order-list">{visibleCases.map((item) => <article className="live-order" key={item.id}>
              <div className="live-order-top"><b>{item.order.publicCode}</b><span>{statusLabels[item.status] ?? item.status}</span></div>
              <h3>{item.subject}</h3>
              <p>{item.order.merchant.displayName} · العميل: {item.createdBy.displayName}</p>
              <p>المسؤول: {item.assignedTo?.displayName ?? "لم يتم التعيين"} · الرسائل: {item._count.messages}</p>
              <div className="live-order-actions">
                <button type="button" onClick={() => setSelected(item.id)}>{selected === item.id ? "مفتوحة" : "عرض المحادثة"}</button>
                {!isAdmin && !item.assignedToId && (item.status === "OPEN" || item.status === "IN_PROGRESS") && <button type="button" disabled={busy} onClick={() => void action(item.id, { action: "claim" })}>استلام الحالة</button>}
                {isAdmin && <select aria-label="تعيين موظف الدعم" value={item.assignedToId ?? ""} disabled={busy || item.status === "RESOLVED" || item.status === "CLOSED"} onChange={(e) => void action(item.id, { action: "assign", assigneeId: e.target.value })}>
                  <option value="" disabled>اختر موظف الدعم</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.displayName}</option>)}
                </select>}
                {item.assignedToId && <small>تم تعيينها</small>}
              </div>
            </article>)}</div>}
      </section>
      {active && <section className="live-panel">
        <div className="live-panel-heading"><div><span className="live-eyebrow">CASE CONVERSATION</span><h2>{active.order.publicCode} · {active.subject}</h2></div>
          <span>{statusLabels[active.status] ?? active.status}</span></div>
        <div className="live-order-list">
          {messages.length === 0 ? <div className="live-empty">لا توجد رسائل في هذه الحالة حتى الآن.</div> : messages.map((message) => <article className="live-order" key={message.id}>
            <div className="live-order-top"><b>{message.author.displayName} · {message.author.role === "SUPPORT" ? "فريق الدعم" : "العميل"}</b><time>{new Date(message.createdAt).toLocaleString("ar-EG")}</time></div>
            <p>{message.body}</p>
          </article>)}
        </div>
        {active.status !== "CLOSED" && active.status !== "RESOLVED" && <form className="live-product-form" onSubmit={send}>
          <label>الرد على العميل<textarea value={draft} onChange={(e) => setDraft(e.target.value)} minLength={1} maxLength={2000} required rows={3} placeholder="اكتب ردك هنا..." /></label>
          <div className="live-product-form-actions"><button type="submit" disabled={busy || !draft.trim()}>إرسال الرد</button></div>
        </form>}
        <div className="live-order-actions">
          <button type="button" disabled={busy || active.status !== "OPEN" || (!isAdmin && !active.assignedToId)} onClick={() => void action(active.id, { action: "status", status: "IN_PROGRESS" })}>قيد المتابعة</button>
          <button type="button" disabled={busy || (!isAdmin && active.assignedToId !== undefined && active.assignedToId !== null)} onClick={() => void action(active.id, { action: "status", status: "RESOLVED" })}>تم الحل</button>
          <button type="button" disabled={busy || !isAdmin || active.status !== "RESOLVED"} onClick={() => void action(active.id, { action: "status", status: "CLOSED" })}>إغلاق الحالة</button>
        </div>
      </section>}
      <footer className="live-footer">CITY GO · SUPPORT OPERATIONS <span>Hurghada, Red Sea, Egypt</span></footer>
    </main>
  );
}

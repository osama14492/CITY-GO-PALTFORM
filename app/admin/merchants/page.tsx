"use client";

import { useCallback, useEffect, useState } from "react";

type Application = {
  id: string; legalName: string; displayName: string; phone: string | null; createdAt: string;
  owner: { id: string; displayName: string; email: string | null } | null;
};
function csrfToken() {
  const cookie = document.cookie.split("; ").find((part) => part.startsWith("citygo_csrf="));
  return cookie ? decodeURIComponent(cookie.slice("citygo_csrf=".length)) : "";
}
export default function MerchantReviewPage() {
  const [items, setItems] = useState<Application[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/admin/merchants/applications", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "LOAD_FAILED");
      setItems(data.applications || []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "LOAD_FAILED"); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function decide(item: Application, decision: "APPROVE" | "REJECT") {
    const reason = decision === "REJECT" ? window.prompt("اكتب سبب رفض الطلب (5 أحرف على الأقل):") : "";
    if (decision === "REJECT" && (!reason || reason.trim().length < 5)) return;
    if (decision === "APPROVE" && !window.confirm("تأكيد اعتماد المتجر وتفعيله؟")) return;
    setNotice(""); setError("");
    try {
      const response = await fetch("/api/v1/admin/merchants/" + item.id + "/review", {
        method: "PATCH", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken() },
        body: JSON.stringify({ decision, reason }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "REVIEW_FAILED");
      setNotice(decision === "APPROVE" ? "تم اعتماد المتجر وتفعيله." : "تم رفض الطلب وتسجيل السبب.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "REVIEW_FAILED"); }
  }
  return <main dir="rtl" style={{ minHeight: "100vh", background: "#f5f7f5", color: "#102e36", padding: "30px 16px", fontFamily: "Arial,sans-serif" }}>
    <div style={{ maxWidth: 980, margin: "0 auto" }}>
      <a href="/workspace" style={{ color: "#147f78" }}>العودة لمساحة التشغيل</a>
      <a href="/admin/merchants/operations" style={{ color: "#147f78", marginRight: 16 }}>إدارة المتاجر المعتمدة</a>
      <h1>طلبات انضمام التجار</h1>
      <p style={{ color: "#586a6e", lineHeight: 1.8 }}>هذه الشاشة مخصصة لمسؤول العمليات بعد تسجيل الدخول والتحقق من MFA. اعتماد الطلب يفعّل المتجر، والرفض يتطلب سبباً مسجلاً.</p>
      {notice && <p role="status" style={{ background: "#e9f7ef", padding: 12, borderRadius: 10 }}>{notice}</p>}
      {error && <p role="alert" style={{ color: "#a32d2d" }}>تعذر إكمال العملية: {error}</p>}
      {busy ? <p>جارٍ تحميل الطلبات...</p> : items.length === 0 ? <section style={{ background: "white", borderRadius: 14, padding: 24 }}>لا توجد طلبات قيد المراجعة حالياً.</section> :
        <div style={{ display: "grid", gap: 14 }}>{items.map(item => <article key={item.id} style={{ background: "white", borderRadius: 14, padding: 20, boxShadow: "0 8px 28px #102e360d" }}>
          <h2 style={{ margin: "0 0 8px" }}>{item.displayName}</h2>
          <p>الاسم القانوني: {item.legalName}</p><p>الهاتف: {item.phone || "غير مضاف"}</p>
          <p>صاحب الطلب: {item.owner?.displayName || "غير متاح"} · {item.owner?.email || "بدون بريد"}</p>
          <small>تاريخ التقديم: {new Date(item.createdAt).toLocaleString("ar-EG")}</small>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
            <button onClick={() => void decide(item, "APPROVE")} style={buttonStyle}>اعتماد وتفعيل المتجر</button>
            <button onClick={() => void decide(item, "REJECT")} style={{ ...buttonStyle, background: "#fff0ef", color: "#a32d2d" }}>رفض الطلب</button>
          </div>
        </article>)}</div>}
      <button onClick={() => void load()} style={{ ...buttonStyle, marginTop: 20 }}>تحديث القائمة</button>
    </div>
  </main>;
}
const buttonStyle: React.CSSProperties = { border: 0, borderRadius: 9, padding: "11px 16px", background: "#19bdaa", color: "#102e36", fontWeight: 700, cursor: "pointer" };

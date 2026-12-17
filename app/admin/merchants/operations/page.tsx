"use client";

import { useCallback, useEffect, useState } from "react";

type Merchant = {
  id: string; legalName: string; displayName: string; slug: string; phone: string | null;
  status: "ACTIVE" | "PAUSED"; updatedAt: string; owner: { displayName: string; email: string | null; phone: string | null } | null; serviceAreas: { id: string; name: string; city: string; isActive: boolean }[]; productCount: number; orderCount: number;
};

function csrfToken() {
  const cookie = document.cookie.split("; ").find((part) => part.startsWith("citygo_csrf="));
  return cookie ? decodeURIComponent(cookie.slice("citygo_csrf=".length)) : "";
}

export default function MerchantOperationsPage() {
  const [items, setItems] = useState<Merchant[]>([]);
  const [filter, setFilter] = useState<"ALL" | "ACTIVE" | "PAUSED">("ALL");
  const [busy, setBusy] = useState(true);
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/admin/merchants/operations?status=" + filter, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "LOAD_FAILED");
      setItems(Array.isArray(data.merchants) ? data.merchants : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "LOAD_FAILED"); }
    finally { setBusy(false); }
  }, [filter]);

  useEffect(() => { void load(); }, [load]);

  async function changeStatus(merchant: Merchant) {
    const action = merchant.status === "ACTIVE" ? "PAUSE" : "ACTIVATE";
    const reason = action === "PAUSE" ? window.prompt("سبب إيقاف المتجر (5 أحرف على الأقل):") : window.prompt("ملاحظة إعادة التشغيل (اختياري):") ?? "";
    if (action === "PAUSE" && (!reason || reason.trim().length < 5)) return;
    if (!window.confirm(action === "PAUSE" ? "سيتم إيقاف ظهور المتجر واستقبال طلبات جديدة. لن يتم حذف أي بيانات. متابعة؟" : "إعادة تفعيل المتجر للسماح بظهوره واستقبال الطلبات؟")) return;
    setWorking(merchant.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/v1/admin/merchants/operations", {
        method: "PATCH", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken() },
        body: JSON.stringify({ merchantId: merchant.id, action, reason }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "UPDATE_FAILED");
      setNotice(action === "PAUSE" ? "تم إيقاف المتجر وتسجيل القرار." : "تمت إعادة تفعيل المتجر وتسجيل القرار.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "UPDATE_FAILED"); }
    finally { setWorking(""); }
  }

  return <main dir="rtl" style={{ minHeight: "100vh", background: "#f5f7f5", color: "#102e36", padding: "28px 16px", fontFamily: "Arial,sans-serif" }}>
    <section style={{ maxWidth: 1100, margin: "0 auto" }}>
      <a href="/workspace" style={{ color: "#147f78" }}>العودة لمساحة التشغيل</a>
      <h1>إدارة تشغيل المتاجر</h1>
      <p style={{ color: "#586a6e", lineHeight: 1.8 }}>عرض المتاجر المعتمدة وإيقافها مؤقتاً أو إعادة تشغيلها. كل تغيير يتطلب صلاحية الإدارة والتحقق الإضافي MFA، ويسجل في سجل المراجعة. لا يتم حذف المنتجات أو الطلبات.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "18px 0" }}>
        {(["ALL", "ACTIVE", "PAUSED"] as const).map((value) => <button key={value} onClick={() => setFilter(value)} style={{ ...button, background: filter === value ? "#19bdaa" : "white", border: "1px solid #d8e3e1" }}>{value === "ALL" ? "كل المتاجر" : value === "ACTIVE" ? "نشطة" : "متوقفة"}</button>)}
        <button onClick={() => void load()} style={{ ...button, background: "#102e36", color: "white" }}>تحديث</button>
      </div>
      {notice && <p role="status" style={{ background: "#e9f7ef", padding: 12, borderRadius: 10 }}>{notice}</p>}
      {error && <p role="alert" style={{ color: "#a32d2d" }}>تعذر إكمال العملية: {error}</p>}
      {busy ? <p>جارٍ تحميل المتاجر...</p> : items.length === 0 ? <section style={panel}>لا توجد متاجر في هذا التصنيف.</section> :
        <div style={{ display: "grid", gap: 12 }}>{items.map((merchant) => <article key={merchant.id} style={panel}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <div><h2 style={{ margin: "0 0 6px" }}>{merchant.displayName}</h2><small>{merchant.legalName}</small></div>
            <strong style={{ color: merchant.status === "ACTIVE" ? "#147f78" : "#a35a18" }}>{merchant.status === "ACTIVE" ? "نشط" : "متوقف مؤقتاً"}</strong>
          </div>
          <p>الهاتف: {merchant.phone || "غير مضاف"}</p><p>المالك: {merchant.owner?.displayName || "غير محدد"} · {merchant.owner?.email || merchant.owner?.phone || "لا توجد وسيلة تواصل"}</p><p>المنتجات: {merchant.productCount} · الطلبات: {merchant.orderCount}</p><p>مناطق الخدمة: {merchant.serviceAreas.length ? merchant.serviceAreas.map((area) => area.name + "، " + area.city + (area.isActive ? "" : " (غير مفعلة)")).join(" · ") : "لم تحدد بعد"}</p>
          <small style={{ color: "#718086" }}>آخر تحديث: {new Date(merchant.updatedAt).toLocaleString("ar-EG")}</small>
          <div style={{ marginTop: 14 }}><button disabled={working === merchant.id} onClick={() => void changeStatus(merchant)} style={{ ...button, background: merchant.status === "ACTIVE" ? "#fff0ef" : "#e9f7ef", color: merchant.status === "ACTIVE" ? "#a32d2d" : "#147f78" }}>{working === merchant.id ? "جارٍ التنفيذ..." : merchant.status === "ACTIVE" ? "إيقاف المتجر مؤقتاً" : "إعادة تفعيل المتجر"}</button></div>
        </article>)}</div>}
    </section>
  </main>;
}

const panel: React.CSSProperties = { background: "white", borderRadius: 14, padding: 18, boxShadow: "0 8px 28px #102e360d" };
const button: React.CSSProperties = { border: 0, borderRadius: 9, padding: "10px 14px", background: "#19bdaa", color: "#102e36", fontWeight: 700, cursor: "pointer" };

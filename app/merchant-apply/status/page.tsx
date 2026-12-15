"use client";

import { useCallback, useEffect, useState } from "react";

type Application = {
  id: string;
  legalName: string;
  displayName: string;
  status: "DRAFT" | "UNDER_REVIEW" | "ACTIVE" | "PAUSED" | "REJECTED";
  memberRole: string;
  submittedAt: string;
  updatedAt: string;
};

const statusText: Record<Application["status"], { title: string; detail: string }> = {
  DRAFT: { title: "مسودة", detail: "لم يكتمل تقديم الطلب بعد." },
  UNDER_REVIEW: { title: "قيد مراجعة الإدارة", detail: "استلمنا طلبك. سيظهر متجرك للعملاء بعد الموافقة فقط." },
  ACTIVE: { title: "تم اعتماد المتجر", detail: "تم تفعيل المتجر. سجّل الدخول إلى مساحة التشغيل لإدارة المنتجات والطلبات." },
  PAUSED: { title: "المتجر متوقف مؤقتاً", detail: "تواصل مع دعم CITY GO لمعرفة التفاصيل." },
  REJECTED: { title: "لم تتم الموافقة على الطلب", detail: "يمكنك التواصل مع دعم CITY GO لمعرفة سبب القرار والخطوة التالية." },
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function MerchantApplicationStatusPage() {
  const [items, setItems] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/v1/merchant/applications/me", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "LOAD_FAILED");
      setItems(Array.isArray(data.applications) ? data.applications : []);
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "LOAD_FAILED";
      setError(code === "UNAUTHENTICATED"
        ? "سجّل الدخول إلى حسابك أولاً لعرض طلباتك."
        : "تعذر تحميل حالة الطلب الآن. حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <main dir="rtl" style={{ minHeight: "100vh", background: "#f5f7f5", color: "#102e36", padding: "32px 16px", fontFamily: "Arial,sans-serif" }}>
      <section style={{ maxWidth: 760, margin: "0 auto" }}>
        <header style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 28 }}>
          <a href="/" style={{ color: "inherit", fontWeight: 800, textDecoration: "none" }}>CITY GO · YOUR CITY. ONE APP.</a>
          <a href="/workspace" style={{ color: "#147f78" }}>مساحة حسابي</a>
        </header>
        <h1 style={{ marginBottom: 8 }}>متابعة طلبات انضمام المتاجر</h1>
        <p style={{ color: "#52656a", lineHeight: 1.8 }}>يمكنك متابعة حالة كل طلب قدمته. تحديث الحالة يظهر هنا بعد مراجعة الإدارة.</p>
        {loading ? <p>جارٍ تحميل الطلبات...</p> : error ? (
          <section role="alert" style={panel}><p>{error}</p><button onClick={() => void load()} style={button}>إعادة المحاولة</button></section>
        ) : items.length === 0 ? (
          <section style={panel}>
            <p>لا توجد طلبات مرتبطة بحسابك حتى الآن.</p>
            <a href="/merchant-apply" style={{ color: "#147f78", fontWeight: 700 }}>تقديم طلب انضمام متجر</a>
          </section>
        ) : (
          <div style={{ display: "grid", gap: 14 }}>
            {items.map(item => {
              const status = statusText[item.status] ?? statusText.UNDER_REVIEW;
              return (
                <article key={item.id} style={panel}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                    <h2 style={{ margin: 0 }}>{item.displayName}</h2>
                    <span style={{ borderRadius: 999, padding: "7px 12px", background: item.status === "ACTIVE" ? "#e8f7ef" : item.status === "REJECTED" ? "#fff0ef" : "#edf7f6", color: item.status === "REJECTED" ? "#a32d2d" : "#147f78", fontWeight: 800, fontSize: 13 }}>{status.title}</span>
                  </div>
                  <p style={{ color: "#52656a" }}>الاسم القانوني: {item.legalName}</p>
                  <p style={{ lineHeight: 1.8 }}>{status.detail}</p>
                  <small style={{ color: "#718086" }}>تاريخ التقديم: {formatDate(item.submittedAt)} · آخر تحديث: {formatDate(item.updatedAt)}</small>
                  {item.status === "ACTIVE" && <p><a href="/workspace" style={{ color: "#147f78", fontWeight: 700 }}>فتح مساحة إدارة المتجر</a></p>}
                </article>
              );
            })}
          </div>
        )}
        <button onClick={() => void load()} disabled={loading} style={{ ...button, marginTop: 18 }}>تحديث الحالة</button>
      </section>
    </main>
  );
}

const panel: React.CSSProperties = { background: "white", borderRadius: 16, padding: 22, boxShadow: "0 10px 30px #102e360d" };
const button: React.CSSProperties = { border: 0, borderRadius: 10, padding: "11px 16px", background: "#19bdaa", color: "#102e36", fontWeight: 800, cursor: "pointer" };

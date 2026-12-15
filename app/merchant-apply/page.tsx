"use client";

import { FormEvent, useState } from "react";

function csrfToken() {
  const cookie = document.cookie.split("; ").find((part) => part.startsWith("citygo_csrf="));
  return cookie ? decodeURIComponent(cookie.slice("citygo_csrf=".length)) : "";
}

export default function MerchantApplyPage() {
  const [legalName, setLegalName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/v1/merchant/apply", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken() },
        body: JSON.stringify({ legalName, displayName, phone }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "REQUEST_FAILED");
      setMessage("تم استلام طلب انضمام متجرك للمراجعة. لن يظهر المتجر للعملاء ولن تتمكن من إدارة الطلبات قبل اعتماد الإدارة.");
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "REQUEST_FAILED";
      const messages: Record<string, string> = {
        UNAUTHENTICATED: "سجّل الدخول أولاً إلى حساب CITY GO.",
        EMAIL_VERIFICATION_REQUIRED: "يجب تفعيل بريدك الإلكتروني قبل تقديم طلب المتجر.",
        APPLICATION_ALREADY_PENDING: "لديك بالفعل طلب متجر قيد المراجعة.",
        INVALID_INPUT: "راجع الاسم القانوني واسم المتجر ورقم الهاتف.",
        RATE_LIMITED: "وصلت إلى الحد المسموح من الطلبات. حاول لاحقاً.",
      };
      setError(messages[code] ?? "تعذر إرسال الطلب حالياً. حاول مرة أخرى لاحقاً.");
    } finally { setBusy(false); }
  }

  return <main style={{ minHeight: "100vh", background: "#f5f7f5", color: "#102e36", padding: "32px 16px", fontFamily: "Arial,sans-serif" }} dir="rtl">
    <header style={{ maxWidth: 720, margin: "0 auto 28px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <a href="/" style={{ color: "inherit", fontWeight: 800, textDecoration: "none" }}>CITY GO · YOUR CITY. ONE APP.</a>
      <a href="/workspace" style={{ color: "#147f78" }}>مساحة حسابي</a>
    </header>
    <section style={{ maxWidth: 720, margin: "0 auto", background: "white", borderRadius: 20, padding: 28, boxShadow: "0 12px 40px #102e3612" }}>
      <span style={{ color: "#148f84", fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>MERCHANT ONBOARDING</span>
      <h1 style={{ margin: "10px 0" }}>انضم كتاجر إلى CITY GO</h1>
      <p style={{ lineHeight: 1.8, color: "#52656a" }}>قدّم بيانات متجرك لمراجعة الإدارة. بعد الاعتماد ستتمكن من تجهيز ملف المتجر وإضافة المنتجات واستقبال الطلبات. إرسال الطلب لا يعني الموافقة التلقائية أو تفعيل المتجر.</p>
      <form onSubmit={submit} style={{ display: "grid", gap: 16, marginTop: 24 }}>
        <label style={{ display: "grid", gap: 7 }}>الاسم القانوني للمنشأة<input value={legalName} onChange={e => setLegalName(e.target.value)} required minLength={2} maxLength={160} style={fieldStyle} /></label>
        <label style={{ display: "grid", gap: 7 }}>اسم المتجر الظاهر للعملاء<input value={displayName} onChange={e => setDisplayName(e.target.value)} required minLength={2} maxLength={100} style={fieldStyle} /></label>
        <label style={{ display: "grid", gap: 7 }}>رقم هاتف المتجر (اختياري)<input value={phone} onChange={e => setPhone(e.target.value)} maxLength={24} inputMode="tel" style={fieldStyle} /></label>
        {error && <p role="alert" style={{ color: "#a32d2d", margin: 0 }}>{error}</p>}
        {message && <p role="status" style={{ color: "#147f58", background: "#eef8f2", padding: 14, borderRadius: 10, lineHeight: 1.7 }}>{message}</p>}
        <button disabled={busy} style={{ border: 0, borderRadius: 12, padding: 15, background: "#19bdaa", color: "#102e36", fontWeight: 800, cursor: "pointer" }}>{busy ? "جارٍ إرسال الطلب..." : "إرسال طلب الانضمام"}</button>
      </form>
      <p style={{ color: "#718086", fontSize: 12, lineHeight: 1.7, marginTop: 20 }}>يتطلب التقديم حساباً نشطاً وبريداً إلكترونياً مؤكداً. بياناتك تستخدم لمراجعة طلب الانضمام فقط.</p>
      <p style={{ marginTop: 16 }}><a href="/merchant-apply/status" style={{ color: "#147f78", fontWeight: 700 }}>متابعة حالة طلب انضمام سابق</a></p>
    </section>
  </main>;
}

const fieldStyle: React.CSSProperties = { width: "100%", boxSizing: "border-box", border: "1px solid #dce5e3", borderRadius: 10, padding: 13, font: "inherit", background: "white" };

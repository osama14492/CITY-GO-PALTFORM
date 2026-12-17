"use client";

import { FormEvent, useState } from "react";
import Image from "next/image";

export default function AdminBootstrapPage() {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function testEmail() {
    if (busy || token.length < 32) return;
    setBusy(true);
    setMessage("");
    setSuccess(false);
    try {
      const response = await fetch("/api/v1/auth/bootstrap/test-email", {
        method: "POST",
        headers: { "x-citygo-bootstrap-token": token },
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = typeof result.error === "string" ? result.error : "REQUEST_FAILED";
        const messages: Record<string, string> = {
          FORBIDDEN: "رمز التهيئة غير صحيح.",
          AUTH_NOT_CONFIGURED: "إعدادات المصادقة غير مكتملة.",
          BOOTSTRAP_NOT_CONFIGURED: "بريد المسؤول غير مضبوط في Railway.",
          RATE_LIMITED: "تم تجاوز محاولات اختبار البريد. انتظر ساعة قبل المحاولة مجدداً.",
          TEMPORARY_UNAVAILABLE: "الخدمة غير متاحة مؤقتاً.",
          EMAIL_DELIVERY_NOT_CONFIGURED: "إعدادات Resend غير مكتملة في Railway: راجع RESEND_API_KEY و RESEND_FROM_EMAIL.",
          EMAIL_PROVIDER_UNREACHABLE: "تعذر الوصول إلى Resend من الخادم. تحقق من اتصال Railway ثم أعد المحاولة.",
          EMAIL_PROVIDER_AUTH_FAILED: "رفض Resend مفتاح API. راجع المفتاح في لوحة Resend ثم حدّثه في Railway.",
          EMAIL_SENDER_OR_RECIPIENT_NOT_VERIFIED: "Resend رفض عنوان المرسل أو المستلم. تحقق من توثيق النطاق وعنوان المرسل.",
          EMAIL_PROVIDER_RATE_LIMITED: "Resend فرض حدّاً مؤقتاً على الإرسال. انتظر قبل إعادة المحاولة.",
          EMAIL_PROVIDER_REJECTED: "Resend رفض الرسالة. راجع إعدادات المرسل وسياسة الحساب.",
          EMAIL_DESTINATION_INVALID: "عنوان بريد المسؤول غير صالح.",
          EMAIL_DELIVERY_FAILED: "فشل إرسال البريد لسبب غير محدد. راجع سجلات الخدمة دون مشاركة أي مفاتيح.",
        };
        throw new Error(messages[code] ?? "تعذر اختبار البريد. رمز الخطأ: " + code);
      }
      setSuccess(true);
      setMessage("تم قبول رسالة الاختبار من Resend إلى بريد المسؤول. افحص الوارد والرسائل غير المرغوب فيها. لم يتم إنشاء حساب أو تغيير بيانات.");
      setToken("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر اختبار البريد.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || token.length < 32) return;
    setBusy(true);
    setMessage("");
    setSuccess(false);
    try {
      const response = await fetch("/api/v1/auth/bootstrap/first-admin", {
        method: "POST",
        headers: { "x-citygo-bootstrap-token": token },
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = typeof result.error === "string" ? result.error : "REQUEST_FAILED";
        const messages: Record<string, string> = {
          FORBIDDEN: "الرمز غير صحيح أو غير صالح. راجع الرمز في Railway.",
          BOOTSTRAP_ALREADY_USED: "تم استخدام التهيئة من قبل أو يوجد مسؤول بالفعل.",
          BOOTSTRAP_NOT_CONFIGURED: "بريد المسؤول غير مضبوط في Railway.",
          AUTH_NOT_CONFIGURED: "إعدادات المصادقة غير مكتملة.",
          RATE_LIMITED: "تم تجاوز عدد المحاولات المسموح. انتظر قبل المحاولة مجدداً.",
          TEMPORARY_UNAVAILABLE: "الخدمة غير متاحة مؤقتاً. حاول لاحقاً.",
        };
        throw new Error(messages[code] ?? "تعذر إنشاء الحساب. رمز الخطأ: " + code);
      }
      setSuccess(true);
      setMessage("تم إنشاء حساب المسؤول المعلّق. افحص بريدك الإلكتروني لرسالة التحقق. بعد ذلك اطلب تعيين كلمة المرور من صفحة نسيت كلمة المرور، ثم فعّل المصادقة الثنائية.");
      setToken("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر إتمام العملية.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir="rtl" style={{ minHeight: "100vh", background: "#f5f7f5", padding: "32px 18px", color: "#102e36", fontFamily: "Cairo, sans-serif" }}>
      <section style={{ maxWidth: 520, margin: "7vh auto", background: "#fff", border: "1px solid #e5ece9", borderRadius: 20, padding: 28, boxShadow: "0 18px 50px #102e3610" }}>
        <header style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 26 }}>
          <Image src="/city-go-logo.png" alt="CITY GO" width={58} height={58} unoptimized />
          <div><strong style={{ display: "block", fontSize: 20 }}>CITY GO</strong><small style={{ color: "#718287" }}>تهيئة حساب المسؤول الأول</small></div>
        </header>
        <h1 style={{ fontSize: 25, margin: "0 0 10px" }}>إنشاء حساب الإدارة</h1>
        <p style={{ color: "#718287", lineHeight: 1.9, fontSize: 14 }}>
          هذه صفحة إعداد لمرة واحدة. أدخل رمز التهيئة المؤقت الذي أضفته في متغير
          <b> CITYGO_ADMIN_BOOTSTRAP_TOKEN </b>
          داخل Railway. لن يتم حفظ الرمز في المتصفح.
        </p>
        <form onSubmit={submit}>
          <label htmlFor="bootstrap-token" style={{ display: "block", fontWeight: 700, fontSize: 13, margin: "20px 0 8px" }}>رمز التهيئة المؤقت</label>
          <input id="bootstrap-token" type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} minLength={32} required
            placeholder="الصق الرمز هنا" style={{ width: "100%", padding: 14, border: "1px solid #dce7e3", borderRadius: 10, outlineColor: "#19bdaa", direction: "ltr" }} />
          <button type="button" onClick={testEmail} disabled={busy || token.length < 32} style={{ width: "100%", marginTop: 16, border: "1px solid #19bdaa", borderRadius: 10, padding: 14, background: "#e8f8f5", color: "#102e36", fontWeight: 800 }}>
            {busy ? "جارٍ اختبار البريد..." : "اختبار البريد أولاً (بدون إنشاء حساب)"}
          </button>
          <button type="submit" disabled={busy || token.length < 32} style={{ width: "100%", marginTop: 16, border: 0, borderRadius: 10, padding: 14, background: busy || token.length < 32 ? "#a7b8b4" : "#102e36", color: "#fff", fontWeight: 800 }}>
            {busy ? "جارٍ التنفيذ..." : "إنشاء حساب المسؤول"}
          </button>
        </form>
        {message && <p role="status" style={{ marginTop: 18, padding: 14, borderRadius: 10, lineHeight: 1.9, fontSize: 13, background: success ? "#e7f7f1" : "#fff4e5", color: success ? "#12634f" : "#86551b" }}>{message}</p>}
        <p style={{ marginTop: 22, fontSize: 12, color: "#718287", lineHeight: 1.8 }}>
          بعد نجاح العملية، احذف متغير CITYGO_ADMIN_BOOTSTRAP_TOKEN من Railway فوراً. لا تشارك الرمز مع أي شخص.
        </p>
        <a href="/workspace" style={{ display: "inline-block", marginTop: 8, color: "#0b9e90", fontWeight: 700, fontSize: 13 }}>العودة إلى مساحة العمل ←</a>
      </section>
    </main>
  );
}

"use client";

import { FormEvent, useState } from "react";
import "../account/account.css";

export default function RegisterPage() {
  const [displayName,setDisplayName]=useState("");
  const [email,setEmail]=useState("");
  const [phone,setPhone]=useState("");
  const [password,setPassword]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  async function submit(event:FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response=await fetch("/api/v1/auth/register",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",cache:"no-store",body:JSON.stringify({displayName,email,phone:phone||undefined,password})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(data.error||"REGISTRATION_FAILED");
      setMessage("تم استلام طلب إنشاء الحساب. إذا كان البريد قابلاً للتسجيل فستصلك رسالة تفعيل. افتح الرسالة واضغط رابط التحقق، ثم ارجع لتسجيل الدخول.");
      setPassword("");
    } catch(e) {
      const code=e instanceof Error?e.message:"REGISTRATION_FAILED";
      setError(code==="INVALID_INPUT"?"راجع الاسم والبريد والهاتف، وتأكد أن كلمة المرور 12 حرفاً على الأقل.":code==="RATE_LIMITED"?"محاولات كثيرة. انتظر قليلاً ثم حاول.":"تعذر إكمال التسجيل حالياً. حاول مرة أخرى لاحقاً.");
    } finally {setBusy(false);}
  }
  return <main className="account-shell" dir="rtl"><header className="account-head"><a href="/"><img src="/city-go-logo.png" alt="CITY GO"/> <b>CITY GO</b></a><a href="/workspace">لديك حساب؟ تسجيل الدخول</a></header><section className="account-card"><span className="account-kicker">CITY GO · CUSTOMER ACCOUNT</span><h1>إنشاء حساب عميل</h1><p>أنشئ حسابك لتأكيد الطلبات وحفظ عناوينك ومتابعة طلباتك.</p><form onSubmit={submit} className="account-form"><label>الاسم بالكامل<input value={displayName} onChange={e=>setDisplayName(e.target.value)} required minLength={2} maxLength={80} autoComplete="name"/></label><label>البريد الإلكتروني<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254} autoComplete="email"/></label><label>رقم الهاتف المصري (اختياري)<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="01xxxxxxxxx" maxLength={20} autoComplete="tel"/></label><label>كلمة المرور<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={12} maxLength={128} autoComplete="new-password"/><small>12 حرفاً على الأقل. استخدم كلمة مرور قوية وغير مستخدمة في موقع آخر.</small></label>{error&&<div className="account-error" role="alert">{error}</div>}{message&&<div className="account-success" role="status">{message}<a href="/workspace">الانتقال لتسجيل الدخول</a><button type="button" onClick={async()=>{const r=await fetch("/api/v1/auth/resend-verification",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})});setMessage(r.ok?"تم طلب إعادة إرسال رسالة التفعيل إن كان الحساب ينتظر التحقق.":"تعذر طلب إعادة الإرسال الآن.");}}>إعادة إرسال رسالة التفعيل</button></div>}<button className="account-primary" disabled={busy}>{busy?"جارٍ إنشاء الحساب...":"إنشاء الحساب"}</button></form><small className="account-footnote">تفعيل الحساب يتم عبر البريد الإلكتروني. التحقق عبر SMS غير متاح حتى ربط مزود رسائل معتمد.</small></section></main>;
}

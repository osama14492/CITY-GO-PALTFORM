"use client";

import { FormEvent, useEffect, useState } from "react";
import "./profile.css";

type Merchant = { id: string; legalName: string; displayName: string; phone: string | null; status: string; slug: string; updatedAt: string };
type MerchantChoice = { id: string; displayName: string };

function csrfToken() {
  const entry = document.cookie.split("; ").find((part) => part.startsWith("citygo_csrf="));
  return entry ? decodeURIComponent(entry.slice("citygo_csrf=".length)) : "";
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  if (init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrfToken());
  const response = await fetch(path, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "REQUEST_FAILED");
  return payload as T;
}

export default function MerchantProfilePage() {
  const [choices, setChoices] = useState<MerchantChoice[]>([]);
  const [merchantId, setMerchantId] = useState("");
  const [profile, setProfile] = useState<Merchant | null>(null);
  const [legalName, setLegalName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadProfile(id: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api<{ merchant: Merchant }>(`/api/v1/merchants/${encodeURIComponent(id)}/profile`);
      setProfile(result.merchant);
      setLegalName(result.merchant.legalName);
      setDisplayName(result.merchant.displayName);
      setPhone(result.merchant.phone ?? "");
    } catch (e) { setError(e instanceof Error ? e.message : "REQUEST_FAILED"); setProfile(null); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    api<{ merchants: MerchantChoice[] }>("/api/v1/merchant/me")
      .then((result) => {
        setChoices(result.merchants);
        if (result.merchants[0]) setMerchantId(result.merchants[0].id);
        else setError("لا يوجد متجر نشط مرتبط بهذا الحساب.");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "تعذر تحميل المتاجر."))
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => { if (merchantId) void loadProfile(merchantId); }, [merchantId]);

  async function save(event: FormEvent) {
    event.preventDefault(); if (!merchantId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await api<{ merchant: Merchant }>(`/api/v1/merchants/${encodeURIComponent(merchantId)}/profile`, {
        method: "PATCH", body: JSON.stringify({ legalName, displayName, phone }),
      });
      setProfile(result.merchant);
      setNotice("تم حفظ بيانات المتجر بنجاح.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ البيانات."); }
    finally { setSaving(false); }
  }

  return (
    <main className="merchant-profile-page" dir="rtl">
      <header><a href="/workspace">← العودة لمساحة التشغيل</a><span>CITY GO · ملف المتجر</span></header>
      <section className="merchant-profile-card">
        <span className="eyebrow">MERCHANT BUSINESS PROFILE</span>
        <h1>بيانات المتجر والنشاط</h1>
        <p>حدّث الاسم التجاري واسم العرض ورقم التواصل. التعديل متاح لمالك المتجر فقط.</p>
        {choices.length > 1 && <label>اختيار المتجر<select value={merchantId} onChange={(e) => setMerchantId(e.target.value)}>{choices.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}</select></label>}
        {error && <div className="error" role="alert">{error}</div>}
        {notice && <div className="notice" role="status">{notice}</div>}
        {busy ? <p>جاري تحميل بيانات المتجر...</p> : profile && <form onSubmit={save}>
          <label>الاسم القانوني للنشاط<input value={legalName} onChange={(e) => setLegalName(e.target.value)} required minLength={2} maxLength={160} /></label>
          <label>الاسم الظاهر للعملاء<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required minLength={2} maxLength={100} /></label>
          <label>رقم التواصل<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={24} placeholder="+20..." /></label>
          <div className="meta"><span>حالة المتجر: {profile.status}</span><span>رابط المتجر: /store/{profile.slug}</span></div>
          <button type="submit" disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ بيانات المتجر"}</button>
        </form>}
        <aside>ملاحظة: وصف النشاط وساعات العمل والصور ومناطق الخدمة غير موجودة في بنية البيانات الحالية؛ لم نضف حقولاً أو نغيّر قاعدة البيانات في هذه الدفعة.</aside>
      </section>
    </main>
  );
}

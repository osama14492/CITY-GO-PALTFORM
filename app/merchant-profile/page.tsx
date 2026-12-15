"use client";

import { FormEvent, useEffect, useState } from "react";
import "./profile.css";

type HoursDay = { day: string; closed: boolean; open: string; close: string };
type Area = { id: string; name: string; city: string; isActive?: boolean };
type Merchant = { id: string; legalName: string; displayName: string; phone: string | null; status: string; slug: string; logoUrl: string | null; coverUrl: string | null; openingHours: HoursDay[] | null; serviceAreas: Area[]; updatedAt: string };
type MerchantChoice = { id: string; displayName: string };
const DAYS = ["السبت", "الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
const DEFAULT_HOURS: HoursDay[] = DAYS.map((day) => ({ day, closed: false, open: "09:00", close: "23:00" }));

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
  const [areas, setAreas] = useState<Area[]>([]);
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [hours, setHours] = useState<HoursDay[]>(DEFAULT_HOURS);
  const [legalName, setLegalName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadProfile(id: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api<{ merchant: Merchant; availableAreas: Area[] }>(`/api/v1/merchants/${encodeURIComponent(id)}/profile`);
      const m = result.merchant;
      setProfile(m); setAreas(result.availableAreas);
      setLegalName(m.legalName); setDisplayName(m.displayName); setPhone(m.phone ?? "");
      setLogoUrl(m.logoUrl ?? ""); setCoverUrl(m.coverUrl ?? "");
      setHours(Array.isArray(m.openingHours) && m.openingHours.length === 7 ? m.openingHours : DEFAULT_HOURS);
      setSelectedAreas(m.serviceAreas.filter((area) => area.isActive !== false).map((area) => area.id));
    } catch (e) { setError(e instanceof Error ? e.message : "REQUEST_FAILED"); setProfile(null); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    api<{ merchants: MerchantChoice[] }>("/api/v1/merchant/me")
      .then((result) => { setChoices(result.merchants); if (result.merchants[0]) setMerchantId(result.merchants[0].id); else setError("لا يوجد متجر نشط مرتبط بهذا الحساب."); })
      .catch((e) => setError(e instanceof Error ? e.message : "تعذر تحميل المتاجر."))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => { if (merchantId) void loadProfile(merchantId); }, [merchantId]);

  function updateDay(index: number, patch: Partial<HoursDay>) {
    setHours((current) => current.map((day, i) => i === index ? { ...day, ...patch } : day));
  }
  function toggleArea(id: string) {
    setSelectedAreas((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }
  async function save(event: FormEvent) {
    event.preventDefault(); if (!merchantId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await api<{ merchant: Merchant }>(`/api/v1/merchants/${encodeURIComponent(merchantId)}/profile`, {
        method: "PATCH", body: JSON.stringify({ legalName, displayName, phone, logoUrl: logoUrl.trim() || null, coverUrl: coverUrl.trim() || null, openingHours: hours, serviceAreaIds: selectedAreas }),
      });
      setProfile(result.merchant);
      setNotice("تم حفظ بيانات المتجر وساعات العمل ومناطق الخدمة.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ البيانات."); }
    finally { setSaving(false); }
  }

  return (
    <main className="merchant-profile-page" dir="rtl">
      <header><a href="/workspace">← العودة لمساحة التشغيل</a><span>CITY GO · ملف المتجر</span></header>
      <section className="merchant-profile-card">
        <span className="eyebrow">MERCHANT BUSINESS PROFILE</span>
        <h1>بيانات المتجر وتشغيله</h1>
        <p>إدارة بيانات النشاط، الصور، مواعيد العمل ومناطق الخدمة. التعديل متاح للحسابات المصرح لها فقط.</p>
        {choices.length > 1 && <label>اختيار المتجر<select value={merchantId} onChange={(e) => setMerchantId(e.target.value)}>{choices.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}</select></label>}
        {error && <div className="error" role="alert">{error}</div>}
        {notice && <div className="notice" role="status">{notice}</div>}
        {busy ? <p>جاري تحميل بيانات المتجر...</p> : profile && <form onSubmit={save}>
          <h2>البيانات الأساسية</h2>
          <label>الاسم القانوني للنشاط<input value={legalName} onChange={(e) => setLegalName(e.target.value)} required minLength={2} maxLength={160} /></label>
          <label>الاسم الظاهر للعملاء<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required minLength={2} maxLength={100} /></label>
          <label>رقم التواصل<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={24} placeholder="+20..." /></label>
          <h2>صور المتجر</h2>
          <label>رابط شعار المتجر (HTTPS)<input type="url" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." /></label>
          {logoUrl && <img className="merchant-image-preview logo-preview" src={logoUrl} alt="معاينة شعار المتجر" />}
          <label>رابط صورة الغلاف (HTTPS)<input type="url" value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} placeholder="https://..." /></label>
          {coverUrl && <img className="merchant-image-preview cover-preview" src={coverUrl} alt="معاينة غلاف المتجر" />}
          <h2>ساعات العمل</h2>
          <p>حدد مواعيد كل يوم أو اختر مغلق. المواعيد تُحفظ بتوقيت المتجر المحلي.</p>
          <div className="hours-list">{hours.map((day, index) => <div className="hours-row" key={day.day}>
            <strong>{day.day}</strong>
            <label className="closed-toggle"><input type="checkbox" checked={day.closed} onChange={(e) => updateDay(index, { closed: e.target.checked })} /> مغلق</label>
            {!day.closed && <><label>من<input type="time" value={day.open} onChange={(e) => updateDay(index, { open: e.target.value })} required /></label><label>إلى<input type="time" value={day.close} onChange={(e) => updateDay(index, { close: e.target.value })} required /></label></>}
          </div>)}</div>
          <h2>مناطق الخدمة</h2>
          <p>اختر من المناطق النشطة التي أعدّتها الإدارة. لن يتم إنشاء مناطق جديدة تلقائياً.</p>
          <div className="area-list">{areas.length ? areas.map((area) => <label className="area-choice" key={area.id}>
            <input type="checkbox" checked={selectedAreas.includes(area.id)} onChange={() => toggleArea(area.id)} />
            <span>{area.name} <small>{area.city}</small></span>
          </label>) : <p>لا توجد مناطق نشطة متاحة حالياً. يمكن للإدارة إعداد المناطق أولاً.</p>}</div>
          <div className="meta"><span>حالة المتجر: {profile.status}</span><span>رابط المتجر: /store/{profile.slug}</span></div>
          <button type="submit" disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ جميع الإعدادات"}</button>
        </form>}
        <aside>تنبيه: إضافة ساعات العمل ومناطق الخدمة لا تفعّل رسوم التوصيل أو الدفع الإلكتروني. ستظل خدمة التوصيل متوقفة حتى اعتماد سياسة التشغيل والرسوم من الإدارة.</aside>
      </section>
    </main>
  );
}

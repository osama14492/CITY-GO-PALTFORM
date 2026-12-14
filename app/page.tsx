"use client";

import { useMemo, useState } from "react";

type Lang = "ar" | "en";
const services = [
  { id: "food", icon: "🍽️", en: "CITY FOOD", ar: "مطاعم وكافيهات", descEn: "Meals from places around you", descAr: "اطلب من مطاعم وكافيهات مدينتك", tag: "Popular" },
  { id: "mart", icon: "🛒", en: "CITY MART", ar: "سوبر ماركت", descEn: "Daily needs, delivered", descAr: "احتياجاتك اليومية بسهولة", tag: "Everyday" },
  { id: "shop", icon: "🛍️", en: "CITY SHOP", ar: "تسوق محلي", descEn: "Discover local stores", descAr: "اكتشف متاجر المدينة", tag: "Explore" },
  { id: "express", icon: "📦", en: "CITY EXPRESS", ar: "توصيل طرود", descEn: "Send a parcel across town", descAr: "إرسال المستندات والطرود", tag: "Coming soon" },
  { id: "ride", icon: "🚗", en: "CITY RIDE", ar: "حجز رحلة", descEn: "Plan a city ride", descAr: "احجز رحلتك داخل المدينة", tag: "Coming soon" },
  { id: "plus", icon: "⭐", en: "CITY PLUS", ar: "مكافآت وخصومات", descEn: "Member perks and rewards", descAr: "عروض ونقاط ومزايا للأعضاء", tag: "Rewards" },
];

export default function Home() {
  const [lang, setLang] = useState<Lang>("ar");
  const [active, setActive] = useState("all");
  const [search, setSearch] = useState("");
  const rtl = lang === "ar";
  const t = (ar: string, en: string) => rtl ? ar : en;
  const filtered = useMemo(() => services.filter((s) => {
    const matchesTab = active === "all" || s.id === active;
    const q = search.trim().toLowerCase();
    return matchesTab && (!q || s.en.toLowerCase().includes(q) || s.ar.includes(q) || s.descAr.includes(q));
  }), [active, search]);

  return (
    <main className="site" dir={rtl ? "rtl" : "ltr"}>
      <header className="topbar">
        <a className="brand" href="#" aria-label="CITY GO home">
          <span className="brand-mark"><span /></span>
          <span className="brand-copy"><b>CITY GO</b><small>YOUR CITY. ONE APP.</small></span>
        </a>
        <nav className="top-links">
          <a href="#services">{t("الخدمات", "Services")}</a>
          <a href="#how">{t("كيف يعمل", "How it works")}</a>
          <a href="#about">{t("عن المنصة", "About")}</a>
        </nav>
        <div className="top-actions">
          <button className="lang-switch" onClick={() => setLang(rtl ? "en" : "ar")} aria-label="Switch language">{rtl ? "EN" : "عربي"}</button>
          <button className="login-btn" onClick={() => alert(t("تسجيل الدخول سيتاح عند ربط نظام الحسابات.", "Sign-in will be available after authentication is connected."))}>{t("دخول", "Sign in")}</button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><i /> {t("من الغردقة… لكل مدينتك", "MADE FOR YOUR CITY")}</span>
          <h1>{t("مدينتك كلها،", "Your city,")}<br /><em>{t("في تطبيق واحد.", "all in one app.")}</em></h1>
          <p>{t("طعامك، احتياجاتك، متاجرك وخدماتك اليومية — تجربة واحدة بسيطة تجمع المدينة.", "Food, daily essentials, local stores and useful services — one simple experience for the whole city.")}</p>
          <div className="hero-actions">
            <a className="primary-btn" href="#services">{t("اكتشف الخدمات", "Explore services")} <span>↙</span></a>
            <a className="text-btn" href="#how">{t("اعرف أكثر", "Learn more")} <span>←</span></a>
          </div>
          <div className="hero-note"><span className="pulse" /> {t("نبدأ من الغردقة، البحر الأحمر", "Launching from Hurghada, Red Sea")}</div>
        </div>
        <div className="hero-art" aria-label="CITY GO service overview">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="center-card"><div className="pin">⌖</div><strong>CITY GO</strong><small>YOUR CITY. ONE APP.</small></div>
          <div className="float-card fc-food"><span>🍽️</span><b>{t("طعامك", "Food")}</b></div>
          <div className="float-card fc-shop"><span>🛍️</span><b>{t("تسوق", "Shopping")}</b></div>
          <div className="float-card fc-ride"><span>🚗</span><b>{t("تنقل", "Rides")}</b></div>
          <div className="float-card fc-box"><span>📦</span><b>{t("توصيل", "Delivery")}</b></div>
          <div className="art-caption">{t("كل ما تحتاجه أقرب إليك", "Everything you need, closer.")}</div>
        </div>
      </section>

      <section className="service-section" id="services">
        <div className="section-head">
          <div><span className="eyebrow">{t("اكتشف CITY GO", "DISCOVER CITY GO")}</span><h2>{t("خدمات المدينة،", "Your city services,")} <em>{t("بطريقة أسهل.", "made easier.")}</em></h2></div>
          <p>{t("اختار الخدمة وابدأ رحلتك. المزيد من الخدمات ينضم قريباً.", "Choose a service and get started. More city services are on the way.")}</p>
        </div>
        <div className="filters">
          <button className={active === "all" ? "filter active" : "filter"} onClick={() => setActive("all")}>{t("الكل", "All services")}</button>
          {services.map(s => <button key={s.id} className={active === s.id ? "filter active" : "filter"} onClick={() => setActive(s.id)}>{rtl ? s.ar : s.en}</button>)}
          <label className="search"><span>⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder={t("ابحث عن خدمة...", "Search services...")} /></label>
        </div>
        <div className="service-grid">
          {filtered.map((s, i) => <button className={"service-card card-" + s.id} key={s.id} onClick={() => alert(t("هذه واجهة استعراضية. سيتم تفعيل الخدمة بعد تجهيز النظام والتشغيل.", "This is a UI prototype. The service will be enabled after its systems and operations are ready."))}>
            <div className="card-top"><span className="service-icon">{s.icon}</span><span className="card-arrow">↗</span></div>
            <span className="card-tag">{s.tag}</span><h3>{rtl ? s.ar : s.en}</h3><p>{rtl ? s.descAr : s.descEn}</p>
            <span className="card-cta">{t("اكتشف الخدمة", "Explore service")} <b>←</b></span>
          </button>)}
          {filtered.length === 0 && <div className="empty">{t("لا توجد خدمات مطابقة للبحث.", "No matching services found.")}</div>}
        </div>
      </section>

      <section className="how-section" id="how">
        <div><span className="eyebrow">{t("ببساطة", "SIMPLE BY DESIGN")}</span><h2>{t("كل شيء يبدأ", "Everything starts")}<br /><em>{t("بخطوة واحدة.", "with one step.")}</em></h2></div>
        <div className="steps">
          <article><b>01</b><h3>{t("اختار الخدمة", "Choose a service")}</h3><p>{t("حدد ما تحتاجه من خدمات CITY GO.", "Pick the service you need from CITY GO.")}</p></article>
          <article><b>02</b><h3>{t("اكتشف الخيارات", "Explore your options")}</h3><p>{t("تصفح الأماكن والمنتجات المتاحة.", "Browse available places and products.")}</p></article>
          <article><b>03</b><h3>{t("تابع طلبك", "Stay in the loop")}</h3><p>{t("تابع التفاصيل والتحديثات من مكان واحد.", "Keep track of details and updates in one place.")}</p></article>
        </div>
      </section>

      <section className="join-strip" id="about"><div><span className="eyebrow">{t("نبني تجربة أفضل للمدينة", "BUILDING A BETTER CITY EXPERIENCE")}</span><h2>{t("مكان واحد يربط", "One place that connects")} <em>{t("المدينة كلها.", "your whole city.")}</em></h2></div><span className="join-mark">CITY<br />GO<span>✳</span></span></section>
      <footer><a className="brand footer-brand" href="#"><span className="brand-mark"><span /></span><span className="brand-copy"><b>CITY GO</b><small>YOUR CITY. ONE APP.</small></span></a><p>© {new Date().getFullYear()} CITY GO. {t("جميع الحقوق محفوظة.", "All rights reserved.")}</p><span>{t("الغردقة، مصر", "Hurghada, Egypt")}</span></footer>
      <div className="prototype-note">{t("نسخة تصميم أولية — لا تستقبل طلبات أو مدفوعات فعلية", "Early UI prototype — no live orders or payments")}</div>
    </main>
  );
}

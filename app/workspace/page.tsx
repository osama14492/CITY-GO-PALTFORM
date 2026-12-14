"use client";

import { useMemo, useState } from "react";
import Image from "next/image";

type Role = "customer" | "merchant" | "courier" | "admin";
const roles: { id: Role; ar: string; en: string; icon: string }[] = [
  { id: "customer", ar: "العميل", en: "Customer", icon: "🛍️" },
  { id: "merchant", ar: "التاجر", en: "Merchant", icon: "🏪" },
  { id: "courier", ar: "المندوب", en: "Courier", icon: "🛵" },
  { id: "admin", ar: "الإدارة", en: "Admin", icon: "▦" },
];
const initialOrders = [
  { id: "CG-2048", customer: "سارة محمد", merchant: "مطعم الميناء", total: "285 ج.م", status: "جديد" },
  { id: "CG-2047", customer: "عمر أحمد", merchant: "سوبر ماركت النور", total: "420 ج.م", status: "قيد التجهيز" },
  { id: "CG-2046", customer: "مريم علي", merchant: "كافيه بلو", total: "165 ج.م", status: "مع المندوب" },
];

export default function WorkspacePage() {
  const [role, setRole] = useState<Role>("customer");
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [orders, setOrders] = useState(initialOrders);
  const [category, setCategory] = useState("الكل");
  const [cartCount, setCartCount] = useState(0);
  const ar = lang === "ar";
  const activeRole = roles.find((r) => r.id === role)!;
  const filteredOrders = useMemo(() => category === "الكل" ? orders : orders.filter(o => o.status === category), [orders, category]);
  const t = (a: string, e: string) => ar ? a : e;
  const updateOrder = (id: string, status: string) => setOrders(current => current.map(o => o.id === id ? { ...o, status } : o));

  return (
    <main className="workspace" dir={ar ? "rtl" : "ltr"}>
      <header className="workspace-top">
        <a href="/" className="workspace-brand"><Image src="/city-go-logo.png" alt="CITY GO" width={62} height={62} unoptimized /><span>{t("مساحة تشغيل المنصة", "Platform workspace")}<small>YOUR CITY. ONE APP.</small></span></a>
        <div className="workspace-top-actions"><span className="demo-pill">{t("عرض تجريبي", "DEMO PREVIEW")}</span><select aria-label="Language" value={lang} onChange={e => setLang(e.target.value as "ar" | "en")}><option value="ar">العربية</option><option value="en">English</option></select><a href="/">← {t("الرئيسية", "Home")}</a></div>
      </header>

      <section className="workspace-intro">
        <div><span className="workspace-kicker">{t("CITY GO · الغردقة", "CITY GO · HURGHADA")}</span><h1>{t("كل المدينة، تحت إدارة واحدة.", "One city. One connected operation.")}</h1><p>{t("معاينة أولية لشاشات العميل والتاجر والمندوب والإدارة قبل ربط الحسابات والبيانات الحقيقية.", "A first look at customer, merchant, courier and admin experiences before real accounts and data are connected.")}</p></div>
        <div className="workspace-stat"><span>{t("حالة النموذج", "Prototype status")}</span><strong>{t("واجهات تفاعلية", "Interactive UI")}</strong><small>{t("لا توجد طلبات أو مدفوعات حقيقية", "No live orders or payments")}</small></div>
      </section>

      <nav className="role-switch" aria-label="Choose workspace">
        {roles.map(r => <button key={r.id} className={role === r.id ? "role-tab selected" : "role-tab"} onClick={() => setRole(r.id)}><span>{r.icon}</span>{ar ? r.ar : r.en}<b>{role === r.id ? "●" : "↗"}</b></button>)}
      </nav>

      <section className="workspace-content">
        <aside className="workspace-sidebar">
          <div className="workspace-profile"><div className="profile-avatar">{activeRole.icon}</div><div><b>{ar ? activeRole.ar : activeRole.en}</b><small>{t("حساب تجريبي", "Demo account")}</small></div></div>
          {(role === "customer" ? [t("اكتشف الخدمات","Discover services"),t("طلباتي","My orders"),t("عناويني","My addresses"),t("المفضلة","Favourites"),t("الدعم","Support")] : role === "merchant" ? [t("ملخص المتجر","Store overview"),t("الطلبات الواردة","Incoming orders"),t("المنتجات","Products"),t("ساعات العمل","Opening hours"),t("التقارير","Reports")] : role === "courier" ? [t("لوحة المندوب","Courier overview"),t("المهام المتاحة","Available jobs"),t("تسليماتي","My deliveries"),t("الأرباح","Earnings"),t("المساعدة","Help")] : [t("نظرة عامة","Overview"),t("إدارة الطلبات","Order operations"),t("التجار","Merchants"),t("المندوبون","Couriers"),t("المالية والتقارير","Finance & reports"),t("سجل المراجعة","Audit log")]).map((item,i) => <div className={i === 0 ? "side-link side-active" : "side-link"} key={item}><span>{["◫","◷","◇","◎","⌁","▤"][i]}</span>{item}</div>)}
          <div className="sidebar-foot">{t("منصة واحدة لخدمات مدينتك","One platform for your city")}</div>
        </aside>

        <div className="workspace-main">
          <div className="workspace-heading"><div><span className="workspace-kicker">{t("لوحة التحكم","DASHBOARD")}</span><h2>{role === "customer" ? t("أهلاً بك في CITY GO","Welcome to CITY GO") : role === "merchant" ? t("إدارة متجرك","Manage your store") : role === "courier" ? t("جاهز لطلبك التالي؟","Ready for your next job?") : t("مركز عمليات CITY GO","CITY GO operations center")}</h2></div><span className="location-chip">⌖ {t("الغردقة، البحر الأحمر","Hurghada, Red Sea")}</span></div>

          {role === "customer" && <>
            <div className="customer-banner"><div><span>{t("كل احتياجاتك في مكان واحد","YOUR CITY. ONE APP.")}</span><h3>{t("اطلبها بسهولة. نوصّلها إليك.","Find it. Order it. We bring it.")}</h3><p>{t("استكشف المطاعم والمتاجر والخدمات القريبة منك.","Explore restaurants, shops and services around you.")}</p></div><div className="banner-symbol">CITY<br/>GO<span>✳</span></div></div>
            <div className="workspace-section-title"><h3>{t("الخدمات","Services")}</h3><small>{t("اختر نقطة البداية","Choose where to start")}</small></div>
            <div className="customer-services">{[["🍽️","CITY FOOD","مطاعم وكافيهات"],["🛒","CITY MART","احتياجات يومية"],["🛍️","CITY SHOP","متاجر محلية"],["📦","CITY EXPRESS","طرود ومستندات"],["🚗","CITY RIDE","حجز رحلة"],["✦","CITY PLUS","نقاط وخصومات"]].map((s,i)=><button key={s[1]} onClick={()=>setCartCount(c=>c+1)} className="customer-service"><span>{s[0]}</span><b>{s[1]}</b><small>{ar?s[2]:["Restaurants & cafés","Daily essentials","Local stores","Parcels & documents","Book a ride","Points & rewards"][i]}</small><em>↗</em></button>)}</div>
            <div className="workspace-section-title"><h3>{t("اختيارات مميزة","Featured picks")}</h3><small>{t("أمثلة للعرض فقط","Sample content")}</small></div>
            <div className="featured-row"><div><span>🍕</span><b>{t("مطاعم قريبة","Nearby restaurants")}</b><small>{t("اكتشف أماكن جديدة","Discover new places")}</small></div><div><span>🥑</span><b>{t("احتياجات البيت","Home essentials")}</b><small>{t("كل يوم أسهل","Make every day easier")}</small></div></div>
            <div className="workspace-action-note">{t("عدد اختياراتك في هذه المعاينة:","Selections in this preview:")} <b>{cartCount}</b> · {t("لا يتم إنشاء سلة أو إرسال طلب فعلي.","No real cart or order is created.")}</div>
          </>}

          {role === "merchant" && <>
            <div className="metric-grid"><div><small>{t("طلبات اليوم","Today's orders")}</small><strong>18</strong><em>+12%</em></div><div><small>{t("مبيعات تجريبية","Sample sales")}</small><strong>4,850 <i>ج.م</i></strong><em>{t("بيانات افتراضية","Mock data")}</em></div><div><small>{t("متوسط التجهيز","Avg. prep time")}</small><strong>18 <i>{t("دقيقة","min")}</i></strong><em>{t("هذا الأسبوع","This week")}</em></div></div>
            <div className="workspace-section-title"><h3>{t("الطلبات الواردة","Incoming orders")}</h3><small>{t("يمكنك تجربة تغيير الحالة","Try changing order status")}</small></div>
            <OrderTable orders={orders} onUpdate={updateOrder} ar={ar} />
            <div className="merchant-tools"><div><b>＋ {t("إضافة منتج","Add a product")}</b><small>{t("إدارة الاسم والسعر والصورة والتوفر","Manage name, price, image and availability")}</small></div><div><b>◷ {t("ساعات العمل","Opening hours")}</b><small>{t("تحديد أوقات استقبال الطلبات","Set order availability")}</small></div></div>
          </>}

          {role === "courier" && <>
            <div className="courier-banner"><div><span>{t("حالة التوفر","AVAILABILITY")}</span><h3>{t("ابدأ يومك مع CITY GO","Start your day with CITY GO")}</h3><p>{t("واجهة تجريبية لعرض المهام وتتبع التسليمات.","A demo view for jobs and delivery progress.")}</p></div><span className="courier-icon">🛵</span></div>
            <div className="metric-grid"><div><small>{t("مهام اليوم","Today's jobs")}</small><strong>7</strong><em>{t("مثال توضيحي","Sample")}</em></div><div><small>{t("مسافة تقديرية","Estimated distance")}</small><strong>24 <i>km</i></strong><em>{t("بيانات افتراضية","Mock data")}</em></div><div><small>{t("مستحقات تقديرية","Estimated earnings")}</small><strong>310 <i>ج.م</i></strong><em>{t("غير قابلة للصرف","Not payable")}</em></div></div>
            <div className="workspace-section-title"><h3>{t("مهام مقترحة","Suggested jobs")}</h3><small>{t("بيانات غير حقيقية","Not real jobs")}</small></div>
            <div className="job-card"><span>📍</span><div><b>{t("استلام من مطعم الميناء","Pickup · Marina Restaurant")}</b><small>{t("منطقة السقالة · إلى الدهار","Sakala · to Dahar")}</small></div><strong>45 {t("ج.م","EGP")}</strong><button onClick={()=>alert(t("هذه مهمة تجريبية فقط، لم يتم إسنادها.","Demo job only. It has not been assigned."))}>{t("عرض التفاصيل","View details")}</button></div>
            <div className="job-card"><span>📍</span><div><b>{t("توصيل من سوبر ماركت النور","Delivery · Al Noor Market")}</b><small>{t("الكورنيش · إلى الأحياء","Corniche · to districts")}</small></div><strong>38 {t("ج.م","EGP")}</strong><button onClick={()=>alert(t("هذه مهمة تجريبية فقط، لم يتم إسنادها.","Demo job only. It has not been assigned."))}>{t("عرض التفاصيل","View details")}</button></div>
          </>}

          {role === "admin" && <>
            <div className="metric-grid"><div><small>{t("إجمالي الطلبات","Total orders")}</small><strong>126</strong><em>{t("عينة توضيحية","Sample only")}</em></div><div><small>{t("التجار المسجلون","Merchants")}</small><strong>24</strong><em>{t("غير متصلين فعلياً","Not connected")}</em></div><div><small>{t("المندوبون","Couriers")}</small><strong>16</strong><em>{t("غير متصلين فعلياً","Not connected")}</em></div></div>
            <div className="workspace-section-title"><h3>{t("متابعة الطلبات","Order monitoring")}</h3><small>{t("تصفية وتحديث حالات تجريبية","Filter and update demo statuses")}</small></div>
            <div className="order-filters">{["الكل","جديد","قيد التجهيز","مع المندوب"].map(s=><button key={s} className={category===s?"chosen":""} onClick={()=>setCategory(s)}>{ar?s:({الكل:"All",جديد:"New","قيد التجهيز":"Preparing","مع المندوب":"With courier"} as Record<string,string>)[s]}</button>)}</div>
            <OrderTable orders={filteredOrders} onUpdate={updateOrder} ar={ar} />
            <div className="admin-gates"><b>{t("بوابات ما قبل التشغيل","Pre-launch gates")}</b><span>✓ {t("تجهيز الواجهات","UI foundation")}</span><span>○ {t("اعتماد التجار والتحقق من المستندات","Merchant approval & documents")}</span><span>○ {t("ربط الدفع والتسويات بعد الموافقات","Payments & settlements after approval")}</span><span>○ {t("اختبار الأمان والنسخ الاحتياطي","Security & backup testing")}</span></div>
          </>}
        </div>
      </section>
      <footer className="workspace-footer"><span>© CITY GO · YOUR CITY. ONE APP.</span><span>{t("هذه معاينة تصميم وليست نظام تشغيل فعلياً.","Design preview — not a live operating system.")}</span></footer>
    </main>
  );
}

function OrderTable({orders,onUpdate,ar}:{orders:{id:string;customer:string;merchant:string;total:string;status:string}[];onUpdate:(id:string,status:string)=>void;ar:boolean}) {
  return <div className="orders-table-wrap"><table className="orders-table"><thead><tr><th>{ar?"رقم الطلب":"Order"}</th><th>{ar?"العميل":"Customer"}</th><th>{ar?"المتجر":"Merchant"}</th><th>{ar?"الإجمالي":"Total"}</th><th>{ar?"الحالة":"Status"}</th><th>{ar?"تحديث":"Update"}</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td><b>{o.id}</b></td><td>{o.customer}</td><td>{o.merchant}</td><td>{o.total}</td><td><span className="order-status">{o.status}</span></td><td><select aria-label={ar?"تحديث حالة الطلب":"Update order status"} value={o.status} onChange={e=>onUpdate(o.id,e.target.value)}><option>جديد</option><option>قيد التجهيز</option><option>مع المندوب</option><option>تم التسليم</option><option>ملغي</option></select></td></tr>)}</tbody></table>{orders.length===0&&<p className="empty-orders">{ar?"لا توجد طلبات في هذه الحالة.":"No orders in this status."}</p>}</div>;
}

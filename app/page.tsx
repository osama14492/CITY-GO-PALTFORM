"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { readCityGoLocale, saveCityGoLocale } from "./lib/locale";

type Lang = "ar" | "en" | "fr" | "de" | "ru" | "es" | "tr" | "zh" | "hi" | "ur";
const languages: { code: Lang; label: string; native: string }[] = [
  { code: "ar", label: "Arabic", native: "العربية" }, { code: "en", label: "English", native: "English" },
  { code: "fr", label: "French", native: "Français" }, { code: "de", label: "German", native: "Deutsch" },
  { code: "ru", label: "Russian", native: "Русский" }, { code: "es", label: "Spanish", native: "Español" },
  { code: "tr", label: "Turkish", native: "Türkçe" }, { code: "zh", label: "Chinese", native: "中文" },
  { code: "hi", label: "Hindi", native: "हिन्दी" }, { code: "ur", label: "Urdu", native: "اردو" },
];
const translations: Record<Exclude<Lang, "ar" | "en">, Record<string, string>> = {
fr: {
"Services":"Services","How it works":"Comment ça marche","About":"À propos","Sign in":"Connexion","MADE FOR YOUR CITY":"Pensé pour votre ville","Your city,":"Votre ville,","all in one app.":"dans une seule application.","Food, daily essentials, local stores and useful services — one simple experience for the whole city.":"Repas, produits essentiels, commerces locaux et services utiles — toute la ville dans une seule expérience.","Explore services":"Découvrir les services","Learn more":"En savoir plus","Launching from Hurghada, Red Sea":"Lancement à Hurghada, mer Rouge","DISCOVER CITY GO":"DÉCOUVRIR CITY GO","Your city services,":"Les services de votre ville,","made easier.":"en toute simplicité.","Choose a service and get started. More city services are on the way.":"Choisissez un service. D’autres arrivent bientôt.","All services":"Tous les services","Search services...":"Rechercher un service...","Explore service":"Découvrir le service","No matching services found.":"Aucun service correspondant.","SIMPLE BY DESIGN":"SIMPLE PAR CONCEPTION","Everything starts":"Tout commence","with one step.":"par un seul geste.","Choose a service":"Choisir un service","Pick the service you need from CITY GO.":"Choisissez le service dont vous avez besoin.","Explore your options":"Voir les options","Browse available places and products.":"Parcourez les lieux et produits disponibles.","Stay in the loop":"Suivre votre demande","Keep track of details and updates in one place.":"Suivez les détails et les mises à jour au même endroit.","BUILDING A BETTER CITY EXPERIENCE":"POUR UNE MEILLEURE VIE URBAINE","One place that connects":"Un seul endroit qui relie","your whole city.":"toute votre ville.","All rights reserved.":"Tous droits réservés.","Hurghada, Egypt":"Hurghada, Égypte","Early UI prototype — no live orders or payments":"Prototype initial — aucune commande ni aucun paiement réel"
},
de: {
"Services":"Services","How it works":"So funktioniert’s","About":"Über uns","Sign in":"Anmelden","MADE FOR YOUR CITY":"FÜR DEINE STADT GEMACHT","Your city,":"Deine Stadt,","all in one app.":"in einer App.","Food, daily essentials, local stores and useful services — one simple experience for the whole city.":"Essen, Dinge des täglichen Bedarfs, lokale Geschäfte und Services – alles in einer einfachen App.","Explore services":"Services entdecken","Learn more":"Mehr erfahren","Launching from Hurghada, Red Sea":"Start in Hurghada am Roten Meer","DISCOVER CITY GO":"CITY GO ENTDECKEN","Your city services,":"Deine Stadtservices,","made easier.":"einfacher gemacht.","Choose a service and get started. More city services are on the way.":"Wähle einen Service. Weitere folgen in Kürze.","All services":"Alle Services","Search services...":"Services suchen...","Explore service":"Service entdecken","No matching services found.":"Keine passenden Services gefunden.","SIMPLE BY DESIGN":"EINFACH DURCHDACHT","Everything starts":"Alles beginnt","with one step.":"mit einem Schritt.","Choose a service":"Service wählen","Pick the service you need from CITY GO.":"Wähle den gewünschten CITY-GO-Service.","Explore your options":"Möglichkeiten entdecken","Browse available places and products.":"Entdecke verfügbare Orte und Produkte.","Stay in the loop":"Auf dem Laufenden bleiben","Keep track of details and updates in one place.":"Behalte Details und Updates an einem Ort im Blick.","BUILDING A BETTER CITY EXPERIENCE":"FÜR EIN BESSERES STADTERLEBNIS","One place that connects":"Ein Ort verbindet","your whole city.":"deine ganze Stadt.","All rights reserved.":"Alle Rechte vorbehalten.","Hurghada, Egypt":"Hurghada, Ägypten","Early UI prototype — no live orders or payments":"Erster UI-Prototyp – keine echten Bestellungen oder Zahlungen"
},
ru: {
"Services":"Сервисы","How it works":"Как это работает","About":"О платформе","Sign in":"Войти","MADE FOR YOUR CITY":"СОЗДАНО ДЛЯ ВАШЕГО ГОРОДА","Your city,":"Ваш город,","all in one app.":"в одном приложении.","Food, daily essentials, local stores and useful services — one simple experience for the whole city.":"Еда, товары повседневного спроса, местные магазины и полезные услуги — всё в одном приложении.","Explore services":"Все сервисы","Learn more":"Подробнее","Launching from Hurghada, Red Sea":"Запуск в Хургаде, Красное море","DISCOVER CITY GO":"ОТКРОЙТЕ CITY GO","Your city services,":"Услуги вашего города,","made easier.":"стали проще.","Choose a service and get started. More city services are on the way.":"Выберите услугу. Скоро появятся новые.","All services":"Все услуги","Search services...":"Поиск услуг...","Explore service":"Открыть услугу","No matching services found.":"Ничего не найдено.","SIMPLE BY DESIGN":"ПРОСТО И УДОБНО","Everything starts":"Всё начинается","with one step.":"с одного шага.","Choose a service":"Выберите услугу","Pick the service you need from CITY GO.":"Выберите нужную услугу CITY GO.","Explore your options":"Посмотрите варианты","Browse available places and products.":"Просматривайте доступные места и товары.","Stay in the loop":"Следите за заказом","Keep track of details and updates in one place.":"Все детали и обновления в одном месте.","BUILDING A BETTER CITY EXPERIENCE":"УЛУЧШАЕМ ЖИЗНЬ ГОРОДА","One place that connects":"Одно место объединяет","your whole city.":"весь ваш город.","All rights reserved.":"Все права защищены.","Hurghada, Egypt":"Хургада, Египет","Early UI prototype — no live orders or payments":"Демонстрационная версия — заказы и платежи недоступны"
},
es: {
"Services":"Servicios","How it works":"Cómo funciona","About":"Acerca de","Sign in":"Entrar","MADE FOR YOUR CITY":"HECHO PARA TU CIUDAD","Your city,":"Tu ciudad,","all in one app.":"en una sola app.","Food, daily essentials, local stores and useful services — one simple experience for the whole city.":"Comida, productos diarios, tiendas locales y servicios útiles en una experiencia sencilla.","Explore services":"Ver servicios","Learn more":"Más información","Launching from Hurghada, Red Sea":"Lanzamiento en Hurghada, mar Rojo","DISCOVER CITY GO":"DESCUBRE CITY GO","Your city services,":"Los servicios de tu ciudad,","made easier.":"más fáciles.","Choose a service and get started. More city services are on the way.":"Elige un servicio. Pronto habrá más.","All services":"Todos los servicios","Search services...":"Buscar servicios...","Explore service":"Explorar servicio","No matching services found.":"No se encontraron servicios.","SIMPLE BY DESIGN":"SIMPLE POR DISEÑO","Everything starts":"Todo comienza","with one step.":"con un paso.","Choose a service":"Elige un servicio","Pick the service you need from CITY GO.":"Elige el servicio que necesitas.","Explore your options":"Explora opciones","Browse available places and products.":"Explora lugares y productos disponibles.","Stay in the loop":"Sigue tu solicitud","Keep track of details and updates in one place.":"Consulta detalles y novedades en un solo lugar.","BUILDING A BETTER CITY EXPERIENCE":"UNA MEJOR EXPERIENCIA URBANA","One place that connects":"Un lugar que conecta","your whole city.":"toda tu ciudad.","All rights reserved.":"Todos los derechos reservados.","Hurghada, Egypt":"Hurghada, Egipto","Early UI prototype — no live orders or payments":"Prototipo inicial: sin pedidos ni pagos reales"
},
tr: {
"Services":"Hizmetler","How it works":"Nasıl çalışır","About":"Hakkında","Sign in":"Giriş yap","MADE FOR YOUR CITY":"ŞEHRİNİZ İÇİN TASARLANDI","Your city,":"Şehriniz,","all in one app.":"tek uygulamada.","Food, daily essentials, local stores and useful services — one simple experience for the whole city.":"Yemek, günlük ihtiyaçlar, yerel mağazalar ve kullanışlı hizmetler tek uygulamada.","Explore services":"Hizmetleri keşfet","Learn more":"Daha fazla bilgi","Launching from Hurghada, Red Sea":"Kızıldeniz, Hurgada'da başlıyor","DISCOVER CITY GO":"CITY GO'YU KEŞFET","Your city services,":"Şehrinizin hizmetleri,","made easier.":"artık daha kolay.","Choose a service and get started. More city services are on the way.":"Bir hizmet seçin. Yeni hizmetler yakında.","All services":"Tüm hizmetler","Search services...":"Hizmet ara...","Explore service":"Hizmeti keşfet","No matching services found.":"Eşleşen hizmet bulunamadı.","SIMPLE BY DESIGN":"SADE VE KOLAY","Everything starts":"Her şey başlar","with one step.":"tek bir adımla.","Choose a service":"Hizmet seç","Pick the service you need from CITY GO.":"CITY GO'dan ihtiyacınız olan hizmeti seçin.","Explore your options":"Seçenekleri keşfet","Browse available places and products.":"Mevcut yerleri ve ürünleri inceleyin.","Stay in the loop":"Siparişinizi takip edin","Keep track of details and updates in one place.":"Tüm ayrıntıları ve güncellemeleri tek yerden takip edin.","BUILDING A BETTER CITY EXPERIENCE":"DAHA İYİ BİR ŞEHİR DENEYİMİ","One place that connects":"Tüm şehri birleştiren","your whole city.":"tek nokta.","All rights reserved.":"Tüm hakları saklıdır.","Hurghada, Egypt":"Hurgada, Mısır","Early UI prototype — no live orders or payments":"İlk arayüz prototipi — canlı sipariş veya ödeme yok"
},
zh: {
"Services":"服务","How it works":"使用方式","About":"关于我们","Sign in":"登录","MADE FOR YOUR CITY":"为您的城市打造","Your city,":"您的城市，","all in one app.":"尽在一个应用。","Food, daily essentials, local stores and useful services — one simple experience for the whole city.":"美食、日用品、本地商店和实用服务，一个应用轻松体验。","Explore services":"探索服务","Learn more":"了解更多","Launching from Hurghada, Red Sea":"首发于红海赫尔格达","DISCOVER CITY GO":"探索 CITY GO","Your city services,":"城市服务，","made easier.":"更加便捷。","Choose a service and get started. More city services are on the way.":"选择服务即可开始，更多城市服务即将推出。","All services":"全部服务","Search services...":"搜索服务...","Explore service":"查看服务","No matching services found.":"没有找到匹配的服务。","SIMPLE BY DESIGN":"简洁易用","Everything starts":"一切从","with one step.":"一步开始。","Choose a service":"选择服务","Pick the service you need from CITY GO.":"选择您需要的 CITY GO 服务。","Explore your options":"浏览选项","Browse available places and products.":"浏览可用地点和商品。","Stay in the loop":"跟踪进度","Keep track of details and updates in one place.":"在一个地方查看详情和更新。","BUILDING A BETTER CITY EXPERIENCE":"打造更好的城市体验","One place that connects":"一个平台连接","your whole city.":"整座城市。","All rights reserved.":"版权所有。","Hurghada, Egypt":"埃及赫尔格达","Early UI prototype — no live orders or payments":"早期界面原型 — 暂无真实订单或支付"
},
hi: {
"Services":"सेवाएँ","How it works":"यह कैसे काम करता है","About":"हमारे बारे में","Sign in":"साइन इन","MADE FOR YOUR CITY":"आपके शहर के लिए बनाया गया","Your city,":"आपका शहर,","all in one app.":"एक ही ऐप में।","Food, daily essentials, local stores and useful services — one simple experience for the whole city.":"खाना, रोज़मर्रा की ज़रूरतें, स्थानीय दुकानें और उपयोगी सेवाएँ — सब एक ऐप में।","Explore services":"सेवाएँ देखें","Learn more":"और जानें","Launching from Hurghada, Red Sea":"लॉन्च: हुरघाडा, लाल सागर","DISCOVER CITY GO":"CITY GO जानें","Your city services,":"आपके शहर की सेवाएँ,","made easier.":"अब और आसान।","Choose a service and get started. More city services are on the way.":"सेवा चुनें और शुरू करें। और सेवाएँ जल्द आ रही हैं।","All services":"सभी सेवाएँ","Search services...":"सेवाएँ खोजें...","Explore service":"सेवा देखें","No matching services found.":"कोई मिलती-जुलती सेवा नहीं मिली।","SIMPLE BY DESIGN":"सरल और सहज","Everything starts":"हर शुरुआत","with one step.":"एक कदम से।","Choose a service":"सेवा चुनें","Pick the service you need from CITY GO.":"CITY GO पर अपनी ज़रूरत की सेवा चुनें।","Explore your options":"विकल्प देखें","Browse available places and products.":"उपलब्ध स्थान और उत्पाद देखें।","Stay in the loop":"अपडेट पाते रहें","Keep track of details and updates in one place.":"सभी जानकारी और अपडेट एक जगह देखें।","BUILDING A BETTER CITY EXPERIENCE":"बेहतर शहरी अनुभव","One place that connects":"एक जगह जो जोड़ती है","your whole city.":"आपके पूरे शहर को।","All rights reserved.":"सर्वाधिकार सुरक्षित।","Hurghada, Egypt":"हुरघाडा, मिस्र","Early UI prototype — no live orders or payments":"प्रारंभिक प्रोटोटाइप — वास्तविक ऑर्डर या भुगतान नहीं"
},
ur: {
"Services":"خدمات","How it works":"طریقۂ کار","About":"تعارف","Sign in":"لاگ اِن","MADE FOR YOUR CITY":"آپ کے شہر کے لیے","Your city,":"آپ کا شہر،","all in one app.":"ایک ہی ایپ میں۔","Food, daily essentials, local stores and useful services — one simple experience for the whole city.":"کھانا، روزمرہ ضروریات، مقامی دکانیں اور مفید خدمات — سب ایک آسان ایپ میں۔","Explore services":"خدمات دیکھیں","Learn more":"مزید جانیں","Launching from Hurghada, Red Sea":"آغاز: ہُرغادہ، بحیرہ احمر","DISCOVER CITY GO":"CITY GO دریافت کریں","Your city services,":"آپ کے شہر کی خدمات،","made easier.":"اب مزید آسان۔","Choose a service and get started. More city services are on the way.":"سروس منتخب کریں اور شروع کریں۔ مزید خدمات جلد آرہی ہیں۔","All services":"تمام خدمات","Search services...":"خدمات تلاش کریں...","Explore service":"سروس دیکھیں","No matching services found.":"کوئی متعلقہ سروس نہیں ملی۔","SIMPLE BY DESIGN":"سادہ اور آسان","Everything starts":"ہر چیز شروع ہوتی ہے","with one step.":"ایک قدم سے۔","Choose a service":"سروس منتخب کریں","Pick the service you need from CITY GO.":"CITY GO سے اپنی مطلوبہ سروس منتخب کریں۔","Explore your options":"اختیارات دیکھیں","Browse available places and products.":"دستیاب مقامات اور مصنوعات دیکھیں۔","Stay in the loop":"اپنی درخواست دیکھیں","Keep track of details and updates in one place.":"تمام تفصیلات اور اپ ڈیٹس ایک جگہ دیکھیں۔","BUILDING A BETTER CITY EXPERIENCE":"بہتر شہری تجربہ","One place that connects":"ایک جگہ جو جوڑتی ہے","your whole city.":"آپ کے پورے شہر کو۔","All rights reserved.":"جملہ حقوق محفوظ ہیں۔","Hurghada, Egypt":"ہُرغادہ، مصر","Early UI prototype — no live orders or payments":"ابتدائی نمونہ — حقیقی آرڈرز یا ادائیگیاں نہیں"
}
};
const serviceTranslations: Record<Lang, Record<string, string>> = {
  ar: { food:"مطاعم وكافيهات",mart:"سوبر ماركت",shop:"تسوق محلي",express:"توصيل طرود",ride:"حجز رحلة",plus:"مكافآت وخصومات",food_desc:"اطلب من مطاعم وكافيهات مدينتك",mart_desc:"احتياجاتك اليومية بسهولة",shop_desc:"اكتشف متاجر المدينة",express_desc:"إرسال المستندات والطرود",ride_desc:"احجز رحلتك داخل المدينة",plus_desc:"عروض ونقاط ومزايا للأعضاء",Popular:"الأكثر طلباً",Everyday:"احتياجات يومية",Explore:"اكتشف", "Coming soon":"قريباً",Rewards:"مكافآت" },
  en: { food:"CITY FOOD",mart:"CITY MART",shop:"CITY SHOP",express:"CITY EXPRESS",ride:"CITY RIDE",plus:"CITY PLUS",food_desc:"Meals from places around you",mart_desc:"Daily needs, delivered",shop_desc:"Discover local stores",express_desc:"Send a parcel across town",ride_desc:"Plan a city ride",plus_desc:"Member perks and rewards",Popular:"Popular",Everyday:"Everyday",Explore:"Explore","Coming soon":"Coming soon",Rewards:"Rewards" },
  fr: { food:"CITY FOOD",mart:"CITY MART",shop:"CITY SHOP",express:"CITY EXPRESS",ride:"CITY RIDE",plus:"CITY PLUS",food_desc:"Des repas près de chez vous",mart_desc:"Vos besoins quotidiens livrés",shop_desc:"Découvrez les commerces locaux",express_desc:"Envoyez un colis en ville",ride_desc:"Réservez un trajet en ville",plus_desc:"Avantages et récompenses membres",Popular:"Populaire",Everyday:"Quotidien",Explore:"Découvrir","Coming soon":"Bientôt",Rewards:"Récompenses" },
  de: { food:"CITY FOOD",mart:"CITY MART",shop:"CITY SHOP",express:"CITY EXPRESS",ride:"CITY RIDE",plus:"CITY PLUS",food_desc:"Essen von Anbietern in Ihrer Nähe",mart_desc:"Alltagsbedarf bequem geliefert",shop_desc:"Lokale Geschäfte entdecken",express_desc:"Pakete in der Stadt versenden",ride_desc:"Fahrten in der Stadt planen",plus_desc:"Vorteile und Prämien für Mitglieder",Popular:"Beliebt",Everyday:"Täglich",Explore:"Entdecken","Coming soon":"Demnächst",Rewards:"Prämien" },
  ru: { food:"CITY FOOD",mart:"CITY MART",shop:"CITY SHOP",express:"CITY EXPRESS",ride:"CITY RIDE",plus:"CITY PLUS",food_desc:"Еда из заведений рядом с вами",mart_desc:"Доставка товаров на каждый день",shop_desc:"Откройте местные магазины",express_desc:"Отправка посылок по городу",ride_desc:"Поездки по городу",plus_desc:"Привилегии и бонусы участникам",Popular:"Популярное",Everyday:"На каждый день",Explore:"Открыть","Coming soon":"Скоро",Rewards:"Бонусы" },
  es: { food:"CITY FOOD",mart:"CITY MART",shop:"CITY SHOP",express:"CITY EXPRESS",ride:"CITY RIDE",plus:"CITY PLUS",food_desc:"Comida de locales cercanos",mart_desc:"Productos diarios a domicilio",shop_desc:"Descubre tiendas locales",express_desc:"Envía paquetes por la ciudad",ride_desc:"Organiza viajes por la ciudad",plus_desc:"Ventajas y recompensas para miembros",Popular:"Popular",Everyday:"Diario",Explore:"Descubrir","Coming soon":"Próximamente",Rewards:"Recompensas" },
  tr: { food:"CITY FOOD",mart:"CITY MART",shop:"CITY SHOP",express:"CITY EXPRESS",ride:"CITY RIDE",plus:"CITY PLUS",food_desc:"Yakınınızdaki işletmelerden yemek",mart_desc:"Günlük ihtiyaçlar kapınızda",shop_desc:"Yerel mağazaları keşfedin",express_desc:"Şehir içinde paket gönderin",ride_desc:"Şehir içi yolculuk planlayın",plus_desc:"Üyelere özel avantajlar ve ödüller",Popular:"Popüler",Everyday:"Günlük",Explore:"Keşfet","Coming soon":"Yakında",Rewards:"Ödüller" },
  zh: { food:"CITY FOOD",mart:"CITY MART",shop:"CITY SHOP",express:"CITY EXPRESS",ride:"CITY RIDE",plus:"CITY PLUS",food_desc:"附近商家的美食",mart_desc:"日常用品送货上门",shop_desc:"发现本地商店",express_desc:"在城市内寄送包裹",ride_desc:"安排城市出行",plus_desc:"会员专属福利与奖励",Popular:"热门",Everyday:"日常",Explore:"探索","Coming soon":"即将推出",Rewards:"奖励" },
  hi: { food:"CITY FOOD",mart:"CITY MART",shop:"CITY SHOP",express:"CITY EXPRESS",ride:"CITY RIDE",plus:"CITY PLUS",food_desc:"आपके आसपास के भोजनालयों से खाना",mart_desc:"रोज़मर्रा की ज़रूरतें घर तक",shop_desc:"स्थानीय दुकानें देखें",express_desc:"शहर में पार्सल भेजें",ride_desc:"शहर की यात्रा तय करें",plus_desc:"सदस्यों के लिए लाभ और पुरस्कार",Popular:"लोकप्रिय",Everyday:"रोज़ाना",Explore:"देखें","Coming soon":"जल्द आ रहा है",Rewards:"पुरस्कार" },
  ur: { food:"CITY FOOD",mart:"CITY MART",shop:"CITY SHOP",express:"CITY EXPRESS",ride:"CITY RIDE",plus:"CITY PLUS",food_desc:"قریبی مقامات سے کھانا",mart_desc:"روزمرہ کی ضروریات گھر پر",shop_desc:"مقامی دکانیں دریافت کریں",express_desc:"شہر میں پارسل بھیجیں",ride_desc:"شہر کے اندر سفر طے کریں",plus_desc:"ممبرز کے لیے فوائد اور انعامات",Popular:"مقبول",Everyday:"روزمرہ",Explore:"دریافت کریں","Coming soon":"جلد آرہا ہے",Rewards:"انعامات" }
};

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
  const [localeReady, setLocaleReady] = useState(false);
  const [active, setActive] = useState("all");
  const [search, setSearch] = useState("");
  const rtl = lang === "ar" || lang === "ur";
  const serviceText = (key: string) => serviceTranslations[lang][key] || key;
  useEffect(() => { setLang(readCityGoLocale()); setLocaleReady(true); }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? "rtl" : "ltr";
    if (localeReady) saveCityGoLocale(lang);
  }, [lang, rtl, localeReady]);
  const t = (ar: string, en: string) => lang === "ar" ? ar : lang === "en" ? en : (translations[lang as Exclude<Lang, "ar" | "en">][en] || translations[lang as Exclude<Lang, "ar" | "en">][ar] || en);
  const filtered = useMemo(() => services.filter((s) => {
    const matchesTab = active === "all" || s.id === active;
    const q = search.trim().toLowerCase();
    return matchesTab && (!q || s.en.toLowerCase().includes(q) || s.ar.includes(q) || s.descAr.includes(q) || s.descEn.toLowerCase().includes(q) || serviceText(s.id).toLowerCase().includes(q) || serviceText(s.id + "_desc").toLowerCase().includes(q));
  }), [active, search]);

  return (
    <main className="site" dir={rtl ? "rtl" : "ltr"}>
      <header className="topbar">
        <a className="brand" href="#" aria-label="CITY GO home">
          <Image className="brand-logo" src="/city-go-logo.png" width={88} height={88} alt="CITY GO — YOUR CITY. ONE APP." priority unoptimized />
        </a>
        <nav className="top-links">
          <a href="#services">{t("الخدمات", "Services")}</a>
          <a href="#how">{t("كيف يعمل", "How it works")}</a>
          <a href="#about">{t("عن المنصة", "About")}</a>
        </nav>
        <div className="top-actions">
          <label className="language-picker" aria-label={t("اختيار اللغة", "Select language")}><span aria-hidden="true">文</span><select value={lang} onChange={e => setLang(e.target.value as Lang)}>{languages.map(l => <option key={l.code} value={l.code}>{l.native} · {l.label}</option>)}</select></label>
          <a className="login-btn" href="/workspace">{t("مساحة المنصة", "Workspace")}</a>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><i /> {t("من الغردقة… لكل مدينتك", "MADE FOR YOUR CITY")}</span>
          <h1>{t("مدينتك كلها،", "Your city,")}<br /><em>{t("في تطبيق واحد.", "all in one app.")}</em></h1>
          <p>{t("طعامك، احتياجاتك، متاجرك وخدماتك اليومية — تجربة واحدة بسيطة تجمع المدينة.", "Food, daily essentials, local stores and useful services — one simple experience for the whole city.")}</p>
          <div className="hero-actions">
            <a className="primary-btn" href="/store">{t("اكتشف الخدمات", "Explore services")} <span>↙</span></a>
            <a className="text-btn" href="#how">{t("اعرف أكثر", "Learn more")} <span>←</span></a>
          </div>
          <div className="hero-note"><span className="pulse" /> {t("نبدأ من الغردقة، البحر الأحمر", "Launching from Hurghada, Red Sea")}</div>
        </div>
        <div className="hero-art" aria-label="CITY GO service overview">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="center-card"><Image className="hero-logo" src="/city-go-logo.png" width={240} height={240} alt="CITY GO — YOUR CITY. ONE APP." priority unoptimized /></div>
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
          {services.map(s => <button key={s.id} className={active === s.id ? "filter active" : "filter"} onClick={() => setActive(s.id)}>{serviceText(s.id)}</button>)}
          <label className="search"><span>⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder={t("ابحث عن خدمة...", "Search services...")} /></label>
        </div>
        <div className="service-grid">
          {filtered.map((s, i) => <button className={"service-card card-" + s.id} key={s.id} onClick={() => alert(t("هذه واجهة استعراضية. سيتم تفعيل الخدمة بعد تجهيز النظام والتشغيل.", "This is a UI prototype. The service will be enabled after its systems and operations are ready."))}>
            <div className="card-top"><span className="service-icon">{s.icon}</span><span className="card-arrow">↗</span></div>
            <span className="card-tag">{serviceText(s.tag)}</span><h3>{serviceText(s.id)}</h3><p>{serviceText(s.id + "_desc")}</p>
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
      <footer><a className="brand footer-brand" href="#" aria-label="CITY GO home"><Image className="footer-logo" src="/city-go-logo.png" width={76} height={76} alt="CITY GO — YOUR CITY. ONE APP." unoptimized /></a><p>© {new Date().getFullYear()} CITY GO. {t("جميع الحقوق محفوظة.", "All rights reserved.")}</p><span>{t("الغردقة، مصر", "Hurghada, Egypt")}</span></footer>
      <div className="prototype-note">{t("نسخة تصميم أولية — لا تستقبل طلبات أو مدفوعات فعلية", "Early UI prototype — no live orders or payments")}</div>
    </main>
  );
}

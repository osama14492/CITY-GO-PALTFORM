export type CityGoBannerSection =
  | 'ticker'
  | 'hero'
  | 'partner_offers'
  | 'maintenance'
  | 'popup';

export interface CityGoBannerAsset {
  id: string;
  section: CityGoBannerSection;
  order: number;
  imageSrc: string;
  dimensions: string;
  aspectRatio: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  badgeAr?: string;
  badgeEn?: string;
  ctaAr?: string;
  ctaEn?: string;
  altAr: string;
  altEn: string;
  promoCode?: string;
  href: string;
  active: boolean;
  /** للإعلان المنبثق المضلع الشفاف بدون إطار مربع */
  isTransparentPolygon?: boolean;
  overlayOpacity?: number;
}

/**
 * الهوية الرسمية المعتمدة (التصميم رقم 4 — التركواز والأبيض + الـ 5 خدمات)
 * مطاعم • سوبر ماركت ومتاجر • طرود سريعة • سيارات/توصيل • صيانة منزلية 24/7
 */
export const CITYGO_BRAND_ASSETS = {
  name: 'CITY GO',
  taglineAr: 'مدينتك كلها في تطبيق واحد',
  taglineEn: 'YOUR CITY • ONE APP',
  phone: '0653399882',
  logoFull: '/images/citygo/logo-full.jpg',
  logoIconDark: '/images/citygo/logo-icon-dark.jpg',
  headerSpinEnabled: true,
  headerSpinMode: '3d-y' as '2d' | '3d-y',
  headerSpinDurationSec: 8,
  altAr: 'شعار CITY GO - مطاعم، تسوق، طرود، سيارة، وصيانة منزلية 24/7',
  altEn: 'CITY GO logo - food, shopping, express parcels, rides, and 24/7 home maintenance',
  colors: {
    turquoise: '#14B8A6',
    deepTeal: '#0B4F51',
    obsidianTeal: '#071A1F',
    pureWhite: '#FFFFFF',
    accentGold: '#E5B84B',
  },
} as const;

/**
 * 1) شريط إعلانات المتاجر والعروض (Store Ticker / Top Strip)
 * المقاس الموصى به في التطبيق: 1080×240 (4.5:1 / 4:1)
 */
export const TICKER_SLIDES: CityGoBannerAsset[] = [
  {
    id: 'ticker-daily-offers',
    section: 'ticker',
    order: 1,
    imageSrc: '/images/citygo/ticker-daily-offers.jpg',
    dimensions: '1080x240',
    aspectRatio: '4:1',
    titleAr: 'عروض اليوم في الغردقة',
    titleEn: "Today's Offers in Hurghada",
    subtitleAr: 'خصم حتى 30% على مطاعم ومتاجر مختارة',
    subtitleEn: 'Up to 30% off at selected restaurants & stores',
    badgeAr: 'خصم حتى 30%',
    badgeEn: 'Up to 30% Off',
    altAr: 'شريط عروض اليوم في الغردقة بخصم حتى 30% من CITY GO',
    altEn: 'CITY GO Hurghada daily offers ticker strip up to 30% off',
    href: '/offers',
    active: true,
  },
  {
    id: 'ticker-fast-delivery',
    section: 'ticker',
    order: 2,
    imageSrc: '/images/citygo/ticker-fast-delivery.jpg',
    dimensions: '1080x240',
    aspectRatio: '4:1',
    titleAr: 'توصيل سريع داخل الغردقة',
    titleEn: 'Fast Delivery Across Hurghada',
    subtitleAr: 'مندوب مخصص وتتبع مباشر عبر CITY EXPRESS',
    subtitleEn: 'Dedicated courier with live tracking via CITY EXPRESS',
    badgeAr: 'CITY EXPRESS',
    badgeEn: 'CITY EXPRESS',
    altAr: 'شريط التوصيل السريع داخل الغردقة عبر CITY EXPRESS',
    altEn: 'CITY EXPRESS fast delivery inside Hurghada ticker strip',
    href: '/express',
    active: true,
  },
];

/**
 * 2) سلايدر البانرات الرئيسي (Main Hero Slider)
 * المقاس الموصى به في التطبيق: 1200×600 (2:1 / 16:9)
 */
export const HERO_SLIDES: CityGoBannerAsset[] = [
  {
    id: 'hero-hurghada30',
    section: 'hero',
    order: 1,
    imageSrc: '/images/citygo/hero-hurghada30.jpg',
    dimensions: '1200x600',
    aspectRatio: '16:9',
    titleAr: 'خصم 30 ج.م على طلبك',
    titleEn: '30 EGP Off Your Order',
    subtitleAr: 'اطلب الآن من مطاعم ومتاجر الغردقة',
    subtitleEn: 'Order now from Hurghada restaurants & stores',
    badgeAr: 'HURGHADA30',
    badgeEn: 'HURGHADA30',
    ctaAr: 'اطلب الآن',
    ctaEn: 'Order Now',
    altAr: 'عرض HURGHADA30 خصم 30 جنيه على طلبك في الغردقة',
    altEn: 'HURGHADA30 promo banner 30 EGP off your order in Hurghada',
    promoCode: 'HURGHADA30',
    href: '/offers',
    active: true,
  },
  {
    id: 'hero-city-express',
    section: 'hero',
    order: 2,
    imageSrc: '/images/citygo/hero-city-express.jpg',
    dimensions: '1200x600',
    aspectRatio: '16:9',
    titleAr: 'وصّل طردك فوراً',
    titleEn: 'Deliver Your Parcel Instantly',
    subtitleAr: 'تتبع مباشر • رمز تسليم آمن OTP',
    subtitleEn: 'Live tracking • Secure OTP handover code',
    badgeAr: 'CITY EXPRESS',
    badgeEn: 'CITY EXPRESS',
    ctaAr: 'طلب سريع',
    ctaEn: 'Send Now',
    altAr: 'بانر خدمة توصيل الطرود الفوري CITY EXPRESS في الغردقة',
    altEn: 'CITY EXPRESS instant parcel delivery banner in Hurghada',
    href: '/express',
    active: true,
  },
  {
    id: 'hero-city-go-premium',
    section: 'hero',
    order: 3,
    imageSrc: '/images/citygo/hero-city-go-premium.jpg',
    dimensions: '1200x600',
    aspectRatio: '16:9',
    titleAr: 'CITY GO بريميوم',
    titleEn: 'CITY GO Premium',
    subtitleAr: 'توصيل مجاني • نقاط مضاعفة 2x • خصم 20% Express',
    subtitleEn: 'Free delivery • 2x points • 20% off Express',
    badgeAr: '99 ج.م / شهر',
    badgeEn: '99 EGP / month',
    ctaAr: 'اعرف المزايا واشترك',
    ctaEn: 'Explore & Subscribe',
    altAr: 'بانر اشتراك CITY GO بريميوم بسعر 99 جنيه شهرياً',
    altEn: 'CITY GO Premium membership banner 99 EGP per month',
    href: '/premium',
    active: true,
  },
];

/**
 * 3) عروض المتاجر الشريكة (Partner Store Offers Carousel)
 * المقاس الموصى به في التطبيق: 1200×600 (2:1 / 16:9)
 */
export const PARTNER_OFFERS_SLIDES: CityGoBannerAsset[] = [
  {
    id: 'partner-hurghada-pocket',
    section: 'partner_offers',
    order: 1,
    imageSrc: '/images/citygo/partner-hurghada-pocket.jpg',
    dimensions: '1200x600',
    aspectRatio: '16:9',
    titleAr: 'الغردقة كلها في جيبك',
    titleEn: 'All of Hurghada in Your Pocket',
    subtitleAr: 'مطاعم • سوبر ماركت • صيدليات • طرود',
    subtitleEn: 'Restaurants • Supermarket • Pharmacies • Parcels',
    badgeAr: 'CITY GO',
    badgeEn: 'CITY GO',
    ctaAr: 'تصفح الأقسام',
    ctaEn: 'Browse Categories',
    altAr: 'بانر الغردقة كلها في جيبك من تطبيق CITY GO',
    altEn: 'All of Hurghada in your pocket CITY GO banner',
    href: '/#categories',
    active: true,
  },
  {
    id: 'partner-restaurants-seafood',
    section: 'partner_offers',
    order: 2,
    imageSrc: '/images/citygo/partner-restaurants-seafood.jpg',
    dimensions: '1200x600',
    aspectRatio: '16:9',
    titleAr: 'أشهى مطاعم الغردقة',
    titleEn: "Hurghada's Best Restaurants",
    subtitleAr: 'توصيل ساخن وسريع لباب بيتك',
    subtitleEn: 'Hot and fast delivery straight to your door',
    badgeAr: 'CITY20',
    badgeEn: 'CITY20',
    ctaAr: 'اطلب الآن',
    ctaEn: 'Order Now',
    altAr: 'بانر عروض أشهى مطاعم وأسماك الغردقة بكود CITY20',
    altEn: 'Best Hurghada restaurants and seafood banner with CITY20',
    promoCode: 'CITY20',
    href: '/offers',
    active: true,
  },
  {
    id: 'partner-join-merchant',
    section: 'partner_offers',
    order: 3,
    imageSrc: '/images/citygo/partner-join-merchant.jpg',
    dimensions: '1200x600',
    aspectRatio: '16:9',
    titleAr: 'اعمل معنا وضاعف مبيعاتك',
    titleEn: 'Partner With Us & Double Your Sales',
    subtitleAr: 'انضم لشبكة متاجر ومطاعم الغردقة اليوم',
    subtitleEn: 'Join Hurghada’s growing network of stores & restaurants',
    badgeAr: 'انضم كشريك',
    badgeEn: 'Become a Partner',
    ctaAr: 'سجل متجرك الآن',
    ctaEn: 'Register Your Store',
    altAr: 'بانر انضمام التجار والمطاعم الشريكة في منصة CITY GO',
    altEn: 'Merchant and restaurant partnership recruitment banner for CITY GO',
    href: '/partners',
    active: true,
  },
];

/**
 * 4) قسم الفني وصيانة المنازل 24/7 (Home Maintenance & Technicians)
 * المقاس الموصى به في التطبيق: 1200×700 (1.7:1 / 16:9)
 */
export const MAINTENANCE_SLIDES: CityGoBannerAsset[] = [
  {
    id: 'maintenance-request-247',
    section: 'maintenance',
    order: 1,
    imageSrc: '/images/citygo/maintenance-request-247.jpg',
    dimensions: '1200x700',
    aspectRatio: '16:9',
    titleAr: 'صيانة المنازل 24/7',
    titleEn: '24/7 Home Maintenance',
    subtitleAr: 'كهرباء • سباكة • تكييف • أجهزة منزلية • 0653399882',
    subtitleEn: 'Electrical • Plumbing • AC • Appliances • 0653399882',
    badgeAr: 'أول مرة في الغردقة',
    badgeEn: 'First Time in Hurghada',
    ctaAr: 'اطلب صنايعي',
    ctaEn: 'Book a Technician',
    altAr: 'بانر صيانة المنازل 24/7 في الغردقة برقم 0653399882',
    altEn: '24/7 Home Maintenance in Hurghada banner phone 0653399882',
    href: 'tel:0653399882',
    active: true,
  },
  {
    id: 'maintenance-join-technician',
    section: 'maintenance',
    order: 2,
    imageSrc: '/images/citygo/maintenance-join-technician.jpg',
    dimensions: '1200x700',
    aspectRatio: '16:9',
    titleAr: 'انضم كفني معتمد',
    titleEn: 'Join as a Certified Technician',
    subtitleAr: 'كهرباء • سباكة • تكييف • صيانة • 0653399882',
    subtitleEn: 'Electrical • Plumbing • AC • Repair • 0653399882',
    badgeAr: 'دخل إضافي يومي',
    badgeEn: 'Daily Extra Income',
    ctaAr: 'انضم كفني',
    ctaEn: 'Apply as Technician',
    altAr: 'بانر انضمام الفنيين المعتمدين لشبكة صيانة الغردقة CITY GO',
    altEn: 'Join as a certified technician banner for CITY GO Hurghada',
    href: '/partners?type=technician',
    active: true,
  },
];

/**
 * 5) الإعلان المنبثق المضلع الشفاف (Die-cut Transparent Polygon Popup)
 * يظهر بدون إطار مربع/مستطيل مع خلفية شفافة خفيفة تُظهر التطبيق خلفه
 */
export const POPUP_AD: CityGoBannerAsset = {
  id: 'popup-polygon-city20',
  section: 'popup',
  order: 1,
  imageSrc: '/images/citygo/popup-polygon-city20.png',
  dimensions: '895x1120',
  aspectRatio: '4:5',
  titleAr: 'خصم 20% على أول طلب',
  titleEn: '20% Off Your First Order',
  subtitleAr: 'مطاعم ومتاجر الغردقة • توصيل سريع',
  subtitleEn: 'Hurghada restaurants & stores • Fast delivery',
  badgeAr: 'CITY20',
  badgeEn: 'CITY20',
  ctaAr: 'اطلب الآن',
  ctaEn: 'Order Now',
  altAr: 'إعلان منبثق مضلع شفاف خصم 20% على أول طلب بكود CITY20',
  altEn: 'Die-cut transparent polygon popup ad 20% off first order CITY20',
  promoCode: 'CITY20',
  href: '/offers',
  active: true,
  isTransparentPolygon: true,
  overlayOpacity: 0.35,
};

export const ALL_CITYGO_BANNERS: Record<CityGoBannerSection, CityGoBannerAsset[]> = {
  ticker: TICKER_SLIDES,
  hero: HERO_SLIDES,
  partner_offers: PARTNER_OFFERS_SLIDES,
  maintenance: MAINTENANCE_SLIDES,
  popup: [POPUP_AD],
};

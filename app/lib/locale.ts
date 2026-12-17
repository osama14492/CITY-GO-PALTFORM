export const CITY_GO_LOCALE_KEY = "citygo-language";
export const CITY_GO_LOCALES = ["ar", "en", "fr", "de", "ru", "es", "tr", "zh", "hi", "ur"] as const;
export type CityGoLocale = (typeof CITY_GO_LOCALES)[number];

export function readCityGoLocale(): CityGoLocale {
  if (typeof window === "undefined") return "ar";
  const saved = window.localStorage.getItem(CITY_GO_LOCALE_KEY);
  return CITY_GO_LOCALES.includes(saved as CityGoLocale) ? saved as CityGoLocale : "ar";
}

export function saveCityGoLocale(locale: CityGoLocale): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(CITY_GO_LOCALE_KEY, locale);
    window.dispatchEvent(new Event("citygo:locale-change"));
  }
}


const CITY_GO_TEXT: Record<string, Partial<Record<CityGoLocale, string>>> = {
  "Sign in": {fr:"Connexion",de:"Anmelden",ru:"Войти",es:"Iniciar sesión",tr:"Giriş yap",zh:"登录",hi:"साइन इन",ur:"لاگ اِن"},
  "Track order": {fr:"Suivre la commande",de:"Bestellung verfolgen",ru:"Отследить заказ",es:"Seguir pedido",tr:"Siparişi takip et",zh:"跟踪订单",hi:"ऑर्डर ट्रैक करें",ur:"آرڈر ٹریک کریں"},
  "Cart": {fr:"Panier",de:"Warenkorb",ru:"Корзина",es:"Carrito",tr:"Sepet",zh:"购物车",hi:"कार्ट",ur:"کارٹ"},
  "Your city essentials,": {fr:"Les essentiels de votre ville,",de:"Alles für deine Stadt,",ru:"Всё необходимое для вашего города,",es:"Lo esencial de tu ciudad,",tr:"Şehrinizin ihtiyaçları,",zh:"城市生活所需，",hi:"आपके शहर की ज़रूरतें,",ur:"آپ کے شہر کی ضروریات،"},
  "all in one place.": {fr:"tout au même endroit.",de:"alles an einem Ort.",ru:"всё в одном месте.",es:"todo en un solo lugar.",tr:"hepsi tek yerde.",zh:"尽在一处。",hi:"सब एक ही जगह।",ur:"سب ایک ہی جگہ۔"},
  "Discover available local stores, browse products, and build your order in one place.": {fr:"Découvrez les commerces locaux, parcourez les produits et composez votre commande au même endroit.",de:"Entdecke lokale Geschäfte, stöbere durch Produkte und stelle deine Bestellung an einem Ort zusammen.",ru:"Находите местные магазины, выбирайте товары и оформляйте заказ в одном месте.",es:"Descubre tiendas locales, explora productos y prepara tu pedido en un solo lugar.",tr:"Yerel mağazaları keşfedin, ürünlere göz atın ve siparişinizi tek yerde oluşturun.",zh:"查找本地商店、浏览商品，并在一处完成订单。",hi:"स्थानीय दुकानों को खोजें, उत्पाद देखें और एक ही जगह ऑर्डर तैयार करें।",ur:"مقامی اسٹورز دریافت کریں، مصنوعات دیکھیں اور ایک ہی جگہ آرڈر تیار کریں۔"},
  "Available stores": {fr:"Magasins disponibles",de:"Verfügbare Geschäfte",ru:"Доступные магазины",es:"Tiendas disponibles",tr:"Mevcut mağazalar",zh:"可用商店",hi:"उपलब्ध दुकानें",ur:"دستیاب اسٹورز"},
  "Search stores...": {fr:"Rechercher des magasins...",de:"Geschäfte suchen...",ru:"Поиск магазинов...",es:"Buscar tiendas...",tr:"Mağaza ara...",zh:"搜索商店...",hi:"दुकानें खोजें...",ur:"اسٹورز تلاش کریں..."},
  "Loading stores...": {fr:"Chargement des magasins...",de:"Geschäfte werden geladen...",ru:"Загрузка магазинов...",es:"Cargando tiendas...",tr:"Mağazalar yükleniyor...",zh:"正在加载商店...",hi:"दुकानें लोड हो रही हैं...",ur:"اسٹورز لوڈ ہو رہے ہیں..."},
  "No active stores are listed yet. Stores appear here once approved and activated.": {fr:"Aucun magasin actif pour le moment. Ils apparaîtront après validation et activation.",de:"Noch keine aktiven Geschäfte. Sie erscheinen nach Freigabe und Aktivierung.",ru:"Пока нет активных магазинов. Они появятся после одобрения и активации.",es:"Aún no hay tiendas activas. Aparecerán cuando sean aprobadas y activadas.",tr:"Henüz aktif mağaza yok. Onaylanıp etkinleştirildiklerinde burada görünürler.",zh:"目前没有营业中的商店。商店获批并启用后会显示在这里。",hi:"अभी कोई सक्रिय दुकान सूचीबद्ध नहीं है। मंज़ूरी और सक्रिय होने के बाद दिखेगी।",ur:"ابھی کوئی فعال اسٹور موجود نہیں۔ منظوری اور فعال ہونے کے بعد یہاں دکھائی دیں گے۔"},
  "Active CITY GO store": {fr:"Magasin CITY GO actif",de:"Aktiver CITY-GO-Shop",ru:"Активный магазин CITY GO",es:"Tienda CITY GO activa",tr:"Aktif CITY GO mağazası",zh:"CITY GO 活跃商店",hi:"सक्रिय CITY GO दुकान",ur:"فعال CITY GO اسٹور"},
  "Open store →": {fr:"Ouvrir le magasin →",de:"Shop öffnen →",ru:"Открыть магазин →",es:"Abrir tienda →",tr:"Mağazayı aç →",zh:"打开商店 →",hi:"दुकान खोलें →",ur:"اسٹور کھولیں →"},
  "All stores": {fr:"Tous les magasins",de:"Alle Geschäfte",ru:"Все магазины",es:"Todas las tiendas",tr:"Tüm mağazalar",zh:"所有商店",hi:"सभी दुकानें",ur:"تمام اسٹورز"},
  "STORE CATALOG": {fr:"CATALOGUE DU MAGASIN",de:"SHOP-KATALOG",ru:"КАТАЛОГ МАГАЗИНА",es:"CATÁLOGO DE TIENDA",tr:"MAĞAZA KATALOĞU",zh:"商店目录",hi:"दुकान कैटलॉग",ur:"اسٹور کیٹلاگ"},
  "Opening hours": {fr:"Heures d’ouverture",de:"Öffnungszeiten",ru:"Часы работы",es:"Horario de apertura",tr:"Çalışma saatleri",zh:"营业时间",hi:"खुलने का समय",ur:"اوقاتِ کار"},
  "Closed": {fr:"Fermé",de:"Geschlossen",ru:"Закрыто",es:"Cerrado",tr:"Kapalı",zh:"休息",hi:"बंद",ur:"بند"},
  "Service areas": {fr:"Zones desservies",de:"Servicegebiete",ru:"Зоны обслуживания",es:"Zonas de servicio",tr:"Hizmet bölgeleri",zh:"服务区域",hi:"सेवा क्षेत्र",ur:"سروس کے علاقے"},
  "Loading products...": {fr:"Chargement des produits...",de:"Produkte werden geladen...",ru:"Загрузка товаров...",es:"Cargando productos...",tr:"Ürünler yükleniyor...",zh:"正在加载商品...",hi:"उत्पाद लोड हो रहे हैं...",ur:"مصنوعات لوڈ ہو رہی ہیں..."},
  "No active products are available yet.": {fr:"Aucun produit actif pour le moment.",de:"Derzeit sind keine aktiven Produkte verfügbar.",ru:"Пока нет доступных товаров.",es:"Aún no hay productos activos disponibles.",tr:"Henüz aktif ürün bulunmuyor.",zh:"目前没有可用的商品。",hi:"अभी कोई सक्रिय उत्पाद उपलब्ध नहीं है।",ur:"فی الحال کوئی فعال مصنوعات دستیاب نہیں۔"},
  "Decrease quantity": {fr:"Diminuer la quantité",de:"Menge verringern",ru:"Уменьшить количество",es:"Reducir cantidad",tr:"Miktarı azalt",zh:"减少数量",hi:"मात्रा घटाएँ",ur:"مقدار کم کریں"},
  "Increase quantity": {fr:"Augmenter la quantité",de:"Menge erhöhen",ru:"Увеличить количество",es:"Aumentar cantidad",tr:"Miktarı artır",zh:"增加数量",hi:"मात्रा बढ़ाएँ",ur:"مقدار بڑھائیں"},
  "Other products": {fr:"Autres produits",de:"Weitere Produkte",ru:"Другие товары",es:"Otros productos",tr:"Diğer ürünler",zh:"其他商品",hi:"अन्य उत्पाद",ur:"دیگر مصنوعات"},
  "Estimated subtotal": {fr:"Sous-total estimé",de:"Geschätzte Zwischensumme",ru:"Предварительная сумма",es:"Subtotal estimado",tr:"Tahmini ara toplam",zh:"预计小计",hi:"अनुमानित उप-योग",ur:"تخمینی ذیلی رقم"},
  "Review cart": {fr:"Voir le panier",de:"Warenkorb prüfen",ru:"Проверить корзину",es:"Revisar carrito",tr:"Sepeti gözden geçir",zh:"查看购物车",hi:"कार्ट देखें",ur:"کارٹ کا جائزہ"},
  "Your cart": {fr:"Votre panier",de:"Dein Warenkorb",ru:"Ваша корзина",es:"Tu carrito",tr:"Sepetiniz",zh:"您的购物车",hi:"आपका कार्ट",ur:"آپ کا کارٹ"},
  "Your cart is empty. Add products to get started.": {fr:"Votre panier est vide. Ajoutez des produits pour commencer.",de:"Dein Warenkorb ist leer. Füge Produkte hinzu.",ru:"Корзина пуста. Добавьте товары, чтобы начать.",es:"Tu carrito está vacío. Añade productos para empezar.",tr:"Sepetiniz boş. Başlamak için ürün ekleyin.",zh:"购物车为空。添加商品以开始。",hi:"आपका कार्ट खाली है। शुरू करने के लिए उत्पाद जोड़ें।",ur:"آپ کا کارٹ خالی ہے۔ شروع کرنے کے لیے مصنوعات شامل کریں۔"},
  "Fulfillment": {fr:"Mode de réception",de:"Abwicklung",ru:"Способ получения",es:"Entrega o recogida",tr:"Teslimat yöntemi",zh:"收货方式",hi:"प्राप्ति का तरीका",ur:"وصولی کا طریقہ"},
  "Store pickup": {fr:"Retrait en magasin",de:"Abholung im Geschäft",ru:"Самовывоз из магазина",es:"Recogida en tienda",tr:"Mağazadan teslim alma",zh:"到店自取",hi:"दुकान से पिकअप",ur:"اسٹور سے وصولی"},
  "Deliver to my address": {fr:"Livrer à mon adresse",de:"An meine Adresse liefern",ru:"Доставить по моему адресу",es:"Entregar en mi dirección",tr:"Adrese teslimat",zh:"配送到我的地址",hi:"मेरे पते पर डिलीवर करें",ur:"میرے پتے پر ڈیلیور کریں"},
  "Guest checkout": {fr:"Commande en invité",de:"Als Gast bestellen",ru:"Оформить заказ без регистрации",es:"Comprar como invitado",tr:"Misafir olarak ödeme",zh:"访客结账",hi:"अतिथि के रूप में ऑर्डर",ur:"مہمان کے طور پر آرڈر"},
  "Full name": {fr:"Nom complet",de:"Vollständiger Name",ru:"Полное имя",es:"Nombre completo",tr:"Ad soyad",zh:"全名",hi:"पूरा नाम",ur:"پورا نام"},
  "Egyptian mobile number": {fr:"Numéro de mobile égyptien",de:"Ägyptische Mobilnummer",ru:"Египетский номер телефона",es:"Número móvil egipcio",tr:"Mısır cep telefonu numarası",zh:"埃及手机号码",hi:"मिस्र का मोबाइल नंबर",ur:"مصری موبائل نمبر"},
  "Delivery address": {fr:"Adresse de livraison",de:"Lieferadresse",ru:"Адрес доставки",es:"Dirección de entrega",tr:"Teslimat adresi",zh:"配送地址",hi:"डिलीवरी पता",ur:"ڈیلیوری کا پتہ"},
  "Choose a saved address": {fr:"Choisir une adresse enregistrée",de:"Gespeicherte Adresse wählen",ru:"Выберите сохранённый адрес",es:"Elegir una dirección guardada",tr:"Kayıtlı adres seçin",zh:"选择已保存的地址",hi:"सहेजा गया पता चुनें",ur:"محفوظ پتہ منتخب کریں"},
  "Manage addresses and set my location": {fr:"Gérer mes adresses et ma position",de:"Adressen und Standort verwalten",ru:"Управление адресами и местоположением",es:"Gestionar direcciones y ubicación",tr:"Adreslerimi ve konumumu yönet",zh:"管理地址和位置",hi:"पते और स्थान प्रबंधित करें",ur:"پتے اور مقام کا انتظام"},
  "Note for the store or courier (optional)": {fr:"Note pour le magasin ou le livreur (facultatif)",de:"Hinweis für Shop oder Fahrer (optional)",ru:"Примечание для магазина или курьера (необязательно)",es:"Nota para la tienda o repartidor (opcional)",tr:"Mağaza veya kurye için not (isteğe bağlı)",zh:"给商店或配送员的备注（选填）",hi:"दुकान या कुरियर के लिए नोट (वैकल्पिक)",ur:"اسٹور یا کورئیر کے لیے نوٹ (اختیاری)"},
  "Placing order...": {fr:"Envoi de la commande...",de:"Bestellung wird aufgegeben...",ru:"Оформление заказа...",es:"Realizando pedido...",tr:"Sipariş veriliyor...",zh:"正在下单...",hi:"ऑर्डर दिया जा रहा है...",ur:"آرڈر بھیجا جا رہا ہے..."},
  "Place delivery order": {fr:"Commander la livraison",de:"Lieferung bestellen",ru:"Оформить доставку",es:"Realizar pedido a domicilio",tr:"Teslimat siparişi ver",zh:"提交配送订单",hi:"डिलीवरी ऑर्डर दें",ur:"ڈیلیوری آرڈر دیں"},
  "Place pickup order": {fr:"Commander à emporter",de:"Abholung bestellen",ru:"Оформить самовывоз",es:"Pedir para recoger",tr:"Mağazadan teslim siparişi ver",zh:"提交自取订单",hi:"पिकअप ऑर्डर दें",ur:"پک اپ آرڈر دیں"},
  "Back to home": {fr:"Retour à l’accueil",de:"Zurück zur Startseite",ru:"На главную",es:"Volver al inicio",tr:"Ana sayfaya dön",zh:"返回首页",hi:"मुखपृष्ठ पर वापस जाएँ",ur:"ہوم پر واپس جائیں"},
  "Order number": {fr:"Numéro de commande",de:"Bestellnummer",ru:"Номер заказа",es:"Número de pedido",tr:"Sipariş numarası",zh:"订单号",hi:"ऑर्डर नंबर",ur:"آرڈر نمبر"},
  "Egyptian phone number": {fr:"Numéro de téléphone égyptien",de:"Ägyptische Telefonnummer",ru:"Египетский номер телефона",es:"Teléfono egipcio",tr:"Mısır telefon numarası",zh:"埃及电话号码",hi:"मिस्र का फ़ोन नंबर",ur:"مصری فون نمبر"},
  "Searching...": {fr:"Recherche...",de:"Suche...",ru:"Поиск...",es:"Buscando...",tr:"Aranıyor...",zh:"正在搜索...",hi:"खोज रहे हैं...",ur:"تلاش جاری ہے..."},
  "View order status": {fr:"Voir le statut",de:"Bestellstatus anzeigen",ru:"Показать статус заказа",es:"Ver estado del pedido",tr:"Sipariş durumunu görüntüle",zh:"查看订单状态",hi:"ऑर्डर की स्थिति देखें",ur:"آرڈر کی صورتحال دیکھیں"},
  "Refresh status": {fr:"Actualiser le statut",de:"Status aktualisieren",ru:"Обновить статус",es:"Actualizar estado",tr:"Durumu yenile",zh:"刷新状态",hi:"स्थिति रीफ़्रेश करें",ur:"حالت تازہ کریں"},
  "Store:": {fr:"Magasin :",de:"Geschäft:",ru:"Магазин:",es:"Tienda:",tr:"Mağaza:",zh:"商店：",hi:"दुकान:",ur:"اسٹور:"},
  "Items": {fr:"Articles",de:"Artikel",ru:"Товары",es:"Productos",tr:"Ürünler",zh:"商品",hi:"उत्पाद",ur:"اشیاء"},
  "Waiting for store": {fr:"En attente du magasin",de:"Wartet auf den Shop",ru:"Ожидает магазин",es:"Esperando a la tienda",tr:"Mağaza bekleniyor",zh:"等待商店处理",hi:"दुकान की प्रतीक्षा में",ur:"اسٹور کے انتظار میں"},
  "Accepted": {fr:"Acceptée",de:"Angenommen",ru:"Принят",es:"Aceptado",tr:"Kabul edildi",zh:"已接受",hi:"स्वीकृत",ur:"قبول کر لیا گیا"},
  "Being prepared": {fr:"En préparation",de:"Wird vorbereitet",ru:"Готовится",es:"En preparación",tr:"Hazırlanıyor",zh:"正在准备",hi:"तैयार किया जा रहा है",ur:"تیار کیا جا رہا ہے"},
  "Ready for pickup": {fr:"Prête à retirer",de:"Abholbereit",ru:"Готов к выдаче",es:"Listo para recoger",tr:"Teslim almaya hazır",zh:"可供自取",hi:"पिकअप के लिए तैयार",ur:"وصولی کے لیے تیار"},
  "Courier assigned": {fr:"Livreur affecté",de:"Fahrer zugewiesen",ru:"Курьер назначен",es:"Repartidor asignado",tr:"Kurye atandı",zh:"已分配配送员",hi:"कुरियर नियुक्त",ur:"کورئیر مقرر"},
  "On the way": {fr:"En route",de:"Unterwegs",ru:"В пути",es:"En camino",tr:"Yolda",zh:"配送途中",hi:"रास्ते में",ur:"راستے میں"},
  "Delivered": {fr:"Livrée",de:"Zugestellt",ru:"Доставлен",es:"Entregado",tr:"Teslim edildi",zh:"已送达",hi:"डिलीवर हो गया",ur:"ڈیلیور ہو گیا"},
  "Cancelled": {fr:"Annulée",de:"Storniert",ru:"Отменён",es:"Cancelado",tr:"İptal edildi",zh:"已取消",hi:"रद्द",ur:"منسوخ"},
  "Rejected": {fr:"Refusée",de:"Abgelehnt",ru:"Отклонён",es:"Rechazado",tr:"Reddedildi",zh:"已拒绝",hi:"अस्वीकृत",ur:"مسترد"},
  "Order status history": {fr:"Historique du statut",de:"Bestellverlauf",ru:"История статуса заказа",es:"Historial del pedido",tr:"Sipariş durumu geçmişi",zh:"订单状态记录",hi:"ऑर्डर स्थिति इतिहास",ur:"آرڈر کی حیثیت کی تاریخ"},
  "Last system update:": {fr:"Dernière mise à jour :",de:"Letzte Systemaktualisierung:",ru:"Последнее обновление:",es:"Última actualización:",tr:"Son sistem güncellemesi:",zh:"系统最后更新：",hi:"अंतिम सिस्टम अपडेट:",ur:"آخری سسٹم اپ ڈیٹ:"},
  "Checked:": {fr:"Vérifié :",de:"Geprüft:",ru:"Проверено:",es:"Comprobado:",tr:"Kontrol edildi:",zh:"已检查：",hi:"जाँचा गया:",ur:"جانچ کا وقت:"},
  "Delivery": {fr:"Livraison",de:"Lieferung",ru:"Доставка",es:"Entrega",tr:"Teslimat",zh:"配送",hi:"डिलीवरी",ur:"ڈیلیوری"},
  "Unable to retrieve the order status right now.": {fr:"Impossible de récupérer le statut de la commande pour le moment.",de:"Der Bestellstatus kann derzeit nicht abgerufen werden.",ru:"Сейчас не удалось получить статус заказа.",es:"No se puede obtener el estado del pedido ahora.",tr:"Sipariş durumu şu anda alınamıyor.",zh:"目前无法获取订单状态。",hi:"अभी ऑर्डर की स्थिति प्राप्त नहीं की जा सकती।",ur:"فی الحال آرڈر کی صورتحال حاصل نہیں ہو سکی۔"},
  "No matching order found. Check the order number and phone.": {fr:"Aucune commande correspondante. Vérifiez le numéro et le téléphone.",de:"Keine passende Bestellung gefunden. Prüfe Nummer und Telefon.",ru:"Заказ не найден. Проверьте номер заказа и телефон.",es:"No se encontró el pedido. Comprueba el número y el teléfono.",tr:"Eşleşen sipariş bulunamadı. Numarayı ve telefonu kontrol edin.",zh:"未找到匹配订单。请检查订单号和电话。",hi:"कोई मेल खाता ऑर्डर नहीं मिला। नंबर और फ़ोन जाँचें।",ur:"مطابق آرڈر نہیں ملا۔ آرڈر نمبر اور فون چیک کریں۔"},
  "The service is temporarily unavailable.": {fr:"Le service est temporairement indisponible.",de:"Der Dienst ist vorübergehend nicht verfügbar.",ru:"Сервис временно недоступен.",es:"El servicio no está disponible temporalmente.",tr:"Hizmet geçici olarak kullanılamıyor.",zh:"服务暂时不可用。",hi:"सेवा अस्थायी रूप से उपलब्ध नहीं है।",ur:"سروس عارضی طور پر دستیاب نہیں۔"},
  "Back to stores": {fr:"Retour aux magasins",de:"Zurück zu den Geschäften",ru:"Назад к магазинам",es:"Volver a las tiendas",tr:"Mağazalara dön",zh:"返回商店",hi:"दुकानों पर वापस जाएँ",ur:"اسٹورز پر واپس جائیں"},
  "CITY GO · ORDER TRACKING": {fr:"CITY GO · SUIVI DE COMMANDE",de:"CITY GO · BESTELLVERFOLGUNG",ru:"CITY GO · ОТСЛЕЖИВАНИЕ ЗАКАЗА",es:"CITY GO · SEGUIMIENTO DE PEDIDOS",tr:"CITY GO · SİPARİŞ TAKİBİ",zh:"CITY GO · 订单跟踪",hi:"CITY GO · ऑर्डर ट्रैकिंग",ur:"CITY GO · آرڈر ٹریکنگ"},
  "Track your guest order": {fr:"Suivre votre commande invité",de:"Gastbestellung verfolgen",ru:"Отследить заказ без регистрации",es:"Sigue tu pedido como invitado",tr:"Misafir siparişinizi takip edin",zh:"跟踪访客订单",hi:"अतिथि ऑर्डर ट्रैक करें",ur:"مہمان آرڈر ٹریک کریں"},
  "Enter the order number and the phone used at checkout to see the latest store updates.": {fr:"Saisissez le numéro de commande et le téléphone utilisé lors du paiement pour voir les dernières mises à jour.",de:"Gib Bestellnummer und die beim Kauf verwendete Telefonnummer ein, um aktuelle Updates zu sehen.",ru:"Введите номер заказа и телефон, указанный при оформлении, чтобы увидеть обновления.",es:"Introduce el número de pedido y el teléfono usado al pagar para ver las últimas novedades.",tr:"Son mağaza güncellemelerini görmek için sipariş numarasını ve ödeme sırasında kullandığınız telefonu girin.",zh:"输入订单号和结账时使用的电话，以查看商店最新动态。",hi:"नवीनतम अपडेट देखने के लिए ऑर्डर नंबर और चेकआउट में इस्तेमाल किया गया फ़ोन दर्ज करें।",ur:"تازہ ترین اپ ڈیٹس دیکھنے کے لیے آرڈر نمبر اور چیک آؤٹ کے وقت استعمال شدہ فون درج کریں۔"},
  "View order status": {fr:"Voir le statut de la commande",de:"Bestellstatus anzeigen",ru:"Показать статус заказа",es:"Ver estado del pedido",tr:"Sipariş durumunu görüntüle",zh:"查看订单状态",hi:"ऑर्डर की स्थिति देखें",ur:"آرڈر کی صورتحال دیکھیں"},
  "Refresh status": {fr:"Actualiser le statut",de:"Status aktualisieren",ru:"Обновить статус",es:"Actualizar estado",tr:"Durumu yenile",zh:"刷新状态",hi:"स्थिति रीफ़्रेश करें",ur:"حالت تازہ کریں"},
  "Order status history": {fr:"Historique du statut",de:"Bestellverlauf",ru:"История статуса заказа",es:"Historial del pedido",tr:"Sipariş durumu geçmişi",zh:"订单状态记录",hi:"ऑर्डर स्थिति इतिहास",ur:"آرڈر کی حیثیت کی تاریخ"}
};

export function translateCityGoText(english: string, locale: CityGoLocale): string {
  if (locale === "ar" || locale === "en") return english;
  return CITY_GO_TEXT[english]?.[locale] ?? english;
}

import type { CityGoLocale } from "./locale";

const UI: Record<string, Partial<Record<CityGoLocale, string>>> = {
  "حسابي وعناويني": {en:"My account and addresses",fr:"Mon compte et mes adresses",de:"Mein Konto und meine Adressen",ru:"Мой аккаунт и адреса",es:"Mi cuenta y mis direcciones",tr:"Hesabım ve adreslerim",zh:"我的账户和地址",hi:"मेरा खाता और पते",ur:"میرا اکاؤنٹ اور پتے"},
  "العودة لمساحة التشغيل": {en:"Back to workspace",fr:"Retour à l’espace de travail",de:"Zurück zum Arbeitsbereich",ru:"Вернуться в рабочую область",es:"Volver al espacio de trabajo",tr:"Çalışma alanına dön",zh:"返回工作区",hi:"वर्कस्पेस पर वापस जाएँ",ur:"ورک اسپیس پر واپس جائیں"},
  "البيانات الشخصية": {en:"Personal information",fr:"Informations personnelles",de:"Persönliche Daten",ru:"Личные данные",es:"Datos personales",tr:"Kişisel bilgiler",zh:"个人信息",hi:"व्यक्तिगत जानकारी",ur:"ذاتی معلومات"},
  "الاسم المعروض": {en:"Display name",fr:"Nom affiché",de:"Anzeigename",ru:"Отображаемое имя",es:"Nombre visible",tr:"Görünen ad",zh:"显示名称",hi:"प्रदर्शित नाम",ur:"ظاہر ہونے والا نام"},
  "حفظ بيانات الحساب": {en:"Save account details",fr:"Enregistrer le compte",de:"Kontodaten speichern",ru:"Сохранить данные аккаунта",es:"Guardar datos de la cuenta",tr:"Hesap bilgilerini kaydet",zh:"保存账户信息",hi:"खाता विवरण सहेजें",ur:"اکاؤنٹ کی تفصیلات محفوظ کریں"},
  "عناويني المحفوظة": {en:"Saved addresses",fr:"Adresses enregistrées",de:"Gespeicherte Adressen",ru:"Сохранённые адреса",es:"Direcciones guardadas",tr:"Kayıtlı adresler",zh:"已保存地址",hi:"सहेजे गए पते",ur:"محفوظ پتے"},
  "إضافة عنوان جديد": {en:"Add a new address",fr:"Ajouter une adresse",de:"Neue Adresse hinzufügen",ru:"Добавить новый адрес",es:"Añadir una dirección",tr:"Yeni adres ekle",zh:"添加新地址",hi:"नया पता जोड़ें",ur:"نیا پتہ شامل کریں"},
  "اسم المستلم": {en:"Recipient name",fr:"Nom du destinataire",de:"Name des Empfängers",ru:"Имя получателя",es:"Nombre del destinatario",tr:"Alıcı adı",zh:"收件人姓名",hi:"प्राप्तकर्ता का नाम",ur:"وصول کنندہ کا نام"},
  "رقم الهاتف المصري": {en:"Egyptian phone number",fr:"Téléphone égyptien",de:"Ägyptische Telefonnummer",ru:"Египетский номер телефона",es:"Teléfono egipcio",tr:"Mısır telefon numarası",zh:"埃及电话号码",hi:"मिस्र का फ़ोन नंबर",ur:"مصری فون نمبر"},
  "العنوان بالتفصيل": {en:"Full address",fr:"Adresse complète",de:"Vollständige Adresse",ru:"Полный адрес",es:"Dirección completa",tr:"Açık adres",zh:"详细地址",hi:"पूरा पता",ur:"مکمل پتہ"},
  "المنطقة": {en:"Area",fr:"Quartier",de:"Gebiet",ru:"Район",es:"Zona",tr:"Bölge",zh:"区域",hi:"क्षेत्र",ur:"علاقہ"},
  "المدينة": {en:"City",fr:"Ville",de:"Stadt",ru:"Город",es:"Ciudad",tr:"Şehir",zh:"城市",hi:"शहर",ur:"شہر"},
  "حذف": {en:"Delete",fr:"Supprimer",de:"Löschen",ru:"Удалить",es:"Eliminar",tr:"Sil",zh:"删除",hi:"हटाएँ",ur:"حذف کریں"},
  "حفظ العنوان": {en:"Save address",fr:"Enregistrer l’adresse",de:"Adresse speichern",ru:"Сохранить адрес",es:"Guardar dirección",tr:"Adresi kaydet",zh:"保存地址",hi:"पता सहेजें",ur:"پتہ محفوظ کریں"},
  "تحديد موقعي الحالي عبر GPS": {en:"Use my current GPS location",fr:"Utiliser ma position GPS",de:"Meinen GPS-Standort verwenden",ru:"Использовать моё местоположение GPS",es:"Usar mi ubicación GPS",tr:"Mevcut GPS konumumu kullan",zh:"使用当前 GPS 位置",hi:"मेरा वर्तमान GPS स्थान उपयोग करें",ur:"میرا موجودہ GPS مقام استعمال کریں"},
  "جارٍ تحديد الموقع...": {en:"Finding location...",fr:"Localisation en cours...",de:"Standort wird ermittelt...",ru:"Определение местоположения...",es:"Buscando ubicación...",tr:"Konum bulunuyor...",zh:"正在获取位置...",hi:"स्थान खोजा जा रहा है...",ur:"مقام تلاش کیا جا رہا ہے..."},
  "سجّل الدخول أولاً لعرض حسابك.": {en:"Sign in first to view your account.",fr:"Connectez-vous pour consulter votre compte.",de:"Melde dich zuerst an, um dein Konto zu sehen.",ru:"Сначала войдите, чтобы открыть аккаунт.",es:"Inicia sesión para ver tu cuenta.",tr:"Hesabınızı görmek için önce giriş yapın.",zh:"请先登录以查看账户。",hi:"अपना खाता देखने के लिए पहले साइन इन करें।",ur:"اپنا اکاؤنٹ دیکھنے کے لیے پہلے لاگ اِن کریں۔"},
  "تعذر تحميل بيانات الحساب.": {en:"Could not load account details.",fr:"Impossible de charger les données du compte.",de:"Kontodaten konnten nicht geladen werden.",ru:"Не удалось загрузить данные аккаунта.",es:"No se pudieron cargar los datos de la cuenta.",tr:"Hesap bilgileri yüklenemedi.",zh:"无法加载账户信息。",hi:"खाता विवरण लोड नहीं हो सका।",ur:"اکاؤنٹ کی تفصیلات لوڈ نہیں ہو سکیں۔"},
  "تم تحديث بيانات الحساب.": {en:"Account details updated.",fr:"Compte mis à jour.",de:"Kontodaten aktualisiert.",ru:"Данные аккаунта обновлены.",es:"Datos de la cuenta actualizados.",tr:"Hesap bilgileri güncellendi.",zh:"账户信息已更新。",hi:"खाता विवरण अपडेट हो गया।",ur:"اکاؤنٹ کی تفصیلات اپ ڈیٹ ہو گئیں۔"},
  "تعذر تحديث الاسم. راجع البيانات وحاول مرة أخرى.": {en:"Could not update the name. Check the details and try again.",fr:"Impossible de modifier le nom. Vérifiez les données et réessayez.",de:"Name konnte nicht geändert werden. Prüfe die Angaben und versuche es erneut.",ru:"Не удалось изменить имя. Проверьте данные и повторите попытку.",es:"No se pudo actualizar el nombre. Revisa los datos e inténtalo de nuevo.",tr:"Ad güncellenemedi. Bilgileri kontrol edip tekrar deneyin.",zh:"无法更新姓名，请检查信息后重试。",hi:"नाम अपडेट नहीं हो सका। विवरण जाँचकर फिर प्रयास करें।",ur:"نام اپ ڈیٹ نہیں ہو سکا۔ تفصیلات دیکھ کر دوبارہ کوشش کریں۔"},
  "لم تحفظ عناوين بعد. أضف عنوانك لتسهيل طلبات التوصيل عند تفعيل الخدمة.": {en:"You have no saved addresses yet. Add one to make delivery easier when the service is enabled.",fr:"Aucune adresse enregistrée. Ajoutez-en une pour faciliter la livraison lorsque le service sera activé.",de:"Noch keine Adressen gespeichert. Füge eine hinzu, damit Lieferungen später einfacher sind.",ru:"Сохранённых адресов пока нет. Добавьте адрес для удобной доставки после запуска услуги.",es:"Aún no tienes direcciones guardadas. Añade una para facilitar la entrega cuando el servicio esté disponible.",tr:"Henüz kayıtlı adresiniz yok. Hizmet açıldığında teslimatı kolaylaştırmak için adres ekleyin.",zh:"尚无保存的地址。添加地址以便服务启用后配送。",hi:"अभी कोई पता सहेजा नहीं गया है। सेवा शुरू होने पर डिलीवरी आसान बनाने के लिए पता जोड़ें।",ur:"ابھی کوئی پتہ محفوظ نہیں۔ سروس فعال ہونے پر آسان ڈیلیوری کے لیے پتہ شامل کریں۔"},
  "تم حفظ العنوان.": {en:"Address saved.",fr:"Adresse enregistrée.",de:"Adresse gespeichert.",ru:"Адрес сохранён.",es:"Dirección guardada.",tr:"Adres kaydedildi.",zh:"地址已保存。",hi:"पता सहेज लिया गया।",ur:"پتہ محفوظ ہو گیا۔"},
  "تعذر حفظ العنوان. تأكد من رقم الهاتف والعنوان والمنطقة.": {en:"Could not save the address. Check the phone number, address and area.",fr:"Impossible d’enregistrer l’adresse. Vérifiez le téléphone, l’adresse et le quartier.",de:"Adresse konnte nicht gespeichert werden. Prüfe Telefonnummer, Adresse und Gebiet.",ru:"Не удалось сохранить адрес. Проверьте телефон, адрес и район.",es:"No se pudo guardar la dirección. Comprueba el teléfono, la dirección y la zona.",tr:"Adres kaydedilemedi. Telefonu, adresi ve bölgeyi kontrol edin.",zh:"无法保存地址，请检查电话、地址和区域。",hi:"पता सहेजा नहीं जा सका। फ़ोन नंबर, पता और क्षेत्र जाँचें।",ur:"پتہ محفوظ نہیں ہو سکا۔ فون نمبر، پتہ اور علاقہ چیک کریں۔"},
  "تم حذف العنوان.": {en:"Address deleted.",fr:"Adresse supprimée.",de:"Adresse gelöscht.",ru:"Адрес удалён.",es:"Dirección eliminada.",tr:"Adres silindi.",zh:"地址已删除。",hi:"पता हटा दिया गया।",ur:"پتہ حذف ہو گیا۔"},
  "هل تريد حذف هذا العنوان؟": {en:"Do you want to delete this address?",fr:"Voulez-vous supprimer cette adresse ?",de:"Möchtest du diese Adresse löschen?",ru:"Удалить этот адрес?",es:"¿Quieres eliminar esta dirección?",tr:"Bu adresi silmek istiyor musunuz?",zh:"确定删除此地址吗？",hi:"क्या आप यह पता हटाना चाहते हैं?",ur:"کیا آپ یہ پتہ حذف کرنا چاہتے ہیں؟"},
  "لا يمكن حذف عنوان مرتبط بطلب سابق.": {en:"An address linked to a previous order cannot be deleted.",fr:"Une adresse liée à une ancienne commande ne peut pas être supprimée.",de:"Eine Adresse mit einer früheren Bestellung kann nicht gelöscht werden.",ru:"Нельзя удалить адрес, связанный с предыдущим заказом.",es:"No se puede eliminar una dirección vinculada a un pedido anterior.",tr:"Önceki siparişe bağlı adres silinemez.",zh:"无法删除与历史订单关联的地址。",hi:"पिछले ऑर्डर से जुड़ा पता हटाया नहीं जा सकता।",ur:"پچھلے آرڈر سے منسلک پتہ حذف نہیں کیا جا سکتا۔"},
  "تعذر حذف العنوان.": {en:"Could not delete the address.",fr:"Impossible de supprimer l’adresse.",de:"Adresse konnte nicht gelöscht werden.",ru:"Не удалось удалить адрес.",es:"No se pudo eliminar la dirección.",tr:"Adres silinemedi.",zh:"无法删除地址。",hi:"पता हटाया नहीं जा सका।",ur:"پتہ حذف نہیں ہو سکا۔"},
  "CUSTOMER PROFILE": {en:"CUSTOMER PROFILE",fr:"PROFIL CLIENT",de:"KUNDENPROFIL",ru:"ПРОФИЛЬ КЛИЕНТА",es:"PERFIL DEL CLIENTE",tr:"MÜŞTERİ PROFİLİ",zh:"客户资料",hi:"ग्राहक प्रोफ़ाइल",ur:"کسٹمر پروفائل"},
  "مساحة التشغيل": {en:"Workspace",fr:"Espace de travail",de:"Arbeitsbereich",ru:"Рабочая область",es:"Espacio de trabajo",tr:"Çalışma alanı",zh:"工作区",hi:"वर्कस्पेस",ur:"ورک اسپیس"},
  "طلباتي": {en:"My orders",fr:"Mes commandes",de:"Meine Bestellungen",ru:"Мои заказы",es:"Mis pedidos",tr:"Siparişlerim",zh:"我的订单",hi:"मेरे ऑर्डर",ur:"میرے آرڈرز"},
  "الطلبات": {en:"Orders",fr:"Commandes",de:"Bestellungen",ru:"Заказы",es:"Pedidos",tr:"Siparişler",zh:"订单",hi:"ऑर्डर",ur:"آرڈرز"},
  "المنتجات": {en:"Products",fr:"Produits",de:"Produkte",ru:"Товары",es:"Productos",tr:"Ürünler",zh:"商品",hi:"उत्पाद",ur:"مصنوعات"},
  "لوحة الإدارة": {en:"Admin dashboard",fr:"Tableau d’administration",de:"Admin-Dashboard",ru:"Панель администратора",es:"Panel de administración",tr:"Yönetim paneli",zh:"管理面板",hi:"व्यवस्थापक डैशबोर्ड",ur:"ایڈمن ڈیش بورڈ"},
  "مركز الدعم": {en:"Support center",fr:"Centre d’assistance",de:"Support-Center",ru:"Центр поддержки",es:"Centro de soporte",tr:"Destek merkezi",zh:"支持中心",hi:"सहायता केंद्र",ur:"سپورٹ سینٹر"},
  "تسجيل الخروج": {en:"Sign out",fr:"Se déconnecter",de:"Abmelden",ru:"Выйти",es:"Cerrar sesión",tr:"Çıkış yap",zh:"退出登录",hi:"साइन आउट",ur:"لاگ آؤٹ"},
  "تسجيل الدخول": {en:"Sign in",fr:"Se connecter",de:"Anmelden",ru:"Войти",es:"Iniciar sesión",tr:"Giriş yap",zh:"登录",hi:"साइन इन",ur:"لاگ اِن"},
  "اسم المستخدم أو البريد أو الهاتف": {en:"Username, email or phone",fr:"Identifiant, e-mail ou téléphone",de:"Benutzername, E-Mail oder Telefon",ru:"Имя пользователя, почта или телефон",es:"Usuario, correo o teléfono",tr:"Kullanıcı adı, e-posta veya telefon",zh:"用户名、邮箱或电话",hi:"उपयोगकर्ता नाम, ईमेल या फ़ोन",ur:"صارف نام، ای میل یا فون"},
  "كلمة المرور": {en:"Password",fr:"Mot de passe",de:"Passwort",ru:"Пароль",es:"Contraseña",tr:"Şifre",zh:"密码",hi:"पासवर्ड",ur:"پاس ورڈ"},
  "جارٍ التحميل...": {en:"Loading...",fr:"Chargement...",de:"Wird geladen...",ru:"Загрузка...",es:"Cargando...",tr:"Yükleniyor...",zh:"加载中...",hi:"लोड हो रहा है...",ur:"لوڈ ہو رہا ہے..."},
  "إعادة المحاولة": {en:"Try again",fr:"Réessayer",de:"Erneut versuchen",ru:"Повторить",es:"Volver a intentar",tr:"Tekrar dene",zh:"重试",hi:"फिर से प्रयास करें",ur:"دوبارہ کوشش کریں"},
  "لا توجد نتائج": {en:"No results",fr:"Aucun résultat",de:"Keine Ergebnisse",ru:"Нет результатов",es:"Sin resultados",tr:"Sonuç yok",zh:"没有结果",hi:"कोई परिणाम नहीं",ur:"کوئی نتیجہ نہیں"},
  "بحث": {en:"Search",fr:"Rechercher",de:"Suchen",ru:"Поиск",es:"Buscar",tr:"Ara",zh:"搜索",hi:"खोजें",ur:"تلاش"},
  "الحالة": {en:"Status",fr:"Statut",de:"Status",ru:"Статус",es:"Estado",tr:"Durum",zh:"状态",hi:"स्थिति",ur:"حالت"},
  "حفظ": {en:"Save",fr:"Enregistrer",de:"Speichern",ru:"Сохранить",es:"Guardar",tr:"Kaydet",zh:"保存",hi:"सहेजें",ur:"محفوظ کریں"},
  "إلغاء": {en:"Cancel",fr:"Annuler",de:"Abbrechen",ru:"Отмена",es:"Cancelar",tr:"İptal",zh:"取消",hi:"रद्द करें",ur:"منسوخ کریں"},
  "إرسال": {en:"Send",fr:"Envoyer",de:"Senden",ru:"Отправить",es:"Enviar",tr:"Gönder",zh:"发送",hi:"भेजें",ur:"بھیجیں"},
  "المتجر": {en:"Store",fr:"Magasin",de:"Geschäft",ru:"Магазин",es:"Tienda",tr:"Mağaza",zh:"商店",hi:"दुकान",ur:"اسٹور"},
  "بيانات المتجر": {en:"Store details",fr:"Détails du magasin",de:"Geschäftsdaten",ru:"Данные магазина",es:"Datos de la tienda",tr:"Mağaza bilgileri",zh:"商店信息",hi:"दुकान विवरण",ur:"اسٹور کی تفصیلات"},
  "طلبات الانضمام": {en:"Applications",fr:"Candidatures",de:"Anträge",ru:"Заявки",es:"Solicitudes",tr:"Başvurular",zh:"申请",hi:"आवेदन",ur:"درخواستیں"},
  "اعتماد المتجر": {en:"Approve store",fr:"Approuver le magasin",de:"Geschäft genehmigen",ru:"Одобрить магазин",es:"Aprobar tienda",tr:"Mağazayı onayla",zh:"批准商店",hi:"दुकान स्वीकृत करें",ur:"اسٹور منظور کریں"},
  "رفض الطلب": {en:"Reject application",fr:"Refuser la demande",de:"Antrag ablehnen",ru:"Отклонить заявку",es:"Rechazar solicitud",tr:"Başvuruyu reddet",zh:"拒绝申请",hi:"आवेदन अस्वीकार करें",ur:"درخواست مسترد کریں"},
  "تحديث الحالة": {en:"Update status",fr:"Mettre à jour le statut",de:"Status aktualisieren",ru:"Обновить статус",es:"Actualizar estado",tr:"Durumu güncelle",zh:"更新状态",hi:"स्थिति अपडेट करें",ur:"حالت اپ ڈیٹ کریں"},
  "اكتب رسالة للدعم": {en:"Write a message to support",fr:"Écrire au support",de:"Nachricht an den Support schreiben",ru:"Напишите в поддержку",es:"Escribe un mensaje a soporte",tr:"Desteğe mesaj yazın",zh:"给客服留言",hi:"सहायता को संदेश लिखें",ur:"سپورٹ کو پیغام لکھیں"},
  "موضوع الطلب": {en:"Order subject",fr:"Sujet de la commande",de:"Bestellthema",ru:"Тема заказа",es:"Asunto del pedido",tr:"Sipariş konusu",zh:"订单主题",hi:"ऑर्डर विषय",ur:"آرڈر کا موضوع"},
  "تفاصيل المشكلة": {en:"Issue details",fr:"Détails du problème",de:"Problemdetails",ru:"Описание проблемы",es:"Detalles del problema",tr:"Sorun ayrıntıları",zh:"问题详情",hi:"समस्या का विवरण",ur:"مسئلے کی تفصیلات"},
  "فتح تذكرة دعم": {en:"Open a support ticket",fr:"Ouvrir un ticket",de:"Support-Ticket eröffnen",ru:"Создать обращение",es:"Abrir un ticket de soporte",tr:"Destek talebi aç",zh:"创建支持工单",hi:"सहायता टिकट खोलें",ur:"سپورٹ ٹکٹ کھولیں"},
  "حالة الطلب": {en:"Order status",fr:"Statut de la commande",de:"Bestellstatus",ru:"Статус заказа",es:"Estado del pedido",tr:"Sipariş durumu",zh:"订单状态",hi:"ऑर्डर स्थिति",ur:"آرڈر کی حالت"},
  "مفتوحة": {en:"Open",fr:"Ouverte",de:"Offen",ru:"Открыто",es:"Abierta",tr:"Açık",zh:"开放",hi:"खुला",ur:"کھلا"},
  "قيد المتابعة": {en:"In progress",fr:"En cours",de:"In Bearbeitung",ru:"В работе",es:"En curso",tr:"Devam ediyor",zh:"处理中",hi:"प्रगति पर",ur:"زیرِ کارروائی"},
  "تم الحل": {en:"Resolved",fr:"Résolu",de:"Gelöst",ru:"Решено",es:"Resuelto",tr:"Çözüldü",zh:"已解决",hi:"समाधान हुआ",ur:"حل ہو گیا"},
  "مغلقة": {en:"Closed",fr:"Fermée",de:"Geschlossen",ru:"Закрыто",es:"Cerrada",tr:"Kapalı",zh:"已关闭",hi:"बंद",ur:"بند"},
  "السبت": {en:"Saturday",fr:"Samedi",de:"Samstag",ru:"Суббота",es:"Sábado",tr:"Cumartesi",zh:"星期六",hi:"शनिवार",ur:"ہفتہ"},
  "الأحد": {en:"Sunday",fr:"Dimanche",de:"Sonntag",ru:"Воскресенье",es:"Domingo",tr:"Pazar",zh:"星期日",hi:"रविवार",ur:"اتوار"},
  "الإثنين": {en:"Monday",fr:"Lundi",de:"Montag",ru:"Понедельник",es:"Lunes",tr:"Pazartesi",zh:"星期一",hi:"सोमवार",ur:"پیر"},
  "الثلاثاء": {en:"Tuesday",fr:"Mardi",de:"Dienstag",ru:"Вторник",es:"Martes",tr:"Salı",zh:"星期二",hi:"मंगलवार",ur:"منگل"},
  "الأربعاء": {en:"Wednesday",fr:"Mercredi",de:"Mittwoch",ru:"Среда",es:"Miércoles",tr:"Çarşamba",zh:"星期三",hi:"बुधवार",ur:"بدھ"},
  "الخميس": {en:"Thursday",fr:"Jeudi",de:"Donnerstag",ru:"Четверг",es:"Jueves",tr:"Perşembe",zh:"星期四",hi:"गुरुवार",ur:"جمعرات"},
  "الجمعة": {en:"Friday",fr:"Vendredi",de:"Freitag",ru:"Пятница",es:"Viernes",tr:"Cuma",zh:"星期五",hi:"शुक्रवार",ur:"جمعہ"}
};

export function translateArabicUiText(value: string, locale: CityGoLocale): string {
  if (locale === "ar") return value;
  const key = value.trim();
  const translated = UI[key]?.[locale];
  if (!translated) return value;
  const leading = value.match(/^\s*/)?.[0] ?? "";
  const trailing = value.match(/\s*$/)?.[0] ?? "";
  return leading + translated + trailing;
}

export function isSupportedUiTranslation(value: string): boolean {
  return Object.prototype.hasOwnProperty.call(UI, value.trim());
}

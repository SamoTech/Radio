'use strict';

/* Radio Atlas frontend — vanilla JS, no deps */

var RB_APIS = [
  'https://de1.api.radio-browser.info/json',
  'https://de2.api.radio-browser.info/json',
  'https://nl1.api.radio-browser.info/json'
];
var FM_PAGE = 120;
var HOME_PAGE = 12;
var LANGUAGE_ALIASES = {
  arabic:['arabic','ar','arab','العربية','العربيه','عربي','عربية'],
  english:['english','en','انجليزي','انجليزيه','الانجليزيه','الانجليزية','إنجليزي','الإنجليزية'],
  french:['french','fr','francais','فرنسي','فرنسيه','الفرنسيه','الفرنسية'],
  spanish:['spanish','es','espanol','castellano','castilian','اسباني','إسباني','اسبانيه','الأسبانية'],
  german:['german','de','deutsch','deutsche','الماني','ألماني','المانيه','الألمانية'],
  portuguese:['portuguese','pt','portugues','برتغالي','برتغاليه'],
  russian:['russian','ru','russkiy','rus','русский','روسي','روسيه'],
  turkish:['turkish','tr','turkce','تركي','تركيه'],
  persian:['persian','farsi','fa','dari','فارسي','فارسی','پارسي'],
  urdu:['urdu','ur','اردو'], hindi:['hindi','hi','هندي','हिन्दी'],
  chinese:['chinese','zh','mandarin','cantonese','putonghua','中文','صيني','صينيه'],
  japanese:['japanese','ja','nihongo','日本語','ياباني','يابانيه'], korean:['korean','ko','hangul','한국어','كوري'],
  italian:['italian','it','italiano','ايطالي','إيطالي','ايطاليه'],
  dutch:['dutch','nl','nederlands','هولندي','هولنديه'],
  polish:['polish','pl','polski','بولندي'], greek:['greek','el','ellinika','ελληνικα','ελληνικά','يوناني'],
  swahili:['swahili','sw','kiswahili'],
  indonesian:['indonesian','id','in','bahasa indonesia'], malay:['malay','ms','bahasa melayu','melayu'],
  bengali:['bengali','bn','bangla','বাংলা'],
  kurdish:['kurdish','ku','kurdi','sorani','كردي','كرديه'],
  ukrainian:['ukrainian','uk','ukrainska','українська','اوكراني','أوكراني'],
  romanian:['romanian','ro','romana','روماني'],
  swedish:['swedish','sv','svenska'], norwegian:['norwegian','no','norsk'], finnish:['finnish','fi','suomi'],
  danish:['danish','da','dansk'], czech:['czech','cs','cestina'], hungarian:['hungarian','hu','magyar'],
  serbian:['serbian','sr','srpski','српски'], croatian:['croatian','hr','hrvatski'],
  bulgarian:['bulgarian','bg','bulgarski','български'],
  thai:['thai','th','ไทย'], vietnamese:['vietnamese','vi','tieng viet'],
  hebrew:['hebrew','he','ivrit','עברית','عبري','عبريه'],
  tigrinya:['tigrinya','tigrigna'], amharic:['amharic','am'], somali:['somali','so'],
  hausa:['hausa','ha'], yoruba:['yoruba','yo'], igbo:['igbo','ig'],
  zulu:['zulu','zu'], xhosa:['xhosa','xh'], wolof:['wolof'],
  fula:['fula','fulfulde','peul'], oromo:['oromo','afaan oromo'],
  filipino:['filipino','tagalog','tl','pilipino'],
  tamil:['tamil','ta','تاميلي'], telugu:['telugu','te'], marathi:['marathi','mr'],
  punjabi:['punjabi','pa'], gujarati:['gujarati','gu'], kannada:['kannada','kn'],
  malayalam:['malayalam','ml'], nepali:['nepali','ne'], sinhala:['sinhala','si'],
  pashto:['pashto','ps','pashtu','pushto','بشتو'],
  azerbaijani:['azerbaijani','az','azeri'], kazakh:['kazakh','kk'], uzbek:['uzbek','uz','ozbek'],
  georgian:['georgian','ka','kartuli'], armenian:['armenian','hy','hayeren','ارمني','أرمني'],
  albanian:['albanian','sq','shqip'], macedonian:['macedonian','mk','makedonski'],
  slovenian:['slovenian','sl','slovensko','slovene'], slovak:['slovak','sk','slovensky','slovencina'],
  bosnian:['bosnian','bs','bosanski'], lithuanian:['lithuanian','lt','lietuviu'],
  latvian:['latvian','lv','latviesu'], estonian:['estonian','et','eesti'],
  icelandic:['icelandic','is','islenska'], irish:['irish','ga','gaeilge'],
  welsh:['welsh','cy','cymraeg'], catalan:['catalan','ca','catala'],
  galician:['galician','gl','galego'], basque:['basque','eu','euskara'],
  maltese:['maltese','mt','malti'], afrikaans:['afrikaans','af'],
  luxembourgish:['luxembourgish','lb','letzebuergesch'], esperanto:['esperanto','eo'],
  amazigh:['amazigh','berber','tamazight','kabyle','tarifit','tachelhit','chleuh','أمازيغية'],
  creole:['creole','kreyol','haitian creole','pidgin'],
  quechua:['quechua','qu'], guarani:['guarani','gn'], aymara:['aymara','ay'],
  burmese:['burmese','my'], khmer:['khmer','km'], lao:['lao','lo'], mongolian:['mongolian','mn'],
  belarusian:['belarusian','беларуская'], luganda:['luganda'], akan:['akan','twi'], chichewa:['chichewa'],
  malagasy:['malagasy','malgache'], kinyarwanda:['kinyarwanda'], javanese:['javanese','bahasa jawa'],
  tatar:['tatar'], uyghur:['uyghur','uighur'], tibetan:['tibetan'], kyrgyz:['kyrgyz'], tajik:['tajik'],
  turkmen:['turkmen'], papiamento:['papiamento','papiamentu'], faroese:['faroese'], maori:['maori','te reo maori'],
  samoan:['samoan'], fijian:['fijian'], montenegrin:['montenegrin','montenegro']
};
/* Common country, dialect and misspelled forms found in upstream rows. */
var LANGUAGE_EXTRA = {
  romania:'romanian', moldovian:'romanian', moldovan:'romanian', flemish:'dutch', flammish:'dutch', nederland:'dutch',
  nederlandstalig:'dutch', espanish:'spanish', spanol:'spanish', spain:'spanish', espana:'spanish', latino:'spanish',
  deutch:'german', gernan:'german', schweizerdeutsch:'german', norddeutsch:'german', brasil:'portuguese',
  'pt-br':'portuguese', 'pt-pt':'portuguese', brazilian:'portuguese', brasileiro:'portuguese', portugues:'portuguese',
  ukranian:'ukrainian', turkisch:'turkish', francaise:'french', frances:'french', franch:'french', korea:'korean',
  estonia:'estonian', croatia:'croatian', cesky:'czech', slovenski:'slovenian', euskera:'basque', hokkien:'chinese',
  hakka:'chinese', teochew:'chinese', haitian:'creole', sinhalese:'sinhala', русскии:'russian', ру:'russian',
  arapca:'arabic', arabesk:'arabic', tunisian:'arabic', moroccan:'arabic', ingles:'english', englisch:'english'
};
/* Pre-normalized language aliases. */
var LANGUAGE_ALIAS_INDEX = (function () {
  var index = {};
  for (var key in LANGUAGE_ALIASES) {
    index[key] = key;
    for (var i = 0; i < LANGUAGE_ALIASES[key].length; i++) {
      index[LANGUAGE_ALIASES[key][i]] = key;
    }
  }
  return index;
})();
var LANGUAGE_LABELS = {
  ar:{arabic:'عربي',english:'إنجليزي',french:'فرنسي',spanish:'إسباني',german:'ألماني',portuguese:'برتغالي',
    italian:'إيطالي',dutch:'هولندي',russian:'روسي',turkish:'تركي',persian:'فارسي',urdu:'أردو',hindi:'هندي',
    chinese:'صيني',japanese:'ياباني',korean:'كوري',polish:'بولندي',greek:'يوناني',swahili:'سواحيلي',
    indonesian:'إندونيسي',malay:'ملايوي',bengali:'بنغالي',kurdish:'كردي',ukrainian:'أوكراني',romanian:'روماني',
    swedish:'سويدي',norwegian:'نرويجي',finnish:'فنلندي',danish:'دنماركي',czech:'تشيكي',hungarian:'مجري',
    serbian:'صربي',croatian:'كرواتي',bulgarian:'بلغاري',thai:'تايلاندي',vietnamese:'فيتنامي',hebrew:'عبري',
    tigrinya:'تجريني',amharic:'أمهري',somali:'صومالي',hausa:'هوسا',yoruba:'يوروبا',igbo:'إيبو',zulu:'زولو',
    xhosa:'خوسا',wolof:'وولوف',fula:'فولاني',oromo:'أورومو',filipino:'فلبيني',tamil:'تاميلي',telugu:'تيلوغو',
    marathi:'مراثي',punjabi:'بنجابي',gujarati:'غوجاراتي',kannada:'كانادي',malayalam:'ماليالامية',nepali:'نيبالي',
    sinhala:'سنهالي',pashto:'باشتو',azerbaijani:'أذري',kazakh:'كازاخي',uzbek:'أوزبكي',georgian:'جورجي',
    armenian:'أرميني',albanian:'ألباني',macedonian:'مقدوني',slovenian:'سلوفيني',slovak:'سلوفاكي',bosnian:'بوسني',
    lithuanian:'ليتواني',latvian:'لاتفي',estonian:'إستوني',icelandic:'آيسلندي',irish:'أيرلندي',welsh:'ويلزي',
    catalan:'كتالوني',galician:'غاليسي',basque:'باسكي',maltese:'مالطي',afrikaans:'أفريكانية',
    luxembourgish:'لوكسمبورغي',esperanto:'إسبرانتو',amazigh:'أمازيغي',creole:'كريول',quechua:'كيتشوا',
    guarani:'غواراني',aymara:'أيمارا',burmese:'بورمي',khmer:'خميري',lao:'لاوي',mongolian:'منغولي',
    belarusian:'بيلاروسي',luganda:'لوغندا',akan:'أكان',chichewa:'شيشيوا',malagasy:'ملغاشي',kinyarwanda:'كينيارواندا',
    javanese:'جاوي',tatar:'تتاري',uyghur:'أويغوري',tibetan:'تبتي',kyrgyz:'قيرغيزي',tajik:'طاجيكي',turkmen:'تركماني',
    papiamento:'بابيامنتو',faroese:'فاروي',maori:'ماوري',samoan:'ساموي',fijian:'فيجي',montenegrin:'مونتينيغري'},
  en:{}
};
function languageLabel(key) {
  var labels = LANGUAGE_LABELS[state.lang] || {};
  if (labels[key]) return labels[key];
  return key.charAt(0).toUpperCase() + key.slice(1);
}
var CORE_CATEGORIES = [
  ['news',['news','اخبار','أخبار']],['music',['music','موسيقى','musique']],['talk',['talk','speech','spoken','حوار']],
  ['sports',['sport','sports','football','كرة','رياضة']],['quran',['quran','quraan','koran','قرآن']],
  ['religion',['religion','religious','islam','islamic','دين']],['classical',['classical','كلاسيك']],
  ['pop',['pop','بوب']],['rock',['rock','روك']],['jazz',['jazz','جاز']],['culture',['culture','ثقافة']],
  ['education',['education','educational','تعليم']],['business',['business','finance','اقتصاد']],
  ['weather',['weather','طقس']],['children',['children','kids','أطفال']],['oldies',['oldies','retro','قديم']],
  ['dance',['dance','electronic','دانس']],['folk',['folk','traditional','تراث','شعبي']],
  ['world',['world','international','عالمي']],['traffic',['traffic','ترافيك','مرور']]
];
var CATEGORY_LABELS = {
  ar:{news:'أخبار',music:'موسيقى',talk:'حوارات',sports:'رياضة',quran:'قرآن',religion:'ديني',classical:'كلاسيكي',pop:'بوب',rock:'روك',jazz:'جاز',culture:'ثقافة',education:'تعليم',business:'اقتصاد',weather:'طقس',children:'أطفال',oldies:'أغاني قديمة',dance:'رقص وإلكتروني',folk:'تراث وشعبي',world:'عالمي',traffic:'مرور'},
  en:{news:'News',music:'Music',talk:'Talk',sports:'Sports',quran:'Quran',religion:'Religion',classical:'Classical',pop:'Pop',rock:'Rock',jazz:'Jazz',culture:'Culture',education:'Education',business:'Business',weather:'Weather',children:'Children',oldies:'Oldies',dance:'Dance / Electronic',folk:'Folk',world:'World',traffic:'Traffic'}
};
var FACET_OPTIONS = {country:[],language:[],tag:[]};
var fmSearchSequence = 0;
var fmSearchDebounceTimer = null;
var fmFacetAuto = {};

function cancelFMClientRender() {
  if (fmSearchDebounceTimer !== null) {
    clearTimeout(fmSearchDebounceTimer);
    fmSearchDebounceTimer = null;
  }
}

function scheduleFMClientRender() {
  cancelFMClientRender();
  fmSearchDebounceTimer = setTimeout(function () {
    fmSearchDebounceTimer = null;
    fmClientRender();
  }, 160);
}
function canonicalLanguage(value) {
  var raw=String(value||'').trim().toLowerCase();
  if(!raw)return '';
  /* Normalize accents and punctuation before matching. */
  try { raw=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,''); } catch(e) {}
  raw=raw.replace(/[\u064B-\u065F\u0670]/g,'').replace(/['\u2018\u2019`´]/g,'').replace(/\s+/g,' ').trim();
  if (LANGUAGE_ALIAS_INDEX[raw]) return LANGUAGE_ALIAS_INDEX[raw];
  /* "american english", "espanol mexico", "kurdish." carry one known language. */
  var words=raw.split(/[^\p{L}-]+/u);
  for (var i=0;i<words.length;i++) {
    var word=words[i];
    if (LANGUAGE_EXTRA[word]) return LANGUAGE_EXTRA[word];
    if (word.length>3 && LANGUAGE_ALIAS_INDEX[word]) return LANGUAGE_ALIAS_INDEX[word];
  }
  return raw;
}
function normalizeSearchText(value) {
  var text=String(value||'').toLocaleLowerCase();
  try { text=text.normalize('NFD').replace(/[\u0300-\u036f]/g,''); } catch(e) {}
  return text.replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/[\u064B-\u065F\u0670]/g,'').replace(/\s+/g,' ').trim();
}

function normalizeLanguages(value) {
  var seen={};
  return String(value||'').split(/[,;|]/).map(canonicalLanguage).filter(function(v){
    if(!v||seen[v])return false;seen[v]=true;return true;
  }).join(', ');
}
function normalizeCategories(value) {
  var raw=String(value||'').split(/[,;|]/).map(function(x){return x.trim().toLowerCase();});
  return CORE_CATEGORIES.filter(function(entry){
    return raw.some(function(tag){return entry[1].indexOf(tag)!==-1;});
  }).map(function(entry){return entry[0];}).join(', ');
}
function isOfficialStation(s) {
  return s.official===true || /(^|[,;])\s*(official|رسمي)\s*([,;]|$)/i.test(String(s.tags||''));
}
var CHIP_TAGS = {
  news: ['news', 'كل الأخبار', 'أخبار'],
  quran: ['quran', 'quraan', 'koran', 'islam', 'islamic', 'religion', 'religious', 'قرآن', 'دين'],
  sports: ['sport', 'sports', 'football', 'كرة', 'رياضة'],
  music: ['music', 'موسيقى']
};

var STR = {
  ar: {
    station_filters: 'فلاتر المحطات',
    group_official: 'الإذاعات الرسمية',
    group_other: 'باقي الإذاعات',
    home_country_aria: 'اختر بلدك',
    countries_title: 'الإذاعات حسب الدولة',
    countries_all: 'كل الدول ({n})',
    countries_less: 'الدول العربية بس',
    country_back: 'كل الدول',
    full_loading: 'بنجهّز الكتالوج الكامل للبحث…',
    listen_try: 'جرّب هنا',
    chip_audio: 'رُصدت بيانات صوتية',
    chip_external: 'يفتح في موقعه',
    locale: 'ar-EG',
    dateLocale: 'ar',
    dir: 'rtl',
    app_title: 'راديو أطلس',
    dial_aria: 'مؤشر الدول: حرّك لاختيار دولة', dial_official: '{n} رسمية', dial_play: 'شغّل {name}', more_aria: 'خيارات المحطة', close: 'إغلاق',
    tagline: 'لفّ المؤشر على أي بلد واسمع إذاعاته، أو اسمع الهوا نفسه من أجهزة راديو حقيقية.',
    stat_total: 'جهاز استقبال',
    stat_online: 'أونلاين الآن',
    stat_listeners: 'مستمع حاليًا',
    stat_updated: 'آخر تحديث',
    tab_fm: 'محطات البث',
    tab_fav: 'المفضلة',
    tab_rel: 'ديني',
    tab_ar: 'عربي',
    tab_eg: 'مصر',
    tab_sdr: 'أجهزة الاستقبال SDR',
    featured_title: 'الأشهر عالميًا وعربيًا',
    home_grid_title: 'إذاعات بلدك',
    search_fm_ph: 'ابحث بالاسم أو الدولة أو اللغة أو الفئة…',
    fm_search_aria:'البحث عن محطات الراديو',
    fm_search_input_aria:'ابحث باسم المحطة أو الدولة أو اللغة أو الفئة',
    search_country_aria:'ابحث عن دولة',
    select_country_aria:'اختر الدولة',
    search_language_aria:'ابحث عن لغة',
    select_language_aria:'اختر اللغة',
    search_category_aria:'ابحث عن فئة',
    select_category_aria:'اختر الفئة',
    filter_country:'الدولة',
    filter_language:'اللغة',
    filter_category:'الفئة',
    filter_rx_type:'نوع الاستقبال',
    filter_rx_type_aria:'اختر نوع الاستقبال',
    all_types:'الكل',
    kiwi_type:'KiwiSDR',
    websdr_type:'WebSDR',
    owrx_type:'OpenWebRX',
    fm_search_note:'البحث الفوري داخل الكتالوج المحمّل؛ «بحث مباشر» يجلب نتائج أحدث من المصدر.',
    search_country_ph:'ابحث عن دولة…',
    search_language_ph:'ابحث عن لغة…',
    search_tag_ph:'ابحث عن فئة…',
    all_countries: 'كل الدول',
    all_languages: 'كل اللغات',
    all_tags: 'كل الفئات',
    live_search: 'بحث مباشر',
    clear_filters: 'مسح الفلاتر',
    install_aria: 'ثبّت التطبيق على جهازك',
    install_done: 'تم تثبيت التطبيق',
    install_ios_hint: 'على الآيفون: زر المشاركة ⬆️ ثم «إضافة إلى الشاشة الرئيسية» لتثبيت التطبيق',
    hero_play: 'شغّل آخر محطة',
    hero_play_aria: 'تشغيل آخر محطة استمعت إليها',
    alive_only: 'روابط محتملة للتشغيل',
    saver_aria: 'وضع توفير البيانات — بث بجودة أخف',
    saver_on: 'توفير البيانات شغال — البث بأقل جودة',
    saver_off: 'توفير البيانات متوقف',
    title_playing: '{n} ▶ | راديو أطلس',
    quick_bar_aria: 'الأشهر — تشغيل سريع من أي صفحة',
    fm_hint: 'الإذاعات الرسمية لكل دولة في الأول، وباقي إذاعاتها بعدها. اختار دولة أو ابحث في الكتالوج الكامل.',
    chip_all: 'الكل',
    chip_fav: 'المفضلة',
    chip_arabic: 'عربي',
    chip_news: 'أخبار',
    chip_quran: 'قرآن',
    chip_sports: 'رياضة',
    chip_music: 'موسيقى',
    searching_live: 'جاري البحث المباشر من المصدر…',
    live_failed: 'البحث المباشر فشل — استخدم الفلترة المحلية الفورية.',
    more_btn: 'عرض المزيد — باقي {n} محطة',
    listen: 'استمع',
    tab_map: 'الخريطة',
    trending_title: 'الأكثر سماعاً',
    resume: 'آخر محطة — دوس تشغيل للاستكمال',
    visitors: 'إجمالي الزيارات',
    you_from: 'أنت تزور من',
    stream_ok: 'استجاب للبث في فحص التحديث الأخير',
    stream_dead: 'لم يستجب في فحص التحديث الأخير — ممكن يشتغل من متصفحك',
    chip_alive: 'الرابط استجاب',
    chip_dead: 'فشل فحص الرابط',
    stream_maybe: 'سيرفرنا مأقدرنش يوصله (بلوك جغرافي أو قيود شبكة) — لكن ممكن يشتغل عندك عادي، جرّبها',
    chip_maybe: 'جرّبها',
    toast_tap_play:'اضغط تشغيل من مشغل الصوت لبدء البث.',
    open_official_site:'الموقع الرسمي ↗',
    fav_on: 'أضفتها للمفضلة',
    fav_off: 'شيلتها من المفضلة',
    share_aria: 'مشاركة رابط المحطة',
    random_aria: 'تشغيل محطة عشوائية من نتائج البحث الحالية',
    theme_aria: 'الوضع الداكن/الفاتح',
    fav_aria: 'أضف/أزل من المفضلة',
    doc_title: 'راديو مباشر FM | إذاعات مصر والعالم - راديو أطلس',
    random_station: 'محطة عشوائية',
    report_aria: 'بلّغ عن محطة مش شغالة',
    history_title: 'سجل الاستماع',
    history_aria: 'تشغيل من سجل الاستماع',
    palette_aria: 'بحث سريع (Ctrl+K)',
    sources: 'المصادر:',
    offline_footer: 'تُحدَّث الإذاعات يوميًا وبيانات SDR كل ٦ ساعات.',
    toast_broken: 'المحطة دي مش شغالة — جرّب محطة تانية.',
    stations: '{n} محطة',
    no_match_fm: 'مفيش محطات مطابقة — جرّب تخفف الفلاتر أو تغيّر البحث.',
    no_data: 'مفيش بيانات متاحة دلوقتي — جرّب تاني بعد شوية.',
    random_none: 'مفيش محطات متاحة للتشغيل العشوائي.',
    catalog_loading: 'جارٍ تحميل المحطات…',
    module_load_failed: 'تعذّر تحميل المشغّل — تحقّق من الاتصال وحاول تاني.'
  },
  en: {
    group_official: 'Official stations',
    group_other: 'More stations',
    home_country_aria: 'Choose your country',
    countries_title: 'Stations by country',
    countries_all: 'All countries ({n})',
    countries_less: 'Arab countries only',
    country_back: 'All countries',
    full_loading: 'Preparing the full catalog for search…',
    listen_try: 'Try here',
    chip_audio: 'audio signature observed',
    chip_external: 'opens on its site',
    station_filters: 'Station filters',
    locale: 'en-US',
    dateLocale: 'en',
    dir: 'ltr',
    app_title: 'Radio Atlas',
    dial_aria: 'Country dial: move to choose a country', dial_official: '{n} official', dial_play: 'Play {name}', more_aria: 'Station options', close: 'Close',
    tagline: 'Turn the dial to any country, or listen to the air itself on real receivers.',
    stat_total: 'Receivers',
    stat_online: 'Online now',
    stat_listeners: 'Current listeners',
    stat_updated: 'Updated',
    tab_fm: 'Broadcast stations',
    tab_fav: 'Favorites',
    tab_rel: 'Religious',
    tab_ar: 'Arabic',
    tab_eg: 'Egypt',
    tab_sdr: 'SDR Receivers',
    featured_title: 'Most popular worldwide & Arabic',
    home_grid_title: 'Stations in your country',
    search_fm_ph: 'Search by station, country, language, or category…',
    fm_search_aria:'Search radio stations',
    fm_search_input_aria:'Search by station, country, language, or category',
    search_country_aria:'Search countries',
    select_country_aria:'Select a country',
    search_language_aria:'Search languages',
    select_language_aria:'Select a language',
    search_category_aria:'Search categories',
    select_category_aria:'Select a category',
    filter_rx_type_aria:'Select receiver type',
    filter_country:'Country',
    filter_language:'Language',
    filter_category:'Category',
    filter_rx_type:'Receiver type',
    all_types:'All',
    kiwi_type:'KiwiSDR',
    websdr_type:'WebSDR',
    owrx_type:'OpenWebRX',
    fm_search_note:'Instant search uses the loaded catalog; Live Search fetches fresher results from the source.',
    search_country_ph:'Search countries…',
    search_language_ph:'Search languages…',
    search_tag_ph:'Search categories…',
    all_countries: 'All countries',
    all_languages: 'All languages',
    all_tags: 'All genres',
    live_search: 'Live search',
    clear_filters: 'Clear filters',
    install_aria: 'Install the app on your device',
    install_done: 'App installed',
    install_ios_hint: 'On iPhone: tap Share ⬆️ then "Add to Home Screen" to install the app',
    hero_play: 'Play last station',
    hero_play_aria: 'Play the last station you listened to',
    alive_only: 'Likely reachable links',
    saver_aria: 'Data saver mode — lighter stream quality',
    saver_on: 'Data saver on — streaming at the lowest quality',
    saver_off: 'Data saver off',
    title_playing: '{n} ▶ | Radio Atlas',
    quick_bar_aria: 'Most famous — quick play from any tab',
    fm_hint: 'Each country lists its official stations first, then the rest. Pick a country or search the full catalog.',
    chip_all: 'All',
    chip_fav: 'Favorites',
    chip_arabic: 'Arabic',
    chip_news: 'News',
    chip_quran: 'Quran',
    chip_sports: 'Sports',
    chip_music: 'Music',
    searching_live: 'Live search in progress…',
    live_failed: 'Live search failed — use the instant local filtering.',
    more_btn: 'Show more — {n} stations left',
    listen: 'Listen',
    tab_map: 'Map',
    trending_title: 'Trending now',
    resume: 'Last station — press play to resume',
    visitors: 'Total page views',
    you_from: 'You are visiting from',
    stream_ok: 'Responded in the latest refresh probe',
    stream_dead: 'Did not respond in the latest refresh probe — may still play in your browser',
    chip_alive: 'link responded',
    chip_dead: 'link check failed',
    stream_maybe: 'Our probe could not reach it (geo or network block) — it may still play fine for you, give it a try',
    chip_maybe: 'Try it',
    toast_tap_play:'Press Play in the audio controls to start the stream.',
    open_official_site:'Official website ↗',
    fav_on: 'Added to favorites',
    fav_off: 'Removed from favorites',
    share_aria: 'Share station link',
    random_aria: 'Play a random station from the current results',
    theme_aria: 'Toggle dark/light theme',
    fav_aria: 'Add/remove station from favorites',
    doc_title: 'Radio Atlas | Live radio, Egypt stations & SDR',
    random_station: 'Random station',
    report_aria: 'Report a broken station',
    history_title: 'Recently played',
    history_aria: 'Play from history',
    palette_aria: 'Quick search (Ctrl+K)',
    sources: 'Sources:',
    offline_footer: 'Stations refresh daily; SDR data refreshes every 6 hours.',
    toast_broken: 'This station is not working — try another station.',
    stations: '{n} stations',
    no_match_fm: 'No matching stations — try lighter filters or a different search.',
    no_data: 'No data available right now — please try again later.',
    random_none: 'No stations available to play randomly.',
    catalog_loading: 'Loading stations…',
    module_load_failed: 'Could not load the player — check your connection and try again.'
  }
};

/* ================= lazy modules (P1-2: app.js split into ES modules) ================= */

var RA_MODULES = {};
var RA_MODULE_PROMISES = {};
function loadModule(name) {
  if (RA_MODULES[name]) return Promise.resolve(RA_MODULES[name]);
  if (!RA_MODULE_PROMISES[name]) {
    RA_MODULE_PROMISES[name] = import('./modules/' + name + '.mjs').then(function (m) {
      if (!RA_MODULES[name]) m.boot();
      return RA_MODULES[name];
    });
    RA_MODULE_PROMISES[name].catch(function () { RA_MODULE_PROMISES[name] = null; });
  }
  return RA_MODULE_PROMISES[name];
}
function setModuleLoading(on) {
  state.moduleLoading = !!on;
  var b = document.body;
  if (b && b.classList) b.classList.toggle('module-loading', !!on);
}
function moduleLoadFailed() { setModuleLoading(false); toast(t('module_load_failed')); }
function preloadPlayer() {
  function warm() {
    loadModule('player').then(function (m) {
      var last = null;
      try { last = JSON.parse(localStorage.getItem('ra-last') || 'null'); } catch (e) {}
      if (last && last.url && isHlsUrl(last.url)) m.loadHlsLib(function () {});
    }).catch(function () {});
  }
  if (window.requestIdleCallback) window.requestIdleCallback(warm);
  else setTimeout(warm, 1500);
}
function raMergeStr(pack) {
  for (var lang in pack) {
    var src = pack[lang];
    var dst = STR[lang] || (STR[lang] = {});
    for (var key in src) dst[key] = src[key];
  }
}
function raModuleCall(name, fn, a, b) {
  var m = RA_MODULES[name];
  if (m && typeof m[fn] === 'function') return m[fn](a, b);
}

/* Thin stubs preserve caller APIs for the lazy modules. */
function play(url, name) { state.playbackRequestedInSession = true; setModuleLoading(true); loadModule('player').then(function (m) { setModuleLoading(false); m.play(url, name); }).catch(moduleLoadFailed); }
function setMedia(name) { loadModule('player').then(function (m) { m.setMedia(name); }); }
function loadHlsLib(cb) { loadModule('player').then(function (m) { m.loadHlsLib(cb); }); }
function attachHls(url, generation, station) {
  var m = RA_MODULES.player;
  return m ? m.attachHls(url, generation, station) : false;
}
function closeAlarmModal() { raModuleCall('player', 'closeAlarmModal'); }
function openSDR(url, name, type) { setModuleLoading(true); loadModule('sdr').then(function (m) { setModuleLoading(false); m.openSDR(url, name, type); }).catch(moduleLoadFailed); }
function closeSDR() { raModuleCall('sdr', 'closeSDR'); }
function openKiwiAudio(url, name) { setModuleLoading(true); loadModule('sdr').then(function (m) { setModuleLoading(false); m.openKiwiAudio(url, name); }).catch(moduleLoadFailed); }
function closeKiwiAudio() { raModuleCall('sdr', 'closeKiwiAudio'); }
function renderSDR() { raModuleCall('sdr', 'renderSDR'); }
function renderWspr() { raModuleCall('sdr', 'renderWspr'); }
function renderWebSdrs() { raModuleCall('sdr', 'renderWebSdrs'); }
function renderSatnogs() { raModuleCall('sdr', 'renderSatnogs'); }
function renderSpace() { raModuleCall('sdr', 'renderSpace'); }
function renderEibi() { raModuleCall('sdr', 'renderEibi'); }
function renderSdrEasy() { raModuleCall('sdr-easy', 'renderEasy'); }
function buildBandFilter() { raModuleCall('sdr', 'buildBandFilter'); }
function renderMap() { raModuleCall('map', 'renderMap'); }
function renderFav() { raModuleCall('regions', 'renderFav'); }
function renderEG() { raModuleCall('regions', 'renderEG'); }
function renderAR() { raModuleCall('regions', 'renderAR'); }
function renderRel() { raModuleCall('regions', 'renderRel'); }
function shareStation(url, name) { loadModule('tools').then(function (m) { m.shareStation(url, name); }); }
function reportStation(url, name) { loadModule('tools').then(function (m) { m.reportStation(url, name); }); }
function playRandomStation() { loadModule('tools').then(function (m) { m.playRandomStation(); }); }
function handleShareHash() { loadModule('tools').then(function (m) { m.handleShareHash(); }); }
function paletteOpen() { if (!isLightMode()) ensureFullCatalog(); loadModule('tools').then(function (m) { m.paletteOpen(); }); }
function paletteClose() { raModuleCall('tools', 'paletteClose'); }


var state = {
  lang: 'ar',
  theme: 'dark',
  favs: {},
  receivers: [],
  updated: null,
  geo: null,
  webLimits: { websdr: 150, owrx: 150, satnogs: 150 },
  filters: { q: '', band: 'all', sort: 'snr', onlineOnly: true, freeOnly: false, minSnr: 0, httpsOnly: false, rxType: 'all' },
  fm: [],
  fmFull: false,
  fmFullLoading: false,
  countries: [],
  homeCountry: 'EG',
  fmFilters: { q: '', country: '', language: '', tag: '', chip: '' },
  fmLimit: FM_PAGE,
  fmLive: false,
  fmLiveRows: [],
  eibi: [],
  eibiQ: '',
  eibiBand: 'all',
  streamChecks: {},
  sessionPlaybackProof: Object.create(null),
  space: null,
  wspr: null,
  webSdrs: null,
  satnogs: null,
  landMap: null,
  mapLayers: { kiwi: true, websdr: true, owrx: true, satnogs: true, aircraft: true, visitors: true },
  grayline: true,
  currentName: '',
  activeTab: 'fm',
  mobileExplore:false,
  isAudioPlaying:false,
  aircraft: [],
  playbackStation: null,
  playbackSources: [],
  playbackIndex: 0,
  playbackGeneration: 0,
  playbackAttemptFailed: false,
  playerQueue: [],
  playerVolume: 100,
  playerMuted: false,
  dataSaver: false,
  history: [],
  palette: { results: [] }
};

function $(id) { return document.getElementById(id); }

function t(key) {
  var d = STR[state.lang] || STR.ar;
  if (d[key] != null) return d[key];
  if (STR.ar[key] != null) return STR.ar[key];
  return key;
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function fetchJSON(url, cache) {
  return fetch(url, { cache: cache || 'no-cache' }).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  });
}

function safeHttpUrl(value) {
  try {
    var u = new URL(String(value || '').trim());
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) return '';
    return u.toString();
  } catch (e) { return ''; }
}

function safeHttpsUrl(value) {
  var url = safeHttpUrl(value);
  return url && /^https:/i.test(url) ? url : '';
}

/* Twin of clean_stream_url() in scripts/catalog_shape.py: the permanent Zeno
   and RadioJar address redirects to a fresh session token on every request. */
function cleanStreamUrl(value) {
  var u;
  try { u = new URL(String(value || '')); } catch (e) { return String(value || ''); }
  if (u.port || !/^https?:$/.test(u.protocol) || !/^\/[A-Za-z0-9_.-]+$/.test(u.pathname)) return String(value);
  var host = u.hostname.toLowerCase();
  if (/^stream(-\d+)?\.zeno\.fm$/.test(host) || (/^stream-\d+\.surfernetwork\.com$/.test(host) && u.searchParams.has('zt'))) {
    return 'https://stream.zeno.fm' + u.pathname;
  }
  if (host === 'stream.radiojar.com' || /^n[0-9a-f]{2}[a-z]?\.radiojar\.com$/.test(host)) return 'https://stream.radiojar.com' + u.pathname;
  return String(value);
}
/* A secure page cannot play plain HTTP. Servers on the default port often
   answer on HTTPS too, so offer one in-app attempt beside the external link. */
function httpsTwin(value) {
  try {
    var u = new URL(String(value || ''));
    if (u.protocol !== 'http:' || u.port || u.username || u.password || /^[\d.]+$/.test(u.hostname)) return '';
    u.protocol = 'https:';
    return safeHttpsUrl(u.toString());
  } catch (e) { return ''; }
}

function buildPlaybackSourceList(p,f,o,r) {
  var s=[],a=[p].concat(Array.isArray(f)?f.slice(0,16):[],[o,r]);
  a.forEach(function(v,i){v=safeHttpsUrl(v);if(v&&s.length<(i===a.length-1?5:4)&&s.indexOf(v)<0)s.push(v);});
  return s;
}

/* Optional stream relay; see proxy/README.md. */
var STREAM_PROXY = '';

function proxyStreamUrl(url) {
  if (!STREAM_PROXY || !url) return '';
  return STREAM_PROXY.replace(/\/+$/, '') + '/stream?url=' + encodeURIComponent(url);
}

function fmtNum(n) {
  try { return Number(n).toLocaleString(STR[state.lang].locale); } catch (e) { return String(n); }
}

function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(STR[state.lang].dateLocale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  } catch (e) { return String(iso); }
}

/* ================= i18n / theme ================= */

function applyI18n() {
  var els = document.querySelectorAll('[data-i18n]');
  for (var i = 0; i < els.length; i++) els[i].textContent = t(els[i].getAttribute('data-i18n'));
  var phs = document.querySelectorAll('[data-i18n-ph]');
  for (var j = 0; j < phs.length; j++) phs[j].placeholder = t(phs[j].getAttribute('data-i18n-ph'));
  var ariaEls = document.querySelectorAll('[data-i18n-aria]');
  for (var k = 0; k < ariaEls.length; k++) ariaEls[k].setAttribute('aria-label', t(ariaEls[k].getAttribute('data-i18n-aria')));
  $('lang-btn').textContent = state.lang === 'ar' ? 'EN' : 'ع';
  document.documentElement.lang = state.lang;
  document.documentElement.dir = STR[state.lang] ? STR[state.lang].dir : 'rtl';
  document.title = t('doc_title');
}

function rebuildDynamic() {
  renderHomeCountrySelect();
  renderCatalogState();
  buildBandFilter();
  renderSDR();
  renderSdrEasy();
  buildFMFacets();
  renderChips();
  renderFM();
  renderFav();
  renderEG();
  renderAR();
  renderRel();
  renderSpace();
  renderWspr();
  renderWebSdrs();
  renderSatnogs();
  renderHistory();
  renderMap();
  if (state.currentName && !$('player').hidden) {
    $('player-name').textContent = state.currentName;
  }
  updateDocTitle();
}

function setLang(l) {
  state.lang = l;
  try { localStorage.setItem('ra-lang', l); } catch (e) {}
  document.documentElement.lang = l;
  document.documentElement.dir = STR[l] ? STR[l].dir : 'rtl';
  applyI18n();
  rebuildDynamic();
}

function setTheme(th) {
  state.theme = th;
  try { localStorage.setItem('ra-theme', th); } catch (e) {}
  document.documentElement.setAttribute('data-theme', th);
  $('theme-btn').innerHTML = ic(th === 'dark' ? 'sun' : 'moon');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', '#062e36');
}

/* ================= toast ================= */

var toastTimer = null;
function toast(msg) {
  var el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
}

/* ================= favorites ================= */

function loadFavs() {
  try { return JSON.parse(localStorage.getItem('ra-favs') || '{}') || {}; } catch (e) { return {}; }
}

function saveFavs() {
  try { localStorage.setItem('ra-favs', JSON.stringify(state.favs)); } catch (e) {}
}

function stationByUrl(url) {
  for (var i = 0; i < state.fm.length; i++) {
    if (state.fm[i].url === url) return state.fm[i];
  }
  return null;
}

function toggleFav(s) {
  if (state.favs[s.url]) {
    delete state.favs[s.url];
    toast(t('fav_off'));
  } else {
    state.favs[s.url] = { name: s.name, cc: s.cc, language: s.language, tags: s.tags, url: s.url };
    toast(t('fav_on'));
  }
  saveFavs();
  renderFM();
  if(RA_MODULES.player&&RA_MODULES.player.syncPlayerFavorite)RA_MODULES.player.syncPlayerFavorite();
  renderFav();
  renderEG();
  renderAR();
  renderRel();
}

/* ================= FM / Broadcast ================= */


function regionName(cc, fallback) {
  if (!cc) return fallback;
  try {
    var dn = new Intl.DisplayNames([state.lang], { type: 'region' });
    var n = dn.of(cc.toUpperCase());
    return n && n !== cc.toUpperCase() ? n : fallback;
  } catch (e) { return fallback; }
}

function fillSelect(sel, placeholder, items) {
  sel.innerHTML = '<option value="">' + esc(placeholder) + '</option>' + items.map(function (it) {
    return '<option value="' + esc(it.value) + '">' + esc(it.label) + '</option>';
  }).join('');
}

function splitList(v) {
  return String(v || '').split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
}

function buildFMFacets() {
  var countries={},langs={},categories={};
  var languageKeys=Object.create(null), tagKeys=Object.create(null);
  state.fm.forEach(function(s){
    if(s.cc)countries[s.cc]=(countries[s.cc]||0)+1;
    splitList(s.language).forEach(function(lang){
      if (!(lang in languageKeys)) languageKeys[lang]=canonicalLanguage(lang);
      var key=languageKeys[lang];
      if (key) langs[key]=(langs[key]||0)+1;
    });
    var tags=s.tags||'';
    if (!(tags in tagKeys)) tagKeys[tags]=splitList(normalizeCategories(tags));
    tagKeys[tags].forEach(function(tag){categories[tag]=(categories[tag]||0)+1;});
  });
  if(!state.fmFull)state.countries.forEach(function(row){countries[row.cc]=row.n;});
  var countryItems=Object.keys(countries).map(function(k){
    var name=regionName(k,k);return {value:k,name:name,label:flagOf(k)+' '+name+' ('+countries[k]+')'};
  }).sort(function(a,b){return a.name.localeCompare(b.name,state.lang);});
  /* Free-text upstream values ("Pop music", "123", links) are not languages. */
  var langItems=Object.keys(langs).filter(function(k){return !!LANGUAGE_ALIASES[k];}).map(function(k){
    return {value:k,count:langs[k],label:languageLabel(k)+' ('+langs[k]+')'};
  }).sort(function(a,b){ return b.count-a.count || a.value.localeCompare(b.value); });
  var labels=CATEGORY_LABELS[state.lang]||CATEGORY_LABELS.en;
  var tagItems=CORE_CATEGORIES.filter(function(entry){return categories[entry[0]]>0;})
    .map(function(entry){return {value:entry[0],label:labels[entry[0]]+' ('+categories[entry[0]]+')'};});
  FACET_OPTIONS={country:countryItems,language:langItems,tag:tagItems};
  fillSelect($('fm-country'),t('all_countries'),countryItems);
  fillSelect($('fm-language'),t('all_languages'),langItems);
  fillSelect($('fm-tag'),t('all_tags'),tagItems);
  filterFacetOptions('country');filterFacetOptions('language');filterFacetOptions('tag');
}
function filterFacetOptions(kind) {
  var search=$('fm-'+kind+'-search'),select=$('fm-'+kind);
  if(!search||!select)return;
  var q=normalizeSearchText(search.value),selected=state.fmFilters[kind]||'';
  var options=FACET_OPTIONS[kind].filter(function(item){
    return item.value===selected||!q||normalizeSearchText(item.label+' '+item.value).indexOf(q)!==-1;
  });
  var placeholder=kind==='country'?t('all_countries'):(kind==='language'?t('all_languages'):t('all_tags'));
  fillSelect(select,placeholder,options);select.value=selected;
}
function facetLiveApply(kind) {
  var search = $('fm-' + kind + '-search');
  if (!search) return;
  var q = normalizeSearchText(search.value);
  if (!q) {
    if (fmFacetAuto[kind]) { fmFacetAuto[kind] = false; state.fmFilters[kind] = ''; scheduleFMClientRender(); }
    return;
  }
  var opts = FACET_OPTIONS[kind] || [];
  var match = null;
  for (var i = 0; i < opts.length; i++) {
    var hay = opts[i].label + ' ' + opts[i].value + ' ' + (LANGUAGE_ALIASES[opts[i].value] || []).join(' ');
    if (normalizeSearchText(hay).indexOf(q) !== -1) { match = opts[i]; break; }
  }
  if (!match) {
    if (fmFacetAuto[kind]) { fmFacetAuto[kind] = false; state.fmFilters[kind] = ''; scheduleFMClientRender(); }
    return;
  }
  if (state.fmFilters[kind] !== match.value) {
    state.fmFilters[kind] = match.value;
    fmFacetAuto[kind] = true;
    var sel = $('fm-' + kind);
    if (sel) sel.value = match.value;
    scheduleFMClientRender();
  }
}

function catalogStations(rows) {
  var languages = new Map(), tags = new Map();
  return rows.map(function (s) {
    var l = s.language, t = s.tags;
    if (!languages.has(l)) languages.set(l, normalizeLanguages(l));
    if (!tags.has(t)) tags.set(t, normalizeCategories(t));
    return normalizeFm(s, languages.get(l), tags.get(t));
  }).filter(function (s) { return s.cc !== 'IL'; });
}

function normalizeFm(s, language, tags) {
  return {
    name:s.name||'—',url:safeHttpUrl(cleanStreamUrl(s.url_resolved||s.url||'')),cc:String(s.countrycode||s.cc||'').toUpperCase(),
    language:language,tags:tags,official:isOfficialStation(s),
    codec:s.codec||'',bitrate:s.bitrate||0,
    fallbacks:Array.isArray(s.fallbacks)?s.fallbacks.map(safeHttpsUrl).filter(Boolean):[],
    website:safeHttpUrl(s.website||s.officialUrl||''),
    favicon:safeHttpsUrl(s.favicon||s.logo||''),
    broadcaster:s.broadcaster||'',st:s.st||'',st_at:s.st_at||'',st_audio_at:s.st_audio_at||'',
    tokenEndpoint:safeHttpsUrl(s.tokenEndpoint||''),
    tokenType:s.tokenType||''
  };
}

/* Stations without a logo show their first letter, skipping "radio" and "the". */
function stationInitial(s){
  var words=String(s&&s.name||'').replace(/^(?:\s*(?:إذاعة|اذاعة|راديو|radio|the)\s+)+/i,'').replace(/^ال(?=\S{2})/,'');
  var hit=words.match(/[A-Za-z0-9\u0621-\u064A]/);
  return hit?hit[0].toUpperCase():'R';
}
function stationArtwork(s,kind){
  var src=safeHttpsUrl(s&&s.favicon);
  return '<span class="station-art station-art-'+(kind==='player'?'player':'card')+'" aria-hidden="true"><span class="station-art-fallback">'+esc(stationInitial(s))+'</span>'+(src?'<img class="station-art-image" src="'+esc(src)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">':'')+'</span>';
}
function healthCall(name) {
  var m=RA_MODULES.health;return m&&m[name].apply(null,Array.prototype.slice.call(arguments,1));
}
function rememberStatuses(rows){return healthCall('rememberStatuses',rows);}
function rememberHealth(url,check){return healthCall('rememberHealth',url,check);}
function probeHealth(row,at){return healthCall('probeHealth',row,at);}
function stationProofKey(s){return healthCall('stationProofKey',s)||'';}
function stationHealthPresentation(c,n){return healthCall('stationHealthPresentation',c,n)||{key:'chip_maybe',css:'maybe',at:''};}
function playbackProgressProof(p,s){return healthCall('playbackProgressProof',p,s);}
function markStationPlaybackProof(u,a,g,i){return healthCall('markStationPlaybackProof',u,a,g,i);}
function clearStationPlaybackProof(u){return healthCall('clearStationPlaybackProof',u);}
function refreshStationProofCards(){return healthCall('refreshStationProofCards');}
/* Line icons, so the interface looks the same on every phone. */
var ICONS = {
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  moon:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  saver:'<path d="M5 8h11a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2ZM21 11v2M7 11v2"/>',
  heart:'<path d="M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20Z"/>',
  share:'<path d="M12 15V4M8 8l4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  report:'<path d="M6 21V4h11l-2 4 2 4H6"/>',
  more:'<path d="M12 5.5v.01M12 12v.01M12 18.5v.01" stroke-width="3"/>',
  timer:'<circle cx="12" cy="13" r="7"/><path d="M12 9.5V13M10 3h4"/>',
  play:'<path d="M7 5v14l12-7Z"/>', pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  sound:'<path d="M4 10v4h4l5 4V6L8 10ZM17 9a4 4 0 0 1 0 6"/>', mute:'<path d="M4 10v4h4l5 4V6L8 10ZM17 10l4 4M21 10l-4 4"/>'
};
function ic(name) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>'; }
function cardFm(s){
  var url=esc(s.url),name=esc(s.name),fav=!!state.favs[s.url],lang=state.lang==='ar';
  var playing=state.isAudioPlaying&&state.playbackStation&&state.playbackStation.url===s.url;
  var details=[];
  if(s.cc)details.push(flagOf(s.cc)+' '+esc(regionName(s.cc,s.cc)));
  if(s.language)details.push(esc(s.language.split(', ').slice(0,2).map(languageLabel).join('، ')));
  if(s.tags)details.push(esc(String(s.tags).split(',')[0]));
  var check=state.streamChecks&&state.streamChecks[s.url],chips='';
  var proofKey=stationProofKey(s);
  if(proofKey)chips+='<span class="chip ok session-proof">'+esc(t(proofKey))+'</span>';
  if(isOfficialStation(s))chips+='<span class="chip official">'+(lang?'رسمي':'Official')+'</span>';
  var health=stationHealthPresentation(check);
  var observed=health.at?String(health.at).slice(0,10):'';
  chips+='<span class="chip '+health.css+'">'+esc(t(health.key))+(observed?' · '+esc(observed):'')+'</span>';
  var stream=safeHttpUrl(s.url),twin=stream&&!/^https:/i.test(stream)&&httpsTwin(stream),outside='';
  var listen=function(u,key){return '<button class="open play station-play" type="button" data-url="'+esc(u)+'" data-name="'+name+'">'+esc(t(key))+'</button>';};
  var httpLink=stream?'<a class="open http-warning" href="'+esc(stream)+'" target="_blank" rel="noopener noreferrer">HTTP — '+(lang?'فتح خارجي فقط':'open externally only')+'</a>':'';
  var action=!stream?'<span class="meta">'+(lang?'رابط البث غير صالح':'Invalid stream URL')+'</span>'
    :/^https:/i.test(stream)?listen(stream,'listen'):twin?listen(twin,'listen_try'):httpLink;
  if(twin)outside=httpLink;
  var button=function(cls,label,attr,icon){return '<button class="'+cls+'" type="button" aria-label="'+esc(t(label))+'" '+attr+'="'+url+'" data-name="'+name+'">'+ic(icon)+'</button>';};
  var heart='<button class="fav'+(fav?' active':'')+'" type="button" aria-pressed="'+fav+'" aria-label="'+esc(t('fav_aria'))+'" data-fav-url="'+url+'" data-name="'+name+'">'+ic('heart')+'</button>';
  var website=safeHttpUrl(s.website),link=website?'<a class="station-website official-link" href="'+esc(website)+'" target="_blank" rel="noopener noreferrer">'+esc(t('open_official_site'))+'</a>':'';
  return '<article class="card station-card'+(playing?' is-playing':'')+'" data-station-url="'+url+'"'+(s.broadcaster?' title="'+esc(s.broadcaster)+'"':'')+'><div class="station-card-title">'
    +stationArtwork(s,'card')+'<h3>'+name+'</h3><div class="station-card-details">'+details.join(' · ')+'</div>'
    +(chips?'<div class="station-card-status">'+chips+'</div>':'')+'</div><div class="station-card-actions">'+heart+action
    +'<button class="more-btn" type="button" aria-expanded="false" aria-label="'+esc(t('more_aria'))+'">'+ic('more')+'</button></div>'
    +'<div class="station-tools">'+button('share','share_aria','data-share-url','share')+button('report','report_aria','data-report-url','report')+outside+link+'</div></article>';
}

function filterFM() {
  var f = state.fmFilters;
  var q = normalizeSearchText(f.q);
  return state.fm.filter(function (s) {
    if (f.country && s.cc !== f.country) return false;
    if (f.language && splitList(s.language).indexOf(f.language) === -1) return false;
    if (f.tag && splitList(s.tags).indexOf(f.tag) === -1) return false;
    if (f.chip === 'fav' && !state.favs[s.url]) return false;
    if (f.chip === 'arabic') {
      var langA = (s.language || '').toLowerCase();
      var tagsA = splitList(s.tags);
      if (langA.indexOf('arabic') === -1 && tagsA.indexOf('عربي') === -1 && tagsA.indexOf('arabic') === -1) return false;
    }
    if (f.chip && CHIP_TAGS[f.chip]) {
      var tags = splitList(s.tags);
      var hit = false;
      var wanted = CHIP_TAGS[f.chip];
      for (var i = 0; i < wanted.length; i++) {
        if (tags.indexOf(wanted[i]) !== -1) { hit = true; break; }
      }
      if (!hit) return false;
    }
    if (q) {
      var country=regionName(s.cc,s.cc);
      var haystack=normalizeSearchText([s.name,s.language,s.tags,s.cc,country].join(' '));
      if (haystack.indexOf(q) === -1) return false;
    }
    return true;
  });
}

function currentFMList() {
  var list = state.fmLive ? filterFM().concat(state.fmLiveRows) : filterFM();
  var seen = Object.create(null);
  list = list.filter(function (station) {
    var url = safeHttpUrl(station.url);
    if (!url) return false;
    var key = url.replace(/#.*$/, '').toLowerCase();
    if (seen[key]) return false;
    seen[key] = true;
    /* One card per official station: its other mounts are its fallbacks. */
    if (isOfficialStation(station) && station.fallbacks && station.fallbacks.length && safeHttpsUrl(station.url)) {
      var group = station.cc + '|' + homeNameKey(station);
      if (seen[group]) return false;
      seen[group] = true;
    }
    return true;
  });
  return fmAliveSort(list);
}

function isHomeMode() {
  var f = state.fmFilters;
  return !state.mobileExplore && !f.q && !f.country && !f.language && !f.tag && !f.chip && !state.fmLive;
}

/* ===== الصفحة الرئيسية: شبكة «الرسمية · مصر» — إذاعات مصر فقط ===== */
/* Egypt home cards: playable first; reject junk and duplicate station names. */
function isHomeJunkName(name) {
  var n = normalizeSearchText(name);
  if (!n) return true;
  if (n.replace(/[^\u0600-\u06FFa-z0-9]/g, '').length < 3) return true;
  if (n.indexOf('_') !== -1 && n.indexOf(' ') === -1) return true;
  return false;
}
function homeNameKey(s) {
  /* مفتاح مقارنة الأسماء: تطبيع كامل + توحيد ة→ه ئ→ي ؤ→و + شيل رقم/تردد جانبي */
  var n = normalizeSearchText(s.name)
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0626/g, '\u064A')
    .replace(/\u0624/g, '\u0648');
  return n.replace(/[\s.-]*\d+(?:\.\d+)?$/, '').trim();
}
function homeList() {
  var seen = {};
  var out = [];
  var st = state.fm || [];
  for (var j = 0; j < st.length; j++) {
    var s = st[j];
    if (seen[s.url] || s.cc !== state.homeCountry || isHomeJunkName(s.name)) continue;
    seen[s.url] = 1; out.push(s);
  }
  /* دليل التشغيل أولًا؛ الرسمية والتوافق داخل نفس الدرجة. */
  out.sort(function (a, b) {
    var ra=egAliveRank(a)-egAliveRank(b); if(ra)return ra;
    var oa = isOfficialStation(a) ? 0 : 1, ob = isOfficialStation(b) ? 0 : 1;
    if (oa !== ob) return oa - ob;
    var da = isDmEmbed(a.url) ? 1 : 0, db = isDmEmbed(b.url) ? 1 : 0;
    if (da !== db) return da - db;
    var ha = /^https:/i.test(a.url) ? 0 : 1, hb = /^https:/i.test(b.url) ? 0 : 1;
    if (ha !== hb) return ha - hb;
    return (b.bitrate || 0) - (a.bitrate || 0);
  });
  /* دمج المكررات: نفس الاسم بعد التطبيع، أو اسم محتوى داخل اسم مُقبل بالفعل */
  var keys = [];
  var byKey = {};
  var deduped = [];
  for (var k = 0; k < out.length; k++) {
    var it = out[k];
    var key = homeNameKey(it);
    if (!key) { deduped.push(it); continue; }
    var twin = byKey[key] ? key : '';
    for (var m = 0; !twin && m < keys.length; m++) {
      if (keys[m].length >= 8 && (keys[m].indexOf(key) !== -1 || key.indexOf(keys[m]) !== -1)) twin = keys[m];
    }
    if (twin) {
      /* Same station: the in-app stream takes the official video page's place. */
      var at = deduped.indexOf(byKey[twin]);
      if (at !== -1 && isDmEmbed(byKey[twin].url) && !isDmEmbed(it.url) && safeHttpsUrl(it.url)) {
        it.official = true;
        deduped[at] = byKey[twin] = it;
      }
      continue;
    }
    byKey[key] = it; keys.push(key); deduped.push(it);
  }
  return deduped;
}


function groupedCards(shown,all,grouped){return healthCall('groupedCards',shown,all,grouped)||shown.map(cardFm).join('');}

function renderFM() {
  renderFeatured();
  renderQuickBar();
  var grid = $('grid-fm');
  grid.setAttribute('aria-busy', 'false');
  var home = isHomeMode();
  var featured = $('featured-wrap'), trending = $('trending-wrap');
  if (!home) { if (featured) featured.hidden = true; if (trending) trending.hidden = true; }
  renderHomeFavorites(home);
  var list = fmAliveSort(fmAliveFiltered(home ? homeList() : currentFMList()));
  state.playerQueue = list.filter(function (s) { return !!safeHttpsUrl(s.url); });
  var homeTitle = $('home-grid-title');
  if (homeTitle) { homeTitle.hidden = !home; if (home) renderDial(); }
  renderCountryBrowser(home);
  var back = $('country-head');
  if (back) {
    back.hidden = !state.fmFilters.country;
    if (!back.hidden) $('country-head-name').textContent = countryLabel(state.fmFilters.country);
  }
  $('count-fm').textContent = t('stations').replace('{n}', fmtNum(list.length));
  if (!state.fm.length && !state.catalogFailed) {
    // Nothing has arrived yet: "no matching stations" would be untrue here.
    $('count-fm').textContent = '';
    renderSkeleton();
    return;
  }
  if (!list.length) {
    grid.innerHTML = '<div class="empty">' + esc(t('no_match_fm')) + '</div>';
    return;
  }
  var limit = home && state.fmLimit === FM_PAGE ? HOME_PAGE : state.fmLimit;
  var html = groupedCards(list.slice(0, limit), list, home || !!state.fmFilters.country);
  if (list.length > limit) {
    html += '<div class="more-wrap"><button id="fm-more" class="btn ghost" type="button">' + esc(t('more_btn').replace('{n}', fmtNum(list.length - limit))) + '</button></div>';
  }
  grid.innerHTML = html;
}

function renderHomeFavorites(home){raModuleCall('mobile','renderHomeFavorites',home);}
/* ===== P1-1: differential catalog via IndexedDB ===== */
/* Missing deltas fall back to the full snapshot without advancing IndexedDB. */
var CATALOG_DB_NAME = 'radio-atlas-catalog';
var CATALOG_DB_STORE = 'catalog';
var CATALOG_DELTA_FALLBACK_KEEP = 3;

function stationKey(value) {
  /* توأم دالة الـ crawler station_url_key: توحيد شكل الرابط ليطابق
     المفتاح نفسه على الطرفين (سجل اختبار: tests/search.test.cjs). */
  var raw = String(value || '').trim();
  var u;
  try { u = new URL(raw); } catch (e) { return ''; }
  var scheme = u.protocol.replace(':', '').toLowerCase();
  if (scheme !== 'http' && scheme !== 'https') return '';
  if (!u.hostname || u.username || u.password) return '';
  var host = u.hostname.toLowerCase();
  if (u.port && !(scheme === 'http' && u.port === '80') && !(scheme === 'https' && u.port === '443')) {
    host += ':' + u.port;
  }
  return scheme + '://' + host + (u.pathname || '/') + (u.search || '');
}

function applyCatalogDelta(rows, delta) {
  /* Apply the catalog delta without changing existing station order. */
  var source = Array.isArray(rows) ? rows : [];
  var d = delta || {};
  var added = Array.isArray(d.added) ? d.added : [];
  var updated = Array.isArray(d.updated) ? d.updated : [];
  var removed = Array.isArray(d.removed) ? d.removed : [];
  var removedSet = {};
  var i;
  for (i = 0; i < removed.length; i++) removedSet[stationKey(removed[i])] = true;
  var byKey = {};
  for (i = 0; i < source.length; i++) byKey[stationKey(source[i].url)] = source[i];
  for (i = 0; i < updated.length; i++) {
    var upd = updated[i];
    var key = stationKey(upd && upd.url);
    if (!key || !upd) continue;
    if (byKey[key]) byKey[key] = upd;
    else source.push(upd);
  }
  var out = [];
  for (i = 0; i < source.length; i++) {
    var k = stationKey(source[i].url);
    if (removedSet[k]) continue;
    out.push(byKey[k] || source[i]);
  }
  for (i = 0; i < added.length; i++) {
    if (added[i]) out.push(added[i]);
  }
  return out;
}

function catalogDbOpen() {
  return new Promise(function (resolve, reject) {
    var request = window.indexedDB.open(CATALOG_DB_NAME, 1);
    request.onupgradeneeded = function () {
      request.result.createObjectStore(CATALOG_DB_STORE);
    };
    request.onsuccess = function () { resolve(request.result); };
    request.onerror = function () { reject(request.error || new Error('idb open failed')); };
  });
}

function catalogDbGet(store, key) {
  return new Promise(function (resolve, reject) {
    var request = store.get(key);
    request.onsuccess = function () { resolve(request.result); };
    request.onerror = function () { reject(request.error || new Error('idb get failed')); };
  });
}

function catalogIdbWrite(rows, version) {
  return catalogDbOpen().then(function (db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(CATALOG_DB_STORE, 'readwrite'), store = tx.objectStore(CATALOG_DB_STORE);
      store.put(rows, 'rows');
      store.put(version, 'version');
      tx.oncomplete = resolve;
      tx.onabort = function () { reject(tx.error); };
    }).finally(function () { db.close(); });
  });
}

function catalogIdbRows() {
  if (!window.indexedDB) return Promise.resolve(null);
  return catalogDbOpen().then(function (db) {
    var store = db.transaction(CATALOG_DB_STORE, 'readonly').objectStore(CATALOG_DB_STORE);
    return Promise.all([catalogDbGet(store, 'rows'), catalogDbGet(store, 'version')]).then(function (saved) {
      var rows = saved[0], from = Number(saved[1]) || 0;
      if (!rows || !rows.length) return null;
      return fetchJSON('data/stations.manifest.json').then(function (manifest) {
        if (!manifest || !manifest.version) return rows;
        var current = Number(manifest.version) || 0;
        if (!current || current <= from) return rows;
        if (!from) return null;
        var keep = Number(manifest.keep) || CATALOG_DELTA_FALLBACK_KEEP;
        if (current - from > keep) return null;
        var chain = Promise.resolve(rows);
        for (var v = from + 1; v <= current; v++) {
          (function (version) {
            chain = chain.then(function (acc) {
              return fetchJSON('data/stations_delta/' + version + '.json').then(function (delta) {
                if (!delta || delta.version !== version) throw new Error('Catalog delta version mismatch');
                return applyCatalogDelta(acc, delta);
              });
            });
          })(v);
        }
        return chain.then(function (finalRows) {
          catalogIdbWrite(finalRows, current).catch(function () {});
          return finalRows;
        });
      }, function () { return rows; });
    }).finally(function () { db.close(); });
  }).catch(function () { return null; });
}

function renderSkeleton() {
  var grid = $('grid-fm');
  if (!grid || state.fm.length) return;
  var html = '<div class="catalog-loading">' + esc(t('catalog_loading')) + '</div>';
  for (var i = 0; i < 6; i++) html += '<article class="station-card skeleton-card"><div class="skeleton-line"></div><div class="skeleton-line short"></div></article>';
  grid.innerHTML = html;
  grid.setAttribute('aria-busy', 'true');
}

function catalogArrived() {
  var b = document.body;
  if (b && b.classList) b.classList.remove('catalog-wait');
}
function renderCatalog(rows) {
  state.fm = rows;
  catalogArrived();
  state.featuredCache = null;
  buildFMFacets();
  renderFM();
  renderFav();
  renderEG();
  renderAR();
  renderRel();
  if (!state.playerPreloaded) { state.playerPreloaded = true; preloadPlayer(); }
}

async function finishStations(rows) {
  var stations = [];
  for (var i = 0; i < rows.length; i += 768) {
    if (i) await new Promise(function (resume) { setTimeout(resume, 0); });
    stations.push(...catalogStations(rows.slice(i, i + 768)));
  }
  // Rows already on screen carry official marks, status and backup mounts.
  var known = Object.create(null);
  state.fm.forEach(function (s) { known[s.url] = s; });
  if (state.fm.length) {
    stations = stations.map(function (s) { var kept = known[s.url]; if (kept) delete known[s.url]; return kept || s; });
    for (var url in known) stations.unshift(known[url]);
  }
  state.fmFull = true;
  renderCatalog(stations);
  initTrending();
  initResume();
  loadStreamChecks();
  handleShareHash();
}

function loadStations() {
  return catalogIdbRows().then(function (hit) {
    if (hit) return finishStations(hit);
    return legacyLoadStations();
  });
}

/* ===== Listener-first boot: small files first, the full catalog on demand ===== */
var catalogShards = Object.create(null);
var fullCatalogPromise = null;

function mergeStations(rows) {
  var known = Object.create(null);
  state.fm.forEach(function (s) { known[s.url] = s; });
  var added = rows.filter(function (s) {
    var old = known[s.url];
    if (!old) { known[s.url] = s; return true; }
    old.official = old.official || s.official;
    ['st', 'broadcaster', 'website', 'favicon'].forEach(function (key) { if (!old[key]) old[key] = s[key]; });
    if (!old.fallbacks.length) old.fallbacks = s.fallbacks;
    return false;
  });
  rememberStatuses(rows);
  if (added.length) state.fm = state.fm.concat(added);
  return added.length;
}
function refreshLists() { buildFMFacets(); renderFM(); renderFav(); renderEG(); renderAR(); renderRel(); }

/* One country (or 'religion') is a few kilobytes; each file loads once. */
function loadShard(name) {
  name = String(name || '').toLowerCase();
  if (!/^([a-z]{2}|religion)$/.test(name) || state.fmFull) return Promise.resolve(0);
  if (!catalogShards[name]) {
    catalogShards[name] = fetchJSON('data/by_country/' + name + '.json').then(function (data) {
      return mergeStations(catalogStations(data.stations));
    }).catch(function (error) { delete catalogShards[name]; throw error; });
  }
  return catalogShards[name];
}
function loadShards(names) {
  return Promise.all(names.map(function (name) { return loadShard(name).catch(function () { return 0; }); }))
    .then(function (counts) { if (counts.some(Boolean)) refreshLists(); });
}
function loadCountry(cc) {
  return loadShard(cc).then(function (added) { if (added) refreshLists(); }, function () { return ensureFullCatalog(); });
}
function isLightMode() {
  var c = navigator.connection;
  return isDataSaver() || !!(c && c.saveData);
}
function ensureFullCatalog() {
  if (state.fmFull) return Promise.resolve();
  if (!fullCatalogPromise) {
    state.fmFullLoading = true;
    renderCatalogState();
    fullCatalogPromise = loadStations().catch(function () {}).then(function () {
      state.fmFullLoading = false;
      if (!state.fmFull) fullCatalogPromise = null;
      renderCatalogState();
    });
  }
  return fullCatalogPromise;
}
function renderCatalogState() {
  var el = $('catalog-state');
  if (el) { el.hidden = !state.fmFullLoading; el.textContent = t('full_loading'); }
}
var ARAB_CC = ['EG','SA','MA','DZ','TN','AE','LB','SY','IQ','JO','QA','YE','KW','BH','OM','PS','LY','SD','SO','MR','KM','DJ'];
/* Fetch only what the current filters need. */
function loadForFilters() {
  var f = state.fmFilters;
  if (f.country) loadCountry(f.country);
  if (f.chip === 'arabic') loadShards(ARAB_CC);
  if (f.chip === 'quran') loadShards(['religion']);
  var typed = normalizeSearchText(f.q).length >= 2;
  if (typed && !state.fmFull) quickLiveSearch(f.q);
  var wide = typed || f.language || f.tag || (f.chip && ['arabic', 'quran', 'fav'].indexOf(f.chip) === -1);
  if (wide && !f.country && !(typed && isLightMode())) ensureFullCatalog();
}
/* Answer a search from the source directly while the catalog is loading. */
function quickLiveSearch(q) {
  var requestId = fmSearchSequence;
  fetchRB(['limit=60', 'hidebroken=true', 'order=clickcount', 'reverse=true', 'name=' + encodeURIComponent(q)]).then(function (rows) {
    if (requestId !== fmSearchSequence || state.fmFull) return;
    state.fmLive = true;
    state.fmLiveRows = catalogStations(rows);
    renderFM();
  }).catch(function () {});
}

var ZONE_COUNTRY = {
  'Africa/Cairo':'EG','Asia/Riyadh':'SA','Asia/Dubai':'AE','Asia/Kuwait':'KW','Asia/Qatar':'QA','Asia/Bahrain':'BH','Asia/Muscat':'OM',
  'Asia/Aden':'YE','Asia/Baghdad':'IQ','Asia/Amman':'JO','Asia/Beirut':'LB','Asia/Damascus':'SY','Asia/Gaza':'PS','Asia/Hebron':'PS',
  'Africa/Tripoli':'LY','Africa/Khartoum':'SD','Africa/Tunis':'TN','Africa/Algiers':'DZ','Africa/Casablanca':'MA','Africa/Nouakchott':'MR',
  'Africa/Mogadishu':'SO','Africa/Djibouti':'DJ','Indian/Comoro':'KM','Europe/Istanbul':'TR','Asia/Tehran':'IR','Europe/London':'GB',
  'Europe/Paris':'FR','Europe/Berlin':'DE','Europe/Rome':'IT','Europe/Madrid':'ES','Europe/Amsterdam':'NL','Europe/Brussels':'BE',
  'Europe/Vienna':'AT','Europe/Zurich':'CH','Europe/Stockholm':'SE','Europe/Oslo':'NO','Europe/Copenhagen':'DK','Europe/Helsinki':'FI',
  'Europe/Athens':'GR','Europe/Warsaw':'PL','Europe/Prague':'CZ','Europe/Bucharest':'RO','Europe/Moscow':'RU','Europe/Kyiv':'UA',
  'Europe/Lisbon':'PT','Europe/Dublin':'IE','America/New_York':'US','America/Chicago':'US','America/Denver':'US','America/Los_Angeles':'US',
  'America/Toronto':'CA','America/Vancouver':'CA','America/Sao_Paulo':'BR','America/Mexico_City':'MX','America/Argentina/Buenos_Aires':'AR',
  'Asia/Karachi':'PK','Asia/Kolkata':'IN','Asia/Dhaka':'BD','Asia/Jakarta':'ID','Asia/Kuala_Lumpur':'MY','Asia/Singapore':'SG',
  'Asia/Manila':'PH','Asia/Tokyo':'JP','Asia/Seoul':'KR','Asia/Shanghai':'CN','Australia/Sydney':'AU','Australia/Melbourne':'AU',
  'Pacific/Auckland':'NZ','Africa/Lagos':'NG','Africa/Nairobi':'KE','Africa/Johannesburg':'ZA','Africa/Addis_Ababa':'ET'
};
function initialCountry() {
  try { var saved = localStorage.getItem('ra-country'); if (/^[A-Z]{2}$/.test(saved || '')) return saved; } catch (e) {}
  try { return ZONE_COUNTRY[Intl.DateTimeFormat().resolvedOptions().timeZone] || 'EG'; } catch (e) { return 'EG'; }
}
function setHomeCountry(cc) {
  if (!/^[A-Z]{2}$/.test(cc)) return;
  state.homeCountry = cc;
  state.fmLimit = FM_PAGE;
  try { localStorage.setItem('ra-country', cc); } catch (e) {}
  renderFM();
  loadCountry(cc);
}
function countryLabel(cc) { return flagOf(cc) + ' ' + regionName(cc, cc); }
function sortedCountries() {
  return state.countries.map(function (row) { return { cc: row.cc, n: row.n, o: row.o, name: regionName(row.cc, row.cc) }; })
    .sort(function (a, b) { return a.name.localeCompare(b.name, state.lang); });
}
function renderHomeCountrySelect() {
  var sel = $('home-country');
  if (!sel || !state.countries.length) return;
  sel.innerHTML = sortedCountries().map(function (row) {
    return '<option value="' + row.cc + '">' + esc(flagOf(row.cc) + ' ' + row.name) + '</option>';
  }).join('');
  sel.value = state.homeCountry;
}
/* The dial: Arab countries in map order (east on the right), then the world by
   number of stations. Stopping the needle on a country tunes to it. */
var DIAL_CC = ['OM','AE','QA','BH','KW','SA','YE','IQ','SY','JO','LB','PS','EG','SD','DJ','SO','KM','LY','TN','DZ','MA','MR'];
var DIAL_SHORT = { ar: { AE: 'الإمارات', SA: 'السعودية', PS: 'فلسطين', US: 'أمريكا', GB: 'بريطانيا', CF: 'أفريقيا الوسطى' }, en: { AE: 'UAE', SA: 'Saudi Arabia', PS: 'Palestine', US: 'USA', GB: 'UK' } };
var dialQuietUntil = 0, dialTimer = null;
function dialName(cc) { return (DIAL_SHORT[state.lang] || {})[cc] || regionName(cc, cc); }
function dialStations() { return fmAliveSort(homeList().filter(function (s) { return !!safeHttpsUrl(s.url) && !isDmEmbed(s.url); })); }
function renderDial() {
  var scale = $('dial-scale');
  if (!scale || !scale.setAttribute) return;
  var key = state.lang + state.countries.length;
  if (scale.getAttribute('data-key') !== key) {
    scale.setAttribute('data-key', key);
    var known = {};
    state.countries.forEach(function (r) { known[r.cc] = r; });
    var arab = DIAL_CC.filter(function (cc) { return known[cc]; });
    if (state.lang === 'en') arab.reverse();
    var world = state.countries.filter(function (r) { return DIAL_CC.indexOf(r.cc) === -1; }).sort(function (a, b) { return b.n - a.n; }).map(function (r) { return r.cc; });
    scale.innerHTML = arab.concat(world).map(function (cc) {
      return '<button class="dial-stop" type="button" tabindex="-1" data-dial="' + cc + '"><span>' + esc(dialName(cc)) + '</span></button>';
    }).join('');
  }
  var row = state.countries.filter(function (r) { return r.cc === state.homeCountry; })[0];
  $('dial-name').textContent = dialName(state.homeCountry);
  $('dial-count').textContent = row ? (row.o ? t('dial_official').replace('{n}', fmtNum(row.o)) + (state.lang === 'ar' ? '، ' : ', ') : '') + t('stations').replace('{n}', fmtNum(row.n)) : '';
  var first = dialStations()[0], play = $('dial-play');
  play.hidden = !first;
  if (first) {
    play.innerHTML = '<span>' + esc(t('dial_play').replace('{name}', first.name.split(' — ')[0])) + '</span>';
    play.setAttribute('data-url', first.url);
    play.setAttribute('data-name', first.name);
  }
  if ($('home-country').value !== state.homeCountry) $('home-country').value = state.homeCountry;
  centerDial(false);
}
function centerDial(smooth) {
  var scale = $('dial-scale'), stop = scale.querySelector('[data-dial="' + state.homeCountry + '"]');
  var old = scale.querySelector('[aria-current]');
  if (old && old !== stop) old.removeAttribute('aria-current');
  if (!stop) return;
  stop.setAttribute('aria-current', 'true');
  var a = stop.getBoundingClientRect(), b = scale.getBoundingClientRect(), off = a.left + a.width / 2 - b.left - b.width / 2;
  if (!b.width || Math.abs(off) < 1) return;
  dialQuietUntil = Date.now() + (smooth ? 900 : 250);
  scale.scrollBy({ left: off, behavior: smooth && !window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'auto' });
}
function tuneDial(cc) {
  if (!cc || cc === state.homeCountry) { centerDial(true); return; }
  setHomeCountry(cc);
}
function initDial() {
  var scale = $('dial-scale'), drag = null, moved = false;
  if (!scale || !scale.addEventListener) return;
  scale.addEventListener('scroll', function () {
    clearTimeout(dialTimer);
    dialTimer = setTimeout(function () {
      if (drag || Date.now() < dialQuietUntil || !scale.offsetWidth) return;
      var box = scale.getBoundingClientRect(), mid = box.left + box.width / 2, best = null, gap = Infinity;
      scale.querySelectorAll('[data-dial]').forEach(function (el) {
        var r = el.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid);
        if (d < gap) { gap = d; best = el; }
      });
      if (best) tuneDial(best.getAttribute('data-dial'));
    }, 180);
  }, { passive: true });
  scale.addEventListener('click', function (e) {
    var stop = e.target.closest && e.target.closest('[data-dial]');
    if (stop && !moved) { state.homeCountry === stop.getAttribute('data-dial') ? centerDial(true) : tuneDial(stop.getAttribute('data-dial')); }
  });
  scale.addEventListener('keydown', function (e) {
    var step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    if (document.documentElement.dir === 'rtl') step = -step;
    var now = scale.querySelector('[aria-current]'), next = now && (step > 0 ? now.nextElementSibling : now.previousElementSibling);
    if (next) tuneDial(next.getAttribute('data-dial'));
  });
  // A mouse has no swipe, so it can hold the scale and pull it.
  scale.addEventListener('pointerdown', function (e) { moved = false; if (e.pointerType === 'mouse' && e.button === 0) drag = { x: e.clientX }; });
  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) > 3) { moved = true; scale.classList.add('dragging'); }
    if (!moved) return;
    scale.scrollLeft -= e.clientX - drag.x;
    drag.x = e.clientX;
  });
  window.addEventListener('pointerup', function () {
    if (!drag) return;
    drag = null;
    scale.classList.remove('dragging');
    if (moved) { dialQuietUntil = 0; scale.dispatchEvent(new Event('scroll')); }
  });
  window.addEventListener('resize', function () { if (!$('home-grid-title').hidden) centerDial(false); });
}
/* Country tiles: Arab countries first, the rest behind one button. */
function renderCountryBrowser(home) {
  var box = $('country-browser'), f = state.fmFilters;
  if (!box) return;
  var idle = !f.q && !f.country && !f.language && !f.tag && !f.chip && !state.fmLive;
  box.hidden = !state.countries.length || !idle || (home && window.matchMedia && window.matchMedia('(max-width:720px)').matches);
  if (box.hidden) return;
  var key = state.lang + state.countriesOpen + state.countries.length;
  if (box.getAttribute('data-key') === key) return;
  box.setAttribute('data-key', key);
  var rows = sortedCountries();
  var arab = ARAB_CC.map(function (cc) { return rows.filter(function (r) { return r.cc === cc; })[0]; }).filter(Boolean);
  var tiles = (state.countriesOpen ? arab.concat(rows.filter(function (r) { return ARAB_CC.indexOf(r.cc) === -1; })) : arab.slice(0, 12)).map(function (r) {
    return '<button class="country-tile" type="button" data-country="' + r.cc + '"><span class="country-flag" aria-hidden="true">' + flagOf(r.cc) + '</span><strong>' + esc(r.name) + '</strong><small>'
      + (r.o ? esc(t('dial_official').replace('{n}', fmtNum(r.o))) + (state.lang === 'ar' ? '، ' : ', ') : '') + esc(t('stations').replace('{n}', fmtNum(r.n))) + '</small></button>';
  }).join('');
  $('country-tiles').innerHTML = tiles;
  $('country-more').textContent = state.countriesOpen ? t('countries_less') : t('countries_all').replace('{n}', fmtNum(rows.length));
}

function bootCatalog() {
  return Promise.all([fetchJSON('data/stations_start.json', 'default'), fetchJSON('data/countries_index.json', 'default')]).then(function (data) {
    state.countries = data[1].countries.filter(function (row) { return row.cc !== 'IL'; });
    var rows = catalogStations(data[0].stations);
    rememberStatuses(rows);
    renderHomeCountrySelect();
    renderCatalog(rows);
    initTrending();
    initResume();
    handleShareHash();
    return loadCountry(state.homeCountry);
  }, function (error) {
    // A source checkout without the derived files still works.
    console.warn('listener catalog:', error);
    return ensureFullCatalog();
  });
}

function legacyLoadStations() {
  return (state.fm.length ? Promise.resolve(null) : fetchJSON('data/stations_head.json')).then(function (data) {
    if (data && Array.isArray(data.stations)) {
      renderCatalog(catalogStations(data.stations));
    }
  }).catch(function (e) {
    console.warn('stations head:', e);
  }).then(function () {
    return Promise.all([fetchJSON('data/stations.json'), fetchJSON('data/stations.manifest.json').catch(function () {})]);
  }).catch(function (e) { console.warn('stations snapshot:', e); }).then(function (pair) {
    var data = pair && pair[0], manifest = pair && pair[1];
    if (data && Array.isArray(data.stations)) {
      if (manifest && data.updated && data.updated === manifest.updated && data.count === manifest.count) {
        catalogIdbWrite(data.stations, manifest.version).catch(function () {});
      }
      return finishStations(data.stations);
    }
    state.catalogFailed = !state.fm.length;
    catalogArrived();
    renderFM();
    initTrending();
    initResume();
    loadStreamChecks();
    handleShareHash();
  });
}

var pendingHealthReport = null;
function applyRawHealthReport(d) {
  if(!RA_MODULES.health){pendingHealthReport=d;return;}
  if(d&&d.results){
    for(var url in d.results)rememberHealth(url,isDmEmbed(url)?{external:true}:probeHealth(d.results[url],d.updated));
  }
}
function loadStreamChecks() {
  fetchJSON('data/stream_checks.json').then(function(d){
    applyRawHealthReport(d);renderFM();renderEG();renderAR();renderRel();
  }).catch(function(){});
}

/* ================= alive stream filters (shared by FM and the regions module) ================= */


function fmAliveFiltered(list) {
  if (!state.fmFilters || !state.fmFilters.aliveOnly || !state.streamChecks) return list;
  return list.filter(function (s) {
    var c = state.streamChecks[s.url];
    return !!(c && (c.alive || c.maybe_alive));
  });
}

function egAliveRank(s){return healthCall('egAliveRank',s)??4;}
function fmAliveSort(list){return healthCall('fmAliveSort',list)||list.slice().sort(function(a,b){return +isOfficialStation(b)-+isOfficialStation(a);});}



function flagOf(cc) {
  try {
    return String.fromCodePoint(0x1F1E6 + cc.charCodeAt(0) - 65, 0x1F1E6 + cc.charCodeAt(1) - 65);
  } catch (e) { return ''; }
}


function fmClientRender() {
  fmSearchSequence += 1;
  state.fmLive = false;
  state.fmLiveRows = [];
  state.fmLimit = FM_PAGE;
  renderChips();
  renderFM();
  loadForFilters();
}

function fetchRB(params) {
  var i = 0;
  function attempt() {
    return fetch(RB_APIS[i] + '/stations/search?' + params.join('&')).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(function (err) {
      i += 1;
      if (i >= RB_APIS.length) throw err;
      return attempt();
    });
  }
  return attempt();
}

function searchFM() {
  cancelFMClientRender();
  var requestId = ++fmSearchSequence;
  var f = state.fmFilters;
  if (!(f.q || f.country || f.language || f.tag || f.chip === 'arabic' || (f.chip && CHIP_TAGS[f.chip]))) { fmClientRender(); return; }
  $('grid-fm').innerHTML = '<div class="empty">' + esc(t('searching_live')) + '</div>';
  var params = ['limit=200', 'hidebroken=true', 'order=clickcount', 'reverse=true'];
  if (f.q) params.push('name=' + encodeURIComponent(f.q));
  if (f.country) params.push('countrycode=' + encodeURIComponent(f.country));
  if (f.language) params.push('language=' + encodeURIComponent(f.language));
  if (f.tag) params.push('tagList=' + encodeURIComponent(f.tag));
  if (f.chip === 'arabic') params.push('language=arabic');
  if (f.chip && CHIP_TAGS[f.chip]) params.push('tagList=' + encodeURIComponent(CHIP_TAGS[f.chip][0]));
  fetchRB(params)
    .then(function (rows) {
      if (requestId !== fmSearchSequence) return;
      state.fmLive = true;
      state.fmLiveRows = catalogStations(rows.filter(function (s) { return s.url_resolved || s.url; }));
      if (f.chip === 'fav') {
        state.fmLiveRows = state.fmLiveRows.filter(function (s) { return !!state.favs[s.url]; });
      }
      state.fmLimit = FM_PAGE;
      renderChips();
      renderFM();
    })
    .catch(function () {
      if (requestId !== fmSearchSequence) return;
      $('grid-fm').innerHTML = '<div class="empty">' + esc(t('live_failed')) + '</div>';
    });
}

function clearFMFilters() {
  state.fmFilters = { q: '', country: '', language: '', tag: '', chip: '' };
  $('qfm').value = '';
  fmFacetAuto = {};
  ['country','language','tag'].forEach(function(kind){$('fm-'+kind+'-search').value='';filterFacetOptions(kind);});
  $('fm-country').value = '';
  $('fm-language').value = '';
  $('fm-tag').value = '';
  var aliveBox = $('alive-only');
  if (aliveBox) aliveBox.checked = false;
  fmClientRender();
}

/* ================= quick chips ================= */

function renderChips() {
  var chips = document.querySelectorAll('.qchip');
  for (var i = 0; i < chips.length; i++) {
    var c = chips[i];
    var k = c.getAttribute('data-chip');
    var active = (k === 'all') ? state.fmFilters.chip === '' : state.fmFilters.chip === k;
    c.classList.toggle('active', active);
  }
}

/* ================= EasyBroadcast tokens + stream URL resolution (core; unit-tested) ================= */


var easyBroadcastTokenCache = {};
function isHlsUrl(u) {
  return /\.m3u8(?:\?|$)/i.test(u || '');
}
function appendEasyBroadcastToken(url, tokenText) {
  var values = new URLSearchParams(String(tokenText || '').trim().replace(/^\?/, ''));
  if (!values.get('token')) throw new Error('EasyBroadcast token response did not include a token');
  var signed = new URL(url);
  ['token', 'expires', 'token_path'].forEach(function (key) {
    if (values.get(key)) signed.searchParams.set(key, values.get(key));
  });
  return signed.toString();
}
function resolvePlaybackUrl(url, station) {
  if (!station || !station.tokenEndpoint || station.tokenType !== 'easy_b') return Promise.resolve(url);
  var cleanUrl = new URL(url);
  ['token', 'expires', 'token_path'].forEach(function (key) { cleanUrl.searchParams.delete(key); });
  var unsignedUrl = cleanUrl.toString();
  var cacheKey = station.tokenEndpoint + '|' + station.url;
  var cached = easyBroadcastTokenCache[cacheKey];
  if (cached && cached.tokenText && cached.expires * 1000 > Date.now() + 30000) {
    return Promise.resolve(appendEasyBroadcastToken(unsignedUrl, cached.tokenText));
  }
  if (cached && cached.promise) {
    return cached.promise.then(function (tokenText) { return appendEasyBroadcastToken(unsignedUrl, tokenText); });
  }
  var endpoint = station.tokenEndpoint + '?url=' + encodeURIComponent(station.url || unsignedUrl);
  var entry = { tokenText: '', expires: 0, promise: null };
  entry.promise = fetch(endpoint, { cache: 'no-store' }).then(function (response) {
    if (!response.ok) throw new Error('Token endpoint HTTP ' + response.status);
    return response.text();
  }).then(function (tokenText) {
    var values = new URLSearchParams(String(tokenText || '').trim().replace(/^\?/, ''));
    entry.tokenText = tokenText;
    entry.expires = Number(values.get('expires')) || 0;
    entry.promise = null;
    return tokenText;
  }).catch(function (error) {
    delete easyBroadcastTokenCache[cacheKey];
    throw error;
  });
  easyBroadcastTokenCache[cacheKey] = entry;
  return entry.promise.then(function (tokenText) { return appendEasyBroadcastToken(unsignedUrl, tokenText); });
}
function isDmEmbed(url) {
  return /dailymotion\.com\/(?:embed\/video\/|video\/|player(?:\/[a-z0-9]+)?\.html)/.test(String(url || ''));
}

/* ================= listen history ================= */

function loadHistory() {
  try { return JSON.parse(localStorage.getItem('ra-history') || '[]') || []; } catch (e) { return []; }
}

function pushHistory(url, name) {
  if (!url) return;
  state.history = state.history.filter(function (h) { return h.url !== url; });
  state.history.unshift({ url: url, name: name || '' });
  if (state.history.length > 10) state.history.length = 10;
  try { localStorage.setItem('ra-history', JSON.stringify(state.history)); } catch (e) {}
  renderHistory();
}

function renderHistory() {
  var row = $('history-row');
  if (!row) return;
  if (!state.history.length) { row.hidden = true; row.innerHTML = ''; return; }
  var chips = '';
  state.history.slice(0, 10).forEach(function (h) {
    chips += '<button class="chip history-chip" type="button" data-history-url="' + esc(h.url) + '" data-history-name="' + esc(h.name) + '" aria-label="' + esc(t('history_aria')) + '">' + esc(h.name || h.url) + '</button>';
  });
  row.innerHTML = '<span class="history-label">' + esc(t('history_title')) + '</span>' + chips;
  row.hidden = false;
}

/* ================= featured home row (most famous stations) ================= */

var FEATURED = [
  { m: ['قرآن الكريم'] },
  { m: ['محمد السادس'] },
  { m: ['مونت كارلو', 'monte carlo'] },
  { m: ['الجزيرة الصوتية'] },
  { m: ['dw عربي', 'دويتشه'] },
  { m: ['bbc arabic', 'بي بي سي'] },
  { m: ['راديو سوا', 'radio sawa'] },
  { m: ['شام'] },
  { m: ['alarabiya', 'العربية'] },
  { m: ['nile fm'] },
  { m: ['نوجوم', 'nogoum'] },
  { m: ['9090'] },
  { m: ['bbc world service'] },
  { m: ['france inter'] },
  { m: ['radio france internationale', 'rfi'] },
  { m: ['deutschlandfunk'] },
  { m: ['npo radio 1', 'npo 1'] },
  { m: ['fip'] },
  { m: ['europe 1'] },
  { m: ['radio swiss jazz'] },
  { m: ['radio paradise'] },
  { m: ['groove salad'] },
  { m: ['kbs world'] },
  { m: ['vatican', 'الفاتيكان'] }
];

function featuredList() {
  if (state.featuredCache) return state.featuredCache;
  var out = [];
  var seen = {};
  var st = state.fm || [];
  for (var i = 0; i < FEATURED.length; i++) {
    var pats = FEATURED[i].m;
    for (var j = 0; j < st.length; j++) {
      var s = st[j];
      if (seen[s.url]) continue;
      if (!safeHttpUrl(s.url) || !/^https:/i.test(s.url)) continue;
      var nm = String(s.name || '').toLowerCase();
      var hit = false;
      for (var k = 0; k < pats.length; k++) { if (nm.indexOf(pats[k].toLowerCase()) >= 0) { hit = true; break; } }
      if (!hit) continue;
      seen[s.url] = 1;
      out.push(s);
      break;
    }
  }
  state.featuredCache = out;
  return out;
}

function renderFeatured() {
  var wrap = $('featured-wrap');
  if (!wrap) return;
  var list = fmAliveSort(featuredList());
  if (!list.length) { wrap.hidden = true; return; }
  var html = '';
  for (var i = 0; i < list.length; i++) html += cardFm(list[i]);
  $('featured-row').innerHTML = html;
  wrap.hidden = false;
}


/* Shared modal focus. */

var previousSDRFocus = null;
function initResume() {
  // An in-flight catalog refresh must never reinitialize an active player.
  if (state.playbackStation) return;
  var last = null;
  try { last = JSON.parse(localStorage.getItem('ra-last') || 'null'); } catch (e) { last = null; }
  if (!last || !safeHttpsUrl(last.url)) return;
  if (isDmEmbed(last.url)) return;
  var station = stationByUrl(last.url);
  state.playbackStation = station || { name: last.name || '', url: last.url };
  var resumeRelay = (station && station.tokenEndpoint && station.tokenType === 'easy_b') ? '' : proxyStreamUrl(last.url);
  state.playbackSources = buildPlaybackSourceList(
    last.url, state.playbackStation.fallbacks, '', resumeRelay
  );
  state.playbackIndex = 0;
  state.playbackGeneration += 1;
  var generation = state.playbackGeneration;
  state.currentName = last.name || '';
  var a = $('audio');
  var ext = $('player-ext');
  if (ext) { ext.href = last.url; ext.hidden = false; }
  var official = $('player-official');
  if (official) {
    official.hidden = !(state.playbackStation && state.playbackStation.website);
    if (!official.hidden) official.href = state.playbackStation.website;
  }
  $('player').hidden = false;
  $('player-name').textContent = state.currentName + ' — ' + t('resume');
  if (isHlsUrl(last.url) && (state.playbackStation.tokenEndpoint || !a.canPlayType('application/vnd.apple.mpegurl'))) {
    loadHlsLib(function (loaded) {
      if (generation !== state.playbackGeneration || !loaded || !attachHls(last.url, generation, state.playbackStation)) return;
      a.preload = 'none';
    });
  } else {
    try { a.src = last.url; a.preload = 'none'; } catch (e) {}
  }
  setMedia(state.currentName);
}

function initPlayers() {
  document.addEventListener('click', function (e) {
    var more = e.target.closest && e.target.closest('.more-btn');
    if (more) {
      var open = more.closest('.station-card').classList.toggle('show-tools');
      more.setAttribute('aria-expanded', String(open));
      return;
    }
    var el = e.target;
    if (!el || !el.closest) return;
    var shBtn = el.closest('button.share');
    if (shBtn) {
      shareStation(shBtn.getAttribute('data-share-url'), shBtn.getAttribute('data-name'));
      return;
    }
    var repBtn = el.closest('button.report');
    if (repBtn) {
      reportStation(repBtn.getAttribute('data-report-url'), repBtn.getAttribute('data-name'));
      return;
    }
    var fav = el.closest('button.fav');
    if (fav) {
      var url = fav.getAttribute('data-fav-url');
      var s = stationByUrl(url);
      if (!s) s = { name: fav.getAttribute('data-name') || '', url: url, cc: '', language: '', tags: '' };
      toggleFav(s);
      return;
    }
    var p = el.closest('button.play');
    if (p) {
      play(p.getAttribute('data-url'), p.getAttribute('data-name'));
      return;
    }
    var sdr = el.closest('button.play-sdr');
    if (sdr) {
      openSDR(sdr.getAttribute('data-url'), sdr.getAttribute('data-name'), sdr.getAttribute('data-type'));
      return;
    }
    var kw = el.closest('button.kiwi-ws');
    if (kw) {
      openKiwiAudio(kw.getAttribute('data-url'), kw.getAttribute('data-name'));
    }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.keyCode === 75)) {
      e.preventDefault();
      if ($('palette-modal').hidden) paletteOpen(); else paletteClose();
    }
  });
}

/* ================= visitor box ================= */

var visitorJsonpSequence = 0;
var ABACUS_BASE = 'https://abacus.jasoncameron.dev';
var ABACUS_NAMESPACE = 'radio-atlas';
var ABACUS_KEY = 'views';

function visitorCounterRequest(action, params, key) {
  return new Promise(function (resolve, reject) {
    var callbackName = '__radioAtlasCounter' + (++visitorJsonpSequence);
    var script = document.createElement('script');
    var settled = false;
    var query = Object.assign({}, params || {});
    query.callback = callbackName;
    var queryString = Object.keys(query).map(function (name) {
      return encodeURIComponent(name) + '=' + encodeURIComponent(String(query[name]));
    }).join('&');
    function finish(error, data) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      script.onerror = null;
      if (script.parentNode) script.parentNode.removeChild(script);
      try { delete window[callbackName]; } catch (e) { window[callbackName] = undefined; }
      if (error) reject(error); else resolve(data);
    }
    window[callbackName] = function (data) { finish(null, data); };
    script.onerror = function () { finish(new Error('Abacus request failed')); };
    var timeout = setTimeout(function () {
      finish(new Error('Abacus request timed out'));
    }, 10000);
    script.src = ABACUS_BASE + '/' + action + '/' +
      encodeURIComponent(ABACUS_NAMESPACE) + '/' +
      encodeURIComponent(key || ABACUS_KEY) + (queryString ? '?' + queryString : '');
    script.async = true;
    document.head.appendChild(script);
  });
}

function renderVisitorValue(elementId, value) {
  var el = $(elementId);
  if (!el) return;
  var number = Number(value);
  el.textContent = Number.isFinite(number) && number >= 0 ? fmtNum(number) : '—';
}

var VISITOR_CACHE_KEY = 'ra-views';
var VISITOR_CACHE_TTL = 14 * 24 * 3600 * 1000;

function visitorCachedTotal() {
  try {
    var cached = JSON.parse(localStorage.getItem(VISITOR_CACHE_KEY) || 'null');
    if (cached && Number(cached.v) >= 0 && Date.now() - Number(cached.ts || 0) < VISITOR_CACHE_TTL) {
      return Number(cached.v);
    }
  } catch (e) {}
  return null;
}

function renderVisitorFallbackBadge() {
  // Abacus down and nothing cached: show a live Moe-Counter badge
  // instead of an unavailable label.
  var el = $('visitor-counter');
  if (!el || el.getAttribute('data-fallback-badge')) return;
  el.setAttribute('data-fallback-badge', '1');
  var img = document.createElement('img');
  img.src = 'https://count.getloli.com/get/@samotech-radio-atlas';
  img.alt = 'visitors';
  img.height = 28;
  img.style.verticalAlign = 'middle';
  el.textContent = '';
  el.appendChild(img);
}

function initVisitorBox() {
  // Show the last known total instantly, then count this visit via
  // Abacus (free counting API, jasoncameron.dev) using JSONP.
  var cachedTotal = visitorCachedTotal();
  if (cachedTotal != null) renderVisitorValue('visitor-counter', cachedTotal);
  visitorCounterRequest('hit', {})
    .then(function (data) {
      var value = Number(data && data.value);
      renderVisitorValue('visitor-counter', value);
      if (value >= 0) {
        try { localStorage.setItem(VISITOR_CACHE_KEY, JSON.stringify({ v: value, ts: Date.now() })); } catch (e) {}
      }
    })
    .catch(function (error) {
      console.warn('Radio Atlas total visitor counter:', error);
      if (visitorCachedTotal() == null) renderVisitorFallbackBadge();
    });
}

/* ---- visitor geography: country-level counts on the world map ---- */

var VISITOR_GEO_CACHE_KEY = 'ra-visitor-geo';
var VISITOR_GEO_TTL = 30 * 24 * 3600 * 1000;
function visitorHeatDot(count, maxCount) {
  // Gold dot radius for the visitors map layer (0 = do not draw).
  var n = Number(count) || 0;
  var m = Number(maxCount) || 0;
  if (n <= 0 || m <= 0) return 0;
  return (2 + 6 * Math.sqrt(n / m)).toFixed(2);
}

function visitorLeadRows(vheat, limit) {
  // Top countries by visit count for the map leaderboard (pure helper).
  var rows = [];
  var src = vheat || {};
  for (var cc in src) {
    var n = Number(src[cc]) || 0;
    if (n > 0) rows.push({ cc: cc, n: n });
  }
  rows.sort(function (a, b) { return b.n - a.n; });
  return rows.slice(0, limit || 10);
}

function renderVisitorYou(cc, name, flag) {
  var el = $('visitor-you');
  if (!el) return;
  el.textContent = '';
  el.appendChild(document.createTextNode(t('you_from') + ' '));
  var b = document.createElement('b');
  b.textContent = (flag ? flag + ' ' : '') + (name || String(cc || '').toUpperCase());
  el.appendChild(b);
  el.hidden = false;
}

function countVisitorCountry(cc) {
  if (!cc || !/^[A-Z]{2}$/.test(cc)) return;
  visitorCounterRequest('hit', {}, 'views-' + cc)
    .catch(function (error) { console.warn('Radio Atlas visitor country counter:', error); });
}

function initVisitorGeo() {
  // Detect the visitor country (ipwho.is, CORS-open) and count the visit
  // under a per-country Abacus key for the map visitors layer.
  var cached = null;
  try {
    cached = JSON.parse(localStorage.getItem(VISITOR_GEO_CACHE_KEY) || 'null');
  } catch (e) {}
  if (cached && cached.cc && Date.now() - Number(cached.ts || 0) < VISITOR_GEO_TTL) {
    renderVisitorYou(cached.cc, cached.name, cached.flag);
    countVisitorCountry(cached.cc);
    return;
  }
  fetchJSON('https://ipwho.is/')
    .then(function (j) {
      if (!j || !j.success || !j.country_code) throw new Error('geo lookup failed');
      var cc = String(j.country_code).toUpperCase().slice(0, 2);
      var name = String(j.country || cc);
      var flag = j.flag && j.flag.emoji ? String(j.flag.emoji) : flagOf(cc);
      try { localStorage.setItem(VISITOR_GEO_CACHE_KEY, JSON.stringify({ cc: cc, name: name, flag: flag, ts: Date.now() })); } catch (e) {}
      renderVisitorYou(cc, name, flag);
      countVisitorCountry(cc);
    })
    .catch(function (error) { console.warn('Radio Atlas visitor geo:', error); });
}

var PLAY_HEAT_CACHE_KEY = 'ra-play-heat';
var PLAY_HEAT_TTL = 24 * 3600 * 1000;
var playHeatBusy = false;
var playHeatLastTry = 0;

function playCountKey(url) {
  // Stable short key for per-station play counting (host + path, no query).
  try {
    var u = new URL(url);
    return 'play-' + u.hostname.replace(/^www\./, '') + u.pathname;
  } catch (e) { return ''; }
}

function trendingList(candidates, counts, limit) {
  // Candidate stations ranked by play count (pure helper; zeros masked).
  var out = [];
  var list = candidates || [];
  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    var k = playCountKey(s && s.url);
    var n = k ? Number(counts && counts[k]) || 0 : 0;
    if (n > 0) out.push({ station: s, n: n });
  }
  out.sort(function (a, b) { return b.n - a.n; });
  return out.slice(0, limit || 10);
}

/* ================= P1-4 playback error classification (core; unit-tested) ================= */

function coarsePlaybackError(reason) {
  /* P1-4 basic error monitoring: classify a playback failure into one
     coarse kind so the daily report stays a small fixed set of counters. */
  var text = String(reason || '').toLowerCase();
  if (text.indexOf('token') !== -1) return 'token';
  if (text.indexOf('hls') !== -1) return 'hls';
  if (text === 'html audio element error') {
    try {
      var mediaError = $('audio') && $('audio').error;
      var code = mediaError && mediaError.code;
      if (code === 1) return 'abort';
      if (code === 2) return 'network';
      if (code === 3) return 'decode';
      if (code === 4) return 'src';
    } catch (e) {}
  }
  return 'other';
}
function playHeatCached() {
  try {
    var cached = JSON.parse(localStorage.getItem(PLAY_HEAT_CACHE_KEY) || 'null');
    if (cached && cached.data && Date.now() - Number(cached.ts || 0) < PLAY_HEAT_TTL) return cached.data;
  } catch (e) {}
  return null;
}

function fetchPlayHeat() {
  // Play counts for the trending shelf candidates (the featured list).
  // One JSONP get every 400ms respects the free Abacus rate limit; cached 24h.
  var cached = playHeatCached();
  if (cached) { state.playHeat = cached; renderTrending(); return; }
  if (playHeatBusy || Date.now() - playHeatLastTry < 600000) return;
  var candidates = featuredList();
  if (!candidates.length) return;
  playHeatBusy = true;
  playHeatLastTry = Date.now();
  var merged = {};
  var chain = Promise.resolve();
  candidates.forEach(function (s, i) {
    var key = playCountKey(s.url);
    if (!key) return;
    chain = chain.then(function () {
      return visitorCounterRequest('get', {}, key)
        .then(function (data) {
          var v = Number(data && data.value);
          if (Number.isFinite(v) && v > 0) merged[key] = v;
        })
        .catch(function () {});
    });
    if (i < candidates.length - 1) {
      chain = chain.then(function () { return new Promise(function (r) { setTimeout(r, 400); }); });
    }
  });
  chain.then(function () {
    playHeatBusy = false;
    state.playHeat = merged;
    try { localStorage.setItem(PLAY_HEAT_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: merged })); } catch (e) {}
    renderTrending();
  });
}

function renderTrending() {
  var wrap = $('trending-wrap');
  if (!wrap) return;
  var counts = state.playHeat || playHeatCached() || {};
  var rows = trendingList(featuredList(), counts, 10).sort(function(a,b){return egAliveRank(a.station)-egAliveRank(b.station);});
  if (!rows.length) { wrap.hidden = true; return; }
  var html = '';
  for (var i = 0; i < rows.length; i++) html += cardFm(rows[i].station);
  $('trending-row').innerHTML = html;
  wrap.hidden = false;
}

function initTrending() {
  // Called once the catalog is loaded: paint cached counts, refresh if stale.
  renderTrending();
  fetchPlayHeat();
}

/* ================= UI ================= */

function switchTab(x) {
  state.activeTab = x;
  if (x === 'sdr') { loadModule('sdr').then(function () { return loadModule('sdr-easy'); }).catch(moduleLoadFailed); }
  else if (x === 'map') { loadModule('map'); }
  else if (x === 'fav' || x === 'ar' || x === 'rel' || x === 'eg') { loadModule('regions'); }
  if (x === 'map') renderMap();
  if (x === 'eg') loadCountry('EG');
  if (x === 'ar') loadShards(ARAB_CC);
  if (x === 'rel') loadShards(['religion']);
  ['fm', 'fav', 'ar', 'rel', 'eg', 'sdr', 'map'].forEach(function (k) {
    var tab = $('tab-' + k);
    var panel = $('panel-' + k);
    if (tab) tab.classList.toggle('active', x === k);
    if (panel) panel.hidden = x !== k;
  });
  syncPrimaryNav();
}
function syncPrimaryNav(){raModuleCall('mobile','syncPrimaryNav');}
function switchPrimaryNav(item){loadModule('mobile').then(function(m){m.switchPrimaryNav(item);});}
/* ---- PWA install hint + hero quick-play ---- */
var deferredInstallPrompt = null;
function isStandalone() {
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  return window.navigator.standalone === true;
}
function initInstallButton() {
  var btn = $('install-btn');
  if (!btn || isStandalone()) return;
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) btn.hidden = false;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstallPrompt = e;
    btn.hidden = false;
  });
  btn.addEventListener('click', function () {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      Promise.resolve(deferredInstallPrompt.userChoice).then(function (res) {
        if (res && res.outcome === 'accepted') toast(t('install_done'));
      });
      return;
    }
    toast(t('install_ios_hint'));
  });
  window.addEventListener('appinstalled', function () {
    deferredInstallPrompt = null;
    btn.hidden = true;
    toast(t('install_done'));
  });
}
function initHeroPlay() {
  var btn = $('hero-play');
  if (!btn) return;
  var last = null;
  try { last = JSON.parse(localStorage.getItem('ra-last') || 'null'); } catch (e) { last = null; }
  if (!last || !last.url || isDmEmbed(last.url)) return;
  btn.hidden = false;
  btn.addEventListener('click', function () {
    var cur = null;
    try { cur = JSON.parse(localStorage.getItem('ra-last') || 'null'); } catch (e) { cur = null; }
    if (cur && cur.url && cur.name) play(cur.url, cur.name);
    else if (last.name) play(last.url, last.name);
    else play(last.url, '');
  });
}
/* ================= v54: listener experience pack — media session, data saver, failure alternatives, quick bar ================= */

function updateDocTitle() {
  if (state.currentName && !$('player').hidden) {
    document.title = String(t('title_playing')).replace('{n}', state.currentName);
  } else {
    document.title = t('doc_title');
  }
}
function isDataSaver() { return state.dataSaver === true; }
function renderSaverBtn() {
  var btn = $('saver-btn');
  if (!btn) return;
  btn.classList.toggle('active', isDataSaver());
  btn.innerHTML = ic('saver');
}
function initSaverButton() {
  var btn = $('saver-btn');
  if (!btn) return;
  try { state.dataSaver = localStorage.getItem('ra-saver') === '1'; } catch (e) {}
  renderSaverBtn();
  btn.addEventListener('click', function () {
    state.dataSaver = !state.dataSaver;
    try { localStorage.setItem('ra-saver', state.dataSaver ? '1' : '0'); } catch (e) {}
    renderSaverBtn();
    toast(isDataSaver() ? t('saver_on') : t('saver_off'));
  });
}
function pickSaverStation(station, url) {
  if (!isDataSaver() || !station) return null;
  var curBit = Number(station.bitrate) || 0;
  if (!curBit || curBit <= 96000) return null;
  var nm = normalizeSearchText(station.name || '');
  if (!nm) return null;
  var fallback = null;
  var list = state.fm || [];
  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    if (!s || s.url === url || !safeHttpsUrl(s.url) || !/^https:/i.test(s.url)) continue;
    if (normalizeSearchText(s.name || '') !== nm) continue;
    var b = Number(s.bitrate) || 0;
    if (!b || b >= curBit) continue;
    var c = state.streamChecks ? state.streamChecks[s.url] : null;
    if (c && c.alive) return s;
    if (!fallback) fallback = s;
  }
  return fallback;
}
var quickBarRenderedFor = null;
function renderQuickBar() {
  var bar = $('quick-bar');
  if (!bar) return;
  var row = $('quick-bar-row');
  if (!row) return;
  var list = fmAliveSort(featuredList()).slice(0, 10);
  var order = list.map(function(s){return s.url;}).join("|");
  if (!list.length) { bar.hidden = true; return; }
  if (quickBarRenderedFor !== order) {
    var html = '';
    for (var i = 0; i < list.length; i++) {
      html += '<button class="qb-chip" type="button" data-qbu="' + esc(list[i].url) + '" data-qbn="' + esc(list[i].name || '') + '" title="' + esc(list[i].name || '') + '">' + esc(list[i].name || '') + '</button>';
    }
    row.innerHTML = html;
    quickBarRenderedFor = order;
  }
  bar.hidden = !$('player').hidden;
}

function initUI() {
  renderSkeleton();
  if ($('dial-name')) $('dial-name').textContent = dialName(state.homeCountry);
  document.addEventListener('error',function(e){var el=e.target;if(el&&el.classList&&el.classList.contains('station-art-image'))el.remove();},true);
  ['home','explore','fav','sdr'].forEach(function(item){var b=$('mobile-nav-'+item);if(b)b.addEventListener('click',function(){switchPrimaryNav(item);});});
  syncPrimaryNav();
  $('tab-fm').addEventListener('click', function () { state.mobileExplore=false; switchTab('fm'); renderFM(); });
  $('tab-fav').addEventListener('click', function () { switchTab('fav'); });
  $('tab-ar').addEventListener('click', function () { switchTab('ar'); });
  $('tab-rel').addEventListener('click', function () { switchTab('rel'); });
  $('tab-eg').addEventListener('click', function () { switchTab('eg'); });
  $('tab-sdr').addEventListener('click', function () { switchTab('sdr'); });
  $('tab-map').addEventListener('click', function () { switchTab('map'); });

  $('theme-btn').addEventListener('click', function () {
    setTheme(state.theme === 'dark' ? 'light' : 'dark');
  });
  $('lang-btn').addEventListener('click', function () {
    setLang(state.lang === 'ar' ? 'en' : 'ar');
  });

  $('quick-chips').addEventListener('click', function (e) {
    var c = e.target && e.target.closest ? e.target.closest('.qchip') : null;
    if (!c) return;
    var k = c.getAttribute('data-chip');
    if (k === 'all') { state.fmFilters.chip = ''; }
    else if (state.fmFilters.chip === k) { state.fmFilters.chip = ''; }
    else { state.fmFilters.chip = k; }
    state.fmLive = false;
    state.fmLiveRows = [];
    fmClientRender();
  });

  $('qfm').addEventListener('input', function () {
    state.fmFilters.q = this.value;
    fmSearchSequence += 1;
    scheduleFMClientRender();
  });
  $('qfm').addEventListener('keydown',function(e){
    if(e.key==='Escape' && this.value){this.value='';state.fmFilters.q='';fmClientRender();}
  });
  $('home-country').addEventListener('change', function () { setHomeCountry(this.value); });
  initDial();
  $('country-tiles').addEventListener('click', function (e) {
    var tile = e.target.closest && e.target.closest('[data-country]');
    if (!tile) return;
    state.fmFilters.country = tile.getAttribute('data-country');
    $('fm-country').value = state.fmFilters.country;
    fmClientRender();
    $('country-back').focus({ preventScroll: true });
    $('country-head').scrollIntoView();
  });
  $('country-back').addEventListener('click', clearFMFilters);
  $('country-more').addEventListener('click', function () { state.countriesOpen = !state.countriesOpen; renderFM(); });
  document.querySelector('.station-filters').addEventListener('toggle', function () { if (this.open && !isLightMode()) ensureFullCatalog(); });
  $('fm-search-btn').addEventListener('click', searchFM);
  $('fm-random-btn').addEventListener('click', playRandomStation);
  var aliveOnlyBox = $('alive-only');
  if (aliveOnlyBox) aliveOnlyBox.addEventListener('change', function () {
    state.fmFilters.aliveOnly = this.checked;
    renderFM();
  });
  $('fm-clear-btn').addEventListener('click', clearFMFilters);
  $('fm-country').addEventListener('change',function(){fmFacetAuto.country=false;state.fmFilters.country=this.value;fmClientRender();});
  $('fm-language').addEventListener('change',function(){fmFacetAuto.language=false;state.fmFilters.language=this.value;fmClientRender();});
  $('fm-tag').addEventListener('change',function(){fmFacetAuto.tag=false;state.fmFilters.tag=this.value;fmClientRender();});
  ['country','language','tag'].forEach(function(kind){
    var search=$('fm-'+kind+'-search');
    if(search)search.addEventListener('input',function(){filterFacetOptions(kind);facetLiveApply(kind);});
  });
  $('grid-fm').addEventListener('click', function (e) {
    var el = e.target;
    if (el && el.closest && el.closest('#fm-more')) {
      state.fmLimit += isHomeMode() && state.fmLimit === FM_PAGE ? 1 : FM_PAGE;
      renderFM();
    }
  });

  var historyRow = $('history-row');
  if (historyRow) historyRow.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button.history-chip') : null;
    if (!b) return;
    play(b.getAttribute('data-history-url'), b.getAttribute('data-history-name'))
  });
  renderHistory();
  initInstallButton();
  initHeroPlay();
  initSaverButton();
  var qbRow = $('quick-bar-row');
  if (qbRow) qbRow.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button.qb-chip') : null;
    if (!b) return;
    play(b.getAttribute('data-qbu'), b.getAttribute('data-qbn'));
  });
  setInterval(function () { if (state.activeTab === 'map') renderMap(); }, 60000);
}

// Guide links open a specific tab without selecting or connecting a receiver.
function openInitialGuideTab(hash) {
  var target = {'#sdr':'sdr','#map':'map','#egypt':'eg','#arabic':'ar','#religious':'rel'};
  if (Object.prototype.hasOwnProperty.call(target, hash)) switchTab(target[hash]);
}

function init() {
  state.favs = loadFavs();
  state.history = loadHistory();
  state.homeCountry = initialCountry();
  initUI();
  loadModule('mobile').then(function(){if(state.fm.length)renderFM();}).catch(function(){});
  initPlayers();
  setTheme('dark');
  try {
    var savedTheme = localStorage.getItem('ra-theme');
    var savedLang = localStorage.getItem('ra-lang');
    if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);
    setLang(savedLang === 'en' ? 'en' : 'ar');
  } catch (e) { setLang('ar'); }
  loadModule('health').then(function(){
    rememberStatuses(state.fm);if(pendingHealthReport){applyRawHealthReport(pendingHealthReport);pendingHealthReport=null;}renderFM();renderEG();renderAR();renderRel();
  }).catch(function(){});
  bootCatalog();
  openInitialGuideTab((window.location && window.location.hash) || "");
  window.addEventListener("hashchange", function () {
    openInitialGuideTab((window.location && window.location.hash) || "");
  });
  // SDR-12 perf: صندوق الزائر والموقع غير حرجان للاقلاع — نفس نمط محمّل الكتالوج.
  if (window.requestIdleCallback) {
    window.requestIdleCallback(function () { initVisitorBox(); initVisitorGeo(); });
  } else {
    setTimeout(function () { initVisitorBox(); initVisitorGeo(); }, 300);
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }
}

document.addEventListener('DOMContentLoaded', init);

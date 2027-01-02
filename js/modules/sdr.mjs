import {OpenWebRxClient} from './openwebrx-native.mjs';
import {paintWaterfall, clearWaterfall} from './sdr-waterfall.mjs';
import {KiwiWaterfallSession} from './kiwi-waterfall.mjs';
import {validateReceiverUrl, nativeKiwiAllowed, nativeOpenWebRxAllowed, receiverProfile, receiverCatalog, resolveCatalogReceiver} from './sdr-adapters.mjs';

/* =====================================================================
   Radio Atlas — sdr module (KiwiSDR / WebSDR / WSPR / space weather / EIBI panels)
   Split out of js/app.js in P1-2; loaded lazily via loadModule('sdr').
   Reuses the globals of js/app.js (classic script). ES modules run in strict
   mode: every assignment below targets a declared or inherited binding.
   ===================================================================== */


var STR_SDR = {
  ar: {
    direct_title: 'راديو مباشر من الجهاز',
    direct_hint: 'اختار جهازًا وشغّله هنا. الأجهزة المرشحة مش ضمان اتصال؛ علامة الصوت بتظهر بعد استقبال صوت فعلي في الجلسة دي.',
    direct_candidate: 'مرشح للتشغيل — لسه ما اتجربش في الجلسة دي',
    direct_previous_test: 'نجح في اختبار سابق',
    direct_verified: 'صوت اتأكد في الجلسة دي',
    direct_failed: 'آخر محاولة اتصال لم تكتمل',
    direct_verified_only: 'الأجهزة اللي استقبلت صوت في الجلسة دي بس',
    direct_start: 'تشغيل مباشر',
    direct_more: 'أجهزة مباشرة أكتر',
    direct_empty: 'مفيش أجهزة مباشرة مطابقة. غيّر البحث أو جرّب جهازًا من القائمة.',
    direct_catalog: 'كل الأدلة والواجهات الأصلية',
    owrx_title: 'راديو OpenWebRX مباشر',
    owrx_hint: 'استقبال صوت وضبط مباشر من الجهاز. النطاقات والأوضاع المتاحة يحددها صاحب الجهاز.',
    owrx_profile: 'الجهاز / النطاق المتاح',
    owrx_wait_config: 'جاري قراءة نطاقات الجهاز…',
    owrx_wait_audio: 'تم الاتصال — في انتظار الصوت…',
    owrx_live: 'استقبال صوت مباشر',
    owrx_failed: 'الاتصال لم يكتمل',
    owrx_invalid: 'اختار ترددًا داخل نطاق الجهاز ووضعًا متاحًا.',
    owrx_range: 'نطاق الضبط الحالي',
    owrx_spectrum: 'طيف فعلي مستلم من الجهاز',
    owrx_waterfall: 'شلال طيفي حي من إطارات FFT الفعلية',
    owrx_no_spectrum: 'الطيف يظهر لو الجهاز أرسل بياناته.',
    owrx_session: 'بيانات الجلسة',
    owrx_disconnect: 'فصل الاتصال',
    owrx_no_profiles: 'بانتظار بيانات الجهاز',
    owrx_unsupported: 'التشغيل المباشر متاح لأجهزة OpenWebRX الآمنة الموجودة في الدليل؛ الأجهزة التانية لها واجهة أصلية منفصلة.',
    owrx_frequency: 'التردد (kHz)',
    owrx_original: 'واجهة أصلية إضافية ↗',
    owrx_no_audio: 'الجهاز لم يرسل صوتًا خلال المهلة. جرّب إعادة الاتصال أو جهازًا تانيًا.',
    owrx_err_timeout: 'انتهت مهلة الاتصال قبل وصول إعدادات الجهاز',
    owrx_err_audio_locked: 'المتصفح منع تشغيل الصوت — اضغط زر التشغيل مجددًا',
    owrx_err_audio_unavailable: 'المتصفح لا يدعم تشغيل الصوت هنا',
    owrx_err_audio_decode: 'تعذّر فكّ صوت الجهاز',
    owrx_err_connection_failed: 'تعذّر فتح الاتصال بالجهاز',
    owrx_err_connection_closed: 'أُغلق الاتصال بالجهاز',
    owrx_err_connection_error: 'تعذّر إنشاء الاتصال',
    owrx_err_invalid_receiver: 'الجهاز غير مدرج أو غير آمن للتشغيل المباشر',
    owrx_err_protocol_error: 'ردّ الجهاز برسالة غير مفهومة',
    owrx_err_capacity: 'الجهاز ممتلئ حاليًا — جرّب لاحقًا',
    owrx_err_sdr_error: 'تعذّر تشغيل الاستقبال على الجهاز',
    owrx_err_unsupported_codec: 'الجهاز يستخدم ضغط صوت غير مدعوم',
    owrx_err_unsupported_mode: 'لا يوجد وضع تناظري مدعوم على هذا الجهاز',

    sdr_workspace: 'مساحة أجهزة الاستقبال',
    sdr_open_workspace: 'افتح مساحة الجهاز',
    sdr_choose: 'اختار جهازًا من كل الأدلة',
    sdr_prev: 'السابق',
    sdr_next: 'التالي',
    sdr_reload: 'إعادة تحميل الواجهة',
    sdr_native: 'صوت Kiwi داخل التطبيق',
    sdr_original: 'واجهة الجهاز الأصلية ↗',
    sdr_capabilities: 'إمكانيات الواجهة الأصلية حسب إعدادات صاحب الجهاز',
    sdr_embed_hint: 'واجهة الجهاز الأصلية. ابدأ الصوت واضبط الاستقبال من أدوات الجهاز؛ بعض الأجهزة تحتاج الفتح في تبويب مستقل.',
    sdr_http_hint: 'افتح واجهة الجهاز الأصلية في تبويب مستقل لاستخدام أدوات الاستقبال المتاحة.',
    sdr_satnogs_hint: 'صفحة محطة وأرصاد أقمار صناعية، وليست جهازًا صوتيًا قابلًا للضبط المباشر. افتح شبكة SatNOGS للأرصاد والبيانات المتاحة.',
    sdr_unknown_hint: 'نوع الجهاز غير معروف؛ تتاح الصفحة الأصلية فقط دون افتراض بروتوكول أو إمكانيات.',
    sdr_invalid: 'الرابط غير آمن أو غير موجود في دليل أجهزة الاستقبال.',
    sdr_loading: 'جاري فتح واجهة الجهاز…',
    sdr_loaded: 'ابدأ الصوت من أدوات الجهاز. لو الواجهة ما ظهرتش، افتح صفحته الأصلية.',
    sdr_frame_wait: 'لم نتأكد من عرض الواجهة. قد يمنع الجهاز التضمين؛ جرّب فتح واجهته الأصلية.',
    sdr_external_ready: 'واجهة خارجية فقط — اضغط «واجهة الجهاز الأصلية» للمتابعة.',
    sdr_feature_tuning: 'ضبط التردد والأوضاع',
    sdr_feature_waterfall: 'الشلال الطيفي',
    sdr_feature_extensions: 'ملحقات Kiwi',
    sdr_feature_recording: 'أدوات الاستقبال والتسجيل إن توفرت',
    sdr_feature_profiles: 'ملفات الأجهزة والنطاقات',
    sdr_feature_digital: 'فك الإشارات الرقمية إن توفر',
    sdr_feature_observations: 'أرصاد وبيانات مسجلة',
    sdr_feature_satellites: 'جدولة ومتابعة الأقمار',
    sdr_unavailable_native: 'صوت Kiwi يحتاج جهازًا متاحًا، غير ممتلئ، مع سماح ext_api.',
    sdr_frame_title: 'واجهة جهاز الاستقبال الأصلية',
    sdr_provider: 'نظام الاستقبال',

    sdr_filters: 'فلاتر الاستقبال المتقدمة',
    sdr_tools: 'حالة النطاقات وجداول البث',
    search_sdr_ph: 'ابحث: اسم، بلد، نداء…',
    search_sdr_aria: 'البحث في أجهزة الاستقبال',
    all_bands: 'كل النطاقات',
    sort_snr: 'الأفضل SNR',
    sort_free: 'أكبر مساحة فاضية',
    sort_users: 'الأقل ازدحامًا',
    sort_name: 'الاسم',
    sort_near: 'الأقرب لي',
    online_only: 'أونلاين فقط',
    free_only: 'فيه مكان فاضي',
    snr_min: 'SNR ≥',
    https_only: 'شغال داخل التطبيق',
    sdr_hint: 'شغّل أجهزة KiwiSDR المسموح بها مباشرة من راديو أطلس. أجهزة HTTP تحتاج وسيط WebSocket منشور؛ وضع التشغيل يظهر بوضوح لكل جهاز.',
    no_band: 'غير محدد',
    no_match: 'مفيش نتائج مطابقة — جرب تخفف الفلاتر.',
    results: '{n} نتيجة',
    more_rx: 'عرض المزيد — باقي {n} جهاز',
    geo_fallback: 'موقعك مش متاح — الترتيب حسب المسافة من القاهرة',
    listen_in_app: 'استمع داخل التطبيق',
    open_ext: 'افتح الجهاز ↗',
    wspr_title: 'نشاط الانتشار الفعلي — WSPR (آخر ساعتين)',
    wspr_hint: 'عدد إشارات WSPR المستلمة في كل نطاق مقياس مباشر لانفتاح النطاق — وأطول المسارات أوضح دليل على المسارات المفتوحة الآن.',
    websdr_title: 'أجهزة WebSDR',
    owrx_title: 'أجهزة OpenWebRX',
    satnogs_title: 'محطات SatNOGS الأرضية',
    satnogs_type: 'SatNOGS',
    space_title: 'حالة النطاقات (بيانات NOAA SWPC)',
    updated_at: 'آخر تحديث',
    cond_good: 'الظروف مستقرة — النطاقات العليا (14–28 MHz) غالبًا مفتوحة.',
    cond_unstable: 'اضطراب متوسط — استقبل النطاقات المنخفضة (3–10 MHz).',
    cond_storm: 'عاصفة مغناطيسية — النطاقات العليا مغلقة والمسارات القطبية مشوشة.',
    alert_aria: 'تنبيهات حالة النطاقات',
    alert_unsupported: 'المتصفح ده مش بيدعم الإشعارات',
    alert_on: '🔔 التنبيهات شغالة — هنبلغك لما ظروف الاستقبال تتغير',
    alert_off: '🔕 التنبيهات مقفولة',
    alert_open_title: 'النطاقات العالية اتفتحت 🔥',
    alert_open_body: 'Kp {kp} — ظروف ممتازة للنطاقات العالية (14–28 MHz). فرصتك تسدّق دلوقتي!',
    alert_storm_title: 'عاصفة مغناطيسية ⛈',
    alert_storm_body: 'Kp {kp} — النطاقات العليا اتقفلت؛ استقبل النطاقات المنخفضة (3–10 MHz).',
    alert_toast_open: 'النطاقات اتفتحت (Kp {kp}) — ظروف ممتازة للنطاقات العالية 🔥',
    alert_toast_storm: 'عاصفة مغناطيسية (Kp {kp}) — النطاقات العليا مقفولة ⛈',
    eibi_title: 'بث موجات قصيرة على الهواء الآن',
    eibi_hint: 'من جدول EIBI — ترددات تُبث الآن (UTC). قرّب التردد على أي جهاز استقبال بالأسفل لسماعه.',
    eibi_ph: 'ابحث في البث الحالي: اسم، تردد…',
    onair: 'بث على الهواء',
    eibi_band_aria: 'اختر نطاق البث',
    eibi_search_aria: 'ابحث في بث الموجات القصيرة الجاري',
    more_eibi: 'تُعرض أول 60 نتيجة — دقّق البحث لعرض المزيد.',
    kiwi_eibi_hint: 'بثوث مجدولة قرب هذا التردد — من لقطة EIBI «على الهواء» الحالية (تلميح هوية، وليس تأكيد بث):',
    kiwi_eibi_now: 'على الهواء الآن حسب الجدول',
    kiwi_prop_title: 'حالة الانتشار الآن (تقدير)',
    kiwi_prop_day: 'نهار محليًا — النطاقات العالية أفضل (16م–11م)',
    kiwi_prop_night: 'ليل محليًا — النطاقات المنخفضة أفضل (120م–49م)',
    kiwi_prop_low: 'تردد منخفض: يُفضَّل ليلًا',
    kiwi_prop_high: 'تردد عالٍ: يُفضَّل نهارًا',
    kiwi_prop_mid: 'نطاق انتقالي: قد يعمل نهارًا وليلًا',
    kiwi_prop_est: 'تقدير مبني على ساعتك المحلية وموضع الشمس — ليس بديلًا عن قياس الإشارة الفعلي.',
    kiwi_audio: 'صوت مباشر (تجريبي)',
    kiwi_connecting: 'جاري الاتصال بالجهاز…',
    kiwi_live: 'يستقبل ✔',
    kiwi_failed: 'تعذر الاتصال الصوتي بالجهاز — يمكن فتح صفحة الجهاز الأصلية عند الحاجة',
    kiwi_freq: 'التردد (kHz)',
    kiwi_mode: 'الوضع',
    close: 'إغلاق',
    kiwi_studio: 'استوديو الاستقبال',
    kiwi_explainer: 'اضبط التردد والوضع والمرشح مباشرةً. للشلال الطيفي وملحقات الجهاز افتح واجهته الكاملة بالتردد الحالي.',
    kiwi_receiver: 'جهاز الاستقبال',
    kiwi_prev: 'الجهاز السابق',
    kiwi_next: 'الجهاز التالي',
    kiwi_reconnect: 'إعادة الاتصال',
    kiwi_restore: 'آخر جهاز ناجح',
    sdr_resume: 'آخر جهاز ناجح',
    kiwi_full_ui: 'واجهة الجهاز الكاملة ↗',
    kiwi_step: 'خطوة الضبط',
    kiwi_down: 'خفض التردد خطوة',
    kiwi_up: 'رفع التردد خطوة',
    kiwi_bandwidth: 'عرض المرشح',
    kiwi_narrow: 'ضيق',
    kiwi_normal: 'عادي',
    kiwi_wide: 'واسع',
    kiwi_agc: 'ضبط الكسب تلقائيًا AGC',
    kiwi_gain: 'الكسب اليدوي (dB)',
    kiwi_squelch: 'إسكات الضوضاء (0 = إيقاف)',
    kiwi_signal: 'مستوى الإشارة من الجهاز',
    kiwi_signal_wait: 'في انتظار الإشارة',
    kiwi_waterfall: 'شلال طيفي حي من إطارات جهاز Kiwi',
    kiwi_wf_show: 'إظهار الشلال الطيفي',
    kiwi_wf_hide: 'إخفاء الشلال الطيفي',
    kiwi_wf_waiting: 'جارٍ فتح الشلال الطيفي…',
    kiwi_wf_live: 'شلال طيفي حي — إطارات فعلية من الجهاز',
    kiwi_wf_unavailable: 'الشلال الطيفي غير متاح بعد — الصوت يعمل بشكل طبيعي',
    kiwi_wf_direct: 'الشلال الطيفي يحتاج اتصالًا عبر الوسيط؛ هذا الجهاز متصل مباشرةً — الصوت يعمل بشكل طبيعي',
    kiwi_tap_audio: 'اضغط لتشغيل الصوت',
    kiwi_ip_limit: 'هذا الجهاز يمنع الاتصال عبر الوسيط المشترك (حد IP) — افتح المستقبل مباشرة في متصفحك للاستماع',
    kiwi_open_direct: 'افتح المستقبل مباشرة ↗',
    kiwi_idle_closed: 'تم إيقاف الاتصال تلقائيًا بعد 10 دقائق من عدم النشاط لتوفير الموارد — اضغط إعادة الاتصال للمتابعة',
    kiwi_advanced: 'تحكم متقدم في الاستقبال',
    kiwi_retrying: 'انقطع الصوت — إعادة محاولة {n}/2 بعد {seconds} ثانية…',
    kiwi_auth: 'تم فتح الاتصال — جارٍ التحقق من الجهاز…',
    kiwi_fallback: 'جرّب جهازًا بديلًا: {name}',
    kiwi_auto_fallback: 'فشل الاتصال نهائيًا — تبديل تلقائي إلى {name}',
    kiwi_auto: 'تبديل تلقائي إلى جهاز بديل عند فشل الاتصال نهائيًا',
    kiwi_recent_title: 'ترددات ضُبطت حديثًا',
    kiwi_ended: 'انتهت جلسة الجهاز — اضغط إعادة الاتصال إذا أردت الاستماع مجددًا',
    kiwi_denied: 'رُفض الاتصال أو انتهت صلاحية الجلسة — جرّب جهاز استقبال آخر',
    kiwi_timeout: 'لم يصل صوت من الجهاز خلال المهلة — جرّب جهازًا آخر',
    kiwi_transport: 'تعذر فتح الاتصال — قد تكون الشبكة أو حد استخدام مؤقت؛ لا تكرر الضغط بسرعة',
    kiwi_unavailable: 'الجهاز غير متاح أو غير مسموح بالتشغيل الخارجي حاليًا',
    kiwi_invalid: 'أدخل ترددًا بين 10 و30,000 kHz ووضع استقبال صالحًا',
    kiwi_no_receivers: 'لا توجد أجهزة متاحة',
    rx_last_seen: 'آخر ظهور {t}',
    kiwi_cyprus: 'قبرص',
    kiwi_saved_hint: 'تُحفظ آخر إعدادات ناجحة على جهازك؛ التشغيل يبدأ بضغطك فقط',
    kiwi_memories: 'ذاكرة الترددات المحفوظة',
    kiwi_memory_name: 'اسم المحطة أو التردد',
    kiwi_memory_name_ph: 'مثال: إذاعة BBC أو 20m USB',
    kiwi_memory_save: 'احفظ التردد الحالي',
    kiwi_memory_empty: 'لسه مفيش ترددات محفوظة.',
    kiwi_memory_use: 'استدعاء',
    kiwi_memory_remove: 'حذف',
    kiwi_memory_saved: 'تم حفظ التردد على جهازك.',
    kiwi_memory_loaded: 'تم استدعاء إعداد التردد.',
    kiwi_memory_removed: 'تم حذف التردد المحفوظ.',
    kiwi_memory_invalid: 'راجع التردد والوضع وعرض المرشح قبل الحفظ.',
    kiwi_memory_limit: 'وصلت للحد الأقصى: 40 ترددًا محفوظًا.',
    kiwi_memory_storage: 'تعذر الحفظ في مساحة المتصفح.',
    kiwi_cyprus_presets: 'ترددات مصرية للتجربة من مستقبل قبرص',
    kiwi_cyprus_presets_hint: 'موجة متوسطة AM. دي ترددات مرجعية مش ضمان بث أو استقبال حالي. 558 مُدرج في المراجع للبرنامج التعليمي، وصوت العرب 621 تاريخيًا. اضغط لاختيار التردد على نفس الجهاز فقط.',
    kiwi_cyprus_selected: 'تم ضبط AM بخطوة 9 kHz وAGC تلقائي وإلغاء كتم الإشارة (Squelch=0). جودة السماع تعتمد على البث الفعلي.',
    kiwi_cyprus_staged: 'ضبطنا AM وSquelch=0 والتردد المختار. الجهاز غير متصل حاليًا؛ انتظر قليلًا قبل إعادة الاتصال، أو جرّب واجهته الأصلية.',
    kiwi_fullscreen: 'ملء الشاشة',
    kiwi_leave_fullscreen: 'إنهاء ملء الشاشة',
    kiwi_scan_title: 'ماسح النطاقات',
    kiwi_scan_hint: 'يمسح نطاقًا على جلسة الجهاز المفتوحة بخطوة ثابتة ويسجّل أي طاقة إشارة فوق الحد. الرصد طاقة RF فقط — مش دليل هوية محطة أو بث حي. المسح بيغيّر تردد الجلسة الحالية وبيرجّعه بعد الانتهاء، وبيتوقف لوّحدك مع إغلاق الاتصال.',
    kiwi_scan_preset: 'النطاق الجاهز',
    kiwi_scan_threshold: 'حد الرصد (dBm)',
    kiwi_scan_from: 'من (kHz)',
    kiwi_scan_to: 'إلى (kHz)',
    kiwi_scan_step: 'الخطوة (kHz)',
    kiwi_scan_start: 'ابدأ المسح',
    kiwi_scan_pause: 'إيقاف مؤقت',
    kiwi_scan_resume: 'استئناف',
    kiwi_scan_stop: 'إلغاء',
    kiwi_scan_progress: '{freq} kHz · {done}/{total}',
    kiwi_scan_done: 'خلص المسح — {n} رصد فوق الحد',
    kiwi_scan_stopped: 'تم إلغاء المسح ورجّعنا التردد السابق',
    kiwi_scan_paused: 'المسح متوقف مؤقتًا عند {freq} kHz',
    kiwi_scan_no_session: 'افتح جلسة استقبال شغّالة قبل المسح',
    kiwi_scan_invalid: 'نطاق المسح غير صالح — راجع الحدود والخطوة (الحد الأقصى {n} خطوة)',
    kiwi_scan_results: 'الإشارات المرصودة ({n})',
    kiwi_scan_none: 'مفيش رصد فوق الحد لسه',
    kiwi_scan_energy: 'طاقة إشارة مرصودة لحظة المسح على الجهاز ده — مش دليل هوية محطة',
    kiwi_scan_listen: 'استمع',
    kiwi_scan_tuned: 'تم الضبط على {freq} kHz من نتائج المسح',
    scan_band_mw: 'موجة متوسطة MW',
    scan_band_lw: 'موجة طويلة LW',
    scan_band_bc: 'بث الموجات القصيرة {m} متر',
    scan_band_ham: 'باند هواة {m} متر'
  },
  en: {
    direct_title: 'Direct receiver radio',
    direct_hint: 'Choose a receiver and listen here. Candidates are not guaranteed to connect; the audio badge appears after real audio is received in this session.',
    direct_candidate: 'Candidate — not tested in this session',
    direct_previous_test: 'Previously audio-tested',
    direct_verified: 'Audio received this session',
    direct_failed: 'Last connection attempt did not complete',
    direct_verified_only: 'Only receivers with audio received this session',
    direct_start: 'Play direct',
    direct_more: 'More direct receivers',
    direct_empty: 'No matching direct receivers. Change the search or try another receiver.',
    direct_catalog: 'All directories and original interfaces',
    owrx_title: 'Direct OpenWebRX radio',
    owrx_hint: 'Direct audio and tuning from the receiver. Available bands and modes depend on its operator.',
    owrx_profile: 'Available device / band',
    owrx_wait_config: 'Reading receiver bands…',
    owrx_wait_audio: 'Connected — waiting for audio…',
    owrx_live: 'Receiving live audio',
    owrx_failed: 'Connection did not complete',
    owrx_invalid: 'Choose a frequency inside the receiver band and an available mode.',
    owrx_range: 'Current tuning range',
    owrx_spectrum: 'Actual spectrum received from the device',
    owrx_waterfall: 'Live waterfall from actual receiver FFT frames',
    owrx_no_spectrum: 'The spectrum appears when the receiver sends its data.',
    owrx_session: 'Session details',
    owrx_disconnect: 'Disconnect',
    owrx_no_profiles: 'Waiting for receiver data',
    owrx_unsupported: 'Direct playback requires a secure OpenWebRX receiver in the directory. Other receivers have a separate original interface.',
    owrx_frequency: 'Frequency (kHz)',
    owrx_original: 'Additional original interface ↗',
    owrx_no_audio: 'No audio arrived within the time limit. Reconnect or try another receiver.',
    owrx_err_timeout: 'Connection timed out before the receiver settings arrived',
    owrx_err_audio_locked: 'The browser blocked audio playback — tap the play button again',
    owrx_err_audio_unavailable: 'This browser cannot play audio here',
    owrx_err_audio_decode: 'Could not decode the receiver audio',
    owrx_err_connection_failed: 'Could not open a connection to the receiver',
    owrx_err_connection_closed: 'The receiver connection closed',
    owrx_err_connection_error: 'The connection could not be established',
    owrx_err_invalid_receiver: 'The receiver is not listed, or not safe for direct playback',
    owrx_err_protocol_error: 'The receiver replied with an unreadable message',
    owrx_err_capacity: 'The receiver is full right now — try again later',
    owrx_err_sdr_error: 'The receiver could not start reception',
    owrx_err_unsupported_codec: 'The receiver uses unsupported compressed audio',
    owrx_err_unsupported_mode: 'No supported analog mode on this receiver',

    sdr_workspace: 'Receiver workspace',
    sdr_open_workspace: 'Open receiver workspace',
    sdr_choose: 'Choose from all receiver directories',
    sdr_prev: 'Previous',
    sdr_next: 'Next',
    sdr_reload: 'Reload original interface',
    sdr_native: 'Native Kiwi audio',
    sdr_original: 'Original receiver interface ↗',
    sdr_capabilities: 'Original interface features depend on the receiver operator',
    sdr_embed_hint: 'Use the original receiver controls to start audio and tune. Some receivers require a separate tab.',
    sdr_http_hint: 'Open the original receiver interface in a separate tab to use its available controls.',
    sdr_satnogs_hint: 'A satellite station and observations page, not a directly tunable audio receiver. Open SatNOGS for available observations and data.',
    sdr_unknown_hint: 'Unknown receiver type. Only the original page is offered; no protocol or features are assumed.',
    sdr_invalid: 'Unsafe URL or receiver not found in the receiver directory.',
    sdr_loading: 'Opening receiver interface…',
    sdr_loaded: 'Start audio using the receiver controls. If the interface does not appear, open its original page.',
    sdr_frame_wait: 'Interface display could not be confirmed. The receiver may prevent embedding; try its original interface.',
    sdr_external_ready: 'External interface only — select “Original receiver interface” to continue.',
    sdr_feature_tuning: 'Frequency and mode tuning',
    sdr_feature_waterfall: 'RF waterfall',
    sdr_feature_extensions: 'Kiwi extensions',
    sdr_feature_recording: 'Receiver and recording tools when available',
    sdr_feature_profiles: 'Device and band profiles',
    sdr_feature_digital: 'Digital decoding when available',
    sdr_feature_observations: 'Recorded observations and data',
    sdr_feature_satellites: 'Satellite scheduling and tracking',
    sdr_unavailable_native: 'Native Kiwi audio requires an online, non-full receiver with ext_api permission.',
    sdr_frame_title: 'Original receiver interface',
    sdr_provider: 'Receiver system',

    sdr_filters: 'Advanced receiver filters',
    sdr_tools: 'Band conditions and broadcast schedules',
    search_sdr_ph: 'Search: name, country, callsign…',
    search_sdr_aria: 'Search receivers',
    all_bands: 'All bands',
    sort_snr: 'Best SNR',
    sort_free: 'Most free slots',
    sort_users: 'Least crowded',
    sort_name: 'Name',
    sort_near: 'Nearest to me',
    online_only: 'Online only',
    free_only: 'Has a free slot',
    snr_min: 'SNR ≥',
    https_only: 'Playable in-app',
    sdr_hint: 'Listen to permitted KiwiSDR receivers directly in Radio Atlas. HTTP receivers need a deployed WebSocket relay; each receiver shows its available connection type.',
    no_band: 'Unspecified',
    no_match: 'No matching results — try lighter filters.',
    results: '{n} results',
    more_rx: 'Show more — {n} receivers left',
    geo_fallback: 'Location unavailable — sorted by distance from Cairo',
    listen_in_app: 'Listen in app',
    open_ext: 'Open receiver ↗',
    wspr_title: 'Observed propagation — WSPR (last 2 hours)',
    wspr_hint: 'WSPR spots received per band directly measure how open each band is — the longest heard paths show the clearest open routes right now.',
    websdr_title: 'WebSDR receivers',
    owrx_title: 'OpenWebRX receivers',
    satnogs_title: 'SatNOGS ground stations',
    satnogs_type: 'SatNOGS',
    space_title: 'Band conditions (NOAA SWPC data)',
    updated_at: 'Updated',
    cond_good: 'Conditions are stable — high bands (14–28 MHz) are likely open.',
    cond_unstable: 'Moderate disturbance — favor lower bands (3–10 MHz).',
    cond_storm: 'Geomagnetic storm — high bands closed, polar paths disturbed.',
    alert_aria: 'Band condition alerts',
    alert_unsupported: 'This browser does not support notifications',
    alert_on: '🔔 Alerts on — you will be notified when conditions change',
    alert_off: '🔕 Alerts off',
    alert_open_title: 'High bands are open 🔥',
    alert_open_body: 'Kp {kp} — great conditions for high bands (14–28 MHz). Tune in now!',
    alert_storm_title: 'Geomagnetic storm ⛈',
    alert_storm_body: 'Kp {kp} — high bands are closed; favor lower bands (3–10 MHz).',
    alert_toast_open: 'Bands opened (Kp {kp}) — great high-band conditions 🔥',
    alert_toast_storm: 'Geomagnetic storm (Kp {kp}) — high bands closed ⛈',
    eibi_title: 'Shortwave broadcasts on air now',
    eibi_hint: 'From the EIBI schedule — frequencies broadcasting now (UTC). Tune one on any receiver below to listen.',
    eibi_ph: 'Search the current broadcast: name, frequency…',
    onair: 'on air',
    eibi_band_aria: 'Select broadcast band',
    eibi_search_aria: 'Search the current shortwave broadcast',
    all_bands: 'All bands',
    more_eibi: 'Showing the first 60 — refine your search to see more.',
    kiwi_eibi_hint: 'Scheduled broadcasts near this dial — from the current on-air EIBI snapshot (an identity hint, not proof):',
    kiwi_eibi_now: 'Scheduled on air now',
    kiwi_prop_title: 'Propagation now (estimate)',
    kiwi_prop_day: 'Local day — higher bands favored (16m–11m)',
    kiwi_prop_night: 'Local night — lower bands favored (120m–49m)',
    kiwi_prop_low: 'Low frequency: favors night',
    kiwi_prop_high: 'High frequency: favors day',
    kiwi_prop_mid: 'Transitional band: may work day and night',
    kiwi_prop_est: 'An estimate from your local clock and the sun position — no substitute for a real signal measurement.',
    kiwi_audio: 'Direct audio (beta)',
    kiwi_connecting: 'Connecting to the receiver…',
    kiwi_live: 'Receiving ✔',
    kiwi_failed: 'Could not connect to receiver audio — the original receiver page remains available',
    kiwi_freq: 'Frequency (kHz)',
    kiwi_mode: 'Mode',
    close: 'Close',
    kiwi_studio: 'Receiver studio',
    kiwi_explainer: 'Tune frequency, mode and passband directly. For the waterfall and device extensions, open the full receiver interface at your current tuning.',
    kiwi_receiver: 'Receiver',
    kiwi_prev: 'Previous receiver',
    kiwi_next: 'Next receiver',
    kiwi_reconnect: 'Reconnect',
    kiwi_restore: 'Last working receiver',
    sdr_resume: 'Last working receiver',
    kiwi_full_ui: 'Full receiver interface ↗',
    kiwi_step: 'Tuning step',
    kiwi_down: 'Tune down one step',
    kiwi_up: 'Tune up one step',
    kiwi_bandwidth: 'Passband width',
    kiwi_narrow: 'Narrow',
    kiwi_normal: 'Normal',
    kiwi_wide: 'Wide',
    kiwi_agc: 'Automatic gain control (AGC)',
    kiwi_gain: 'Manual gain (dB)',
    kiwi_squelch: 'Noise squelch (0 = off)',
    kiwi_signal: 'Receiver signal level',
    kiwi_signal_wait: 'Waiting for signal',
    kiwi_waterfall: 'Live waterfall from actual Kiwi receiver frames',
    kiwi_wf_show: 'Show waterfall',
    kiwi_wf_hide: 'Hide waterfall',
    kiwi_wf_waiting: 'Opening the waterfall…',
    kiwi_wf_live: 'Live waterfall — actual frames from the receiver',
    kiwi_wf_unavailable: 'Waterfall not available yet — audio keeps working',
    kiwi_wf_direct: 'The waterfall needs a relay connection; this receiver connects directly — audio keeps working',
    kiwi_tap_audio: 'Tap to enable audio',
    kiwi_ip_limit: 'This receiver blocks shared proxy IPs (IP limit) — open the receiver directly in your browser to listen',
    kiwi_open_direct: 'Open receiver directly ↗',
    kiwi_idle_closed: 'Disconnected after 10 minutes of background inactivity — tap Reconnect to resume',
    kiwi_advanced: 'Advanced receiver controls',
    kiwi_retrying: 'Audio interrupted — safe retry {n}/2 in {seconds} seconds…',
    kiwi_auth: 'Connected — verifying the receiver…',
    kiwi_fallback: 'Try another receiver: {name}',
    kiwi_auto_fallback: 'Connection failed for good — switching automatically to {name}',
    kiwi_auto: 'Auto-switch to an alternate receiver on final failure',
    kiwi_recent_title: 'Recently tuned',
    kiwi_ended: 'Receiver session ended — select Reconnect to listen again',
    kiwi_denied: 'Receiver refused the connection or the session expired — try another receiver',
    kiwi_timeout: 'No audio received before the timeout — try another receiver',
    kiwi_transport: 'Connection failed — network or temporary admission limit possible; avoid repeated attempts',
    kiwi_unavailable: 'Receiver unavailable or external audio not currently permitted',
    kiwi_invalid: 'Enter a frequency between 10 and 30,000 kHz and a valid mode',
    kiwi_no_receivers: 'No eligible receivers',
    rx_last_seen: 'Last seen {t}',
    kiwi_cyprus: 'Cyprus',
    kiwi_saved_hint: 'Last successful settings stay on your device; playback starts only after your click',
    kiwi_memories: 'Saved frequency memories',
    kiwi_memory_name: 'Station or frequency name',
    kiwi_memory_name_ph: 'Example: BBC World Service or 20m USB',
    kiwi_memory_save: 'Save current frequency',
    kiwi_memory_empty: 'No saved frequencies yet.',
    kiwi_memory_use: 'Recall',
    kiwi_memory_remove: 'Remove',
    kiwi_memory_saved: 'Frequency saved on this device.',
    kiwi_memory_loaded: 'Frequency settings recalled.',
    kiwi_memory_removed: 'Saved frequency removed.',
    kiwi_memory_invalid: 'Check the frequency, mode and passband before saving.',
    kiwi_memory_limit: 'Maximum reached: 40 saved frequencies.',
    kiwi_memory_storage: 'The browser could not save this memory.',
    kiwi_cyprus_presets: 'Egyptian MW frequencies to try on Cyprus',
    kiwi_cyprus_presets_hint: 'Medium wave AM. These are reference frequencies, not verified current broadcasts or reception. Guides assign 558 kHz to Educational Radio; 621 kHz is a historical Voice of the Arabs frequency. Selection only retunes this receiver.',
    kiwi_cyprus_selected: 'Tuned AM with 9 kHz steps, automatic AGC and squelch off (0). Reception still depends on the real signal.',
    kiwi_cyprus_staged: 'AM, squelch off and the frequency are set. The receiver is currently disconnected; wait before reconnecting or try its original interface.',
    kiwi_fullscreen: 'Full screen',
    kiwi_leave_fullscreen: 'Exit full screen',
    kiwi_scan_title: 'Band scanner',
    kiwi_scan_hint: 'Scans a range on the open receiver session at a fixed step and records any signal energy above the threshold. A detection is RF energy only — not a verified station identity or a live broadcast. Scanning retunes the current session and restores your previous frequency when it ends, and it always stops with the connection.',
    kiwi_scan_preset: 'Preset band',
    kiwi_scan_threshold: 'Detection threshold (dBm)',
    kiwi_scan_from: 'From (kHz)',
    kiwi_scan_to: 'To (kHz)',
    kiwi_scan_step: 'Step (kHz)',
    kiwi_scan_start: 'Start scan',
    kiwi_scan_pause: 'Pause',
    kiwi_scan_resume: 'Resume',
    kiwi_scan_stop: 'Cancel',
    kiwi_scan_progress: '{freq} kHz · {done}/{total}',
    kiwi_scan_done: 'Scan finished — {n} detections above the threshold',
    kiwi_scan_stopped: 'Scan cancelled and the previous frequency restored',
    kiwi_scan_paused: 'Scan paused at {freq} kHz',
    kiwi_scan_no_session: 'Open a working receiver session before scanning',
    kiwi_scan_invalid: 'Invalid scan range — check the limits and step (maximum {n} steps)',
    kiwi_scan_results: 'Detected signals ({n})',
    kiwi_scan_none: 'No detection above the threshold yet',
    kiwi_scan_energy: 'Signal energy measured on this receiver at scan time — not a verified station identity',
    kiwi_scan_listen: 'Listen',
    kiwi_scan_tuned: 'Tuned to {freq} kHz from scan results',
    scan_band_mw: 'Medium wave MW',
    scan_band_lw: 'Long wave LW',
    scan_band_bc: 'Shortwave broadcast {m} m',
    scan_band_ham: 'Amateur band {m} m'
  }
};



/* ================= KiwiSDR ================= */

function normalizeRx(r) {
  var url = safeHttpUrl(r.url || '');
  return {
    name: r.name || '—',
    url: url,
    https: /^https:/i.test(url),
    online: !!r.online,
    // Missing from the directory now but listed recently: worth a try, not a promise.
    lastSeen: r.online == null && Date.parse(r.last_seen) || 0,
    users: Number(r.users) || 0,
    maxUsers: Number(r.max_users) || 0,
    snr: r.snr == null ? null : Number(r.snr),
    gps: !!r.gps,
    gpsCoords: Array.isArray(r.gps) && r.gps.length === 2 ? [Number(r.gps[0]), Number(r.gps[1])] : null,
    band: r.band || '',
    bandRange: kiwiBandRange(r.band),
    loc: r.loc || '',
    antenna: r.antenna || '',
    extApi: r.ext_api == null ? 0 : (Number(r.ext_api) || 0),
    type: 'kiwi'
  };
}

/* Parse a receiver's free-text band label ("0-30 MHz", "10 kHz-32 MHz",
   "250-30000 kHz") into [lowKhz, highKhz]; null when unparseable. Used for
   frequency-coverage-aware fallback only — never shown as a claim. */
function kiwiBandRange(label) {
  if (typeof label !== 'string' || label.length > 64) return null;
  var m = /^(\d+(?:\.\d+)?)\s*(khz|mhz)?\s*-\s*(\d+(?:\.\d+)?)\s*(khz|mhz)?$/i.exec(label.trim());
  if (!m) return null;
  var low = Number(m[1]), high = Number(m[3]);
  if (!Number.isFinite(low) || !Number.isFinite(high) || high < low) return null;
  var highUnit = (m[4] || 'mhz').toLowerCase(), lowUnit = (m[2] || highUnit).toLowerCase();
  return [lowUnit === 'khz' ? low : low * 1000, highUnit === 'khz' ? high : high * 1000];
}

function loadKiwi() {
  return fetchJSON('data/kiwisdr.json').then(function (data) {
    if (data && Array.isArray(data.receivers)) {
      state.receivers = data.receivers.map(normalizeRx);
      state.updated = data.updated;
      renderMap();
    }
  }).catch(function (e) {
    console.warn('kiwisdr snapshot:', e);
  }).then(function () {
    renderStats();
    buildBandFilter();
    renderSDR();
    kiwiRenderReceiverChoices();
  });
}

function renderStats() {
  var total = state.receivers.length;
  var online = 0, listeners = 0;
  state.receivers.forEach(function (r) {
    if (r.online) { online++; listeners += r.users; }
  });
  $('stat-total').textContent = fmtNum(total);
  $('stat-online').textContent = fmtNum(online);
  $('stat-listeners').textContent = fmtNum(listeners);
  $('stat-updated').textContent = fmtDate(state.updated);
}

function buildBandFilter() {
  var sel = $('band');
  var bands = {};
  state.receivers.forEach(function (r) {
    var b = r.band || t('no_band');
    bands[b] = (bands[b] || 0) + 1;
  });
  var keys = Object.keys(bands).sort(function (a, b) { return bands[b] - bands[a]; });
  sel.innerHTML = '<option value="all">' + esc(t('all_bands')) + '</option>' + keys.map(function (k) {
    return '<option value="' + esc(k) + '">' + esc(k) + ' (' + bands[k] + ')</option>';
  }).join('');
  sel.value = state.filters.band;
}

var CAIRO = { lat: 30.0444, lon: 31.2357 };
function havKm(a, b) {
  var rad = Math.PI / 180;
  var dLat = (b.lat - a.lat) * rad;
  var dLon = (b.lon - a.lon) * rad;
  var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(x)));
}
function ensureGeo(cb) {
  if (state.geo) return cb(state.geo);
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem('ra-geo') || 'null'); } catch (e) { saved = null; }
  if (saved && typeof saved.lat === 'number' && typeof saved.lon === 'number') { state.geo = saved; return cb(state.geo); }
  if (!navigator.geolocation) { state.geo = CAIRO; toast(t('geo_fallback')); return cb(state.geo); }
  navigator.geolocation.getCurrentPosition(function (p) {
    state.geo = { lat: p.coords.latitude, lon: p.coords.longitude };
    try { localStorage.setItem('ra-geo', JSON.stringify(state.geo)); } catch (e) {}
    cb(state.geo);
  }, function () {
    state.geo = CAIRO;
    toast(t('geo_fallback')); // fallback center
    cb(state.geo);
  }, { timeout: 8000 });
}

function applyFilters() {
  var f = state.filters;
  var q = f.q.trim().toLowerCase();
  var list = state.receivers.filter(function (r) {
    if (f.onlineOnly && !r.online && !r.lastSeen) return false;
    if (f.httpsOnly && !r.https) return false;
    if (state.geo && r.gpsCoords) r.dist = havKm(state.geo, { lat: r.gpsCoords[0], lon: r.gpsCoords[1] }); else r.dist = null;
    if (f.band !== 'all' && (r.band || t('no_band')) !== f.band) return false;
    if (f.freeOnly && !(r.maxUsers > 0 && r.users < r.maxUsers)) return false;
    if (f.minSnr > 0 && !(r.snr != null && r.snr >= f.minSnr)) return false;
    if (q) {
      var hay = (r.name + ' ' + r.url + ' ' + r.band + ' ' + r.loc + ' ' + r.antenna).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    var rxType = f.rxType || 'all';
    if (rxType !== 'all') {
      if (rxType === 'kiwi' && r.type !== 'kiwi') return false;
      if (rxType === 'websdr' && r.type !== 'websdr') return false;
      if (rxType === 'owrx' && r.type !== 'owrx') return false;
    }
    return true;
  });
  list.sort(function (a, b) {
    if (a.online !== b.online) return a.online ? -1 : 1;
    if (!a.lastSeen !== !b.lastSeen) return a.lastSeen ? -1 : 1;
    if (f.sort === 'name') return a.name.localeCompare(b.name, state.lang);
    if (f.sort === 'near') {
      var da = a.dist == null ? Infinity : a.dist;
      var db = b.dist == null ? Infinity : b.dist;
      return da - db;
    }
    if (f.sort === 'free') return (b.maxUsers - b.users) - (a.maxUsers - a.users);
    if (f.sort === 'users') return a.users - b.users;
    var sa = a.snr == null ? -1 : a.snr;
    var sb = b.snr == null ? -1 : b.snr;
    return sb - sa;
  });
  return list;
}

function lastSeenText(r) {
  return t('rx_last_seen').replace('{t}', new Date(r.lastSeen).toLocaleString(state.lang === 'en' ? 'en-GB' : 'ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }));
}
function cardRx(r) {
  var cls = 'card' + (r.online ? '' : ' off');
  var snr = r.snr == null ? '—' : r.snr + ' dB';
  var users = r.users + '/' + (r.maxUsers || '?');
  var chips = '';
  if (r.band) chips += '<span class="chip">' + esc(r.band) + '</span>';
  if (r.loc) chips += '<span class="chip">' + esc(r.loc) + '</span>';
  if (r.gps) chips += '<span class="chip gps">GPS</span>';
  if (r.dist != null) chips += '<span class="chip">' + fmtNum(r.dist) + ' km</span>';
  if (r.lastSeen) chips += '<span class="chip maybe">' + esc(lastSeenText(r)) + '</span>';
  var action = receiverAction(r);
  if (nativeKiwiAllowed(r)) {
    action = '<button class="open kiwi-ws" type="button" data-url="' + esc(r.url) + '" data-name="' + esc(r.name) + '">' + esc(t('kiwi_audio')) + '</button>' + action;
  }
  return '<article class="' + cls + '">' +
    '<div class="card-head"><span class="dot ' + (r.online ? 'on' : 'off') + '"></span>' +
    '<h3>' + esc(r.name) + '</h3><span class="chip receiver-provider">' + esc(receiverProfile(r.type,r.url).label) + '</span></div>' +
    (chips ? '<div class="chips">' + chips + '</div>' : '') +
    '<div class="meta"><span>' + users + '</span><span class="snr">SNR ' + snr + '</span></div>' +
    (r.antenna ? '<div class="meta antenna" title="' + esc(r.antenna) + '">' + esc(r.antenna) + '</div>' : '') +
    action +
    '</article>';
}

function renderSDR() {
  renderDirectReceivers();
  var grid = $('grid-sdr');
  if (!state.receivers.length) {
    grid.innerHTML = '<div class="empty">' + esc(t('no_data')) + '</div>';
    $('count-sdr').textContent = '';
    return;
  }
  var list = applyFilters();
  $('count-sdr').textContent = t('results').replace('{n}', fmtNum(list.length));
  grid.innerHTML = list.length ? list.map(cardRx).join('')
    : '<div class="empty">' + esc(t('no_match')) + '</div>';
}

/* ================= WSPR observed propagation ================= */

var WSPR_BAND_LABELS = { '-1': '2200m', 0: '630m', 1: '160m', 3: '80m', 5: '60m', 7: '40m', 10: '30m', 14: '20m', 18: '17m', 21: '15m', 24: '12m', 28: '10m', 27: '11m', 40: '8m', 50: '6m', 70: '4m', 144: '2m', 430: '70cm', 432: '70cm', 1296: '23cm' };

function wsprBandLabel(b) {
  var key = Number(b);
  return WSPR_BAND_LABELS[key] || (key + ' MHz');
}

function renderWspr() {
  var panel = $('wspr-panel');
  if (!panel || !state.wspr) return;
  panel.hidden = false;
  var bands = state.wspr.bands || [];
  $('wspr-bands').innerHTML = bands.slice(0, 12).map(function (b) {
    return '<span class="chip wspr-band"><b>' + esc(wsprBandLabel(b.band)) + '</b> ' + esc(fmtNum(b.c)) + ' · ↑ ' + esc(fmtNum(b.max_km)) + ' km</span>';
  }).join('');
  var top = state.wspr.top || [];
  $('wspr-top').innerHTML = top.map(function (s) {
    var path = esc(s.tx) + (s.tx_loc ? ' (' + esc(s.tx_loc) + ')' : '') + ' → ' + esc(s.rx) + (s.rx_loc ? ' (' + esc(s.rx_loc) + ')' : '');
    return '<div class="eibi-row"><span>' + path + '</span><span class="snr">' + esc(fmtNum(s.km)) + ' km · ' + esc(wsprBandLabel(s.band)) + '</span></div>';
  }).join('');
  if (state.wspr.updated) $('wspr-updated').textContent = t('updated_at') + ': ' + fmtDate(state.wspr.updated);
}

function loadWspr() {
  return fetchJSON('data/wspr.json').then(function (data) {
    if (data && Array.isArray(data.bands) && data.bands.length) {
      state.wspr = data;
      renderWspr();
    }
  }).catch(function (e) {
    console.warn('wspr snapshot:', e);
  });
}

/* ================= WebSDR / OpenWebRX directories ================= */

function webSdrCard(r) {
  var action = receiverAction(r);
  if (nativeOpenWebRxAllowed(r)) action = '<button class="open owrx-native" type="button" data-url="' + esc(r.url) + '" data-name="' + esc(r.name) + '">' + esc(t('direct_start')) + '</button>' + action;
  return '<article class="card">' +
    '<div class="card-head"><h3>' + esc(r.name) + '</h3></div>' +
    (r.loc ? '<div class="chips"><span class="chip">' + esc(r.loc) + '</span></div>' : '') +
    action +
    '</article>';
}

function applyWebFilters(list) {
  var f = state.filters;
  var q = f.q.trim().toLowerCase();
  var rxType = f.rxType || 'all';
  return (list || []).filter(function (r) {
    if (f.httpsOnly && !r.https) return false;
    if (rxType !== 'all' && r.type !== rxType) return false;
    if (q) {
      var hay = (r.name + ' ' + (r.loc || '') + ' ' + r.url).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  }).sort(function (a, b) {
    var ha = a.https ? 1 : 0, hb = b.https ? 1 : 0;
    return hb - ha || a.name.localeCompare(b.name, state.lang);
  });
}

function renderWebSdrGrid(gridId, countId, panelId, list, kind) {
  var grid = $(gridId);
  var panel = $(panelId);
  if (!grid || !panel) return;
  if (!list || !list.length) { panel.hidden = true; return; }
  panel.hidden = false;
  var filtered = applyWebFilters(list);
  var limit = state.webLimits[kind];
  $(countId).textContent = t('results').replace('{n}', fmtNum(filtered.length));
  if (!filtered.length) { grid.innerHTML = '<div class="empty">' + esc(t('no_match')) + '</div>'; return; }
  grid.innerHTML = filtered.slice(0, limit).map(webSdrCard).join('') +
    (filtered.length > limit
      ? '<div class="more-wrap"><button class="btn ghost web-more" type="button" data-more-kind="' + esc(kind) + '">' + esc(t('more_rx').replace('{n}', fmtNum(filtered.length - limit))) + '</button></div>'
      : '');
}

function renderWebSdrs() {
  renderDirectReceivers();
  if (!state.webSdrs) return;
  renderWebSdrGrid('grid-websdr', 'websdr-count', 'websdr-panel', state.webSdrs.websdr, 'websdr');
  renderWebSdrGrid('grid-owrx', 'owrx-count', 'owrx-panel', state.webSdrs.openwebrx, 'owrx');
}

function loadWebSdrs() {
  return fetchJSON('data/web_sdrs.json').then(function (data) {
    if (data && (Array.isArray(data.websdr) || Array.isArray(data.openwebrx))) {
      (data.websdr || []).forEach(function (r) { r.type = 'websdr'; });
      (data.openwebrx || []).forEach(function (r) { r.type = 'owrx'; });
      state.webSdrs = data;
      renderWebSdrs();
      sdrRenderChoices();
      renderMap();
    }
  }).catch(function (e) {
    console.warn('web sdrs snapshot:', e);
  });
}

function renderSatnogs() {
  if (!state.satnogs) return;
  renderWebSdrGrid('grid-satnogs', 'satnogs-count', 'satnogs-panel', state.satnogs.stations, 'satnogs');
}

function loadSatnogs() {
  return fetchJSON('data/satnogs.json').then(function (data) {
    if (data && Array.isArray(data.stations)) {
      data.stations.forEach(function (r) { r.type = 'satnogs'; });
      state.satnogs = data;
      renderSatnogs();
      sdrRenderChoices();
      renderMap();
    }
  }).catch(function (e) {
    console.warn('satnogs snapshot:', e);
  });
}



/* ================= space weather ================= */

function loadSpace() {
  fetchJSON('data/space_weather.json').then(function (d) {
    if (d && (d.kp != null || d.f107 != null)) { state.space = d; renderSpace(); }
  }).catch(function () {});
  fetchJSON('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json').then(function (rows) {
    if (!Array.isArray(rows) || !rows.length) return;
    for (var i = rows.length - 1; i >= 0; i--) {
      var v = rows[i] && (rows[i].kp_index != null ? rows[i].kp_index : rows[i].estimated_kp);
      if (v != null) {
        if (!state.space) state.space = {};
        state.space.kp = Number(v);
        state.space.updated = new Date().toISOString();
        renderSpace();
        return;
      }
    }
  }).catch(function () {});
}

function renderSpace() {
  var p = $('space-panel');
  if (!state.space) { p.hidden = true; return; }
  p.hidden = false;
  $('space-upd').textContent = t('updated_at') + ': ' + fmtDate(state.space.updated);
  var vals = '';
  var kpVal = Number(state.space.kp);
  var f107Val = Number(state.space.f107);
  if (state.space.kp != null && isFinite(kpVal)) vals += '<span class="chip">Kp ' + kpVal + '</span>';
  if (state.space.f107 != null && isFinite(f107Val)) vals += '<span class="chip">F10.7 ' + f107Val + ' sfu</span>';
  $('space-values').innerHTML = vals;
  var kp = state.space.kp;
  var cond = kp == null ? '' : (kp < 4 ? t('cond_good') : (kp < 6 ? t('cond_unstable') : t('cond_storm')));
  $('space-cond').textContent = cond;
  maybeSpaceAlert();
  renderSpaceAlertBtn();
}

/* ================= band-condition alerts ================= */

var SPACE_ALERT_KEY = 'ra-space-alerts';
var SPACE_LAST_KP = 'ra-space-last-kp';

function spaceAlertsEnabled() {
  try { return localStorage.getItem(SPACE_ALERT_KEY) === '1'; } catch (e) { return false; }
}

function renderSpaceAlertBtn() {
  var btn = $('space-alert-btn');
  if (!btn) return;
  var supported = 'Notification' in window;
  btn.hidden = !supported;
  if (!supported) return;
  var enabled = spaceAlertsEnabled();
  btn.textContent = enabled ? '🔔' : '🔕';
  btn.classList.toggle('active', enabled);
}

function notifySpace(title, body, fallbackToast) {
  var ok = false;
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      var n = new Notification(title, { body: body, icon: 'icons/icon-192.png', tag: 'ra-space', lang: state.lang });
      n.onclick = function () { try { window.focus(); n.close(); } catch (e) {} };
      ok = true;
    } catch (e) {}
  }
  if (!ok) toast(fallbackToast);
}

function maybeSpaceAlert() {
  var kp = state.space && state.space.kp;
  if (kp == null) return;
  var last = null;
  try { last = Number(localStorage.getItem(SPACE_LAST_KP)); } catch (e) {}
  try { localStorage.setItem(SPACE_LAST_KP, String(kp)); } catch (e) {}
  if (!spaceAlertsEnabled() || last == null || !isFinite(last) || last === kp) return;
  var opened = last >= 4 && kp < 4;
  var storm = last < 5 && kp >= 5;
  if (!opened && !storm) return;
  if (opened) {
    notifySpace(t('alert_open_title'), t('alert_open_body').replace('{kp}', kp), t('alert_toast_open').replace('{kp}', kp));
  } else {
    notifySpace(t('alert_storm_title'), t('alert_storm_body').replace('{kp}', kp), t('alert_toast_storm').replace('{kp}', kp));
  }
}

function toggleSpaceAlerts() {
  if (!('Notification' in window)) { toast(t('alert_unsupported')); return; }
  var enabling = !spaceAlertsEnabled();
  if (!enabling) {
    try { localStorage.setItem(SPACE_ALERT_KEY, '0'); } catch (e) {}
    renderSpaceAlertBtn();
    toast(t('alert_off'));
    return;
  }
  if (Notification.permission === 'default') {
    Notification.requestPermission().then(function () {
      try { localStorage.setItem(SPACE_ALERT_KEY, '1'); } catch (e) {}
      renderSpaceAlertBtn();
      toast(t('alert_on'));
    }).catch(function () {});
    return;
  }
  try { localStorage.setItem(SPACE_ALERT_KEY, '1'); } catch (e) {}
  renderSpaceAlertBtn();
  toast(t('alert_on'));
}

/* ================= EIBI on-air ================= */

function loadEibi() {
  fetchJSON('data/eibi.json').then(function (d) {
    if (d && Array.isArray(d.rows) && d.rows.length) { state.eibi = d.rows; renderEibi(); kiwiRenderEibiHint(); kiwiRenderProp(); }
  }).catch(function () {});
}

function eibiRow(x) {
  var freq = (x.f / 1000).toFixed(3) + ' MHz';
  return '<div class="eibi-row"><span class="eibi-time">' + esc(x.s + '–' + x.e + ' UTC') + '</span><strong>' + freq + '</strong><span class="eibi-name">' + esc(x.n || '') + '</span></div>';
}

function renderEibi() {
  var p = $('eibi-panel');
  if (!p) return;
  if (!state.eibi.length) { p.hidden = true; return; }
  p.hidden = false;
  var q = state.eibiQ.trim().toLowerCase();
  var band = state.eibiBand;
  var rows = state.eibi.filter(function (x) {
    if (band !== 'all') {
      var freq = x.f / 1000;
      if (band === '120' && (freq < 2300 || freq >= 2495)) return false;
      if (band === '90' && (freq < 3200 || freq >= 3400)) return false;
      if (band === '75' && (freq < 3900 || freq >= 4000)) return false;
      if (band === '60' && (freq < 4750 || freq >= 5060)) return false;
      if (band === '49' && (freq < 5900 || freq >= 6200)) return false;
      if (band === '41' && (freq < 7200 || freq >= 7600)) return false;
      if (band === '31' && (freq < 9400 || freq >= 9900)) return false;
      if (band === '25' && (freq < 11600 || freq >= 12100)) return false;
      if (band === '22' && (freq < 13570 || freq >= 13870)) return false;
      if (band === '19' && (freq < 15100 || freq >= 15800)) return false;
      if (band === '16' && (freq < 17480 || freq >= 17900)) return false;
      if (band === '15' && (freq < 18900 || freq >= 19020)) return false;
      if (band === '13' && (freq < 21450 || freq >= 21850)) return false;
      if (band === '11' && (freq < 25600 || freq >= 26100)) return false;
    }
    if (!q) return true;
    return ((x.n || '') + ' ' + x.f).toLowerCase().indexOf(q) !== -1;
  });
  $('eibi-count').textContent = fmtNum(rows.length) + ' ' + t('onair');
  var html = rows.slice(0, 60).map(eibiRow).join('');
  if (rows.length > 60) html += '<div class="hint" style="text-align:center">' + esc(t('more_eibi')) + '</div>';
  $('eibi-list').innerHTML = html || ('<div class="hint">' + esc(t('no_match')) + '</div>');
}




var sdrCurrentReceiver = null;
var sdrFrameTimer = null;
var sdrFrameGeneration = 0;
function receiverRows() {
  return receiverCatalog({kiwi:state.receivers,websdr:state.webSdrs && state.webSdrs.websdr,
    owrx:state.webSdrs && state.webSdrs.openwebrx,satnogs:state.satnogs && state.satnogs.stations});
}
function receiverAction(r) {
  if (!validateReceiverUrl(r.url)) return '';
  return '<button class="open play-sdr" type="button" data-url="' + esc(r.url) + '" data-name="' + esc(r.name) + '" data-type="' + esc(r.type || 'unknown') + '">' + esc(t('sdr_open_workspace')) + '</button>';
}
function sdrRenderChoices() {
  var select = $('sdr-receiver');
  if (!select) return;
  var rows = receiverRows();
  select.innerHTML = rows.map(function (r) {
    return '<option value="' + esc(r.key) + '">' + esc(receiverProfile(r.type,r.url).label + ' · ' + (r.name || r.url)) + '</option>';
  }).join('');
  if (sdrCurrentReceiver) select.value = sdrCurrentReceiver.key;
  ['sdr-prev','sdr-next'].forEach(function (id) { if ($(id)) $(id).disabled = rows.length < 2; });
}
function sdrStopFrame() {
  sdrFrameGeneration++;
  if (sdrFrameTimer) { clearTimeout(sdrFrameTimer);sdrFrameTimer = null; }
  var frame = $('sdr-frame');
  if (frame) {
    frame.onload = null;frame.onerror = null;
    frame.removeAttribute('srcdoc');
    frame.src = 'about:blank';
  }
}
function sdrStartFrame() {
  sdrStopFrame();
  if (!sdrCurrentReceiver) return;
  var profile = receiverProfile(sdrCurrentReceiver.type,sdrCurrentReceiver.url);
  var frame = $('sdr-frame'), status = $('sdr-status');
  frame.hidden = profile.transport !== 'embed';
  $('sdr-reload').disabled = profile.transport !== 'embed';
  $('sdr-frame-fallback').hidden = profile.transport === 'embed';
  $('sdr-frame-fallback').textContent = t(profile.transport === 'embed' ? 'sdr_frame_wait' : profile.reason);
  if (profile.transport !== 'embed') { status.textContent = t('sdr_external_ready');return; }
  // A fresh browsing context makes reload reliable even with a fragment URL.
  // Reusing a frame after about:blank can race a same-document navigation.
  var previousFrame = frame;
  frame = previousFrame.cloneNode(false);
  frame.removeAttribute('src');
  frame.removeAttribute('srcdoc');
  var generation = sdrFrameGeneration;
  status.textContent = t('sdr_loading');
  frame.title = t('sdr_frame_title') + ': ' + (sdrCurrentReceiver.name || profile.label);
  frame.onload = function () {
    if (generation !== sdrFrameGeneration) return;
    if (sdrFrameTimer) { clearTimeout(sdrFrameTimer);sdrFrameTimer = null; }
    status.textContent = t('sdr_loaded');
    // Cross-origin load events cannot establish rendering, permission or audio.
    $('sdr-frame-fallback').hidden = false;
  };
  frame.onerror = function () {
    if (generation !== sdrFrameGeneration) return;
    status.textContent = t('sdr_frame_wait');$('sdr-frame-fallback').hidden = false;
  };
  sdrFrameTimer = setTimeout(function () {
    if (generation !== sdrFrameGeneration) return;
    status.textContent = t('sdr_frame_wait');$('sdr-frame-fallback').hidden = false;
  },15000);
  frame.src = sdrCurrentReceiver.url;
  previousFrame.replaceWith(frame);
}
function openSDR(url, name, type) {
  var row = resolveCatalogReceiver(url,type,receiverRows());
  if (!row) { toast(t('sdr_invalid'));return; }
  if ($('dm-am')) $('dm-am').hidden = true;
  closeKiwiAudio();
  closeOpenWebRx();
  var fm = $('audio');if (fm && typeof fm.pause === 'function') fm.pause();
  sdrCurrentReceiver = row;
  ['sdr-toolbar','sdr-provider','sdr-status','sdr-fullscreen'].forEach(function (id) { if ($(id)) $(id).hidden = false; });
  var profile = receiverProfile(row.type,row.url);
  $('sdr-modal-name').textContent = row.name || name || profile.label;
  $('sdr-open-ext').href = row.url;
  $('sdr-protocol').textContent = profile.label;
  $('sdr-provider-hint').textContent = t(profile.reason);
  $('sdr-capabilities').innerHTML = profile.features.map(function (key) { return '<span class="chip">' + esc(t(key)) + '</span>'; }).join('');
  $('sdr-native').hidden = row.type !== 'kiwi';
  $('sdr-native').disabled = !nativeKiwiAllowed(row);
  $('sdr-native').title = nativeKiwiAllowed(row) ? t('sdr_native') : t('sdr_unavailable_native');
  if ($('sdr-modal').hidden) previousSDRFocus = document.activeElement;
  $('sdr-modal').hidden = false;
  sdrRenderChoices();sdrStartFrame();
  $('sdr-modal-close').focus();
}
function sdrNavigate(direction) {
  var rows = receiverRows();
  if (!rows.length) return;
  var index = rows.findIndex(function (r) { return sdrCurrentReceiver && r.key === sdrCurrentReceiver.key; });
  index = index < 0 ? 0 : (index + (direction < 0 ? -1 : 1) + rows.length) % rows.length;
  openSDR(rows[index].url,rows[index].name,rows[index].type);
}
function closeSDR() {
  sdrStopFrame();
  $('sdr-modal').hidden = true;
  if (previousSDRFocus && typeof previousSDRFocus.focus === 'function') previousSDRFocus.focus();
  previousSDRFocus = null;
}

/* ================= One-tap SDR resume: last working receiver ================= */
// The SDR tab chip (button#sdr-resume) reopens the most recently verified
// native receiver — Kiwi or OpenWebRX — with its saved settings, so the
// second tap after opening the tab starts audio directly. Only a receiver
// that produced real non-silent PCM in this browser becomes the resume
// target; a retune must confirm with fresh PCM before it overwrites the
// saved settings (same rule as Kiwi SDR-4C).
function sdrResumeTarget() {
  var kiwi = kiwiLastReceiver && kiwiSocketAddress(kiwiLastReceiver.url) ? kiwiLastReceiver : null;
  var owrx = owrxLastReceiver && validateReceiverUrl(owrxLastReceiver.url) ? owrxLastReceiver : null;
  if (!kiwi) return owrx ? {kind:'owrx',record:owrx} : null;
  if (!owrx) return {kind:'kiwi',record:kiwi};
  var kiwiAt = Number.isFinite(kiwi.savedAt) ? kiwi.savedAt : 0;
  var owrxAt = Number.isFinite(owrx.savedAt) ? owrx.savedAt : 0;
  return owrxAt > kiwiAt ? {kind:'owrx',record:owrx} : {kind:'kiwi',record:kiwi};
}
function sdrResumeLabel(target) {
  var frequencyKhz = target.kind === 'kiwi' ? target.record.frequency : target.record.frequency / 1000;
  return '▶ ' + t('sdr_resume') + ' — ' + (target.record.name || target.record.url) + ' · ' + frequencyKhz.toFixed(3) + ' kHz';
}
function renderSdrResumeChip() {
  var chip = $('sdr-resume');
  if (!chip) return;
  var target = sdrResumeTarget();
  if (!target) { chip.hidden = true; chip.textContent = ''; return; }
  chip.hidden = false;
  chip.textContent = sdrResumeLabel(target);
}
function sdrResumeOpen() {
  var target = sdrResumeTarget();
  if (!target) return false;
  if (target.kind === 'kiwi') { kiwiRestoreSession(); return true; }
  owrxResumeTune = {frequency:target.record.frequency,mode:target.record.mode,profileId:target.record.profileId || null};
  openOpenWebRx(target.record.url,target.record.name);
  return true;
}


/* ================= Direct receiver candidates and OpenWebRX audio ================= */
var directSessionResults = new Map();
var directAudioChecks = new Map();
var directLimit = 24;
var owrxClient = null;
var owrxAudioCtx = null;
var owrxGain = null;
var owrxNextTime = 0;
var owrxSources = new Set();
var owrxSession = 0;
var owrxReceiver = null;
var owrxConfig = null;
var owrxConfigKey = '';
var owrxDeadline = null;
var owrxWatchdog = null;
var owrxLastAudio = 0;
var owrxLastWaterfallAt = 0;
var owrxPendingTune = null;
var owrxPreferredProfile = null;
var owrxProfileSelected = false;
var owrxExpectedProfile = null;
var owrxPreviousFocus = null;
var owrxFailActive = null;
var OWRX_SETTINGS_KEY = 'ra-owrx-session-v1';
var owrxLastReceiver = null;
var owrxTuneAwaitingAudio = false;
var owrxResumeTune = null;
var owrxStats = {frames:0,samples:0,nonZeroSamples:0,sampleRate:0,signalDbm:null,verifiedAt:null,fftFrames:0,waterfallFrames:0};
var OWRX_ANALOG_MODES = ['am','nfm','wfm','usb','lsb','cw'];
function directResultKey(type,url) { return type + '|' + validateReceiverUrl(url); }
function loadReceiverAudioChecks() {
  // Historical evidence is optional and fetched only after the SDR module boots.
  return fetchJSON('data/receiver_audio_checks.json').then(function (data) {
    if (!data || data.version !== 1 || typeof data.checked_at !== 'string' || !Number.isFinite(Date.parse(data.checked_at)) || !Array.isArray(data.checks) || data.checks.length > 1000) return;
    var next = new Map();
    data.checks.forEach(function (check) {
      if (!check || ['kiwi','owrx'].indexOf(check.type) === -1 || check.status !== 'verified') return;
      var url = validateReceiverUrl(check.url), at = Date.parse(check.checked_at);
      if (!url || typeof check.checked_at !== 'string' || !Number.isFinite(at) || at <= 0 || !['frames','nonZeroSamples','sampleRate'].every(function (key) { return Number.isFinite(check[key]) && check[key] > 0; })) return;
      var key = directResultKey(check.type,url), old = next.get(key);
      if (!old || old.timestamp < at) next.set(key,{at:new Date(at).toISOString(),timestamp:at,profileId:typeof check.profile_id === 'string' && check.profile_id.length <= 256 && check.profile_id.indexOf('|') !== -1 ? check.profile_id : null});
    });
    directAudioChecks = next;
    renderDirectReceivers();
  }).catch(function () { /* Optional evidence never blocks receiver discovery. */ });
}
function directMarkVerified(type,url) {
  var key = directResultKey(type,url), old = directSessionResults.get(key);
  if (old && old.status === 'verified') return old.at;
  var at = new Date().toISOString();
  directSessionResults.set(key,{status:'verified',at:at});
  renderDirectReceivers();
  return at;
}
function directMarkFailed(type,url) {
  var key = directResultKey(type,url), old = directSessionResults.get(key);
  if (!old || old.status !== 'verified') directSessionResults.set(key,{status:'failed',at:new Date().toISOString()});
  renderDirectReceivers();
}
function renderDirectReceivers() {
  var grid = $('grid-direct');
  if (!grid) return;
  var rows = receiverRows(), q = String(state.filters.q || '').trim().toLowerCase();
  var onlyVerified = $('direct-only-verified') && $('direct-only-verified').checked;
  rows = rows.filter(function (r) {
    if (!nativeKiwiAllowed(r) && !nativeOpenWebRxAllowed(r)) return false;
    if (state.filters.rxType && state.filters.rxType !== 'all' && state.filters.rxType !== r.type) return false;
    if (q && (r.name + ' ' + (r.loc || '') + ' ' + r.url).toLowerCase().indexOf(q) === -1) return false;
    var result = directSessionResults.get(r.key);
    return !onlyVerified || result && result.status === 'verified';
  });
  var owrx = rows.filter(function (r) { return r.type === 'owrx'; });
  var kiwiHttps = rows.filter(function (r) { return r.type === 'kiwi' && /^https:/i.test(r.url); });
  var kiwiHttp = rows.filter(function (r) { return r.type === 'kiwi' && !/^https:/i.test(r.url); }).sort(function (a,b) {
    return Number(/cyprus/i.test(b.name + ' ' + b.loc)) - Number(/cyprus/i.test(a.name + ' ' + a.loc));
  });
  var mixed = owrx.concat(kiwiHttps, kiwiHttp);
  mixed.sort(function (a,b) {
    var ar = directSessionResults.get(a.key), br = directSessionResults.get(b.key);
    var aZeroQuota = a.type === 'owrx' || /^https:/i.test(a.url);
    var bZeroQuota = b.type === 'owrx' || /^https:/i.test(b.url);
    return Number(!!br && br.status === 'verified') - Number(!!ar && ar.status === 'verified') ||
      Number(bZeroQuota) - Number(aZeroQuota) ||
      Number(directAudioChecks.has(b.key)) - Number(directAudioChecks.has(a.key));
  });
  grid.innerHTML = mixed.slice(0,directLimit).map(function (r) {
    var result = directSessionResults.get(r.key);
    // Keys include the canonical full URL and provider from the current catalog.
    var historical = directAudioChecks.get(r.key);
    var status = result ? result.status : 'candidate';
    var label = t(status === 'verified' ? 'direct_verified' : status === 'failed' ? 'direct_failed' : 'direct_candidate');
    return '<article class="card direct-card" data-native-status="' + status + '" data-receiver-url="' + esc(r.url) + '">' +
      '<div class="card-head"><span class="chip">' + esc(receiverProfile(r.type,r.url).label) + '</span><h3>' + esc(r.name || r.url) + '</h3></div>' +
      (r.lastSeen ? '<p class="direct-session-state">' + esc(lastSeenText(r)) + '</p>' : '') +
      '<p class="direct-session-state">' + esc(label) + (result ? ' <time datetime="' + esc(result.at) + '">' + esc(new Date(result.at).toLocaleTimeString(state.lang)) + '</time>' : '') + '</p>' +
      (historical ? '<p class="direct-session-state" data-audio-history="verified">' + esc(t('direct_previous_test')) + ' · <time datetime="' + esc(historical.at) + '">' + esc(new Date(historical.at).toLocaleString(state.lang)) + '</time></p>' : '') +
      '<button class="open ' + (r.type === 'kiwi' ? 'kiwi-ws' : 'owrx-native') + '" type="button" data-url="' + esc(r.url) + '" data-name="' + esc(r.name) + '" data-type="' + r.type + '">' + esc(t('direct_start')) + '</button></article>';
  }).join('') || '<p class="empty">' + esc(t('direct_empty')) + '</p>';
  if ($('direct-count')) $('direct-count').textContent = fmtNum(rows.length);
  if ($('direct-more')) $('direct-more').hidden = mixed.length <= directLimit;
  renderSdrResumeChip();
}
function owrxArmAudioDeadline() {
  if (owrxDeadline) clearTimeout(owrxDeadline);
  if (!owrxFailActive) return;
  var session = owrxSession, fail = owrxFailActive;
  owrxDeadline = setTimeout(function () { if (session === owrxSession) fail('audio_timeout'); },30000);
}
function owrxSetStatus(key,detail) {
  $('owrx-status').textContent = t(key) + (detail ? ' · ' + detail : '');
}
// Raw OpenWebRX failure codes used to leak into the status line after the
// localized text ("الاتصال لم يكتمل · audio_locked"). Every code the client
// or the local deadline can produce maps to a localized STR_SDR string;
// unknown codes fall back to the generic failure text, never the raw code.
var OWRX_ERROR_KEYS = {timeout:'owrx_err_timeout',audio_locked:'owrx_err_audio_locked',
  audio_unavailable:'owrx_err_audio_unavailable',audio_decode:'owrx_err_audio_decode',
  connection_failed:'owrx_err_connection_failed',connection_closed:'owrx_err_connection_closed',
  connection_error:'owrx_err_connection_error',invalid_receiver:'owrx_err_invalid_receiver',
  protocol_error:'owrx_err_protocol_error',capacity:'owrx_err_capacity',sdr_error:'owrx_err_sdr_error',
  unsupported_codec:'owrx_err_unsupported_codec',unsupported_mode:'owrx_err_unsupported_mode'};
function owrxErrorKey(code) {
  if (code === 'audio_timeout' || code === 'no_audio') return 'owrx_no_audio';
  return OWRX_ERROR_KEYS[code] || 'owrx_failed';
}
function owrxSetControls(enabled) {
  ['owrx-freq','owrx-mode','owrx-down','owrx-up'].forEach(function (id) { if ($(id)) $(id).disabled = !enabled; });
}
function owrxRange() {
  if (!owrxConfig || !Number.isFinite(owrxConfig.center_freq) || !Number.isFinite(owrxConfig.samp_rate) || owrxConfig.samp_rate <= 0) return null;
  return {min:owrxConfig.center_freq - owrxConfig.samp_rate / 2,max:owrxConfig.center_freq + owrxConfig.samp_rate / 2};
}
function owrxUpdateSession() {
  var hz = Number($('owrx-freq').value) * 1000;
  $('owrx-session').textContent = (Number.isFinite(hz) ? (hz / 1000000).toFixed(6) + ' MHz · ' : '') +
    $('owrx-mode').value.toUpperCase() + (owrxStats.sampleRate ? ' · ' + owrxStats.sampleRate + ' Hz PCM' : '');
}
function owrxApplyConfig(config) {
  owrxConfig = config;
  var modes = Array.isArray(config.modes) ? config.modes.filter(function (mode) { return OWRX_ANALOG_MODES.indexOf(mode) !== -1; }) : OWRX_ANALOG_MODES;
  var oldMode = $('owrx-mode').value;
  $('owrx-mode').innerHTML = modes.map(function (mode) { return '<option value="' + mode + '">' + mode.toUpperCase() + '</option>'; }).join('');
  if (modes.indexOf(oldMode) !== -1) $('owrx-mode').value = oldMode;
  var range = owrxRange();
  if (!range) { owrxSetControls(false);return; }
  var profileId = config.sdr_id !== undefined && config.profile_id !== undefined ? config.sdr_id + '|' + config.profile_id : config.profile_id;
  if (owrxExpectedProfile && String(profileId) !== owrxExpectedProfile) { owrxSetControls(false);return; }
  if (owrxExpectedProfile === String(profileId)) owrxExpectedProfile = null;
  var key = [config.sdr_id,config.profile_id,config.center_freq,config.samp_rate].join('|');
  var input = $('owrx-freq');
  input.min = (range.min / 1000).toFixed(3);input.max = (range.max / 1000).toFixed(3);
  $('owrx-range').textContent = (range.min / 1000).toFixed(3) + ' – ' + (range.max / 1000).toFixed(3) + ' kHz';
  if (owrxConfigKey !== key) {
    owrxArmAudioDeadline();owrxFlushAudio();owrxResetSpectrum();
    owrxConfigKey = key;
    var initial = Number.isFinite(config.start_freq) ? config.start_freq : config.center_freq + (Number(config.start_offset_freq) || 0);
    var mode = modes.indexOf(config.start_mod) !== -1 ? config.start_mod : modes[0];
    if (owrxPendingTune && (!owrxPendingTune.profileId || String(profileId) === owrxPendingTune.profileId) && modes.indexOf(owrxPendingTune.mode) !== -1 && owrxPendingTune.frequency >= range.min && owrxPendingTune.frequency <= range.max) {
      initial = owrxPendingTune.frequency;mode = owrxPendingTune.mode;owrxPendingTune = null;
    }
    if (owrxClient && !owrxClient.validTune(initial,mode)) initial = config.center_freq;
    input.value = (initial / 1000).toFixed(3);$('owrx-mode').value = mode;
    if (owrxClient) owrxClient.tune(initial,mode);
  }
  if (profileId !== undefined && Array.from($('owrx-profile').options).some(function (o) { return o.value === String(profileId); })) $('owrx-profile').value = String(profileId);
  owrxSetControls(modes.length > 0);owrxUpdateSession();
}
function owrxTune() {
  if (!owrxClient) return;
  var frequency = Math.round(Number($('owrx-freq').value) * 1000), range = owrxRange();
  if (!range || !Number.isFinite(frequency) || frequency < range.min || frequency > range.max || !owrxClient.tune(frequency,$('owrx-mode').value)) {
    owrxSetStatus('owrx_invalid');return;
  }
  if (owrxStats.verifiedAt) owrxTuneAwaitingAudio = true;
  owrxFlushAudio();owrxUpdateSession();
}
function owrxStepTune(direction) {
  var range = owrxRange(), step = Number($('owrx-step').value), frequency = Number($('owrx-freq').value);
  if (!range || !Number.isFinite(frequency) || [0.001,0.01,0.1,1,5,10].indexOf(step) === -1) return;
  $('owrx-freq').value = (Math.max(range.min / 1000,Math.min(range.max / 1000,frequency + direction * step))).toFixed(3);
  owrxTune();
}
function owrxResetSpectrum() {
  var spectrum = $('owrx-spectrum');
  if (spectrum) {
    var ctx = spectrum.getContext('2d');
    if (ctx) ctx.clearRect(0,0,spectrum.width,spectrum.height);
  }
  clearWaterfall($('owrx-waterfall'));
  owrxLastWaterfallAt = 0;
  if ($('owrx-spectrum-wrap')) $('owrx-spectrum-wrap').hidden = true;
  if ($('owrx-waterfall-wrap')) $('owrx-waterfall-wrap').hidden = true;
}
function owrxDrawSpectrum(values) {
  if (!(values instanceof Float32Array) || values.length < 2 || values.length > 65536) return;
  var canvas = $('owrx-spectrum'), ctx = canvas.getContext('2d');
  if (!ctx) return;
  var valid = false;
  for (var i = 0; i < values.length; i++) if (Number.isFinite(values[i])) { valid = true;break; }
  if (!valid) return;
  $('owrx-spectrum-wrap').hidden = false;
  owrxStats.fftFrames++;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.strokeStyle = getComputedStyle(canvas).color;ctx.lineWidth = 1.5;ctx.beginPath();
  for (var x = 0; x < canvas.width; x++) {
    var value = values[Math.min(values.length - 1,Math.floor(x * values.length / canvas.width))];
    var y = canvas.height * (1 - Math.max(0,Math.min(1,((Number.isFinite(value) ? value : -160) + 160) / 160)));
    if (x === 0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  }
  ctx.stroke();
  // The waterfall is intentionally absent until an actual receiver FFT
  // arrives. Bound drawing to ~10fps on mobile without generating samples.
  var now = Date.now();
  if (now - owrxLastWaterfallAt >= 95 && paintWaterfall($('owrx-waterfall'),values)) {
    owrxLastWaterfallAt = now;
    owrxStats.waterfallFrames++;
    $('owrx-waterfall-wrap').hidden = false;
  }
}
function owrxSyncGain() {
  if (!owrxGain || !owrxGain.gain) return;
  var audio = $('owrx-audio');
  var vol = audio && Number.isFinite(audio.volume) ? audio.volume : 0.8;
  owrxGain.gain.value = audio && audio.muted ? 0 : Math.max(0, Math.min(1, vol));
}
function owrxSyncAudioState() {
  var btn = $('owrx-enable-audio');
  var running = !!(owrxAudioCtx && owrxAudioCtx.state === 'running');
  if (btn) btn.hidden = !owrxAudioCtx || running;
  if (running && owrxStats.nonZeroSamples > 0) owrxSetStatus('owrx_live');
  else if (!running && owrxAudioCtx && owrxStats.nonZeroSamples > 0) owrxSetStatus('kiwi_tap_audio');
}
function owrxFlushAudio() {
  owrxSources.forEach(function (source) { try { source.onended = null;source.stop();source.disconnect(); } catch (e) {} });
  owrxSources.clear();owrxNextTime = 0;
}
function owrxFeedAudio(samples,sampleRate) {
  if (!owrxAudioCtx || !owrxGain || !samples.length || !Number.isFinite(sampleRate) || sampleRate < 1000 || sampleRate > 96000) return;
  if (owrxStats.sampleRate && owrxStats.sampleRate !== sampleRate) owrxFlushAudio();
  var buffer = owrxAudioCtx.createBuffer(1,samples.length,sampleRate), channel = buffer.getChannelData(0);
  for (var i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
  var source = owrxAudioCtx.createBufferSource();source.buffer = buffer;source.connect(owrxGain);
  if (owrxNextTime < owrxAudioCtx.currentTime || owrxNextTime > owrxAudioCtx.currentTime + 1) owrxNextTime = owrxAudioCtx.currentTime + 0.06;
  owrxSources.add(source);source.start(owrxNextTime);owrxNextTime += samples.length / sampleRate;
  source.onended = function () { owrxSources.delete(source);source.onended = null;try { source.disconnect(); } catch (e) {} };
}
function owrxStopSession(options) {
  var keepAudio = !!(options && options.keepAudio);
  owrxSession++;owrxFailActive = null;owrxFlushAudio();owrxResetSpectrum();
  if (owrxDeadline) { clearTimeout(owrxDeadline);owrxDeadline = null; }
  if (owrxWatchdog) { clearInterval(owrxWatchdog);owrxWatchdog = null; }
  if (owrxClient) { try { owrxClient.close(); } catch (e) {} owrxClient = null; }
  if ($('owrx-enable-audio')) $('owrx-enable-audio').hidden = true;
  var audio = $('owrx-audio');
  if (audio) { try { audio.pause();audio.srcObject = null; } catch (e) {} }
  if (owrxGain && typeof owrxGain.disconnect === 'function') { try { owrxGain.disconnect(); } catch (e) {} }
  if (owrxAudioCtx && owrxAudioCtx !== sdrAudioCtx) { try { owrxAudioCtx.close().catch(function () {}); } catch (e) {} }
  if (!keepAudio && owrxAudioCtx === sdrAudioCtx) sdrSuspendSharedAudio();
  owrxAudioCtx = null;owrxGain = null;owrxNextTime = 0;owrxSetControls(false);
}
function closeOpenWebRx(options) {
  var keepAudio = !!(options && options.keepAudio);
  stopFmSleepTimer();
  owrxStopSession({ keepAudio: keepAudio });
  if ($('owrx-modal')) $('owrx-modal').hidden = true;
  if (owrxPreviousFocus && owrxPreviousFocus.isConnected && typeof owrxPreviousFocus.focus === 'function') owrxPreviousFocus.focus();
  owrxPreviousFocus = null;
}
function stopReceivers() { closeOpenWebRx();closeKiwiAudio();closeSDR(); }
function openOpenWebRx(url,name) {
  var row = resolveCatalogReceiver(url,'owrx',receiverRows());
  if (!row || !nativeOpenWebRxAllowed(row)) { toast(t('owrx_unsupported'));return; }
  var previousTune = owrxReceiver && validateReceiverUrl(owrxReceiver.url) === row.url && owrxRange() ? {
    frequency:Math.round(Number($('owrx-freq').value) * 1000),mode:$('owrx-mode').value,
    profileId:$('owrx-profile').value
  } : null;
  if ($('owrx-modal').hidden) owrxPreviousFocus = document.activeElement;
  closeSDR();closeKiwiAudio({ keepAudio: true });owrxStopSession({ keepAudio: true });
  owrxPendingTune = previousTune;
  if (!owrxPendingTune && owrxResumeTune) { owrxPendingTune = owrxResumeTune; owrxResumeTune = null; }
  var historical = directAudioChecks.get(row.key);
  owrxPreferredProfile = !previousTune && historical ? historical.profileId : null;
  owrxProfileSelected = false;owrxExpectedProfile = null;
  var fm = $('audio');if (fm) fm.pause();
  owrxReceiver = row;owrxConfig = null;owrxConfigKey = '';
  owrxStats = {frames:0,samples:0,nonZeroSamples:0,sampleRate:0,signalDbm:null,verifiedAt:null,fftFrames:0,waterfallFrames:0};
  var session = owrxSession, failed = false;
  var audio = $('owrx-audio');
  $('owrx-modal-name').textContent = row.name || name || 'OpenWebRX';
  $('owrx-original').href = row.url;$('owrx-modal').hidden = false;
  $('owrx-profile').innerHTML = '<option value="">' + esc(t('owrx_no_profiles')) + '</option>';$('owrx-profile').disabled = true;
  $('owrx-range').textContent = '—';$('owrx-signal').textContent = '—';$('owrx-session').textContent = '—';
  owrxResetSpectrum();owrxSetStatus('owrx_wait_config');
  $('owrx-close').focus();
  function fail(code,detail) {
    if (session !== owrxSession || failed) return;
    failed = true;owrxStopSession({ keepAudio: true });
    directMarkFailed('owrx',row.url);
    var statusKey = code === 'audio_timeout' || code === 'no_audio' ? 'owrx_no_audio' : 'owrx_failed';
    var detailKey = owrxErrorKey(code);
    owrxSetStatus(statusKey,detailKey === statusKey ? '' : t(detailKey));
  }
  owrxFailActive = fail;
  var warmed = sdrWarmAudioContext();
  if (!warmed) { fail('audio_unavailable');return; }
  try {
    owrxAudioCtx = warmed;owrxGain = owrxAudioCtx.createGain();
    owrxSyncGain();
    owrxGain.connect(owrxAudioCtx.destination);
    if (audio) { try { audio.pause();audio.srcObject = null; } catch (e) {} }
    owrxAudioCtx.onstatechange = function () { if (session === owrxSession && !failed) owrxSyncAudioState(); };
    var resumed = owrxAudioCtx.resume();
    if (resumed && typeof resumed.then === 'function') resumed.then(function () { if (session === owrxSession && !failed) owrxSyncAudioState(); }, function () { if (session === owrxSession && !failed) owrxSyncAudioState(); });
    owrxSyncAudioState();
    owrxClient = new OpenWebRxClient({receiver:row,catalog:receiverRows(),
      onState:function (stateName) {
        if (session !== owrxSession || failed) return;
        if (stateName === 'connected') owrxSetStatus('owrx_wait_audio');
        if (stateName === 'closed') fail('connection_closed');
      },
      onConfig:function (config) { if (session === owrxSession && !failed) owrxApplyConfig(config); },
      onProfiles:function (profiles) {
        if (session !== owrxSession || failed || !Array.isArray(profiles)) return;
        $('owrx-profile').innerHTML = profiles.map(function (p) { return '<option value="' + esc(String(p.id)) + '">' + esc(p.name || String(p.id)) + '</option>'; }).join('');
        $('owrx-profile').disabled = profiles.length < 2;
        var preferred = owrxPendingTune ? owrxPendingTune.profileId : owrxPreferredProfile;
        if (!owrxProfileSelected && preferred && profiles.some(function (p) { return p.id === preferred; })) {
          owrxProfileSelected = true;owrxPreferredProfile = null;
          $('owrx-profile').value = preferred;
          var current = owrxConfig && owrxConfig.sdr_id + '|' + owrxConfig.profile_id;
          if (current !== preferred || !owrxRange()) {
            owrxExpectedProfile = preferred;owrxSetControls(false);
            owrxClient.selectProfile(preferred);
          }
        }
      },
      onPcm:function (samples,sampleRate) {
        if (session !== owrxSession || failed) return;
        try { owrxFeedAudio(samples,sampleRate); } catch (e) { fail('audio_decode');return; }
        owrxLastAudio = Date.now();owrxStats.frames++;owrxStats.samples += samples.length;owrxStats.sampleRate = sampleRate;
        for (var i = 0; i < samples.length; i++) if (samples[i] !== 0) owrxStats.nonZeroSamples++;
        if (owrxStats.nonZeroSamples > 0 && owrxAudioCtx && owrxAudioCtx.state === 'running') {
          if (owrxDeadline) { clearTimeout(owrxDeadline);owrxDeadline = null; }
          var alreadyVerified = !!owrxStats.verifiedAt;
          owrxStats.verifiedAt = directMarkVerified('owrx',row.url);
          if (!alreadyVerified || owrxTuneAwaitingAudio) {
            owrxTuneAwaitingAudio = false;
            if (owrxSaveSession()) renderSdrResumeChip();
          }
          if ($('owrx-enable-audio')) $('owrx-enable-audio').hidden = true;
          owrxSetStatus('owrx_live');
        } else if (owrxStats.nonZeroSamples > 0 && owrxAudioCtx && owrxAudioCtx.state !== 'running') {
          owrxSyncAudioState();
        }
        owrxUpdateSession();
      },
      onSmeter:function (dbm) {
        if (session !== owrxSession || failed || !Number.isFinite(dbm)) return;
        owrxStats.signalDbm = dbm;$('owrx-signal').textContent = dbm.toFixed(1) + ' dBm';
      },
      onFft:function (values) { if (session === owrxSession && !failed) owrxDrawSpectrum(values); },
      onError:fail
    });
    if (!owrxClient.connect() || failed || session !== owrxSession) return;
    owrxArmAudioDeadline();
    owrxWatchdog = setInterval(function () { if (owrxStats.frames > 0 && Date.now() - owrxLastAudio > 20000) fail('audio_timeout'); },5000);
  } catch (e) { fail('connection_error'); }
}
function owrxDiagnostics() {
  return Object.assign({contextState:owrxAudioCtx ? owrxAudioCtx.state : 'closed',receiver:owrxReceiver ? owrxReceiver.url : '',
    frequencyHz:Math.round(Number($('owrx-freq').value) * 1000),mode:$('owrx-mode').value,
    profiles:Array.from($('owrx-profile').options).map(function (o) { return {id:o.value,name:o.textContent}; })},owrxStats);
}
function owrxSaveSession() {
  if (!owrxReceiver) return false;
  var frequency = Math.round(Number($('owrx-freq').value) * 1000);
  var mode = $('owrx-mode').value;
  if (!Number.isFinite(frequency) || frequency < 1 || frequency > 1e11 || OWRX_ANALOG_MODES.indexOf(mode) === -1) return false;
  var profileId = null;
  if (owrxConfig && owrxConfig.sdr_id !== undefined && owrxConfig.profile_id !== undefined) profileId = owrxConfig.sdr_id + '|' + owrxConfig.profile_id;
  else if ($('owrx-profile') && $('owrx-profile').value) profileId = $('owrx-profile').value;
  var saved = {url:owrxReceiver.url,name:owrxReceiver.name,profileId:profileId,frequency:frequency,mode:mode,savedAt:Date.now()};
  owrxLastReceiver = saved;
  try { localStorage.setItem(OWRX_SETTINGS_KEY,JSON.stringify(saved)); } catch (e) { return false; }
  return true;
}
function owrxLoadSession() {
  var saved = null;
  try {
    var raw = localStorage.getItem(OWRX_SETTINGS_KEY);
    if (!raw || raw.length > 4000) return;
    saved = JSON.parse(raw);
  } catch (e) { return; }
  if (!saved || typeof saved.url !== 'string' || !validateReceiverUrl(saved.url) ||
      !Number.isFinite(saved.frequency) || saved.frequency < 1 || saved.frequency > 1e11 ||
      OWRX_ANALOG_MODES.indexOf(saved.mode) === -1) return;
  owrxLastReceiver = {url:saved.url,name:typeof saved.name === 'string' ? saved.name : saved.url,
    profileId:typeof saved.profileId === 'string' && saved.profileId.indexOf('|') !== -1 ? saved.profileId : null,
    frequency:saved.frequency,mode:saved.mode,savedAt:Number.isFinite(saved.savedAt) ? saved.savedAt : 0};
}

/* ================= Shared SDR AudioContext (warmed in the gesture) ================= */
// Kiwi/OWRX used to create their AudioContext after the lazy import resolved,
// possibly outside transient activation, so resume() could fail and surface
// as a generic audio_locked error. One context now serves both native
// players: it is created/resumed synchronously inside the click gesture
// (capture-phase listener in boot, plus a warm call at the top of each open
// function), and closing a player suspends it instead of closing it, so the
// next tap resumes the same context without needing a fresh gesture.
var sdrAudioCtx = null;
function sdrWarmAudioContext() {
  var Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sdrAudioCtx || sdrAudioCtx.state === 'closed') {
    try { sdrAudioCtx = new Ctx(); } catch (e) { sdrAudioCtx = null; return null; }
  }
  if (sdrAudioCtx.state === 'suspended') {
    try { var resumed = sdrAudioCtx.resume(); if (resumed && typeof resumed.catch === 'function') resumed.catch(function () {}); } catch (e) {}
  }
  return sdrAudioCtx;
}
function sdrSuspendSharedAudio() {
  if (sdrAudioCtx && sdrAudioCtx.state === 'running') {
    try { var suspended = sdrAudioCtx.suspend(); if (suspended && typeof suspended.catch === 'function') suspended.catch(function () {}); } catch (e) {}
  }
}


/* ================= KiwiSDR native WebSocket audio ================= */
// Separate Cloudflare Worker public hostname supplied by site owner on 2026-11-20.
// Worker deployment and /healthz are reported live; actual WebSocket audio
// remains subject to separate per-receiver verification and permission.
// A failed relay must not cause a cross-site navigation or disrupt FM playback.
var KIWI_WS_RELAY = 'https://radio-atlas-kiwi-bridge.ossam-hashim.workers.dev';
var kiwiWs = null;
var kiwiAudioCtx = null;
var kiwiGain = null;
var kiwiNextTime = 0;
// Adaptive audio prebuffer (SDR-6): the schedule re-anchors only after a real
// underrun or an overfull queue, and the target adapts to observed SND
// arrival gaps. Bounds keep latency honest: 60–200 ms.
var kiwiBufferTargetMs = 60;
var kiwiArrivalEmaMs = 0;
var kiwiLastArrivalMs = 0;
var kiwiKeepAlive = null;
var kiwiFailTimer = null;
var kiwiWatchdog = null;
var kiwiRetryTimer = null;
var kiwiRetryCount = 0;
// Avoid retry storms against public SDR receivers and global Worker quotas.
var KIWI_RETRY_DELAYS_MS = [8000, 65000];
// ±25% jitter so simultaneous client failures never retry in lockstep.
function kiwiJitteredDelay(base) {
  var spread = Math.round(base * 0.25);
  return Math.max(1000, base - spread + Math.floor(Math.random() * (spread * 2 + 1)));
}
/* Receiver health memory (SDR-6): what THIS browser tab observed per receiver
   origin, with timestamps. Cooldowns only gate automatic navigation and the
   fallback suggestion — a manual pick from the dropdown always overrides them.
   Nothing here claims a receiver is globally down. */
var KIWI_HEALTH_KEY = 'ra-kiwi-health-v1';
var KIWI_HEALTH_MAX_AGE_MS = 3600000;
var KIWI_HEALTH_COOLDOWN_MS = { denied: 90000, capacity: 90000, timeout: 60000, audio_timeout: 60000, transport: 60000 };
var KIWI_HEALTH_COOLDOWN_MAX_MS = 600000;
var kiwiHealthMap = {};
function kiwiHealthKey(url) {
  try { return new URL(url).origin; } catch (e) { return String(url || ''); }
}
function kiwiHealthLoad() {
  if (Object.keys(kiwiHealthMap).length) return;
  try {
    var raw = localStorage.getItem(KIWI_HEALTH_KEY);
    if (raw && raw.length <= 8000) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) kiwiHealthMap = parsed;
    }
  } catch (e) { kiwiHealthMap = {}; }
}
function kiwiHealthSave() {
  try { localStorage.setItem(KIWI_HEALTH_KEY, JSON.stringify(kiwiHealthMap)); } catch (e) {}
}
function kiwiHealthCooldownMs(reason, failures) {
  var base = KIWI_HEALTH_COOLDOWN_MS[reason] || 0;
  if (!base) return 0;
  return Math.min(KIWI_HEALTH_COOLDOWN_MAX_MS, base * Math.pow(2, Math.max(0, failures - 1)));
}
function kiwiHealthRecord(url, ok, reason) {
  kiwiHealthLoad();
  var key = kiwiHealthKey(url);
  if (!key) return;
  if (ok) {
    kiwiHealthMap[key] = { at: Date.now(), ok: true, reason: '' };
    kiwiHealthSave();
    return;
  }
  var reasonKey = String(reason || '');
  if (!KIWI_HEALTH_COOLDOWN_MS[reasonKey]) return;
  var previous = kiwiHealthMap[key];
  var row = previous && previous.ok === false ? previous : { at: 0, ok: false, failures: 0, reason: '', cooldownUntil: 0 };
  row.ok = false;
  row.at = Date.now();
  row.reason = reasonKey.slice(0, 32);
  row.failures = (Number.isFinite(row.failures) ? row.failures : 0) + 1;
  row.cooldownUntil = row.at + kiwiHealthCooldownMs(reasonKey, row.failures);
  kiwiHealthMap[key] = row;
  kiwiHealthSave();
  kiwiHealthPrune();
}
function kiwiHealthCooldownActive(url) {
  kiwiHealthLoad();
  var row = kiwiHealthMap[kiwiHealthKey(url)];
  return !!(row && row.ok === false && Number.isFinite(row.cooldownUntil) && Date.now() < row.cooldownUntil);
}
function kiwiHealthPrune() {
  var now = Date.now(), changed = false;
  Object.keys(kiwiHealthMap).forEach(function (key) {
    var row = kiwiHealthMap[key];
    if (!row || typeof row !== 'object' || !Number.isFinite(row.at) || now - row.at > KIWI_HEALTH_MAX_AGE_MS) { delete kiwiHealthMap[key]; changed = true; }
  });
  if (changed) kiwiHealthSave();
}
function kiwiHealthCooldownSummary() {
  kiwiHealthLoad();
  var now = Date.now(), summary = {};
  Object.keys(kiwiHealthMap).forEach(function (key) {
    var row = kiwiHealthMap[key];
    if (row && row.ok === false && Number.isFinite(row.cooldownUntil) && now < row.cooldownUntil) {
      summary[key] = { reason: row.reason, failures: row.failures, remainingMs: row.cooldownUntil - now };
    }
  });
  return summary;
}
var kiwiLastFailureCode = '';
var kiwiLastCloseCode = null;
// Do not overwrite the last audible settings before new PCM arrives after retuning.
var kiwiTuneAwaitingAudio = false;
var kiwiSession = 0;
var kiwiReady = false;
var kiwiCurrentReceiver = null;
var kiwiLastReceiver = null;
var KIWI_SETTINGS_KEY = 'ra-kiwi-session-v1';
var KIWI_MEMORIES_KEY = 'ra-kiwi-memories-v1';
var KIWI_MEMORIES_MAX = 40;
// Reference MW frequencies, not stations with verified live audio.
var KIWI_CYPRUS_PRESETS = [
  {frequency:864,ar:'القرآن الكريم',en:'Quran Radio'},
  {frequency:819,ar:'البرنامج العام',en:'General Programme'},
  {frequency:774,ar:'الشرق الأوسط',en:'Middle East Radio'},
  {frequency:711,ar:'الشباب والرياضة',en:'Youth & Sport'},
  {frequency:558,ar:'تجربة 558 — التعليمية في الأدلة',en:'Try 558 — listed as Educational'},
  {frequency:621,ar:'صوت العرب — مرجع تاريخي',en:'Voice of the Arabs — historical'}
];
var kiwiStats = {frames:0, samples:0, nonZeroSamples:0, sampleRate:0, signalDbm:null};
var kiwiLastFrame = 0;
var kiwiLastMeter = 0;
// Native Kiwi waterfall (SDR-3B): one KiwiWaterfallSession per SND session,
// fed by the lease token the bridge delivers over SND as MSG wf_lease=<uuid>.
// The waterfall never touches audio: any WF failure only shows a note.
var kiwiWfSession = null;
var kiwiWfLeaseRequested = false;
var kiwiWfEnabled = false;
var kiwiWfLastPaintAt = 0;
var kiwiWfRows = 0;
var kiwiCurrentSocketUrl = '';
var kiwiWaterfallSafe = true;

function kiwiSetStatus(text) {
  var el = $('kiwi-status');
  if (el) el.textContent = text;
}
function kiwiWfSetStatus(key) {
  var el = $('kiwi-waterfall-status');
  if (el) el.textContent = t(key);
}
function kiwiWfSyncToggle() {
  var btn = $('kiwi-waterfall-toggle');
  if (!btn) return;
  btn.setAttribute('aria-pressed', String(kiwiWfEnabled));
  btn.textContent = t(kiwiWfEnabled ? 'kiwi_wf_hide' : 'kiwi_wf_show');
}
// The waterfall lease only exists for relay-mediated SND sessions
// (http receivers, 832 of 834 catalog rows). Direct wss://<receiver>/SND
// sessions never see the bridge, so no lease token can be issued for them.
function kiwiWfIsRelayed(socketUrl) {
  if (!KIWI_WS_RELAY) return false;
  try {
    var relay = new URL(KIWI_WS_RELAY);
    return typeof socketUrl === 'string' && socketUrl.indexOf('wss://' + relay.host + '/kiwi/ws?receiver=') === 0;
  } catch (e) { return false; }
}
function kiwiWfReset(keepStatus) {
  if (kiwiWfSession) { try { kiwiWfSession.close(); } catch (e) {} kiwiWfSession = null; }
  kiwiWfLeaseRequested = false;
  kiwiWfEnabled = false;
  kiwiWfLastPaintAt = 0;
  kiwiWfRows = 0;
  clearWaterfall($('kiwi-waterfall'));
  if ($('kiwi-waterfall-wrap')) $('kiwi-waterfall-wrap').hidden = true;
  if (!keepStatus) {
    var el = $('kiwi-waterfall-status');
    if (el) el.textContent = '';
  }
  kiwiWfSyncToggle();
}
function kiwiToggleWaterfall() {
  kiwiTouchActivity();
  if (kiwiWfEnabled || kiwiWfSession) {
    kiwiWfReset();
    return false;
  }
  kiwiWfEnabled = true;
  kiwiWfSyncToggle();
  if (!kiwiReady || !kiwiWs || kiwiWs.readyState !== WebSocket.OPEN) return true;
  if (!kiwiWaterfallSafe) {
    kiwiWfReset(true);
    kiwiWfSetStatus('kiwi_wf_unavailable');
    return false;
  }
  if (!kiwiWfIsRelayed(kiwiCurrentSocketUrl)) {
    kiwiWfReset(true);
    kiwiWfSetStatus('kiwi_wf_direct');
    return false;
  }
  if (!kiwiWfLeaseRequested) {
    kiwiWfLeaseRequested = true;
    kiwiWfSetStatus('kiwi_wf_waiting');
    try { kiwiWs.send('SET wf_lease'); } catch (e) { kiwiWfReset(true); kiwiWfSetStatus('kiwi_wf_unavailable'); return false; }
  }
  return true;
}
// Start the waterfall from the lease token the bridge delivered over SND.
// Any WF failure closes WF cleanly and only shows a note; audio is never touched.
// The /kiwi/wf route is deployed since 2026-12-16 and is opt-in to save quota.
function kiwiStartWaterfall(token, socketUrl) {
  if (kiwiWfSession || !token) return;
  if (!kiwiCurrentReceiver || !kiwiWfIsRelayed(socketUrl)) {
    kiwiWfReset(true);
    kiwiWfSetStatus('kiwi_wf_direct');
    return;
  }
  var bridgeUrl;
  try { bridgeUrl = new URL(KIWI_WS_RELAY).origin; } catch (e) { kiwiWfReset(true); kiwiWfSetStatus('kiwi_wf_unavailable'); return; }
  kiwiWfSetStatus('kiwi_wf_waiting');
  var session = kiwiSession;
  kiwiWfSession = new KiwiWaterfallSession({
    receiver: kiwiCurrentReceiver.url,
    leaseToken: token,
    bridgeUrl: bridgeUrl,
    onRow: function (bins) {
      if (session !== kiwiSession || !kiwiWfSession) return;
      var now = Date.now();
      if (now - kiwiWfLastPaintAt < 95) return;
      if (!paintWaterfall($('kiwi-waterfall'), bins)) return;
      kiwiWfLastPaintAt = now;
      kiwiWfRows++;
      if ($('kiwi-waterfall-wrap')) $('kiwi-waterfall-wrap').hidden = false;
      kiwiWfSetStatus('kiwi_wf_live');
    },
    onState: function (state) {
      if (session !== kiwiSession) return;
      if (state === 'failed') { kiwiWfReset(true); kiwiWfSetStatus('kiwi_wf_unavailable'); }
    },
    onError: function () {
      if (session !== kiwiSession) return;
      kiwiWfReset(true);
      kiwiWfSetStatus('kiwi_wf_unavailable');
    }
  });
  kiwiWfSession.connect();
}
function kiwiControlValue(id, fallback) {
  var el = $(id);
  return el && el.value !== undefined ? el.value : fallback;
}
function kiwiModeCuts(mode, width) {
  if (['narrow','normal','wide'].indexOf(width) === -1) return null;
  var cuts = {am:[-4900,4900],amn:[-2500,2500],sam:[-4900,4900],usb:[300,2900],lsb:[-2900,-300],cw:[-350,350],nbfm:[-6000,6000]};
  if (!cuts[mode]) return null;
  if (width === 'narrow') {
    if (mode === 'usb') return [300,2100];
    if (mode === 'lsb') return [-2100,-300];
    if (mode === 'cw') return [-150,150];
    return mode === 'nbfm' ? [-3000,3000] : [-2500,2500];
  }
  if (width === 'wide') {
    if (mode === 'usb') return [100,3500];
    if (mode === 'lsb') return [-3500,-100];
    if (mode === 'cw') return [-600,600];
    return [-6000,6000];
  }
  return cuts[mode];
}
function kiwiSocketAddress(raw) {
  var url;
  try { url = new URL(raw); } catch (e) { return ''; }
  if (!/^https?:$/.test(url.protocol) || !url.hostname || url.username || url.password) return '';
  if (url.protocol === 'https:') return 'wss://' + url.host + '/' + Date.now() + '/SND';
  if (!KIWI_WS_RELAY) return '';
  try {
    var relay = new URL(KIWI_WS_RELAY);
    if (relay.protocol !== 'https:' || relay.username || relay.password) return '';
    return 'wss://' + relay.host + '/kiwi/ws?receiver=' + encodeURIComponent(url.origin + '/');
  } catch (e) { return ''; }
}
function kiwiTuneCommand() {
  var freq = Number(kiwiControlValue('kiwi-freq', ''));
  if (!Number.isFinite(freq) || freq < 10 || freq > 30000) return '';
  var mode = String(kiwiControlValue('kiwi-mode', 'am')).toLowerCase();
  var cuts = kiwiModeCuts(mode, kiwiControlValue('kiwi-bandwidth','normal'));
  if (!cuts) return '';
  return 'SET mod=' + mode + ' low_cut=' + cuts[0] + ' high_cut=' + cuts[1] + ' freq=' + freq.toFixed(3);
}
function kiwiAgcCommand() {
  var control = $('kiwi-agc');
  var enabled = !control || control.checked;
  var gain = Math.round(Number(kiwiControlValue('kiwi-gain',50)));
  if (!Number.isFinite(gain) || gain < 0 || gain > 120) return '';
  return 'SET agc=' + (enabled ? 1 : 0) + ' hang=0 thresh=-100 slope=6 decay=1000 manGain=' + gain;
}
function kiwiSquelchCommand() {
  var squelch = Math.round(Number(kiwiControlValue('kiwi-squelch',0)));
  var max = kiwiControlValue('kiwi-mode','am') === 'nbfm' ? 99 : 40;
  if (!Number.isFinite(squelch) || squelch < 0 || squelch > max) return '';
  return 'SET squelch=' + squelch + ' param=0.00';
}
function kiwiSendControl(command) {
  if (command && kiwiReady && kiwiWs && kiwiWs.readyState === WebSocket.OPEN) kiwiWs.send(command);
}
function kiwiFullReceiverUrl(raw) {
  if (!kiwiSocketAddress(raw)) return '';
  var url = new URL(raw);
  var command = kiwiTuneCommand();
  if (!command) return '';
  url.pathname = '/';
  url.search = '';
  url.hash = '';
  url.searchParams.set('f', Number(kiwiControlValue('kiwi-freq',7100)).toFixed(3) + kiwiControlValue('kiwi-mode','am') + 'z5');
  return url.toString();
}
function kiwiUpdateControls() {
  var gain = $('kiwi-gain'), agc = $('kiwi-agc'), squelch = $('kiwi-squelch');
  if (gain) gain.disabled = !agc || agc.checked;
  if (squelch) {
    squelch.max = kiwiControlValue('kiwi-mode','am') === 'nbfm' ? '99' : '40';
    if (Number(squelch.value) > Number(squelch.max)) squelch.value = squelch.max;
  }
  if ($('kiwi-gain-value')) $('kiwi-gain-value').textContent = kiwiControlValue('kiwi-gain','50') + ' dB';
  if ($('kiwi-squelch-value')) $('kiwi-squelch-value').textContent = kiwiControlValue('kiwi-squelch','0');
  var external = $('kiwi-open-ext');
  if (external && kiwiCurrentReceiver) external.href = kiwiFullReceiverUrl(kiwiCurrentReceiver.url) || '#';
  var input = $('kiwi-freq');
  if (input) input.step = kiwiControlValue('kiwi-step','1');
  kiwiRenderEibiHint();
  kiwiRenderProp();
}
var KIWI_EAST_MED_HOSTS = new Set([
  'cyp.twrmon.net',
  'sdr.cyhams.org',
  'sv8rv.dyndns.org',
  '22784.proxy.kiwisdr.com',
  '22715.proxy.kiwisdr.com'
]);
function kiwiIsCyprusReceiver() {
  if (!kiwiCurrentReceiver) return false;
  try { return KIWI_EAST_MED_HOSTS.has(new URL(kiwiCurrentReceiver.url).hostname.toLowerCase()); }
  catch (e) { return false; }
}
function kiwiRenderCyprusPresets() {
  var wrap = $('kiwi-cyprus-presets'), list = $('kiwi-cyprus-presets-list');
  if (!wrap || !list) return;
  wrap.hidden = !kiwiIsCyprusReceiver();
  if (wrap.hidden) { list.innerHTML = '';return; }
  var language = typeof document !== 'undefined' && document.documentElement &&
    document.documentElement.lang === 'en' ? 'en' : 'ar';
  list.innerHTML = KIWI_CYPRUS_PRESETS.map(function (row,index) {
    return '<button type="button" class="btn ghost kiwi-preset-button" data-kiwi-cyprus-preset="' + index +
      '"><strong dir="ltr">' + row.frequency + ' kHz</strong><span>' + esc(row[language]) + '</span></button>';
  }).join('');
  if ($('kiwi-cyprus-presets-status')) $('kiwi-cyprus-presets-status').textContent = '';
}
function kiwiApplyCyprusPreset(index) {
  if (!kiwiIsCyprusReceiver() || !Number.isInteger(index) || index < 0 || index >= KIWI_CYPRUS_PRESETS.length) return false;
  var row = KIWI_CYPRUS_PRESETS[index];
  var frequency = $('kiwi-freq'), mode = $('kiwi-mode'), bandwidth = $('kiwi-bandwidth');
  if (!frequency || !mode || !bandwidth) return false;
  frequency.value = String(row.frequency);
  mode.value = 'am';
  bandwidth.value = 'normal';
  // AM/MW broadcast frequencies in the region use the 9 kHz channel grid.
  if ($('kiwi-step')) $('kiwi-step').value = '9';
  // Restore actual reception defaults rather than inheriting a previous
  // Squelch=20/disabled AGC configuration that can silence weak signals.
  if ($('kiwi-agc')) $('kiwi-agc').checked = true;
  if ($('kiwi-squelch')) $('kiwi-squelch').value = '0';
  kiwiUpdateControls();
  var connected = kiwiReady;
  if (connected) {
    kiwiSendControl(kiwiAgcCommand());
    kiwiSendTune(); // also sends the squelch=0 setting on the existing socket
  }
  var status = $('kiwi-cyprus-presets-status');
  if (status) status.textContent = t(connected ? 'kiwi_cyprus_selected' : 'kiwi_cyprus_staged');
  return true;
}
function kiwiReadMemories() {
  try {
    var raw = localStorage.getItem(KIWI_MEMORIES_KEY);
    if (!raw || raw.length > 16000) return [];
    var parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0,KIWI_MEMORIES_MAX).filter(function (row) {
      return row && typeof row.name === 'string' && row.name.trim().length > 0 &&
        row.name.length <= 48 && Number.isFinite(row.frequency) &&
        row.frequency >= 10 && row.frequency <= 30000 &&
        !!kiwiModeCuts(row.mode,row.bandwidth);
    }).map(function (row) {
      return {name:row.name.trim(),frequency:Number(row.frequency),mode:String(row.mode),
        bandwidth:String(row.bandwidth),savedAt:Number.isFinite(row.savedAt) ? row.savedAt : 0};
    });
  } catch (e) { return []; }
}
function kiwiRenderMemories() {
  var list = $('kiwi-memory-list');
  if (!list) return;
  var rows = kiwiReadMemories();
  if (!rows.length) {
    list.innerHTML = '<p class="kiwi-memory-empty">' + esc(t('kiwi_memory_empty')) + '</p>';
    return;
  }
  list.innerHTML = rows.map(function (row,index) {
    var label = row.frequency.toFixed(3) + ' kHz · ' + row.mode.toUpperCase() + ' · ' + row.bandwidth;
    return '<div class="kiwi-memory-row"><div class="kiwi-memory-info"><strong>' + esc(row.name) +
      '</strong><span dir="ltr">' + esc(label) + '</span></div><div class="kiwi-memory-actions">' +
      '<button class="btn ghost" type="button" data-kiwi-memory-use="' + index + '">' + esc(t('kiwi_memory_use')) + '</button>' +
      '<button class="btn ghost" type="button" data-kiwi-memory-remove="' + index + '">' + esc(t('kiwi_memory_remove')) + '</button>' +
      '</div></div>';
  }).join('');
}
function kiwiSetMemoryStatus(key) {
  var el = $('kiwi-memory-status');
  if (el) el.textContent = t(key);
}
function kiwiSaveMemory() {
  var frequency = Number(kiwiControlValue('kiwi-freq',''));
  var mode = String(kiwiControlValue('kiwi-mode','am')).toLowerCase();
  var bandwidth = String(kiwiControlValue('kiwi-bandwidth','normal')).toLowerCase();
  if (!Number.isFinite(frequency) || frequency < 10 || frequency > 30000 || !kiwiModeCuts(mode,bandwidth)) {
    kiwiSetMemoryStatus('kiwi_memory_invalid');
    return false;
  }
  var input = $('kiwi-memory-name');
  var name = input && typeof input.value === 'string' ? input.value.trim().slice(0,48) : '';
  if (!name) name = frequency.toFixed(3) + ' kHz ' + mode.toUpperCase();
  var rows = kiwiReadMemories();
  var duplicate = rows.findIndex(function (row) {
    return row.frequency === frequency && row.mode === mode && row.bandwidth === bandwidth;
  });
  var memory = {name:name,frequency:frequency,mode:mode,bandwidth:bandwidth,savedAt:Date.now()};
  if (duplicate >= 0) rows.splice(duplicate,1);
  else if (rows.length >= KIWI_MEMORIES_MAX) {
    kiwiSetMemoryStatus('kiwi_memory_limit');
    return false;
  }
  rows.unshift(memory);
  try { localStorage.setItem(KIWI_MEMORIES_KEY,JSON.stringify(rows)); }
  catch (e) { kiwiSetMemoryStatus('kiwi_memory_storage');return false; }
  if (input) input.value = '';
  kiwiRenderMemories();
  kiwiSetMemoryStatus('kiwi_memory_saved');
  return true;
}
function kiwiApplyMemory(index) {
  var row = kiwiReadMemories()[index];
  if (!row || !Number.isFinite(row.frequency) || row.frequency < 10 || row.frequency > 30000 ||
      !kiwiModeCuts(row.mode,row.bandwidth)) return false;
  var frequency = $('kiwi-freq'), mode = $('kiwi-mode'), bandwidth = $('kiwi-bandwidth');
  if (frequency) frequency.value = row.frequency.toFixed(3);
  if (mode) mode.value = row.mode;
  if (bandwidth) bandwidth.value = row.bandwidth;
  kiwiUpdateControls();
  if (kiwiReady) kiwiSendTune();
  kiwiSetMemoryStatus('kiwi_memory_loaded');
  return true;
}
function kiwiRemoveMemory(index) {
  var rows = kiwiReadMemories();
  if (!Number.isInteger(index) || index < 0 || index >= rows.length) return false;
  rows.splice(index,1);
  try { localStorage.setItem(KIWI_MEMORIES_KEY,JSON.stringify(rows)); }
  catch (e) { kiwiSetMemoryStatus('kiwi_memory_storage');return false; }
  kiwiRenderMemories();
  kiwiSetMemoryStatus('kiwi_memory_removed');
  return true;
}
/* Recently tuned frequencies (SDR-10): a short click-to-tune history of the
   Kiwi dial stored per browser (ra-kiwi-recent-v1, max six chips). Recording
   happens only where a retune is actually confirmed by fresh SND audio
   (kiwiSaveSession is reached exactly at that point), so the chips never
   list frequencies the receiver refused. */
var KIWI_RECENT_KEY = 'ra-kiwi-recent-v1';
var KIWI_RECENT_MAX = 6;
function kiwiReadRecent() {
  try {
    var raw = localStorage.getItem(KIWI_RECENT_KEY);
    if (!raw || raw.length > 2000) return [];
    var parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(function (f) { return typeof f === 'number' && Number.isFinite(f) && f >= 10 && f <= 30000; }).slice(0,KIWI_RECENT_MAX);
  } catch (e) { return []; }
}
function kiwiRecordRecent() {
  var f = Number(kiwiControlValue('kiwi-freq',NaN));
  if (!Number.isFinite(f) || f < 10 || f > 30000) return false;
  var rows = kiwiReadRecent().filter(function (x) { return x !== f; });
  rows.unshift(f);
  rows = rows.slice(0,KIWI_RECENT_MAX);
  try { localStorage.setItem(KIWI_RECENT_KEY,JSON.stringify(rows)); } catch (e) { return false; }
  kiwiRenderRecent();
  return true;
}
function kiwiRenderRecent() {
  var wrap = $('kiwi-recent');
  if (!wrap) return;
  var rows = kiwiReadRecent();
  if (!rows.length) { wrap.hidden = true;wrap.innerHTML = '';return; }
  var chips = rows.map(function (f) {
    return '<button type="button" class="btn ghost kiwi-recent-chip" data-kiwi-recent="' + f + '" dir="ltr">' + f.toFixed(3) + ' kHz</button>';
  }).join('');
  wrap.hidden = false;
  wrap.innerHTML = '<p class="kiwi-recent-caption">' + esc(t('kiwi_recent_title')) + '</p><div class="kiwi-recent-chips">' + chips + '</div>';
}
function kiwiApplyRecent(value) {
  var f = Number(value);
  if (!Number.isFinite(f) || f < 10 || f > 30000) return false;
  var input = $('kiwi-freq');
  if (input) input.value = f.toFixed(3);
  kiwiUpdateControls();
  if (kiwiReady) kiwiSendTune();
  return true;
}
function kiwiSaveSession() {
  if (!kiwiCurrentReceiver || !kiwiReady || kiwiStats.frames < 1 || kiwiTuneAwaitingAudio || !kiwiTuneCommand()) return;
  var audio = $('kiwi-audio'), agc = $('kiwi-agc');
  var saved = {
    url:kiwiCurrentReceiver.url,name:kiwiCurrentReceiver.name,
    frequency:Number(kiwiControlValue('kiwi-freq',7100)),mode:kiwiControlValue('kiwi-mode','am'),
    bandwidth:kiwiControlValue('kiwi-bandwidth','normal'),step:kiwiControlValue('kiwi-step','1'),
    agc:!agc || agc.checked,gain:Number(kiwiControlValue('kiwi-gain',50)),
    squelch:Number(kiwiControlValue('kiwi-squelch',0)),volume:audio && typeof audio.volume === 'number' ? audio.volume : 1,
    savedAt:Date.now()
  };
  kiwiRecordRecent();
  kiwiLastReceiver = saved;
  try { localStorage.setItem(KIWI_SETTINGS_KEY,JSON.stringify(saved)); } catch (e) {}
  kiwiRenderReceiverChoices();
  renderSdrResumeChip();
}
function kiwiLoadSettings(savedSettings) {
  var saved = savedSettings;
  try {
    if (!saved) {
      var raw = localStorage.getItem(KIWI_SETTINGS_KEY);
      if (!raw || raw.length > 4000) return;
      saved = JSON.parse(raw);
    }
  } catch (e) { return; }
  if (!saved || !kiwiSocketAddress(saved.url) || !kiwiModeCuts(saved.mode,'normal') ||
      !Number.isFinite(saved.frequency) || saved.frequency < 10 || saved.frequency > 30000) return;
  kiwiLastReceiver = saved;
  var frequency = $('kiwi-freq'), mode = $('kiwi-mode');
  if (frequency) frequency.value = String(saved.frequency);
  if (mode) mode.value = saved.mode;
  ['bandwidth','step'].forEach(function (key) {
    var el = $('kiwi-' + key);
    var allowed = key === 'bandwidth' ? ['narrow','normal','wide'] : ['0.01','0.1','1','5','9','10'];
    if (el && allowed.indexOf(String(saved[key])) !== -1) el.value = String(saved[key]);
  });
  if ($('kiwi-agc')) $('kiwi-agc').checked = saved.agc !== false;
  if ($('kiwi-gain') && Number.isFinite(saved.gain) && saved.gain >= 0 && saved.gain <= 120) $('kiwi-gain').value = String(saved.gain);
  if ($('kiwi-squelch') && Number.isFinite(saved.squelch) && saved.squelch >= 0 && saved.squelch <= 99) $('kiwi-squelch').value = String(saved.squelch);
  var audio = $('kiwi-audio');
  if (audio && Number.isFinite(saved.volume) && saved.volume >= 0 && saved.volume <= 1) {
    if (saved.volume <= 0) { audio.volume = 0.8; audio.muted = false; }
    else audio.volume = saved.volume;
  }
  kiwiSyncGain();
  kiwiUpdateControls();
}
function kiwiSameReceiver(a,b) {
  try { return new URL(a).origin === new URL(b).origin; } catch (e) { return false; }
}
function kiwiHeadroom(r) {
  var headroom = Number(r.maxUsers) - Number(r.users);
  return Number.isFinite(headroom) && headroom > 0 ? headroom : 0;
}
function kiwiReceiverChoices() {
  var rows = typeof state !== 'undefined' && Array.isArray(state.receivers) ? state.receivers : [];
  return rows.filter(function (r) {
    return (r.online || r.lastSeen) && r.extApi > 0 && r.maxUsers > r.users && !!kiwiSocketAddress(r.url);
  }).slice().sort(function (a,b) {
    var ac = /cyprus/i.test(a.name + ' ' + a.loc), bc = /cyprus/i.test(b.name + ' ' + b.loc);
    return Number(!!a.lastSeen) - Number(!!b.lastSeen) || Number(bc) - Number(ac) || kiwiHeadroom(b) - kiwiHeadroom(a) || String(a.name).localeCompare(String(b.name));
  });
}
/* Healthy choices: the dropdown keeps every candidate (a manual pick always
   overrides health memory), while automatic navigation skips receivers this
   tab recently saw fail, except the one currently open. */
function kiwiHealthyChoices() {
  return kiwiReceiverChoices().filter(function (r) {
    return !kiwiHealthCooldownActive(r.url) || (kiwiCurrentReceiver && kiwiSameReceiver(r.url, kiwiCurrentReceiver.url));
  });
}
function kiwiRenderReceiverChoices() {
  var select = $('kiwi-receiver');
  if (!select) return;
  var rows = kiwiReceiverChoices();
  var current = kiwiCurrentReceiver || kiwiLastReceiver;
  if (current && !rows.some(function (r) { return kiwiSameReceiver(r.url,current.url); })) rows.unshift(current);
  select.innerHTML = rows.map(function (r) { return '<option value="' + esc(r.url) + '">' + esc(r.name || r.url) + '</option>'; }).join('') || '<option value="">' + esc(t('kiwi_no_receivers')) + '</option>';
  if (current) {
    var match = rows.find(function (r) { return kiwiSameReceiver(r.url,current.url); });
    if (match) select.value = match.url;
  }
  var restore = $('kiwi-restore');
  if (restore) restore.disabled = !kiwiLastReceiver || !kiwiReceiverChoices().some(function (r) { return kiwiSameReceiver(r.url,kiwiLastReceiver.url); });
  ['kiwi-prev','kiwi-next'].forEach(function (id) { if ($(id)) $(id).disabled = rows.length < 2; });
}
function kiwiNavigateReceiver(direction) {
  var rows = kiwiHealthyChoices().filter(function (r) { return !r.lastSeen; });
  if (!rows.length) { kiwiSetStatus(t('kiwi_unavailable')); return; }
  var index = rows.findIndex(function (r) { return kiwiCurrentReceiver && kiwiSameReceiver(r.url,kiwiCurrentReceiver.url); });
  index = index < 0 ? (direction < 0 ? rows.length - 1 : 0) : (index + (direction < 0 ? -1 : 1) + rows.length) % rows.length;
  var receiver = rows[index];
  openKiwiAudio(receiver.url,receiver.name);
}
/* Smart fallback (SDR-6): after a non-retryable failure, offer the healthiest
   alternative that covers the current dial frequency. Tuning lives in the
   modal's own inputs, so switching preserves frequency, mode and filters. */
var kiwiFallbackTarget = null;
var kiwiPreferredFallback = null; // easy mode knows which area hears the signal
function kiwiFallbackReceiver(failedUrl) {
  var preferred = kiwiPreferredFallback && kiwiPreferredFallback(failedUrl);
  if (preferred === false) return null; // only a nearby receiver hears this station
  if (preferred) return preferred;
  var rows = kiwiHealthyChoices().filter(function (r) {
    return !r.lastSeen && !(kiwiCurrentReceiver && kiwiSameReceiver(r.url, kiwiCurrentReceiver.url)) && !kiwiSameReceiver(r.url, failedUrl);
  });
  if (!rows.length) return null;
  var freq = Number(kiwiControlValue('kiwi-freq', NaN));
  if (Number.isFinite(freq)) {
    var covering = rows.filter(function (r) {
      return Array.isArray(r.bandRange) && freq >= r.bandRange[0] && freq <= r.bandRange[1];
    });
    if (covering.length) rows = covering;
  }
  return rows.slice().sort(function (a,b) { return kiwiHeadroom(b) - kiwiHeadroom(a); })[0];
}
function kiwiShowFallback(failedUrl) {
  kiwiFallbackTarget = kiwiFallbackReceiver(failedUrl);
  var button = $('kiwi-fallback');
  if (!button) return;
  if (!kiwiFallbackTarget) { button.hidden = true; return; }
  button.textContent = t('kiwi_fallback').replace('{name}', kiwiFallbackTarget.name || kiwiFallbackTarget.url);
  button.hidden = false;
}
function kiwiHideFallback() {
  kiwiFallbackTarget = null;
  var button = $('kiwi-fallback');
  if (button) button.hidden = true;
}
/* Auto-fallback (SDR-10): after a final failure the fallback button already
   offers the healthiest covering receiver; with the option enabled (default
   on, persisted as ra-kiwi-auto) Radio Atlas opens that receiver by itself
   once per failure episode after a short grace window. Any manual receiver
   choice, reconnect or modal close during the window starts a new session
   and always wins; a successful connection disarms the pending hop, so a
   failing chain can never turn into a reconnect storm. */
var KIWI_AUTO_KEY = 'ra-kiwi-auto';
var KIWI_AUTO_FALLBACK_DELAY_MS = 2500;
var kiwiAutoFallbackArmed = false;
function kiwiAutoEnabled() {
  try { return localStorage.getItem(KIWI_AUTO_KEY) !== '0'; } catch (e) { return true; }
}
function kiwiAutoSetEnabled(on) {
  try { localStorage.setItem(KIWI_AUTO_KEY,on ? '1' : '0'); } catch (e) {}
}
function kiwiMaybeAutoFallback(failedUrl) {
  if (!kiwiAutoFallbackArmed || !kiwiAutoEnabled()) return false;
  var target = kiwiFallbackTarget || kiwiFallbackReceiver(failedUrl);
  if (!target) return false;
  kiwiAutoFallbackArmed = false;
  var session = kiwiSession;
  setTimeout(function () {
    if (session !== kiwiSession || kiwiReady) return;
    kiwiSetStatus(t('kiwi_auto_fallback').replace('{name}',target.name || target.url));
    openKiwiAudio(target.url,target.name,{autoFallback:true});
  },KIWI_AUTO_FALLBACK_DELAY_MS);
  return true;
}
/* Easy mode (sdr-easy.mjs) sets the same inputs the advanced view shows. */
function kiwiTuneTo(frequency, mode, step) {
  var values = {'kiwi-freq':Number(frequency),'kiwi-mode':mode,'kiwi-bandwidth':'normal','kiwi-step':step,'kiwi-squelch':'0'};
  for (var id in values) if ($(id)) $(id).value = String(values[id]);
  if ($('kiwi-agc')) $('kiwi-agc').checked = true;
  kiwiUpdateControls();
  if (kiwiReady) { kiwiSendControl(kiwiAgcCommand());kiwiSendTune(); }
}
function kiwiProvenAudio(url) {
  return directAudioChecks.has(directResultKey('kiwi',url)) || (directSessionResults.get(directResultKey('kiwi',url)) || {}).status === 'verified';
}
function kiwiReconnect() {
  if (kiwiCurrentReceiver) openKiwiAudio(kiwiCurrentReceiver.url,kiwiCurrentReceiver.name);
}
function kiwiRestoreSession() {
  if (!kiwiLastReceiver) return;
  var r = kiwiReceiverChoices().find(function (receiver) { return kiwiSameReceiver(receiver.url,kiwiLastReceiver.url); });
  if (!r) { kiwiSetStatus(t('kiwi_unavailable')); return; }
  kiwiLoadSettings(kiwiLastReceiver);
  openKiwiAudio(r.url,r.name);
}
function kiwiSendTune() {
  kiwiTouchActivity();
  var command = kiwiTuneCommand();
  if (!command) { kiwiSetStatus(t('kiwi_invalid')); return; }
  if (kiwiReady) kiwiTuneAwaitingAudio = true;
  kiwiSendControl(command);
  kiwiUpdateControls();
  kiwiSendControl(kiwiSquelchCommand());
  kiwiSaveSession(); // no-op until a fresh SND packet confirms the retune
}
function kiwiStepTune(direction) {
  var step = Number(kiwiControlValue('kiwi-step','1'));
  var freq = Number(kiwiControlValue('kiwi-freq',''));
  if ([0.01,0.1,1,5,9,10].indexOf(step) === -1 || !Number.isFinite(freq) || (direction !== -1 && direction !== 1)) return;
  var input = $('kiwi-freq');
  if (input) input.value = Math.max(10,Math.min(30000,freq + direction * step)).toFixed(3);
  kiwiSendTune();
}
/* The FM sleep timer (player module) keeps ticking after the SDR player
   closes, so its sleep_done toast would fire later with no player open.
   Stop it silently from the SDR close handlers; the radio alarm is a
   separate timer and intentionally keeps running. The player module
   exports stopSleepTimer (added with playback win #8), so this calls it
   through RA_MODULES when present and is a harmless no-op if the player
   module is absent. */
function stopFmSleepTimer() {
  if (typeof RA_MODULES !== 'undefined' && RA_MODULES.player && typeof RA_MODULES.player.stopSleepTimer === 'function') RA_MODULES.player.stopSleepTimer(true);
}
/* Cutting a socket that is still connecting leaves its seat reserved on the
   bridge for up to 30 minutes, and two such seats lock the listener out of
   every receiver. Let it open, then close it properly. */
var kiwiDraining = 0;
var KIWI_DRAIN_MAX = 2; // same as the bridge limit per listener
var kiwiSources = new Set();
var KIWI_IDLE_TIMEOUT_MS = 10 * 60 * 1000;
var kiwiLastActivityAt = 0;
var kiwiIdleTimer = null;
function kiwiTouchActivity() {
  kiwiLastActivityAt = Date.now();
}
function kiwiSyncGain() {
  if (!kiwiGain || !kiwiGain.gain) return;
  var audio = $('kiwi-audio');
  var vol = audio && Number.isFinite(audio.volume) ? audio.volume : 0.8;
  kiwiGain.gain.value = audio && audio.muted ? 0 : Math.max(0, Math.min(1, vol));
}
function kiwiSyncAudioState() {
  var btn = $('kiwi-enable-audio');
  var running = !!(kiwiAudioCtx && kiwiAudioCtx.state === 'running');
  if (btn) btn.hidden = !kiwiAudioCtx || running;
  if (kiwiReady && kiwiStats.frames > 0) {
    kiwiSetStatus(t(running ? 'kiwi_live' : 'kiwi_tap_audio'));
  }
}
function kiwiFlushAudio() {
  kiwiSources.forEach(function (source) {
    try { source.onended = null; source.stop(); source.disconnect(); } catch (e) {}
  });
  kiwiSources.clear();
  kiwiNextTime = 0;
}
function kiwiCloseForIdle() {
  kiwiWfReset();
  kiwiScanReset();
  kiwiSession++;
  kiwiReady = false;
  if (kiwiFailTimer) { clearTimeout(kiwiFailTimer); kiwiFailTimer = null; }
  if (kiwiKeepAlive) { clearInterval(kiwiKeepAlive); kiwiKeepAlive = null; }
  if (kiwiWatchdog) { clearInterval(kiwiWatchdog); kiwiWatchdog = null; }
  if (kiwiIdleTimer) { clearInterval(kiwiIdleTimer); kiwiIdleTimer = null; }
  if (kiwiRetryTimer) { clearTimeout(kiwiRetryTimer); kiwiRetryTimer = null; }
  if (kiwiWs) { kiwiDropSocket(kiwiWs); kiwiWs = null; }
  kiwiFlushAudio();
  if (kiwiGain && typeof kiwiGain.disconnect === 'function') { try { kiwiGain.disconnect(); } catch (e) {} }
  if (kiwiAudioCtx && kiwiAudioCtx !== sdrAudioCtx) { try { kiwiAudioCtx.close(); } catch (e) {} }
  if (kiwiAudioCtx === sdrAudioCtx) sdrSuspendSharedAudio();
  kiwiAudioCtx = null;
  kiwiGain = null;
  if ($('kiwi-enable-audio')) $('kiwi-enable-audio').hidden = true;
  kiwiSetStatus(t('kiwi_idle_closed'));
}
function kiwiDropSocket(ws) {
  if (ws.readyState !== 0) { try { ws.close(); } catch (e) {} return; }
  var done = false;
  function finish() { if (done) return; done = true;kiwiDraining--; }
  kiwiDraining++;
  ws.onmessage = null;
  ws.onopen = function () { try { ws.close(); } catch (e) {} };
  ws.onerror = ws.onclose = finish;
  setTimeout(finish,30000);
}
function closeKiwiAudio(options) {
  var keepAudio = !!(options && options.keepAudio);
  stopFmSleepTimer();
  kiwiWfReset();
  kiwiScanReset();
  kiwiHideFallback();
  kiwiSession++;
  kiwiReady = false;
  if (kiwiFailTimer) { clearTimeout(kiwiFailTimer); kiwiFailTimer = null; }
  if (kiwiKeepAlive) { clearInterval(kiwiKeepAlive); kiwiKeepAlive = null; }
  if (kiwiWatchdog) { clearInterval(kiwiWatchdog); kiwiWatchdog = null; }
  if (kiwiIdleTimer) { clearInterval(kiwiIdleTimer); kiwiIdleTimer = null; }
  if (kiwiRetryTimer) { clearTimeout(kiwiRetryTimer); kiwiRetryTimer = null; }
  if (kiwiWs) { kiwiDropSocket(kiwiWs); kiwiWs = null; }
  kiwiFlushAudio();
  var audio = $('kiwi-audio');
  if (audio) { try { audio.pause(); audio.srcObject = null; } catch (e) {} }
  if ($('kiwi-enable-audio')) $('kiwi-enable-audio').hidden = true;
  if ($('kiwi-direct-open')) $('kiwi-direct-open').hidden = true;
  if (kiwiGain && typeof kiwiGain.disconnect === 'function') { try { kiwiGain.disconnect(); } catch (e) {} }
  if (kiwiAudioCtx && kiwiAudioCtx !== sdrAudioCtx) { try { kiwiAudioCtx.close(); } catch (e) {} }
  if (!keepAudio && kiwiAudioCtx === sdrAudioCtx) sdrSuspendSharedAudio();
  kiwiAudioCtx = null;
  kiwiGain = null;
  kiwiNextTime = 0;
  kiwiTuneAwaitingAudio = false;
  var modal = $('kiwi-modal');
  if (modal) modal.hidden = true;
}
function kiwiFeedAudio(samples, sampleRate) {
  if (!kiwiAudioCtx || !kiwiGain || !samples.length) return;
  try {
    var buffer = kiwiAudioCtx.createBuffer(1, samples.length, sampleRate);
    var channel = buffer.getChannelData(0);
    for (var i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
    var source = kiwiAudioCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(kiwiGain);
    var now = kiwiAudioCtx.currentTime;
    var targetSec = kiwiBufferTargetMs / 1000;
    if (kiwiNextTime <= now) {
      // Queue drained: count the underrun, then re-anchor deeper so the next
      // arrival gap does not click again immediately.
      if (kiwiStats.frames > 1) kiwiStats.underruns = (kiwiStats.underruns || 0) + 1;
      kiwiBufferTargetMs = Math.min(200, kiwiBufferTargetMs + 20);
      kiwiNextTime = now + kiwiBufferTargetMs / 1000;
    } else if (kiwiNextTime > now + targetSec + 0.6) {
      // Overfull schedule (device clock drift or a long stall): resync.
      kiwiNextTime = now + targetSec;
    }
    kiwiSources.add(source);
    source.onended = function () {
      kiwiSources.delete(source);
      source.onended = null;
      try { source.disconnect(); } catch (e) {}
    };
    source.start(kiwiNextTime);
    kiwiNextTime += buffer.duration;
  } catch (e) { console.warn('KiwiSDR audio:', e); }
}
function kiwiSignalDbm(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 10) return null;
  var bytes = new Uint8Array(buffer);
  if (bytes[0] !== 83 || bytes[1] !== 78 || bytes[2] !== 68) return null;
  var value = new DataView(buffer).getUint16(8,false) / 10 - 127;
  return value >= -160 && value <= 10 ? value : null;
}
// KiwiSDR sends SND frames: ASCII "SND", flags (1), sequence (4),
// S-meter (2), then big-endian 16-bit PCM when compression is disabled.
// Decoder explicitly rejects compressed frames and invalid packet tags.
function kiwiDecodeSnd(buffer) {
  if (!(buffer instanceof ArrayBuffer)) return null;
  var bytes = new Uint8Array(buffer);
  if (bytes.length <= 10 || bytes[0] !== 83 || bytes[1] !== 78 || bytes[2] !== 68) return null;
  // IQ uses a different header; ADPCM must never be interpreted as PCM.
  if (bytes[3] & 0x18) return null;
  if ((bytes.length - 10) % 2 !== 0) return null;
  var samples = new Int16Array((bytes.length - 10) / 2);
  var view = new DataView(buffer);
  for (var i = 0; i < samples.length; i++) samples[i] = view.getInt16(10 + i * 2, !!(bytes[3] & 0x80));
  return samples;
}

// Control messages are commonly binary frames, just like SND packets.
function kiwiControlMessage(data) {
  if (typeof data === 'string') return data.indexOf('MSG ') === 0 ? data : '';
  if (!(data instanceof ArrayBuffer) || data.byteLength < 4 || data.byteLength > 65536) return '';
  var bytes = new Uint8Array(data);
  if (bytes[0] !== 77 || bytes[1] !== 83 || bytes[2] !== 71 || bytes[3] !== 32) return '';
  var message = '';
  for (var i = 0; i < bytes.length; i++) message += String.fromCharCode(bytes[i]);
  return message;
}

function openKiwiAudio(url, name, options) {
  var authorized = typeof state !== 'undefined' && Array.isArray(state.receivers) && state.receivers.some(function (row) {
    return nativeKiwiAllowed(row) && validateReceiverUrl(row.url) === validateReceiverUrl(url);
  });
  if (!authorized) { toast(t('sdr_unavailable_native'));return; }
  if (typeof closeSDR === 'function' && $('sdr-modal') && !$('sdr-modal').hidden) closeSDR();
  var socketUrl = kiwiSocketAddress(url);
  if (!socketUrl) { toast(t('kiwi_failed')); return; }
  var tune = kiwiTuneCommand();
  if (!tune) { kiwiSetStatus(t('kiwi_invalid')); return; }
  if (typeof closeOpenWebRx === 'function') closeOpenWebRx({ keepAudio: true });
  var fm = $('audio');if (fm && typeof fm.pause === 'function') fm.pause();
  if (!options || !options.retry) kiwiRetryCount = 0;
  closeKiwiAudio({ keepAudio: true });
  var session = kiwiSession;
  var sampleRate = 12000;
  var authenticated = false, haveRate = false, gotSamples = false, failed = false;
  kiwiWaterfallSafe = true;
  kiwiCurrentSocketUrl = socketUrl;
  kiwiCurrentReceiver = {url:url,name:name || url};
  kiwiStats = {frames:0, samples:0, nonZeroSamples:0, sampleRate:0, signalDbm:null, underruns:0};
  kiwiLastFrame = Date.now();
  kiwiTouchActivity();
  kiwiLastMeter = 0;
  kiwiLastFailureCode = '';
  kiwiLastCloseCode = null;
  kiwiTuneAwaitingAudio = false;
  kiwiBufferTargetMs = 60;
  kiwiArrivalEmaMs = 0;
  kiwiLastArrivalMs = 0;
  kiwiHideFallback();
  if (options && options.autoFallback) kiwiAutoFallbackArmed = false;
  else if (!options || !options.retry) kiwiAutoFallbackArmed = true;
  $('kiwi-modal-name').textContent = '' + (name || '');
  $('kiwi-modal').hidden = false;
  kiwiUpdateControls();
  kiwiRenderReceiverChoices();
  kiwiRenderCyprusPresets();
  kiwiRenderRecent();
  if ($('kiwi-signal')) $('kiwi-signal').textContent = t('kiwi_signal_wait');
  if ($('kiwi-signal-meter')) $('kiwi-signal-meter').value = -160;
  kiwiSetStatus(t('kiwi_connecting'));
  var audio = $('kiwi-audio');
  function fail(retryable, reason) {
    if (session !== kiwiSession || failed) return;
    failed = true;
    kiwiWfReset();
    kiwiScanReset();
    kiwiLastFailureCode = reason || 'unknown';
    var retry = retryable === true && gotSamples && kiwiRetryCount < KIWI_RETRY_DELAYS_MS.length;
    kiwiReady = false;
    if (kiwiKeepAlive) { clearInterval(kiwiKeepAlive); kiwiKeepAlive = null; }
    if (kiwiWatchdog) { clearInterval(kiwiWatchdog); kiwiWatchdog = null; }
    if (kiwiIdleTimer) { clearInterval(kiwiIdleTimer); kiwiIdleTimer = null; }
    if (kiwiWs) { kiwiDropSocket(kiwiWs); kiwiWs = null; }
    kiwiFlushAudio();
    if (kiwiGain && typeof kiwiGain.disconnect === 'function') { try { kiwiGain.disconnect(); } catch (e) {} }
    if (kiwiAudioCtx && kiwiAudioCtx !== sdrAudioCtx) { kiwiAudioCtx.close().catch(function () {}); }
    kiwiAudioCtx = null;
    if (audio) { try { audio.pause(); audio.srcObject = null; } catch (e) {} }
    if ($('kiwi-enable-audio')) $('kiwi-enable-audio').hidden = true;
    kiwiGain = null;
    if (kiwiFailTimer) { clearTimeout(kiwiFailTimer); kiwiFailTimer = null; }
    if (retry) {
      kiwiRetryCount++;
      var retryDelay = kiwiJitteredDelay(KIWI_RETRY_DELAYS_MS[kiwiRetryCount - 1]);
      kiwiSetStatus(t('kiwi_retrying').replace('{n}',kiwiRetryCount).replace('{seconds}',Math.ceil(retryDelay / 1000)));
      kiwiRetryTimer = setTimeout(function () {
        if (session === kiwiSession) openKiwiAudio(url,name,{retry:true});
      },retryDelay);
    } else {
      kiwiHealthRecord(url, false, kiwiLastFailureCode);
      var statusKey = kiwiLastFailureCode === 'ip_limit' ? 'kiwi_ip_limit' :
        kiwiLastFailureCode === 'ended' ? 'kiwi_ended' :
        kiwiLastFailureCode === 'denied' ? 'kiwi_denied' :
        kiwiLastFailureCode === 'timeout' ? 'kiwi_timeout' :
        kiwiLastFailureCode === 'transport' ? 'kiwi_transport' : 'kiwi_failed';
      kiwiSetStatus(t(statusKey));
      toast(t(statusKey));
      if (kiwiLastFailureCode === 'ip_limit' && $('kiwi-direct-open')) {
        $('kiwi-direct-open').href = kiwiFullReceiverUrl(url) || url;
        $('kiwi-direct-open').hidden = false;
      }
      kiwiShowFallback(url);
      kiwiMaybeAutoFallback(url);
    }
  }
  if (!window.WebSocket) { fail(false); return; }
  if (kiwiDraining >= KIWI_DRAIN_MAX) {
    // Wait for a seat instead of collecting refusals across receivers.
    sdrWarmAudioContext();
    kiwiRetryTimer = setTimeout(function () {
      if (session === kiwiSession) openKiwiAudio(url,name,{retry:true});
    },400);
    return;
  }
  var warmed = sdrWarmAudioContext();
  if (!warmed) { fail(false); return; }
  try {
    kiwiAudioCtx = warmed;
    kiwiGain = kiwiAudioCtx.createGain();
    kiwiSyncGain();
    kiwiGain.connect(kiwiAudioCtx.destination);
    if (audio) { try { audio.pause(); audio.srcObject = null; } catch (e) {} }
    kiwiAudioCtx.onstatechange = function () { if (session === kiwiSession && !failed) kiwiSyncAudioState(); };
    var resumed = kiwiAudioCtx.resume();
    if (resumed && typeof resumed.then === 'function') {
      resumed.then(
        function () { if (session === kiwiSession && !failed) kiwiSyncAudioState(); },
        function () { if (session === kiwiSession && !failed) kiwiSyncAudioState(); }
      );
    }
    kiwiSyncAudioState();
  } catch (e) { fail(false); return; }
  var ws;
  try { ws = new WebSocket(socketUrl); } catch (e) { fail(false); return; }
  ws.binaryType = 'arraybuffer';
  kiwiWs = ws;
  // Directory + DNS + upstream upgrade each have bounded setup work in the bridge.
  kiwiFailTimer = setTimeout(function () { fail(false,'timeout'); },30000);
  ws.onopen = function () {
    if (session === kiwiSession && !failed) {
      kiwiSetStatus(t('kiwi_auth'));
      try { ws.send('SET auth t=kiwi p='); } catch (e) { fail(gotSamples,'transport'); }
    }
  };
  ws.onmessage = function (ev) {
    if (session !== kiwiSession || failed) return;
    var msg = kiwiControlMessage(ev.data);
    if (msg) {
      if (/(?:^|\s)ip_limit(?:=|\s|$)/i.test(msg)) { fail(false,'ip_limit'); return; }
      if (/(?:^|\s)(?:badp=[1-9][0-9]*|too_busy(?:=|\s|$)|down=|fault(?:=|\s|$)|no_channels(?:=|\s|$))/i.test(msg)) { fail(false,'denied'); return; }
      var leaseMatch = /^MSG wf_lease=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(msg);
      if (leaseMatch && kiwiWfEnabled) kiwiStartWaterfall(leaseMatch[1], socketUrl);
      // Original KiwiSDR firmware announces firmware_sel. It never
      // answers our waterfall setup with rows, then ends the audio too after
      // ~50 s. Likely cause, not yet proven: it wants maxdb and mindb in one
      // command, which the bridge does not relay.
      if (/(?:^|\s)firmware_sel=/.test(msg)) kiwiWaterfallSafe = false;
      if (/(?:^|\s)badp=0(?:\s|$)/.test(msg)) authenticated = true;
      var rate = /(?:^|\s)audio_rate=([0-9.]+)/.exec(msg);
      if (rate && Number(rate[1]) > 1000 && Number(rate[1]) < 96000) {
        sampleRate = Number(rate[1]);haveRate = true;
        if (kiwiReady) ws.send('SET AR OK in=' + sampleRate + ' out=' + kiwiAudioCtx.sampleRate);
      }
      if (!kiwiReady && authenticated && haveRate) {
        kiwiReady = true;
        ws.send('SET compression=0');
        ws.send('SET AR OK in=' + sampleRate + ' out=' + kiwiAudioCtx.sampleRate);
        ws.send(kiwiSquelchCommand());
        ws.send('SET ident_user=Radio%20Atlas');
        ws.send(kiwiAgcCommand());
        var latestTune = kiwiTuneCommand();
        if (!latestTune) { fail(false); return; }
        kiwiUpdateControls();
        ws.send(latestTune);
        ws.send('SET keepalive');
        if (!kiwiWaterfallSafe) kiwiWfSetStatus('kiwi_wf_unavailable');
        else if (kiwiWfEnabled && !kiwiWfLeaseRequested && kiwiWfIsRelayed(socketUrl)) {
          kiwiWfLeaseRequested = true;
          ws.send('SET wf_lease');
        }
      }
      return;
    }
    if (!kiwiReady) return;
    var samples = kiwiDecodeSnd(ev.data);
    if (!samples || !samples.length) return;
    kiwiLastFrame = Date.now();
    // Adaptive target: track SND inter-arrival gaps (EMA); a healthy stream
    // keeps the 60 ms floor, congested links deepen the prebuffer to 200 ms.
    var gapMs = kiwiLastArrivalMs ? Date.now() - kiwiLastArrivalMs : 0;
    if (gapMs > 0 && gapMs < 2000) {
      kiwiArrivalEmaMs = kiwiArrivalEmaMs ? kiwiArrivalEmaMs * 0.8 + gapMs * 0.2 : gapMs;
      kiwiBufferTargetMs = Math.max(60, Math.min(200, Math.round(kiwiArrivalEmaMs * 1.2 + 20)));
    }
    kiwiLastArrivalMs = Date.now();
    kiwiStats.frames++;kiwiStats.samples += samples.length;kiwiStats.sampleRate = sampleRate;
    kiwiStats.signalDbm = kiwiSignalDbm(ev.data);
    var currentHasAudio = false;
    for (var i = 0; i < samples.length; i++) if (samples[i] !== 0) { kiwiStats.nonZeroSamples++; currentHasAudio = true; }
    var tuneConfirmed = kiwiTuneAwaitingAudio && currentHasAudio;
    if (tuneConfirmed) kiwiTuneAwaitingAudio = false;
    if (Date.now() - kiwiLastMeter >= 250 && kiwiStats.signalDbm !== null) {
      kiwiLastMeter = Date.now();
      if ($('kiwi-signal')) $('kiwi-signal').textContent = kiwiStats.signalDbm.toFixed(1) + ' dBm';
      if ($('kiwi-signal-meter')) $('kiwi-signal-meter').value = kiwiStats.signalDbm;
    }
    if (!gotSamples) {
      gotSamples = true;
      if (kiwiFailTimer) { clearTimeout(kiwiFailTimer); kiwiFailTimer = null; }
      kiwiHealthRecord(url, true, '');
      kiwiHideFallback();
      kiwiSyncAudioState();
      kiwiSaveSession();
    } else if (tuneConfirmed) kiwiSaveSession();
    kiwiFeedAudio(samples,sampleRate);
    if (typeof directMarkVerified === 'function' && kiwiStats.nonZeroSamples > 0 && kiwiAudioCtx && kiwiAudioCtx.state === 'running') directMarkVerified('kiwi',url);
  };
  ws.onerror = function () { fail(gotSamples,'transport'); };
  ws.onclose = function (event) {
    // WebSocket's browser API does not expose HTTP 429/502 handshake statuses.
    // Never claim a specific quota result without server-side log evidence.
    if (session !== kiwiSession) return;
    kiwiLastCloseCode = event && Number.isInteger(event.code) ? event.code : null;
    var code = kiwiLastCloseCode;
    var retryable = gotSamples && code !== 1000 && code !== 1008 && code !== 1009 && code !== 1013;
    fail(retryable, code === 1000 ? 'ended' : (code === 1008 || code === 1009 || code === 1013) ? 'denied' : 'transport');
  };
  kiwiKeepAlive = setInterval(function () {
    if (session === kiwiSession && !failed && ws.readyState === WebSocket.OPEN) {
      // A socket closing under the interval must not raise uncaught errors.
      try { ws.send('SET keepalive'); } catch (e) {}
    }
  },10000);
  kiwiWatchdog = setInterval(function () {
    if (session === kiwiSession && gotSamples && Date.now() - kiwiLastFrame > 20000) fail(true,'audio_timeout');
  },5000);
  if (kiwiWfIsRelayed(socketUrl)) {
    kiwiIdleTimer = setInterval(function () {
      if (session !== kiwiSession || failed || !kiwiWs || kiwiWs.readyState !== WebSocket.OPEN) return;
      if (typeof document !== 'undefined' && document.hidden && Date.now() - kiwiLastActivityAt >= KIWI_IDLE_TIMEOUT_MS) {
        kiwiCloseForIdle();
      }
    },30000);
  }
}


/* ================= KiwiSDR dial-side station hints (SDR-7 / Advanced SDR Engine) =================
   The crawler keeps only broadcasts that were on air at its UTC snapshot, so
   anything shown here was scheduled on air recently near this dial. A schedule
   row is an identity hint, never proof the station is audible on this receiver
   right now. Matching is +/-5 kHz to absorb dial rounding and channel drift. */
var KIWI_EIBI_WINDOW_KHZ = 5;
var KIWI_EIBI_MAX_ROWS = 6;
function kiwiEibiMatches(freqKHz) {
  var freq = Number(freqKHz);
  var rows = typeof state !== 'undefined' && Array.isArray(state.eibi) ? state.eibi : [];
  if (!Number.isFinite(freq) || !rows.length) return [];
  return rows.filter(function (x) {
    if (!x || !Number.isFinite(Number(x.f))) return false;
    if (/^ISR\b/i.test(String(x.n || ''))) return false;
    return Math.abs(Number(x.f) - freq) <= KIWI_EIBI_WINDOW_KHZ;
  }).slice(0, KIWI_EIBI_MAX_ROWS);
}
function kiwiRenderEibiHint() {
  var box = $('kiwi-eibi');
  if (!box) return;
  var rows = kiwiEibiMatches(kiwiControlValue('kiwi-freq', NaN));
  if (!rows.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  var nowMin = kiwiUtcNowMin();
  box.innerHTML = '<p class="kiwi-scan-caption">' + esc(t('kiwi_eibi_hint')) + '</p>' + rows.map(function (x) {
    var onAir = kiwiEibiOnAirNow(x, nowMin) === true;
    return '<div class="kiwi-scan-row"><strong dir="ltr">' + (Number(x.f) / 1000).toFixed(3) + ' MHz</strong>' +
      '<span dir="ltr">' + esc(x.s + '–' + x.e) + ' UTC</span><span>' + esc(x.n || '') +
      (onAir ? ' <span class="kiwi-eibi-now">' + esc(t('kiwi_eibi_now')) + '</span>' : '') + '</span></div>';
  }).join('');
}
/* ================= Day/night propagation intelligence (SDR-8 / Advanced SDR Engine) =================
   Classic shortwave physics as an honest client-side estimate: the D layer
   (daytime absorption) collapses at night, so lower bands favor darkness and
   higher bands favor daylight. Solar geometry here is a low-precision
   approximation (declination by day-of-year, subsolar longitude from UTC with
   the equation of time neglected) and day/night is evaluated at the visitor's
   own longitude taken from the local time zone. It is a planning hint only —
   never a substitute for the receiver's own S-meter. */
var KIWI_PROP_LOW_KHZ = 10000;
var KIWI_PROP_HIGH_KHZ = 13000;
function kiwiHhmmToMin(v) {
  var m = /^(\d{1,2})(\d{2})$/.exec(String(v == null ? '' : v));
  if (!m) return null;
  var h = Number(m[1]), min = Number(m[2]);
  if (h > 24 || min > 59) return null;
  return h * 60 + min;
}
/* Duck-typed date guard: cross-realm Date objects (tests, iframes) must still
   be recognized — instanceof alone rejects foreign-realm instances. */
function kiwiAsDate(v) {
  return v && typeof v.getUTCFullYear === 'function' && typeof v.getUTCHours === 'function' ? v : new Date();
}
function kiwiUtcNowMin(date) {
  var d = kiwiAsDate(date);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}
function kiwiEibiOnAirNow(x, nowMin) {
  var s = kiwiHhmmToMin(x && x.s);
  var e = kiwiHhmmToMin(x && x.e);
  var now = Number(nowMin);
  if (s === null || e === null || !Number.isFinite(now)) return null;
  now = ((now % 1440) + 1440) % 1440;
  if (e === s) return false;
  /* EIBI end times are inclusive: a row ending 0459 is still on air at 04:59. */
  if (e > s) return now >= s && now <= e;
  return now >= s || now <= e;
}
function kiwiSunDeclinationDeg(date) {
  var d = kiwiAsDate(date);
  var doy = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) -
    Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000;
  return 23.44 * Math.sin((2 * Math.PI / 365.24) * (doy + 284));
}
function kiwiSubsolarLonDeg(date) {
  var d = kiwiAsDate(date);
  var hours = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  var lon = 180 - hours * 15;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return lon;
}
function kiwiUserLonDeg() {
  try {
    var offset = new Date().getTimezoneOffset();
    if (!Number.isFinite(offset)) return 0;
    return Math.max(-180, Math.min(180, -offset / 4));
  } catch (e) { return 0; }
}
function kiwiDaylightAtLonDeg(date, lonDeg) {
  var lon = Number(lonDeg);
  if (!Number.isFinite(lon)) return null;
  var ha = lon - kiwiSubsolarLonDeg(date);
  if (ha > 180) ha -= 360;
  if (ha < -180) ha += 360;
  return Math.abs(ha) < 90;
}
function kiwiPropagationClass(freqKHz) {
  var f = Number(freqKHz);
  if (!Number.isFinite(f) || f <= 0) return null;
  if (f <= KIWI_PROP_LOW_KHZ) return 'low';
  if (f >= KIWI_PROP_HIGH_KHZ) return 'high';
  return 'mid';
}
function kiwiRenderProp() {
  var box = $('kiwi-prop');
  if (!box) return;
  var day = kiwiDaylightAtLonDeg(new Date(), kiwiUserLonDeg());
  var mode = day === false ? t('kiwi_prop_night') : t('kiwi_prop_day');
  var freq = Number(kiwiControlValue('kiwi-freq', NaN));
  var cls = kiwiPropagationClass(freq);
  var dial = cls === 'low' ? t('kiwi_prop_low') : cls === 'high' ? t('kiwi_prop_high') : t('kiwi_prop_mid');
  var dialText = Number.isFinite(freq) && freq > 0 ? (freq / 1000).toFixed(3) + ' MHz' : '—';
  box.hidden = false;
  box.innerHTML = '<p class="kiwi-scan-caption">' + esc(t('kiwi_prop_title')) + '</p>' +
    '<div class="kiwi-scan-row"><span>' + (day === false ? '🌙' : '☀️') + '</span><span>' + esc(mode) + '</span></div>' +
    '<div class="kiwi-scan-row"><span dir="ltr">' + esc(dialText) + '</span><span>' + esc(dial) + '</span></div>' +
    '<p class="kiwi-scan-caption">' + esc(t('kiwi_prop_est')) + '</p>';
}
/* ================= KiwiSDR band scanner (SDR-5 / Advanced SDR Engine) =================
   Polite client-side scan of a frequency range across the OPEN Kiwi session.
   A detection is RF energy measured by this receiver above a threshold at scan
   time — never a verified station identity. The scan retunes only the user's
   own session, restores the previous frequency when it ends, and always stops
   with the session (no background scanning, no extra sockets, no auto-retry). */

var KIWI_SCAN_DWELL_MS = 1500;
var KIWI_SCAN_MAX_STEPS = 240;
var KIWI_SCAN_MIN_KHZ = 10;
var KIWI_SCAN_MAX_KHZ = 30000;
var KIWI_SCAN_PRESETS = [
  {id:'mw',start:531,end:1701,step:9,key:'scan_band_mw'},
  {id:'lw',start:148,end:283,step:9,key:'scan_band_lw'},
  {id:'b120',start:2300,end:2495,step:5,meters:120},
  {id:'b90',start:3200,end:3400,step:5,meters:90},
  {id:'b75',start:3900,end:4000,step:5,meters:75},
  {id:'b60',start:4750,end:5060,step:5,meters:60},
  {id:'b49',start:5900,end:6200,step:5,meters:49},
  {id:'b41',start:7200,end:7450,step:5,meters:41},
  {id:'b31',start:9400,end:9900,step:5,meters:31},
  {id:'b25',start:11600,end:12100,step:5,meters:25},
  {id:'b22',start:13570,end:13870,step:5,meters:22},
  {id:'b19',start:15100,end:15830,step:5,meters:19},
  {id:'b16',start:17480,end:17900,step:5,meters:16},
  {id:'b13',start:21450,end:21850,step:5,meters:13},
  {id:'b11',start:25670,end:26100,step:5,meters:11},
  {id:'ham80',start:3500,end:3900,step:5,meters:80,ham:true},
  {id:'ham40',start:7000,end:7200,step:5,meters:40,ham:true},
  {id:'ham20',start:14000,end:14350,step:5,meters:20,ham:true}
];
var kiwiScan = {state:'idle',plan:[],index:0,detections:[],timer:null,threshold:-100,restoreKHz:null};

function kiwiScanPlan(startKHz,endKHz,stepKHz) {
  var start = Math.round(Number(startKHz)), end = Math.round(Number(endKHz)), step = Math.round(Number(stepKHz));
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(step)) return null;
  if (start < KIWI_SCAN_MIN_KHZ || end > KIWI_SCAN_MAX_KHZ || end < start || step < 1) return null;
  var total = Math.floor((end - start) / step) + 1;
  if (total > KIWI_SCAN_MAX_STEPS) return null;
  var plan = [];
  for (var f = start; f <= end; f += step) plan.push(f);
  return plan;
}
function kiwiScanPresetLabel(preset) {
  var range = ' (' + preset.start + '–' + preset.end + ' kHz)';
  if (preset.key) return t(preset.key) + range;
  return t(preset.ham ? 'scan_band_ham' : 'scan_band_bc').replace('{m}',String(preset.meters)) + range;
}
function kiwiScanRenderPresets() {
  var sel = $('kiwi-scan-preset');
  if (!sel) return;
  sel.innerHTML = KIWI_SCAN_PRESETS.map(function (preset,index) {
    return '<option value="' + index + '">' + esc(kiwiScanPresetLabel(preset)) + '</option>';
  }).join('');
}
function kiwiScanFillInputs(preset) {
  var from = $('kiwi-scan-from'), to = $('kiwi-scan-to'), step = $('kiwi-scan-step');
  if (!from || !to || !step || !preset) return;
  from.value = String(preset.start);
  to.value = String(preset.end);
  step.value = String(preset.step);
}
function kiwiScanSetStatus(text) {
  var el = $('kiwi-scan-status');
  if (el) el.textContent = text;
}
function kiwiScanPauseLabel(key) {
  var btn = $('kiwi-scan-pause');
  if (btn) btn.textContent = t(key);
}
function kiwiScanRenderResults() {
  var list = $('kiwi-scan-results');
  if (!list) return;
  if (!kiwiScan.detections.length) {
    list.innerHTML = '<p class="kiwi-scan-caption">' + esc(t('kiwi_scan_none')) + '</p>';
    return;
  }
  var rows = kiwiScan.detections.slice().sort(function (a,b) { return b.dbm - a.dbm; }).slice(0,60);
  list.innerHTML = '<p class="kiwi-scan-caption">' + esc(t('kiwi_scan_results').replace('{n}',String(kiwiScan.detections.length))) + '</p>' +
    rows.map(function (row) {
      return '<div class="kiwi-scan-row"><strong dir="ltr">' + row.frequency.toFixed(0) + ' kHz</strong>' +
        '<span dir="ltr">' + row.dbm.toFixed(1) + ' dBm</span>' +
        '<button class="btn ghost" type="button" data-kiwi-scan-use="' + row.frequency.toFixed(3) + '">' + esc(t('kiwi_scan_listen')) + '</button></div>';
    }).join('') +
    '<p class="kiwi-scan-caption">' + esc(t('kiwi_scan_energy')) + '</p>';
}
function kiwiScanTuneCommand(freqKHz) {
  var freq = Number(freqKHz);
  if (!Number.isFinite(freq) || freq < KIWI_SCAN_MIN_KHZ || freq > KIWI_SCAN_MAX_KHZ) return '';
  var mode = String(kiwiControlValue('kiwi-mode','am')).toLowerCase();
  var cuts = kiwiModeCuts(mode,kiwiControlValue('kiwi-bandwidth','normal'));
  if (!cuts) return '';
  return 'SET mod=' + mode + ' low_cut=' + cuts[0] + ' high_cut=' + cuts[1] + ' freq=' + freq.toFixed(3);
}
function kiwiScanApply(freqKHz) {
  var command = kiwiScanTuneCommand(freqKHz);
  if (!command || !kiwiReady || !kiwiWs || kiwiWs.readyState !== WebSocket.OPEN) return false;
  // Scan retune only: never sets kiwiTuneAwaitingAudio and never touches the
  // saved session record, so scan frequencies cannot overwrite the last
  // audibly confirmed tuning.
  kiwiWs.send(command);
  return true;
}
function kiwiScanClearTimer() {
  if (kiwiScan.timer) { clearTimeout(kiwiScan.timer);kiwiScan.timer = null; }
}
function kiwiScanSchedule() {
  kiwiScanClearTimer();
  kiwiScan.timer = setTimeout(kiwiScanStep,KIWI_SCAN_DWELL_MS);
}
function kiwiScanProgressText(freqKHz) {
  return t('kiwi_scan_progress').replace('{freq}',String(freqKHz))
    .replace('{done}',String(Math.min(kiwiScan.index + 1,kiwiScan.plan.length)))
    .replace('{total}',String(kiwiScan.plan.length));
}
function kiwiScanStep() {
  kiwiScan.timer = null;
  if (kiwiScan.state !== 'scanning') return;
  var freq = kiwiScan.plan[kiwiScan.index];
  if (freq === undefined) { kiwiScanStop(false);return; }
  var dbm = kiwiStats.signalDbm;
  if (dbm !== null && dbm >= kiwiScan.threshold) {
    var existing = kiwiScan.detections.find(function (row) { return row.frequency === freq; });
    if (existing) { if (dbm > existing.dbm) existing.dbm = dbm; }
    else kiwiScan.detections.push({frequency:freq,dbm:dbm});
    kiwiScanRenderResults();
  }
  kiwiScan.index++;
  if (kiwiScan.index >= kiwiScan.plan.length) { kiwiScanFinish();return; }
  if (!kiwiScanApply(kiwiScan.plan[kiwiScan.index])) { kiwiScanStop(false);return; }
  kiwiScanSetStatus(kiwiScanProgressText(kiwiScan.plan[kiwiScan.index]));
  kiwiScanSchedule();
}
function kiwiScanRestoreFrequency() {
  if (kiwiScan.restoreKHz === null) return;
  var restore = Number(kiwiScan.restoreKHz);
  kiwiScan.restoreKHz = null;
  var input = $('kiwi-freq');
  if (input && Number.isFinite(restore) && restore >= KIWI_SCAN_MIN_KHZ && restore <= KIWI_SCAN_MAX_KHZ) {
    input.value = restore.toFixed(3);
    kiwiSendTune();
  }
}
function kiwiScanFinish() {
  kiwiScan.state = 'idle';
  kiwiScanPauseLabel('kiwi_scan_pause');
  kiwiScanSetStatus(t('kiwi_scan_done').replace('{n}',String(kiwiScan.detections.length)));
  kiwiScanRestoreFrequency();
}
function kiwiScanStart() {
  if (kiwiScan.state === 'scanning') return; // one scan per session — no duplicate timers
  if (!kiwiReady || !kiwiWs || kiwiWs.readyState !== WebSocket.OPEN) { kiwiScanSetStatus(t('kiwi_scan_no_session'));return; }
  var from = $('kiwi-scan-from'), to = $('kiwi-scan-to'), step = $('kiwi-scan-step'), threshold = $('kiwi-scan-threshold');
  var plan = kiwiScanPlan(from ? from.value : '',to ? to.value : '',step ? step.value : '');
  if (!plan || !kiwiScanTuneCommand(plan[0])) {
    kiwiScanSetStatus(t('kiwi_scan_invalid').replace('{n}',String(KIWI_SCAN_MAX_STEPS)));
    return;
  }
  var freqInput = $('kiwi-freq');
  var current = freqInput ? Number(freqInput.value) : NaN;
  kiwiScan.restoreKHz = Number.isFinite(current) ? current : null;
  var threshold = threshold ? Math.round(Number(threshold.value)) : NaN;
  kiwiScan.threshold = Number.isFinite(threshold) ? Math.max(-140,Math.min(0,threshold)) : -100;
  kiwiScan.plan = plan;
  kiwiScan.index = 0;
  kiwiScan.detections = [];
  kiwiScan.state = 'scanning';
  kiwiScanPauseLabel('kiwi_scan_pause');
  kiwiScanRenderResults();
  kiwiScanApply(plan[0]);
  kiwiScanSetStatus(kiwiScanProgressText(plan[0]));
  kiwiScanSchedule();
}
function kiwiScanPause() {
  if (kiwiScan.state !== 'scanning') return;
  kiwiScanClearTimer();
  kiwiScan.state = 'paused';
  kiwiScanPauseLabel('kiwi_scan_resume');
  kiwiScanSetStatus(t('kiwi_scan_paused').replace('{freq}',String(kiwiScan.plan[kiwiScan.index] || '')));
}
function kiwiScanResume() {
  if (kiwiScan.state !== 'paused') return;
  if (!kiwiReady || !kiwiWs || kiwiWs.readyState !== WebSocket.OPEN) { kiwiScanSetStatus(t('kiwi_scan_no_session'));return; }
  kiwiScan.state = 'scanning';
  kiwiScanPauseLabel('kiwi_scan_pause');
  kiwiScanSetStatus(kiwiScanProgressText(kiwiScan.plan[kiwiScan.index] || ''));
  kiwiScanSchedule();
}
function kiwiScanStop(cancelled) {
  kiwiScanClearTimer();
  kiwiScan.state = 'idle';
  kiwiScanPauseLabel('kiwi_scan_pause');
  if (cancelled) kiwiScanSetStatus(t('kiwi_scan_stopped'));
  kiwiScanRestoreFrequency();
}
function kiwiScanReset() { // session gone: drop the scan without touching any receiver
  kiwiScanClearTimer();
  kiwiScan.state = 'idle';
  kiwiScan.plan = [];
  kiwiScan.index = 0;
  kiwiScan.detections = [];
  kiwiScan.restoreKHz = null;
  kiwiScanRenderResults();
}
function kiwiScanUse(freqText) {
  var freq = Number(freqText);
  if (!Number.isFinite(freq) || freq < KIWI_SCAN_MIN_KHZ || freq > KIWI_SCAN_MAX_KHZ) return;
  kiwiScanClearTimer();
  kiwiScan.state = 'idle';
  kiwiScanPauseLabel('kiwi_scan_pause');
  var input = $('kiwi-freq');
  if (input) input.value = freq.toFixed(3);
  kiwiSendTune();
  kiwiScanSetStatus(t('kiwi_scan_tuned').replace('{freq}',freq.toFixed(0)));
}


var API = { stopReceivers:stopReceivers, openOpenWebRx:openOpenWebRx,closeOpenWebRx:closeOpenWebRx,owrxDiagnostics:owrxDiagnostics, reconnectKiwi: kiwiReconnect, navigateKiwi: kiwiNavigateReceiver, restoreKiwi: kiwiRestoreSession, kiwiDiagnostics: function () { return Object.assign({contextState:kiwiAudioCtx ? kiwiAudioCtx.state : 'closed',retries:kiwiRetryCount,receiver:kiwiCurrentReceiver ? kiwiCurrentReceiver.url : '',failureCode:kiwiLastFailureCode,closeCode:kiwiLastCloseCode,bufferTargetMs:kiwiBufferTargetMs,cooldowns:kiwiHealthCooldownSummary(),memoryCount:kiwiReadMemories().length,baseLatency:(kiwiAudioCtx && Number.isFinite(kiwiAudioCtx.baseLatency)) ? kiwiAudioCtx.baseLatency : null,outputLatency:(kiwiAudioCtx && Number.isFinite(kiwiAudioCtx.outputLatency)) ? kiwiAudioCtx.outputLatency : null}, kiwiStats); }, renderSDR: renderSDR, renderWspr: renderWspr, renderWebSdrs: renderWebSdrs, renderSatnogs: renderSatnogs, renderSpace: renderSpace, renderEibi: renderEibi, buildBandFilter: buildBandFilter, openSDR: openSDR, closeSDR: closeSDR, openKiwiAudio: openKiwiAudio, closeKiwiAudio: closeKiwiAudio, scanKiwiStart: kiwiScanStart, scanKiwiPause: kiwiScanPause, scanKiwiResume: kiwiScanResume, scanKiwiStop: kiwiScanStop,
  preferFallback: function (pick) { kiwiPreferredFallback = pick; }, tuneKiwi: kiwiTuneTo, stepKiwi: kiwiStepTune, kiwiChoices: kiwiHealthyChoices, kiwiProven: kiwiProvenAudio, warmAudio: sdrWarmAudioContext,
  kiwiCurrentUrl: function () { return kiwiCurrentReceiver && !$('kiwi-modal').hidden ? kiwiCurrentReceiver.url : ''; },
  kiwiOnAirNow: function (row) { return kiwiEibiOnAirNow(row,kiwiUtcNowMin()); } };
var booted = false;
export function boot() {
  if (booted) return API;
  booted = true;
  RA_MODULES.sdr = API;
  raMergeStr(STR_SDR);
  applyI18n();
  kiwiLoadSettings();
  owrxLoadSession();
  renderSdrResumeChip();
  // The user may type while the lazy module is downloading.
  state.filters.q = $('q').value;
  loadKiwi();
  loadSpace();
  loadEibi();
  loadWspr();
  loadWebSdrs();
  loadSatnogs();
  loadReceiverAudioChecks();

  var qTimer = null;
  $('q').addEventListener('input', function () {
    clearTimeout(qTimer);
    var v = this.value;
    qTimer = setTimeout(function () { state.filters.q = v; renderSDR(); renderWebSdrs(); renderSatnogs(); }, 150);
  });
  $('band').addEventListener('change', function () { state.filters.band = this.value; renderSDR(); });
  $('sort').addEventListener('change', function () {
    state.filters.sort = this.value;
    if (this.value === 'near' && !state.geo) ensureGeo(function () { renderSDR(); });
    renderSDR();
  });
  $('online-only').addEventListener('change', function () { state.filters.onlineOnly = this.checked; renderSDR(); });
  $('free-only').addEventListener('change', function () { state.filters.freeOnly = this.checked; renderSDR(); });
  $('minsnr').addEventListener('change', function () { state.filters.minSnr = Number(this.value) || 0; renderSDR(); });
  $('https-only').addEventListener('change', function () { state.filters.httpsOnly = this.checked; renderSDR(); renderWebSdrs(); renderSatnogs(); });
  $('rx-type').addEventListener('change', function () { state.filters.rxType = this.value; renderSDR(); renderWebSdrs(); renderSatnogs(); });
  ['websdr', 'owrx', 'satnogs'].forEach(function (kind) {
    var g = $('grid-' + kind);
    if (g) g.addEventListener('click', function (e) {
      var el = e.target;
      if (el && el.closest && el.closest('.web-more')) { state.webLimits[kind] += 150; renderWebSdrs(); renderSatnogs(); }
    });
  });
  var alertBtn = $('space-alert-btn');
  if (alertBtn) alertBtn.addEventListener('click', toggleSpaceAlerts);
  var eibiSearch = $('eibi-q');
  if (eibiSearch) eibiSearch.addEventListener('input', function () { state.eibiQ = this.value; renderEibi(); });


  $('grid-direct').addEventListener('change',renderDirectReceivers);
  $('direct-only-verified').addEventListener('change',renderDirectReceivers);
  $('direct-more').addEventListener('click',function () { directLimit += 24;renderDirectReceivers(); });
  // Warm the shared SDR AudioContext synchronously in the click gesture,
  // before the lazy import resolves and the native player opens. Capture
  // phase so it runs before the app-level delegated open handlers.
  document.addEventListener('click',function (event) {
    var button = event.target && event.target.closest ? event.target.closest('button.kiwi-ws, button.owrx-native, #kiwi-reconnect, #kiwi-fallback, #kiwi-restore, #kiwi-prev, #kiwi-next, #kiwi-enable-audio, #owrx-reconnect, #owrx-enable-audio, #sdr-resume, #sdr-native') : null;
    if (button) sdrWarmAudioContext();
  },true);
  document.addEventListener('click',function (event) {
    var button = event.target.closest && event.target.closest('button.owrx-native');
    if (button) openOpenWebRx(button.getAttribute('data-url'),button.getAttribute('data-name'));
  });
  $('owrx-close').addEventListener('click',function () { closeOpenWebRx(); });
  if ($('owrx-enable-audio')) $('owrx-enable-audio').addEventListener('click',function () {
    var ctx = sdrWarmAudioContext();
    owrxSyncGain();
    if (ctx && typeof ctx.resume === 'function') {
      var p = ctx.resume();
      if (p && typeof p.then === 'function') p.then(owrxSyncAudioState, owrxSyncAudioState);
    }
    owrxSyncAudioState();
  });
  if ($('owrx-audio')) $('owrx-audio').addEventListener('volumechange',owrxSyncGain);
  if ($('sdr-resume')) $('sdr-resume').addEventListener('click',sdrResumeOpen);
  $('owrx-disconnect').addEventListener('click',function () { owrxStopSession();owrxSetStatus('owrx_disconnect'); });
  $('owrx-reconnect').addEventListener('click',function () { sdrWarmAudioContext(); if (owrxReceiver) openOpenWebRx(owrxReceiver.url,owrxReceiver.name); });
  $('owrx-freq').addEventListener('change',owrxTune);
  $('owrx-mode').addEventListener('change',owrxTune);
  $('owrx-step').addEventListener('change',function () { $('owrx-freq').step = this.value; });
  $('owrx-down').addEventListener('click',function () { owrxStepTune(-1); });
  $('owrx-up').addEventListener('click',function () { owrxStepTune(1); });
  $('owrx-profile').addEventListener('change',function () {
    var current = owrxConfig && owrxConfig.sdr_id + '|' + owrxConfig.profile_id;
    if (this.value === current && owrxRange() && !owrxExpectedProfile) return;
    if (!owrxClient || !owrxClient.selectProfile(this.value)) { owrxSetStatus('owrx_invalid');return; }
    owrxExpectedProfile = this.value;owrxProfileSelected = true;owrxPreferredProfile = null;
    owrxArmAudioDeadline();owrxFlushAudio();
    owrxPendingTune = null;owrxConfigKey = '';owrxSetControls(false);owrxResetSpectrum();owrxSetStatus('owrx_wait_config');
  });
  $('owrx-freq').addEventListener('keydown',function (event) {
    if (event.key === 'Enter') { event.preventDefault();owrxTune(); }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault();owrxStepTune(event.key === 'ArrowUp' ? 1 : -1); }
  });
  $('owrx-modal').addEventListener('keydown',function (event) {
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault();closeOpenWebRx();return; }
    if (event.key === 'Tab') {
      var controls = Array.from(this.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),audio[controls]')).filter(function (el) { return !el.hidden && el.getClientRects().length > 0; });
      var first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault();last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault();first.focus(); }
    }
  });
  $('kiwi-modal').addEventListener('keydown',function (event) {
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault();closeKiwiAudio(); }
  });
  $('kiwi-freq').addEventListener('keydown',function (event) {
    if (event.key === 'Enter') { event.preventDefault();kiwiSendTune(); }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault();kiwiStepTune(event.key === 'ArrowUp' ? 1 : -1); }
  });
  $('sdr-modal-close').addEventListener('click', closeSDR);
  $('sdr-modal').addEventListener('keydown',function (event) {
    if (event.key === 'Escape') { event.preventDefault();closeSDR();return; }
    if (event.key !== 'Tab') return;
    var controls = Array.from(this.querySelectorAll('button:not([disabled]),a[href],select:not([disabled]),summary,iframe')).filter(function (el) {
      return !el.hidden && el.getClientRects().length > 0;
    });
    var first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault();last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault();first.focus(); }
  });
  $('sdr-receiver').addEventListener('change',function () {
    var row = receiverRows().find(function (r) { return r.key === $('sdr-receiver').value; });
    if (row) openSDR(row.url,row.name,row.type);
  });
  $('sdr-prev').addEventListener('click',function () { sdrNavigate(-1); });
  $('sdr-next').addEventListener('click',function () { sdrNavigate(1); });
  $('sdr-reload').addEventListener('click',sdrStartFrame);
  $('sdr-native').addEventListener('click',function () {
    if (nativeKiwiAllowed(sdrCurrentReceiver)) openKiwiAudio(sdrCurrentReceiver.url,sdrCurrentReceiver.name);
  });
  $('sdr-fullscreen').addEventListener('click',function () {
    var expanded = $('sdr-modal').classList.toggle('sdr-expanded');
    this.setAttribute('aria-pressed',String(expanded));
    this.textContent = t(expanded ? 'kiwi_leave_fullscreen' : 'kiwi_fullscreen');
  });
  $('kiwi-modal-close').addEventListener('click', closeKiwiAudio);
  $('kiwi-freq').addEventListener('change', function () {
    kiwiSendTune();
  });
  $('kiwi-mode').addEventListener('change', function () {
    kiwiSendTune();
  });
  ['kiwi-bandwidth'].forEach(function (id) { if ($(id)) $(id).addEventListener('change',kiwiSendTune); });
  if ($('kiwi-step')) $('kiwi-step').addEventListener('change',function () { kiwiUpdateControls();kiwiSaveSession(); });
  if ($('kiwi-down')) $('kiwi-down').addEventListener('click',function () { kiwiStepTune(-1); });
  if ($('kiwi-up')) $('kiwi-up').addEventListener('click',function () { kiwiStepTune(1); });
  if ($('kiwi-agc')) $('kiwi-agc').addEventListener('change',function () { kiwiUpdateControls();kiwiSendControl(kiwiAgcCommand());kiwiSaveSession(); });
  ['kiwi-gain','kiwi-squelch'].forEach(function (id) { if ($(id)) $(id).addEventListener('input',kiwiUpdateControls); });
  if ($('kiwi-gain')) $('kiwi-gain').addEventListener('change',function () { kiwiSendControl(kiwiAgcCommand());kiwiSaveSession(); });
  if ($('kiwi-squelch')) $('kiwi-squelch').addEventListener('change',function () { kiwiSendControl(kiwiSquelchCommand());kiwiSaveSession(); });
  if ($('kiwi-reconnect')) $('kiwi-reconnect').addEventListener('click',kiwiReconnect);
  if ($('kiwi-fallback')) $('kiwi-fallback').addEventListener('click',function () {
    if (!kiwiFallbackTarget) return;
    openKiwiAudio(kiwiFallbackTarget.url,kiwiFallbackTarget.name);
  });
  if ($('kiwi-restore')) $('kiwi-restore').addEventListener('click',kiwiRestoreSession);
  if ($('kiwi-memory-save')) $('kiwi-memory-save').addEventListener('click',kiwiSaveMemory);
  if ($('kiwi-memory-list')) $('kiwi-memory-list').addEventListener('click',function (event) {
    var button = event.target && event.target.closest ? event.target.closest('button') : null;
    if (!button) return;
    var useIndex = button.getAttribute('data-kiwi-memory-use');
    var removeIndex = button.getAttribute('data-kiwi-memory-remove');
    if (useIndex !== null) kiwiApplyMemory(Number(useIndex));
    else if (removeIndex !== null) kiwiRemoveMemory(Number(removeIndex));
  });
  kiwiRenderMemories();
  if ($('kiwi-recent')) $('kiwi-recent').addEventListener('click',function (event) {
    var button = event.target && event.target.closest ? event.target.closest('[data-kiwi-recent]') : null;
    if (!button) return;
    kiwiApplyRecent(button.getAttribute('data-kiwi-recent'));
  });
  kiwiRenderRecent();
  if ($('kiwi-auto')) {
    $('kiwi-auto').checked = kiwiAutoEnabled();
    $('kiwi-auto').addEventListener('change',function () { kiwiAutoSetEnabled(this.checked); });
  }
  if ($('kiwi-cyprus-presets-list')) $('kiwi-cyprus-presets-list').addEventListener('click',function (event) {
    var button = event.target && event.target.closest ? event.target.closest('[data-kiwi-cyprus-preset]') : null;
    if (!button) return;
    kiwiApplyCyprusPreset(Number(button.getAttribute('data-kiwi-cyprus-preset')));
  });
  kiwiScanRenderPresets();
  if (KIWI_SCAN_PRESETS.length) kiwiScanFillInputs(KIWI_SCAN_PRESETS[0]);
  if ($('kiwi-scan-preset')) $('kiwi-scan-preset').addEventListener('change',function () {
    var preset = KIWI_SCAN_PRESETS[Number(this.value)];
    if (preset) kiwiScanFillInputs(preset);
  });
  if ($('kiwi-scan-start')) $('kiwi-scan-start').addEventListener('click',kiwiScanStart);
  if ($('kiwi-scan-pause')) $('kiwi-scan-pause').addEventListener('click',function () {
    if (kiwiScan.state === 'scanning') kiwiScanPause();
    else if (kiwiScan.state === 'paused') kiwiScanResume();
  });
  if ($('kiwi-scan-stop')) $('kiwi-scan-stop').addEventListener('click',function () { kiwiScanStop(true); });
  if ($('kiwi-scan-results')) $('kiwi-scan-results').addEventListener('click',function (event) {
    var button = event.target && event.target.closest ? event.target.closest('[data-kiwi-scan-use]') : null;
    if (button) kiwiScanUse(button.getAttribute('data-kiwi-scan-use'));
  });
  if ($('kiwi-prev')) $('kiwi-prev').addEventListener('click',function () { kiwiNavigateReceiver(-1); });
  if ($('kiwi-next')) $('kiwi-next').addEventListener('click',function () { kiwiNavigateReceiver(1); });
  if ($('kiwi-receiver')) $('kiwi-receiver').addEventListener('change',function () {
    sdrWarmAudioContext();
    var value = this.value;
    var r = kiwiReceiverChoices().find(function (row) { return row.url === value; });
    if (r) openKiwiAudio(r.url,r.name);
  });
  if ($('kiwi-enable-audio')) $('kiwi-enable-audio').addEventListener('click',function () {
    var ctx = sdrWarmAudioContext();
    kiwiSyncGain();
    if (ctx && typeof ctx.resume === 'function') {
      var p = ctx.resume();
      if (p && typeof p.then === 'function') p.then(kiwiSyncAudioState, kiwiSyncAudioState);
    }
    kiwiSyncAudioState();
  });
  if ($('kiwi-waterfall-toggle')) $('kiwi-waterfall-toggle').addEventListener('click',kiwiToggleWaterfall);
  if ($('kiwi-audio')) $('kiwi-audio').addEventListener('volumechange',function () { kiwiSyncGain(); kiwiSaveSession(); });
  if ($('kiwi-fullscreen')) $('kiwi-fullscreen').addEventListener('click',function () {
    var modal = $('kiwi-modal');
    var expanded = modal.classList.toggle('kiwi-expanded');
    this.setAttribute('aria-pressed',String(expanded));
    this.textContent = t(expanded ? 'kiwi_leave_fullscreen' : 'kiwi_fullscreen');
  });
  document.addEventListener('visibilitychange',function () {
    if (!document.hidden) kiwiTouchActivity();
  });



  return API;
}





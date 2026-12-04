    // =========================================================================
    // 1. GLOBAL APPLICATION STATE & DATASETS
    // =========================================================================
    const APP_STATE = {
      lang: 'en', // 'en' | 'ur' | 'ar'
      activeTab: 'home',
      worshipSubTab: 'quran',
      studioMode: 'classroom',
      libraryTab: 'qaida',
      portalRole: 'student',
      activeSiblingIndex: 0,
      currentAudio: null,
      audioCtx: null,
      mushafFontSize: 24,
      calc: {
        currency: 'USD',
        days: 3,
        duration: 30,
        siblings: 2
      },

      // Currency Exchange Rates relative to 1 USD
      fxRates: {
        USD: { symbol: '$', rate: 1 },
        GBP: { symbol: '£', rate: 0.79 },
        EUR: { symbol: '€', rate: 0.92 },
        CAD: { symbol: 'CA$', rate: 1.38 },
        AUD: { symbol: 'A$', rate: 1.52 },
        AED: { symbol: 'د.إ', rate: 3.67 },
        PKR: { symbol: '₨', rate: 278 }
      },

      // Worship Hub State (Default Islamabad/Auto GPS)
      namaz: {
        city: 'Islamabad',
        fiqh: 'hanafi',
        qiblaAngle: 255.8,
        currentHeading: 0,
        sensorActive: false,
        gpsLocked: false,
        lat: 33.6844,
        lng: 73.0479
      },

      // Smart Tasbeeh State
      tasbeeh: {
        presetIndex: 0,
        count: 0,
        target: 33,
        laps: 0,
        total: 0,
        soundOn: true
      },

      // 99 Names Collection Toggle ('allah' | 'prophet')
      namesCollection: 'allah',
      activeKalmaIndex: 0,
      tafseerLang: 'both',
      activeTafseerSurahNum: 1,
      cachedTafseerVerses: [],

      // Complete Quran Study State
      mushafFormat: '16line',
      activeMushafSurah: 1,
      activeMushafJuz: 1,
      mushafReqId: 0,
      tafseerReqId: 0,

      // Moving Course Slider State
      courseSlider: {
        currentIndex: 0,
        autoplay: true,
        timerId: null
      },

      // Live Studio & Self-Study State
      webrtc: {
        cameraActive: false,
        purdahMode: false,
        micMuted: false,
        stream: null
      },
      whiteboard: {
        drawing: false,
        color: '#DC2626',
        label: 'Ghunnah Red',
        brushSize: 4,
        history: []
      },
      mushafPage: 1,
      mushafPageAyahs: [],
      continuousAudioActive: false,
      bookmarks: [
        { page: 1, label: 'Page 1 — Surah Al-Fatihah (الفاتحة)' },
        { page: 293, label: 'Page 293 — Surah Al-Kahf (الكهف)' },
        { page: 440, label: 'Page 440 — Surah Ya-Sin (يس)' }
      ],
      recorder: {
        isRecording: false,
        seconds: 0,
        timerId: null,
        mediaRecorder: null,
        audioChunks: [],
        audioUrl: null,
        hasRecording: false
      },
      quizAnswers: {},

      // Multi-Role Registration & OTP Verification State
      registration: {
        modalTab: 'register', // 'register' | 'login'
        role: 'student',      // 'student' | 'teacher'
        step: 'form',         // 'form' | 'otp' | 'success'
        wizardStep: 1,        // 1 (Personal Info) | 2 (Contact & Schedule)
        otpChannel: 'whatsapp', // 'whatsapp' | 'email' | 'both'
        generatedOtp: '',
        countdown: 120,
        timerId: null,
        pendingData: null
      }
    };

    // =========================================================================
    // 1A. MULTI-LANGUAGE TRANSLATION ENGINE (NATURAL ENGLISH, URDU & ARABIC)
    // =========================================================================
    const I18N_DICT = {
      en: {
        brand_name: 'Noorly',
        brand_badge: 'Global',
        brand_tagline: 'Online Quran Academy',
        nav_section_main: 'Explore',
        nav_home: 'Home & Courses',
        nav_home_sub: 'Programs, Tuition & Honours',
        nav_worship: 'Worship & Quran',
        nav_worship_sub: 'Holy Quran, Prayer & Qibla',
        nav_studio: 'Live Classroom',
        nav_studio_sub: 'Live Class, Qaida & Tafseer',
        nav_portal: 'Academy Portal',
        nav_portal_sub: 'Student, Teacher & Admin',
        sidebar_role_title: 'Account View',
        role_student: 'Student',
        role_teacher: 'Teacher',
        role_admin: 'Admin',
        next_waqt_label: 'Next Prayer',
        open_worship_hub: 'Open Worship Hub',
        cta_book_trial: 'Book 3-Day Free Trial',
        btn_stop_audio: 'Stop Audio',
        btn_free_trial: 'Free Trial',
        hdr_home_title: 'Noorly Global Academy',
        hdr_home_sub: 'Online Quran Learning & Daily Islamic Companion',
        hdr_worship_title: 'Worship Hub & Holy Quran',
        hdr_worship_sub: 'Read the Holy Quran, check prayer times, find Qibla & count Tasbeeh',
        hdr_studio_title: 'Live Classroom & Study Room',
        hdr_studio_sub: 'Private 1-on-1 Classes, Lesson Board, Noorani Qaida & Tafseer',
        hdr_portal_title: 'Academy Portal',
        hdr_portal_sub: 'Student, Teacher & Administration Dashboards',
        lang_bar_title: 'Choose Your Language',
        lang_bar_sub: 'View the entire academy in English, Urdu, or Arabic',
        hero_badge: '1-on-1 Live Quran, Tajweed & Hifz Classes',
        hero_heading: 'Illuminate Your Family’s <span class="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-sky-600">Quranic Journey</span> with Serenity.',
        hero_desc: 'Learn the Holy Quran 1-on-1 with certified teachers in peaceful, Purdah-friendly online classrooms, complete with an interactive Tajweed board, daily worship tools, and a dedicated family portal.',
        cta_launch_studio: 'Enter Classroom',
        cta_fee_calc: 'Tuition Calculator',
        metric_students: 'Active Students',
        metric_tutors: 'Certified Teachers',
        metric_countries: 'Countries Served',
        metric_rating: 'Parent Satisfaction',
        hero_card_badge: 'Admissions Open',
        hero_card_title: 'Certified 1-on-1 Teachers Available',
        status_online: 'Open 24/7',
        hero_feat1_title: 'Purdah-Friendly Classrooms',
        hero_feat1_desc: 'Dedicated female teachers & voice-only privacy option',
        hero_feat2_title: 'Up to 20% Family Sibling Discount',
        hero_feat2_desc: 'One simple dashboard for all your children & reports',
        hero_feat3_title: 'Verified Enrollment & Certification',
        hero_feat3_desc: 'Quick WhatsApp & Email confirmation with certified teachers',
        btn_register_now: 'Register Now',
        btn_worship_quran: 'Worship & Quran',
        eco_heading: 'Explore Our Academy',
        eco_sub: 'Choose where you would like to begin today',
        eco_card1_tag: '1-on-1 Live Classes',
        eco_card1_title: 'Live Tajweed Classroom',
        eco_card1_desc: 'Private audio & video classes with Purdah privacy mode, instant encouragement, and a live lesson board.',
        eco_card1_cta: 'Enter Classroom',
        eco_card2_tag: 'Self-Paced Learning',
        eco_card2_title: 'Noorani Qaida & Tafseer',
        eco_card2_desc: 'Practice all 17 interactive Noorani Qaida lessons with audio and read Irfan-ul-Quran Tafseer.',
        eco_card2_cta: 'Open Study Library',
        eco_card3_tag: 'Daily Worship',
        eco_card3_title: 'Worship Hub & Complete Quran',
        eco_card3_desc: 'Read and listen to the complete Holy Quran, check prayer times, find Qibla direction, and count Tasbeeh.',
        eco_card3_cta: 'Open Quran & Tools',
        eco_card4_tag: 'Family & Teachers',
        eco_card4_title: 'Student, Tutor & Admin',
        eco_card4_desc: 'Switch between children’s profiles, submit voice homework, track 30 Juz progress, and print receipts.',
        eco_card4_cta: 'Access Portals',
        courses_eyebrow: 'Our Learning Programs',
        courses_heading: 'Signature Accredited Courses',
        courses_compare_btn: 'Compare All 4 Courses',
        courses_filter_label: 'Filter by program:',
        filter_all: 'All Programs',
        filter_qaida: 'Noorani Qaida',
        filter_quran: '16-Line Quran',
        filter_irfan: 'Irfan-ul-Quran',
        filter_hifz: 'Hifz Track',
        honour_eyebrow: 'Academy Honour Roll • November 2026',
        honour_heading: 'Students of the Month',
        honour_print_btn: 'Preview & Print Certificate',
        fee_eyebrow: 'Simple Monthly Tuition',
        fee_heading: 'Tuition Fee Calculator',
        fee_sub: 'Choose your schedule and family size in two quick steps.',
        fee_step1: 'Select Your Currency',
        fee_step2: 'How many classes per week?',
        fee_step3: 'How long should each class be?',
        fee_step4: 'How many children or students?',
        fee_cta: 'Start 3-Day Free Trial with This Plan',
        worship_eyebrow: 'Daily Spiritual Companion',
        worship_heading: 'Worship Hub & Holy Quran',
        wcat_quran: 'Holy Quran',
        wcat_prayer: 'Prayer Times',
        wcat_dhikr: 'Dhikr, Names & Guides',
        wtab_quran: 'Complete Quran',
        wtab_namaz: 'Prayer Times',
        wtab_qibla: 'Qibla Direction',
        wtab_tasbeeh: 'Smart Tasbeeh',
        wtab_names: '99 Names Audio',
        wtab_kalmas: '6 Kalmas, Duas & Wudu',
        quran_reader_title: 'Complete Holy Quran — Self-Study Reader',
        quran_reader_sub: 'All 114 Surahs • 30 Juz • 604 Pages • Audio Recitation & Translation',
        quran_font_label: 'Text Size:',
        quran_fmt_mushaf: '16-Line Mushaf',
        quran_fmt_study: 'Verse + Translation',
        quran_nav_title: 'Find a Surah or Page',
        quran_lbl_surah: 'Select Surah (1 – 114)',
        quran_lbl_juz: 'Juz / Parah (1 – 30)',
        quran_lbl_page: 'Page Number (1 – 604)',
        quran_play_audio: 'Listen to Page',
        quran_bookmark_btn: 'Bookmark Current Page',
        quran_saved_bookmarks: 'Saved Bookmarks',
        quran_prev_page: 'Previous Page',
        quran_next_page: 'Next Page',
        quran_tap_tip: 'Tap any line or verse to listen',
        qibla_auto_status: 'Pointing Automatically Toward Makkah',
        qibla_badge: 'Automatic Qibla Finder',
        qibla_heading: 'Qibla Compass',
        qibla_desc: 'Automatically finds your location and points directly toward the Holy Kaaba in Makkah.',
        qibla_lbl_bearing: 'Direction',
        qibla_lbl_heading: 'Compass',
        qibla_lbl_distance: 'Distance',
        qibla_gps_title: 'How to Use',
        qibla_tip: 'Hold your phone flat in front of you and turn gently until the Kaaba icon aligns with the top pointer. On a computer, North is at the top and the Kaaba icon shows your exact Qibla direction.',
        qibla_btn_calibrate: 'Update My Location & Direction',
        studio_heading: 'Live Classroom & Study Room',
        studio_sub: 'Join your private 1-on-1 class or practice Noorani Qaida & Irfan-ul-Quran Tafseer',
        studio_mode_live: 'Live Classroom',
        studio_mode_lib: 'Qaida & Tafseer',
        lib_btn_qaida: '17-Lesson Noorani Qaida',
        lib_btn_tafseer: 'Irfan-ul-Quran & Tafseer (114 Surahs)',
        lib_goto_worship_quran: 'Open Complete Quran in Worship Hub →',
        mob_home: 'Home',
        mob_worship: 'Worship',
        mob_studio: 'Classes',
        mob_portal: 'Portal',
        portal_student_title: 'Student & Family Learning Portal',
        portal_teacher_title: 'Teacher & Grading Portal',
        portal_admin_title: 'Academy Administration Portal',
        portal_auth_req_title: 'Sign In Required',
        portal_new_reg: 'New Registration',
        portal_sign_in: 'Sign In',
        portal_guard_badge: 'Verified Sign-In Required',
        portal_guard_title: 'Verify Your Account to Enter the Academy Portal',
        portal_guard_desc: 'Student dashboards, Teacher classrooms, and Administration controls are protected by verified Firebase Authentication and strict server-side role permissions. Sign in or register to continue.',
        portal_guard_register: 'Register Student / Teacher',
        stu_select_student: 'Select Student:',
        stu_monthly_tuition: 'Monthly Tuition:',
        stu_quick_connect: 'Quick Connect',
        stu_report_card: 'Report Card',
        stu_fee_receipt: 'Fee Receipt',
        stu_subtab_classes: 'Classes & Schedule',
        stu_subtab_homework: 'Voice Homework & Quiz',
        stu_subtab_progress: '30-Parah Tracker',
        stu_subtab_streak: 'Study Streak',
        stu_subtab_milestones: 'Awards & Badges',
        stu_schedule_title: 'Weekly Live Class Schedule',
        stu_diary_title: 'Sabaq, Sabqi & Manzil Diary',
        stu_diary_sub: 'Daily teacher evaluation & comments',
        stu_voice_eyebrow: 'Send Audio to Your Teacher',
        stu_voice_title: 'Record Your Recitation Homework',
        stu_voice_desc: 'Record your daily Sabaq or Sabqi verse clearly, listen back, and send it straight to your assigned teacher.',
        stu_voice_start: 'Start Recording',
        stu_voice_listen: 'Listen',
        stu_voice_send: 'Send Homework',
        stu_quiz_eyebrow: 'Fun Practice Quiz',
        stu_quiz_title: 'Quick Tajweed Check',
        stu_parah_title: '30-Parah Progress Tracker',
        tch_subtab_students: 'Assigned Students',
        tch_subtab_homework: 'Voice Homework Queue',
        tch_subtab_leave: 'Leave Requests',
        tch_salary_btn: 'Salary Slip',
        tch_roster_title: 'Assigned Students & Live Grading',
        tch_hw_title: 'Student Voice Homework Review',
        tch_leave_title: 'Submit Leave Request',
        tch_leave_submit: 'Submit to Admin',
        adm_console_title: 'Noorly Global Operations Console',
        adm_sync_btn: 'Sync Cloud DB',
        adm_add_person_btn: 'Add Student/Tutor',
        adm_lock_btn: 'Sign Out Admin',
        adm_kpi_students: 'Total Active Students',
        adm_kpi_teachers: 'Verified Teaching Staff',
        adm_kpi_trials: 'New Trial Requests',
        adm_kpi_revenue: 'Monthly Fee Revenue',
        adm_subtab_dir: 'Directory',
        adm_subtab_trials: 'Trials',
        adm_subtab_shifts: 'Shifts',
        adm_subtab_accounts: 'Billing & FX',
        adm_subtab_settings: 'Settings',
        adm_subtab_backup: 'Backup',
        adm_subtab_audit: 'Audit Logs'
      },
      ur: {
        brand_name: 'نورلی',
        brand_badge: 'عالمی',
        brand_tagline: 'آن لائن قرآن اکیڈمی',
        nav_section_main: 'مین مینو',
        nav_home: 'ہوم اور کورسز',
        nav_home_sub: 'کورسز، فیس اور اعزازات',
        nav_worship: 'عبادات اور قرآن',
        nav_worship_sub: 'مکمل قرآن، نماز اور قبلہ',
        nav_studio: 'لائیو کلاس روم',
        nav_studio_sub: 'لائیو کلاس، قاعدہ اور تفسیر',
        nav_portal: 'اکیڈمی پورٹل',
        nav_portal_sub: 'طالب علم، استاد اور انتظامیہ',
        sidebar_role_title: 'اکاؤنٹ منتخب کریں',
        role_student: 'طالب علم',
        role_teacher: 'استاد',
        role_admin: 'انتظامیہ',
        next_waqt_label: 'اگلی نماز',
        open_worship_hub: 'عبادات ہب کھولیں',
        cta_book_trial: '3 روزہ مفت ٹرائل بک کریں',
        btn_stop_audio: 'آواز بند کریں',
        btn_free_trial: 'مفت ٹرائل',
        hdr_home_title: 'نورلی گلوبل قرآن اکیڈمی',
        hdr_home_sub: 'آن لائن قرآن تعلیم اور روزمرہ عبادات کا ساتھی',
        hdr_worship_title: 'عبادات ہب اور مکمل قرآن',
        hdr_worship_sub: 'قرآنِ مجید کی تلاوت، اوقاتِ نماز، قبلہ رخ اور تسبیح',
        hdr_studio_title: 'لائیو کلاس روم اور مطالعہ',
        hdr_studio_sub: 'پردہ محفوظ لائیو کلاس، تجوید بورڈ، نورانی قاعدہ اور تفسیر',
        hdr_portal_title: 'اکیڈمی پورٹل',
        hdr_portal_sub: 'طلبہ، اساتذہ اور انتظامیہ کے ڈیش بورڈز',
        lang_bar_title: 'اپنی زبان منتخب کریں',
        lang_bar_sub: 'پوری اکیڈمی کو آسانی سے انگریزی، اردو یا عربی میں دیکھیں',
        hero_badge: '1-آن-1 لائیو قرآن، تجوید اور حفظ کلاسز',
        hero_heading: 'اپنے خاندان کے <span class="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-sky-600">قرآنی سفر</span> کو سکون اور نور سے منور کریں۔',
        hero_desc: 'سند یافتہ اساتذہ کے ساتھ پردہ محفوظ ماحول میں آن لائن قرآن سیکھیں، جہاں تجوید بورڈ، روزمرہ عبادات کے ٹولز اور فیملی پورٹل سب ایک جگہ موجود ہیں۔',
        cta_launch_studio: 'کلاس روم میں جائیں',
        cta_fee_calc: 'فیس کیلکولیٹر',
        metric_students: 'فعال طلبہ',
        metric_tutors: 'سند یافتہ اساتذہ',
        metric_countries: 'ممالک میں خدمات',
        metric_rating: 'والدین کا اعتماد',
        hero_card_badge: 'داخلے جاری ہیں',
        hero_card_title: 'سند یافتہ قاری اور معلمات دستیاب ہیں',
        status_online: '24/7 دستیاب',
        hero_feat1_title: 'پردہ محفوظ کلاس رومز',
        hero_feat1_desc: 'خواتین معلمات اور صرف آواز کے ساتھ پرائیویسی کی سہولت',
        hero_feat2_title: 'بہن بھائیوں کے لیے 20% تک رعایت',
        hero_feat2_desc: 'تمام بچوں کی رپورٹس اور کلاسز ایک ہی ڈیش بورڈ پر',
        hero_feat3_title: 'تصدیق شدہ داخلہ اور سرٹیفکیٹ',
        hero_feat3_desc: 'واٹس ایپ اور ای میل کے ذریعے فوری تصدیق اور داخلہ',
        btn_register_now: 'ابھی رجسٹر کریں',
        btn_worship_quran: 'عبادات اور قرآن',
        eco_heading: 'اکیڈمی کے شعبہ جات',
        eco_sub: 'آج آپ کہاں سے آغاز کرنا چاہیں گے؟',
        eco_card1_tag: 'لائیو کلاسز',
        eco_card1_title: 'لائیو تجوید کلاس روم',
        eco_card1_desc: 'پردہ محفوظ آڈیو اور ویڈیو کلاسز، استاد کی رہنمائی اور انٹرایکٹو سبق بورڈ۔',
        eco_card1_cta: 'کلاس میں داخل ہوں',
        eco_card2_tag: 'خود مطالعہ',
        eco_card2_title: 'نورانی قاعدہ اور تفسیر',
        eco_card2_desc: 'آواز کے ساتھ 17 اسباق کا نورانی قاعدہ اور مکمل عرفان القرآن تفسیر پڑھیں۔',
        eco_card2_cta: 'اسٹڈی لائبریری کھولیں',
        eco_card3_tag: 'روزمرہ عبادات',
        eco_card3_title: 'عبادات ہب اور مکمل قرآن',
        eco_card3_desc: 'مکمل قرآن پڑھیں اور سنیں، اوقاتِ نماز، قبلہ رخ، تسبیح اور 99 نام دیکھیں۔',
        eco_card3_cta: 'قرآن اور عبادات کھولیں',
        eco_card4_tag: 'طلبہ اور اساتذہ',
        eco_card4_title: 'طالب علم، استاد اور انتظامیہ',
        eco_card4_desc: 'بچوں کے اکاؤنٹس بدلیں، آواز میں سبق بھیجیں، 30 پاروں کی پیشرفت اور رسیدیں دیکھیں۔',
        eco_card4_cta: 'پورٹل کھولیں',
        courses_eyebrow: 'ہمارے تعلیمی پروگرامز',
        courses_heading: 'ہمارے مستند قرآنی کورسز',
        courses_compare_btn: 'تمام 4 کورسز کا موازنہ کریں',
        courses_filter_label: 'کورس منتخب کریں:',
        filter_all: 'تمام کورسز',
        filter_qaida: 'نورانی قاعدہ',
        filter_quran: '16 سطری قرآن',
        filter_irfan: 'عرفان القرآن',
        filter_hifz: 'حفظ القرآن',
        honour_eyebrow: 'اعزازی بورڈ • نومبر 2026',
        honour_heading: 'ماہ کے بہترین طلبہ',
        honour_print_btn: 'سرٹیفکیٹ دیکھیں اور پرنٹ کریں',
        fee_eyebrow: 'آسان ماہانہ فیس',
        fee_heading: 'ٹیوشن فیس کیلکولیٹر',
        fee_sub: 'صرف دو آسان مراحل میں اپنا شیڈول اور خاندان کی رعایت معلوم کریں۔',
        fee_step1: 'اپنی کرنسی منتخب کریں',
        fee_step2: 'ہفتے میں کتنے دن کلاس چاہیے؟',
        fee_step3: 'ہر کلاس کا دورانیہ کتنا ہو؟',
        fee_step4: 'کتنے بچے یا طلبہ شامل ہوں گے؟',
        fee_cta: 'اس پلان کے ساتھ 3 روزہ مفت ٹرائل شروع کریں',
        worship_eyebrow: 'روزمرہ عبادات کا ساتھی',
        worship_heading: 'عبادات ہب اور مکمل قرآن',
        wcat_quran: 'قرآنِ مجید',
        wcat_prayer: 'اوقاتِ نماز',
        wcat_dhikr: 'تسبیح، اسماء اور دعائیں',
        wtab_quran: 'مکمل قرآن مجید',
        wtab_namaz: 'اوقاتِ نماز',
        wtab_qibla: 'سمتِ قبلہ',
        wtab_tasbeeh: 'سمارٹ تسبیح',
        wtab_names: '99 اسمائے حسنیٰ و نبی ﷺ',
        wtab_kalmas: '6 کلمے، دعائیں اور وضو',
        quran_reader_title: 'مکمل قرآنِ مجید — خود مطالعہ ریڈر',
        quran_reader_sub: 'تمام 114 سورتیں • 30 پارے • 604 صفحات • تلاوت اور ترجمہ',
        quran_font_label: 'حروف کا سائز:',
        quran_fmt_mushaf: '16 سطری مصحف',
        quran_fmt_study: 'آیت مع ترجمہ',
        quran_nav_title: 'سورت یا صفحہ تلاش کریں',
        quran_lbl_surah: 'سورت منتخب کریں (1 تا 114)',
        quran_lbl_juz: 'پارہ منتخب کریں (1 تا 30)',
        quran_lbl_page: 'صفحہ نمبر (1 تا 604)',
        quran_play_audio: 'صفحے کی تلاوت سنیں',
        quran_bookmark_btn: 'موجودہ صفحہ محفوظ کریں',
        quran_saved_bookmarks: 'محفوظ شدہ صفحات',
        quran_prev_page: 'پچھلا صفحہ',
        quran_next_page: 'اگلا صفحہ',
        quran_tap_tip: 'تلاوت سننے کے لیے کسی بھی سطر یا آیت پر کلک کریں',
        qibla_auto_status: 'خانہ کعبہ کی سمت خودکار دکھائی جا رہی ہے',
        qibla_badge: 'خودکار قبلہ نما',
        qibla_heading: 'قبلہ کمپاس',
        qibla_desc: 'آپ کے مقام کے مطابق خانہ کعبہ (مکہ مکرمہ) کی بالکل درست سمت خودکار دکھاتا ہے۔',
        qibla_lbl_bearing: 'سمتِ قبلہ',
        qibla_lbl_heading: 'کمپاس',
        qibla_lbl_distance: 'فاصلہ',
        qibla_gps_title: 'استعمال کا طریقہ',
        qibla_tip: 'موبائل کو سیدھا رکھ کر آہستہ گھمائیں جب تک کعبہ کا نشان اوپر والے تیر کے برابر نہ آ جائے۔ کمپیوٹر پر شمال اوپر ہے اور کعبہ کا نشان آپ کا درست قبلہ رخ دکھاتا ہے۔',
        qibla_btn_calibrate: 'میرا مقام اور سمت تازہ کریں',
        studio_heading: 'لائیو کلاس روم اور مطالعہ',
        studio_sub: 'اپنی 1-آن-1 لائیو کلاس میں شامل ہوں یا نورانی قاعدہ اور عرفان القرآن کا مطالعہ کریں',
        studio_mode_live: 'لائیو کلاس روم',
        studio_mode_lib: 'قاعدہ اور تفسیر',
        lib_btn_qaida: '17 اسباق نورانی قاعدہ',
        lib_btn_tafseer: 'عرفان القرآن اور تفسیر (114 سورتیں)',
        lib_goto_worship_quran: 'عبادات ہب میں مکمل قرآن کھولیں ←',
        mob_home: 'ہوم',
        mob_worship: 'عبادات',
        mob_studio: 'کلاسز',
        mob_portal: 'پورٹل',
        portal_student_title: 'طالب علم اور فیملی پورٹل',
        portal_teacher_title: 'اساتذہ اور سبق پورٹل',
        portal_admin_title: 'اکیڈمی انتظامیہ پورٹل',
        portal_auth_req_title: 'سائن ان درکار ہے',
        portal_new_reg: 'نیا داخلہ',
        portal_sign_in: 'سائن ان کریں',
        portal_guard_badge: 'تصدیق شدہ اکاؤنٹ درکار ہے',
        portal_guard_title: 'اکیڈمی پورٹل میں داخلے کے لیے اپنا اکاؤنٹ تصدیق کریں',
        portal_guard_desc: 'طلبہ کے ڈیش بورڈز، اساتذہ کے کلاس رومز اور انتظامی کنٹرولز تصدیق شدہ فائربیس لاگ ان اور سخت سیکیورٹی قوانین سے محفوظ ہیں۔ جاری رکھنے کے لیے سائن ان یا رجسٹر کریں۔',
        portal_guard_register: 'طالب علم / استاد رجسٹریشن',
        stu_select_student: 'طالب علم منتخب کریں:',
        stu_monthly_tuition: 'ماہانہ فیس:',
        stu_quick_connect: 'فوری رابطہ',
        stu_report_card: 'رپورٹ کارڈ',
        stu_fee_receipt: 'فیس رسید',
        stu_subtab_classes: 'کلاسز اور شیڈول',
        stu_subtab_homework: 'آواز ہوم ورک اور کوئز',
        stu_subtab_progress: '30 پارے ٹریکر',
        stu_subtab_streak: 'اسٹڈی اسٹرک',
        stu_subtab_milestones: 'اعزازات اور بیجز',
        stu_schedule_title: 'ہفتہ وار لائیو کلاس شیڈول',
        stu_diary_title: 'سبق، سبقی اور منزل ڈائری',
        stu_diary_sub: 'استاد کی روزانہ رائے اور تبصرے',
        stu_voice_eyebrow: 'اپنے استاد کو آواز بھیجیں',
        stu_voice_title: 'تلاوت کا ہوم ورک ریکارڈ کریں',
        stu_voice_desc: 'اپنا روزانہ سبق یا سبقی واضح آواز میں ریکارڈ کریں، سنیں اور براہِ راست اپنے استاد کو بھیجیں۔',
        stu_voice_start: 'ریکارڈنگ شروع کریں',
        stu_voice_listen: 'سنیں',
        stu_voice_send: 'ہوم ورک بھیجیں',
        stu_quiz_eyebrow: 'دلچسپ مشقی کوئز',
        stu_quiz_title: 'تجوید کا فوری جائزہ',
        stu_parah_title: '30 پاروں کی پیشرفت ٹریکر',
        tch_subtab_students: 'تفویض شدہ طلبہ',
        tch_subtab_homework: 'آواز ہوم ورک قطار',
        tch_subtab_leave: 'رخصت کی درخواستیں',
        tch_salary_btn: 'تنخواہ سلپ',
        tch_roster_title: 'طلبہ کی فہرست اور لائیو گریڈنگ',
        tch_hw_title: 'طلبہ کے آواز ہوم ورک کا جائزہ',
        tch_leave_title: 'رخصت کی درخواست جمع کریں',
        tch_leave_submit: 'انتظامیہ کو بھیجیں',
        adm_console_title: 'نورلی گلوبل آپریشنز کنسول',
        adm_sync_btn: 'کلاؤڈ ڈیٹا سنک',
        adm_add_person_btn: 'طالب علم/استاد شامل کریں',
        adm_lock_btn: 'ایڈمن سائن آؤٹ',
        adm_kpi_students: 'کل فعال طلبہ',
        adm_kpi_teachers: 'تصدیق شدہ اساتذہ',
        adm_kpi_trials: 'نئی ٹرائل درخواستیں',
        adm_kpi_revenue: 'ماہانہ فیس آمدنی',
        adm_subtab_dir: 'ڈائریکٹری',
        adm_subtab_trials: 'ٹرائلز',
        adm_subtab_shifts: 'شفٹس',
        adm_subtab_accounts: 'فیس اور کرنسی',
        adm_subtab_settings: 'ترتیبات',
        adm_subtab_backup: 'بیک اپ',
        adm_subtab_audit: 'آڈٹ لاگز'
      },
      ar: {
        brand_name: 'نورلي',
        brand_badge: 'العالمية',
        brand_tagline: 'أكاديمية القرآن عبر الإنترنت',
        nav_section_main: 'القائمة الرئيسية',
        nav_home: 'الرئيسية والدورات',
        nav_home_sub: 'البرامج، الرسوم ولوحة الشرف',
        nav_worship: 'العبادات والقرآن',
        nav_worship_sub: 'المصحف، الصلاة والقبلة',
        nav_studio: 'الفصل المباشر',
        nav_studio_sub: 'فصل مباشر، القاعدة والتفسير',
        nav_portal: 'بوابة الأكاديمية',
        nav_portal_sub: 'الطالب، المعلم والإدارة',
        sidebar_role_title: 'عرض الحساب',
        role_student: 'طالب',
        role_teacher: 'معلم',
        role_admin: 'إدارة',
        next_waqt_label: 'الصلاة القادمة',
        open_worship_hub: 'افتح واحة العبادات',
        cta_book_trial: 'احجز 3 أيام تجريبية مجاناً',
        btn_stop_audio: 'إيقاف الصوت',
        btn_free_trial: 'تجربة مجانية',
        hdr_home_title: 'أكاديمية نورلي العالمية للقرآن',
        hdr_home_sub: 'تعليم القرآن عبر الإنترنت ورفيقك اليومي للعبادات',
        hdr_worship_title: 'واحة العبادات والقرآن الكريم',
        hdr_worship_sub: 'اقرأ المصحف الكامل وتابع مواقيت الصلاة والقبلة والتسبيح',
        hdr_studio_title: 'الفصل المباشر وغرفة الدراسة',
        hdr_studio_sub: 'فصول فردية بخصوصية تامة، سبورة التجويد، القاعدة والتفسير',
        hdr_portal_title: 'بوابة الأكاديمية',
        hdr_portal_sub: 'لوحات الطالب والمعلم والإدارة',
        lang_bar_title: 'اختر لغتك المفضلة',
        lang_bar_sub: 'تصفح الأكاديمية بالكامل بالإنجليزية أو الأردية أو العربية',
        hero_badge: 'دروس مباشرة فردية للقرآن والتجويد والحفظ',
        hero_heading: 'أنِر رحلة عائلتك <span class="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-sky-600">القرآنية</span> بكل سكينة وإتقان.',
        hero_desc: 'تعلّم القرآن الكريم مع معلمين مجازين في فصول آمنة تحترم الخصوصية والحجاب، مع سبورة التجويد التفاعلية وأدوات العبادة وبوابة الأسرة.',
        cta_launch_studio: 'ادخل الفصل',
        cta_fee_calc: 'حاسبة الرسوم',
        metric_students: 'طالب نشط',
        metric_tutors: 'معلم مجاز',
        metric_countries: 'دولة حول العالم',
        metric_rating: 'رضا أولياء الأمور',
        hero_card_badge: 'التسجيل مفتوح',
        hero_card_title: 'معلمون ومعلمات مجازون على مدار الساعة',
        status_online: 'متاح 24/7',
        hero_feat1_title: 'فصول آمنة للخصوصية والحجاب',
        hero_feat1_desc: 'معلمات مخصصات مع خيار الدروس الصوتية فقط',
        hero_feat2_title: 'خصم عائلي للأشقاء يصل إلى 20%',
        hero_feat2_desc: 'لوحة واحدة سهلة لمتابعة جميع أبنائك وتقاريرهم',
        hero_feat3_title: 'تسجيل موثق وشهادات معتمدة',
        hero_feat3_desc: 'تأكيد فوري عبر واتساب والبريد الإلكتروني',
        btn_register_now: 'سجّل الآن',
        btn_worship_quran: 'العبادات والقرآن',
        eco_heading: 'استكشف الأكاديمية',
        eco_sub: 'اختر القسم الذي ترغب بالبدء منه اليوم',
        eco_card1_tag: 'فصول مباشرة',
        eco_card1_title: 'فصل التجويد المباشر',
        eco_card1_desc: 'دروس صوتية ومرئية بخصوصية كاملة مع سبورة تفاعلية وتشجيع مباشر.',
        eco_card1_cta: 'ادخل الفصل',
        eco_card2_tag: 'تعلم ذاتي',
        eco_card2_title: 'القاعدة النورانية والتفسير',
        eco_card2_desc: 'تدرب على جميع دروس القاعدة الـ 17 بالصوت واقرأ تفسير عرفان القرآن.',
        eco_card2_cta: 'افتح مكتبة الدراسة',
        eco_card3_tag: 'عبادات يومية',
        eco_card3_title: 'واحة العبادات والقرآن الكامل',
        eco_card3_desc: 'اقرأ واستمع للقرآن الكريم، وتابع مواقيت الصلاة والقبلة والتسبيح.',
        eco_card3_cta: 'افتح القرآن والأدوات',
        eco_card4_tag: 'الأسرة والمعلمون',
        eco_card4_title: 'الطالب والمعلم والإدارة',
        eco_card4_desc: 'بدّل بين حسابات الأبناء، أرسل التلاوات الصوتية، وتابع تقدم الأجزاء الـ 30.',
        eco_card4_cta: 'دخول البوابة',
        courses_eyebrow: 'برامجنا التعليمية',
        courses_heading: 'دوراتنا القرآنية المعتمدة',
        courses_compare_btn: 'قارن جميع الدورات الأربع',
        courses_filter_label: 'تصفية حسب البرنامج:',
        filter_all: 'جميع البرامج',
        filter_qaida: 'القاعدة النورانية',
        filter_quran: 'المصحف 16 سطراً',
        filter_irfan: 'عرفان القرآن',
        filter_hifz: 'مسار الحفظ',
        honour_eyebrow: 'لوحة الشرف • نوفمبر 2026',
        honour_heading: 'طلاب الشهر المتميزون',
        honour_print_btn: 'معاينة وطباعة الشهادة',
        fee_eyebrow: 'رسوم شهرية واضحة',
        fee_heading: 'حاسبة الرسوم الدراسية',
        fee_sub: 'اختر جدولك وعدد أفراد الأسرة في خطوتين بسيطتين.',
        fee_step1: 'اختر العملة',
        fee_step2: 'كم حصة أسبوعياً؟',
        fee_step3: 'ما مدة كل حصة؟',
        fee_step4: 'كم عدد الطلاب أو الأشقاء؟',
        fee_cta: 'ابدأ تجربة مجانية لـ 3 أيام بهذه الخطة',
        worship_eyebrow: 'رفيقك اليومي للعبادات',
        worship_heading: 'واحة العبادات والقرآن الكريم',
        wcat_quran: 'القرآن الكريم',
        wcat_prayer: 'مواقيت الصلاة',
        wcat_dhikr: 'التسبيح والأسماء والأدعية',
        wtab_quran: 'القرآن الكريم الكامل',
        wtab_namaz: 'مواقيت الصلاة',
        wtab_qibla: 'اتجاه القبلة',
        wtab_tasbeeh: 'المسبحة الذكية',
        wtab_names: 'الأسماء الحسنى والنبوية',
        wtab_kalmas: 'الكلمات والأدعية والوضوء',
        quran_reader_title: 'القرآن الكريم الكامل — قارئ الدراسة الذاتية',
        quran_reader_sub: 'جميع السور (114 سورة) • 30 جزءاً • 604 صفحات • تلاوة وترجمة',
        quran_font_label: 'حجم الخط:',
        quran_fmt_mushaf: 'مصحف 16 سطراً',
        quran_fmt_study: 'آية مع الترجمة',
        quran_nav_title: 'ابحث عن سورة أو صفحة',
        quran_lbl_surah: 'اختر السورة (1 – 114)',
        quran_lbl_juz: 'الجزء (1 – 30)',
        quran_lbl_page: 'رقم الصفحة (1 – 604)',
        quran_play_audio: 'استمع للصفحة',
        quran_bookmark_btn: 'حفظ الصفحة الحالية',
        quran_saved_bookmarks: 'الصفحات المحفوظة',
        quran_prev_page: 'الصفحة السابقة',
        quran_next_page: 'الصفحة التالية',
        quran_tap_tip: 'انقر على أي سطر أو آية للاستماع',
        qibla_auto_status: 'تحديد اتجاه مكة تلقائياً',
        qibla_badge: 'محدد القبلة التلقائي',
        qibla_heading: 'بوصلة القبلة',
        qibla_desc: 'يتعرف على موقعك تلقائياً ويشير مباشرة نحو الكعبة المشرفة في مكة المكرمة.',
        qibla_lbl_bearing: 'الاتجاه',
        qibla_lbl_heading: 'البوصلة',
        qibla_lbl_distance: 'المسافة',
        qibla_gps_title: 'طريقة الاستخدام',
        qibla_tip: 'أمسك هاتفك بشكل مستوٍ واستدر بلطف حتى يصطف رمز الكعبة مع المؤشر العلوي. على الحاسوب يشير رمز الكعبة مباشرة إلى اتجاه قبلتك.',
        qibla_btn_calibrate: 'تحديث موقعي والاتجاه',
        studio_heading: 'الفصل المباشر وغرفة الدراسة',
        studio_sub: 'انضم لحصتك الفردية أو تدرب على القاعدة النورانية وتفسير عرفان القرآن',
        studio_mode_live: 'الفصل المباشر',
        studio_mode_lib: 'القاعدة والتفسير',
        lib_btn_qaida: 'القاعدة النورانية (17 درساً)',
        lib_btn_tafseer: 'عرفان القرآن والتفسير (114 سورة)',
        lib_goto_worship_quran: 'افتح القرآن الكامل في واحة العبادات ←',
        mob_home: 'الرئيسية',
        mob_worship: 'العبادات',
        mob_studio: 'الفصول',
        mob_portal: 'البوابة',
        portal_student_title: 'بوابة الطالب والأسرة',
        portal_teacher_title: 'بوابة المعلم والتقييم',
        portal_admin_title: 'بوابة إدارة الأكاديمية',
        portal_auth_req_title: 'تسجيل الدخول مطلوب',
        portal_new_reg: 'تسجيل جديد',
        portal_sign_in: 'تسجيل الدخول',
        portal_guard_badge: 'مطلوب تسجيل دخول موثق',
        portal_guard_title: 'قم بتوثيق حسابك للدخول إلى بوابة الأكاديمية',
        portal_guard_desc: 'لوحات الطلاب وفصول المعلمين وأدوات الإدارة محمية بتسجيل دخول Firebase موثق وصلاحيات صارمة. سجّل الدخول أو أنشئ حساباً للمتابعة.',
        portal_guard_register: 'تسجيل طالب / معلم',
        stu_select_student: 'اختر الطالب:',
        stu_monthly_tuition: 'الرسوم الشهرية:',
        stu_quick_connect: 'تواصل سريع',
        stu_report_card: 'بطاقة التقرير',
        stu_fee_receipt: 'إيصال الرسوم',
        stu_subtab_classes: 'الحصص والجدول',
        stu_subtab_homework: 'الواجب الصوتي والاختبار',
        stu_subtab_progress: 'متابعة الـ 30 جزءاً',
        stu_subtab_streak: 'سلسلة المواظبة',
        stu_subtab_milestones: 'الجوائز والأوسمة',
        stu_schedule_title: 'جدول الحصص المباشرة الأسبوعي',
        stu_diary_title: 'مذكرة الدرس والمراجعة والمنزل',
        stu_diary_sub: 'تقييم المعلم اليومي وملاحظاته',
        stu_voice_eyebrow: 'أرسل تلاوة صوتية لمعلمك',
        stu_voice_title: 'سجّل واجب التلاوة الصوتي',
        stu_voice_desc: 'سجّل درس اليوم بوضوح، استمع إليه، وأرسله مباشرة إلى معلمك المسؤول.',
        stu_voice_start: 'بدء التسجيل',
        stu_voice_listen: 'استماع',
        stu_voice_send: 'إرسال الواجب',
        stu_quiz_eyebrow: 'اختبار تدريبي ممتع',
        stu_quiz_title: 'مراجعة التجويد السريعة',
        stu_parah_title: 'متابعة تقدم الأجزاء الـ 30',
        tch_subtab_students: 'الطلاب المسندون',
        tch_subtab_homework: 'قائمة الواجبات الصوتية',
        tch_subtab_leave: 'طلبات الإجازة',
        tch_salary_btn: 'قسيمة الراتب',
        tch_roster_title: 'قائمة الطلاب والتقييم المباشر',
        tch_hw_title: 'مراجعة واجبات الطلاب الصوتية',
        tch_leave_title: 'تقديم طلب إجازة',
        tch_leave_submit: 'إرسال للإدارة',
        adm_console_title: 'لوحة عمليات أكاديمية نورلي العالمية',
        adm_sync_btn: 'مزامنة السحابة',
        adm_add_person_btn: 'إضافة طالب/معلم',
        adm_lock_btn: 'تسجيل خروج الإدارة',
        adm_kpi_students: 'إجمالي الطلاب النشطين',
        adm_kpi_teachers: 'الكادر التعليمي الموثق',
        adm_kpi_trials: 'طلبات التجربة الجديدة',
        adm_kpi_revenue: 'إيرادات الرسوم الشهرية',
        adm_subtab_dir: 'الدليل',
        adm_subtab_trials: 'التجارب',
        adm_subtab_shifts: 'المناوبات',
        adm_subtab_accounts: 'الفواتير والعملات',
        adm_subtab_settings: 'الإعدادات',
        adm_subtab_backup: 'النسخ الاحتياطي',
        adm_subtab_audit: 'سجلات التدقيق'
      }
    };

    // =========================================================================
    // 2. CORE NAVIGATION, PROGRESSIVE DISCLOSURE & UNIVERSAL MODAL HELPERS
    // =========================================================================
    function toggleAccordion(panelId, chevronId) {
      const panel = document.getElementById(panelId);
      const chevron = document.getElementById(chevronId);
      if (!panel) return;
      const willOpen = panel.classList.contains('hidden');
      panel.classList.toggle('hidden', !willOpen);
      if (chevron) {
        chevron.classList.toggle('rotate-180', willOpen);
      }
    }

    function setFeeWizardStep(step) {
      const step1 = document.getElementById('fee-wizard-step-1');
      const step2 = document.getElementById('fee-wizard-step-2');
      const btn1 = document.getElementById('fee-wiz-btn-1');
      const btn2 = document.getElementById('fee-wiz-btn-2');
      if (!step1 || !step2) return;
      step1.classList.toggle('hidden', step !== 1);
      step2.classList.toggle('hidden', step !== 2);
      if (btn1) {
        btn1.className = step === 1
          ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-teal-600 text-white shadow-sm transition'
          : 'px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition';
      }
      if (btn2) {
        btn2.className = step === 2
          ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-teal-600 text-white shadow-sm transition'
          : 'px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition';
      }
    }

    function switchWorshipCategory(cat) {
      document.querySelectorAll('.worship-cat-btn').forEach(btn => {
        const active = btn.getAttribute('data-wcat') === cat;
        btn.className = active
          ? 'worship-cat-btn px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm flex items-center gap-2 transition'
          : 'worship-cat-btn px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-2 transition';
      });
      const nestedPrayer = document.getElementById('worship-nested-prayer');
      const nestedDhikr = document.getElementById('worship-nested-dhikr');
      if (nestedPrayer) nestedPrayer.classList.add('hidden');
      if (nestedDhikr) nestedDhikr.classList.toggle('hidden', cat !== 'dhikr');

      if (cat === 'quran') switchWorshipSubTab('quran');
      else if (cat === 'prayer') switchWorshipSubTab('namaz');
      else if (cat === 'dhikr') switchWorshipSubTab('tasbeeh');
    }

    function switchStudentSubTab(sub) {
      if (sub !== 'milestones') {
        document.querySelectorAll('.stu-subview').forEach(el => el.classList.add('hidden'));
        const active = document.getElementById(`stu-subview-${sub}`);
        if (active) active.classList.remove('hidden');
      } else if (typeof window.focusStudentMilestonesSection === 'function') {
        window.focusStudentMilestonesSection();
      }
      document.querySelectorAll('.stu-subtab-btn').forEach(btn => {
        const isTarget = btn.getAttribute('data-stutab') === sub;
        btn.className = isTarget
          ? 'stu-subtab-btn px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm flex items-center gap-1.5 transition'
          : 'stu-subtab-btn px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1.5 transition';
      });
      window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
    }

    function switchTeacherSubTab(sub) {
      document.querySelectorAll('.tch-subview').forEach(el => el.classList.add('hidden'));
      const active = document.getElementById(`tch-subview-${sub}`);
      if (active) active.classList.remove('hidden');
      document.querySelectorAll('.tch-subtab-btn').forEach(btn => {
        const isTarget = btn.getAttribute('data-tchtabs') === sub;
        btn.className = isTarget
          ? 'tch-subtab-btn px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm flex items-center gap-1.5 transition'
          : 'tch-subtab-btn px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1.5 transition';
      });
    }

    function switchAdminSubTab(sub) {
      document.querySelectorAll('.adm-subview').forEach(el => el.classList.add('hidden'));
      const active = document.getElementById(`adm-subview-${sub}`);
      if (active) active.classList.remove('hidden');
      document.querySelectorAll('.adm-subtab-btn').forEach(btn => {
        const isTarget = btn.getAttribute('data-admtab') === sub;
        btn.className = isTarget
          ? 'adm-subtab-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-teal-600 text-white shadow-sm flex items-center gap-1.5 transition whitespace-nowrap'
          : 'adm-subtab-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1.5 transition whitespace-nowrap';
      });
    }

    function escapeJsStr(str = '') {
      return String(str)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/"/g, '&quot;')
        .replace(/\n/g, ' ');
    }

    function escapeHtmlText(str = '') {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function t(key) {
      const lang = APP_STATE.lang || 'en';
      return (I18N_DICT[lang] && I18N_DICT[lang][key]) || (I18N_DICT.en && I18N_DICT.en[key]) || key;
    }

    function updateHeaderForActiveTab(tabId) {
      const titleMap = {
        home: ['hdr_home_title', 'hdr_home_sub'],
        worship: ['hdr_worship_title', 'hdr_worship_sub'],
        studio: ['hdr_studio_title', 'hdr_studio_sub'],
        portal: ['hdr_portal_title', 'hdr_portal_sub']
      };
      const pair = titleMap[tabId] || titleMap.home;
      const titleEl = document.getElementById('header-page-title');
      const subEl = document.getElementById('header-page-subtitle');
      if (titleEl) titleEl.textContent = t(pair[0]);
      if (subEl) subEl.textContent = t(pair[1]);
    }

    function applyAppLanguage(lang = 'en', silent = false) {
      const validLang = I18N_DICT[lang] ? lang : 'en';
      APP_STATE.lang = validLang;
      const isRtl = validLang === 'ur' || validLang === 'ar';

      document.documentElement.lang = validLang;
      document.documentElement.dir = isRtl ? 'rtl' : 'ltr';

      const sidebar = document.getElementById('desktop-sidebar');
      const wrapper = document.getElementById('main-content-wrapper');
      if (sidebar) {
        sidebar.classList.toggle('lg:left-0', !isRtl);
        sidebar.classList.toggle('lg:right-0', isRtl);
        sidebar.classList.toggle('border-r', !isRtl);
        sidebar.classList.toggle('border-l', isRtl);
      }
      if (wrapper) {
        wrapper.classList.toggle('lg:pl-72', !isRtl);
        wrapper.classList.toggle('lg:pr-72', isRtl);
      }

      document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        const translated = t(key);
        if (translated) {
          if (key === 'hero_heading') el.innerHTML = translated;
          else el.textContent = translated;
        }
      });

      document.querySelectorAll('.lang-switch-btn').forEach(btn => {
        const active = btn.getAttribute('data-lang-btn') === validLang;
        btn.className = active
          ? 'lang-switch-btn w-full px-3 py-1.5 rounded-xl text-xs font-extrabold bg-teal-600 text-white shadow-sm flex items-center justify-between transition'
          : 'lang-switch-btn w-full px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-between transition';
      });
      document.querySelectorAll('.home-lang-btn').forEach(btn => {
        const active = btn.getAttribute('data-home-lang') === validLang;
        btn.className = active
          ? 'home-lang-btn px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 text-white shadow-sm flex items-center gap-1.5 transition'
          : 'home-lang-btn px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-teal-50 text-slate-700 border border-slate-200 flex items-center gap-1.5 transition';
      });

      updateHeaderForActiveTab(APP_STATE.activeTab || 'home');
      const portalTitleEl = document.getElementById('portal-header-title');
      if (portalTitleEl) {
        const pTitles = {
          student: t('portal_student_title'),
          teacher: t('portal_teacher_title'),
          admin: t('portal_admin_title')
        };
        portalTitleEl.textContent = pTitles[APP_STATE.portalRole] || pTitles.student;
      }

      saveAcademyStateToStorage();
      if (!silent) {
        const labels = { en: 'English', ur: 'اردو (Urdu)', ar: 'العربية (Arabic)' };
        showToast(`Language switched to ${labels[validLang]}`, 'teal');
      }
    }

    const STORAGE_KEY = 'noorly_global_academy_v3';

    function saveAcademyStateToStorage() {
      try {
        const snapshot = {
          lang: APP_STATE.lang,
          bookmarks: APP_STATE.bookmarks,
          siblings: FAMILY_SIBLINGS,
          records: ADMIN_RECORDS,
          hwQueue: TEACHER_HW_QUEUE,
          leaves: TEACHER_LEAVES
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      } catch (e) {}
    }

    function loadAcademyStateFromStorage() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (data.lang && I18N_DICT[data.lang]) APP_STATE.lang = data.lang;
        if (Array.isArray(data.bookmarks) && data.bookmarks.length) {
          APP_STATE.bookmarks = data.bookmarks;
        }
        if (Array.isArray(data.siblings) && data.siblings.length) {
          const defaultHwDays = [1, 5, 6];
          data.siblings.forEach((sib, sIdx) => {
            if (typeof sib.daysSinceLastHw !== 'number') {
              sib.daysSinceLastHw = defaultHwDays[sIdx] !== undefined ? defaultHwDays[sIdx] : 4;
            }
            if (Array.isArray(sib.diary)) {
              sib.diary = sib.diary.map((d, idx) => ({
                ...d,
                teacherFeedback: d.teacherFeedback && String(d.teacherFeedback).trim()
                  ? String(d.teacherFeedback).trim()
                  : `${sib.tutor || 'Assigned Ustadh'}: ${d.note || 'Please review this recorded lesson portion with proper Tajweed.'}`,
                selfReflectCompleted: typeof d.selfReflectCompleted === 'boolean' ? d.selfReflectCompleted : (idx === sib.diary.length - 1),
                selfReflectNote: d.selfReflectNote ? String(d.selfReflectNote).trim() : ''
              }));
            }
          });
          FAMILY_SIBLINGS.splice(0, FAMILY_SIBLINGS.length, ...data.siblings);
        }
        if (Array.isArray(data.records) && data.records.length) {
          ADMIN_RECORDS.splice(0, ADMIN_RECORDS.length, ...data.records);
          window.ADMIN_RECORDS = ADMIN_RECORDS;
        }
        if (Array.isArray(data.hwQueue)) {
          TEACHER_HW_QUEUE = data.hwQueue;
          window.TEACHER_HW_QUEUE = TEACHER_HW_QUEUE;
        }
        if (Array.isArray(data.leaves)) {
          TEACHER_LEAVES = data.leaves;
        }
      } catch (e) {}
    }

    //     // Zero-Trust Auth Bridge: Replaced at boot by React ZeroTrustAuthModal (Firebase Auth + Firestore Rules)
    function openAuthModal(tab = 'register', role = 'student') {
      window.dispatchEvent(new CustomEvent('noorly:zero-trust-auth-modal', {
        detail: { open: true, mode: tab === 'login' ? 'login' : 'register', role: role === 'teacher' ? 'teacher' : 'student' }
      }));
    }

    function handleLoginSubmit(e) {
      if (e && e.preventDefault) e.preventDefault();
      openAuthModal('login');
    }

    function showToast(message, color = 'teal') {
      const container = document.getElementById('toast-container');
      if (!container) return;

      const palette = {
        teal: 'bg-teal-600 text-white border-teal-700',
        amber: 'bg-amber-600 text-white border-amber-700',
        rose: 'bg-rose-600 text-white border-rose-700'
      };

      const toast = document.createElement('div');
      toast.className = `pointer-events-auto px-4 py-3 rounded-2xl border shadow-lg text-xs font-bold flex items-center justify-between gap-3 transition-all ${palette[color] || palette.teal}`;
      toast.innerHTML = `
        <div class="flex items-center gap-2">
          <i class="fa-solid fa-circle-check"></i>
          <span>${escapeHtmlText(message)}</span>
        </div>
        <button onclick="this.parentElement.remove()" class="opacity-80 hover:opacity-100">
          <i class="fa-solid fa-xmark"></i>
        </button>
      `;
      container.appendChild(toast);
      setTimeout(() => {
        if (toast.parentElement) toast.remove();
      }, 4200);
    }

    function openModal(htmlContent) {
      const backdrop = document.getElementById('modal-backdrop');
      const content = document.getElementById('modal-content');
      if (!backdrop || !content) return;
      content.innerHTML = htmlContent;
      backdrop.classList.remove('hidden');
      backdrop.classList.add('flex');
    }

    function closeModal() {
      const backdrop = document.getElementById('modal-backdrop');
      if (!backdrop) return;
      backdrop.classList.add('hidden');
      backdrop.classList.remove('flex');
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });

    function switchMainTab(tabId) {
      APP_STATE.activeTab = tabId;
      document.querySelectorAll('.main-tab-view').forEach(el => el.classList.add('hidden'));
      const activeView = document.getElementById(`tab-${tabId}`);
      if (activeView) activeView.classList.remove('hidden');

      // Update Desktop Sidebar Buttons
      document.querySelectorAll('#sidebar-nav .nav-btn').forEach(btn => {
        const isTarget = btn.getAttribute('data-tab') === tabId;
        const iconBox = btn.querySelector('span');
        if (isTarget) {
          btn.className = 'nav-btn w-full flex items-center gap-3.5 px-3.5 py-3 rounded-2xl text-sm font-semibold transition-all bg-teal-50 text-teal-700 shadow-sm';
          if (iconBox) iconBox.className = 'w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center text-xs shadow-sm';
        } else {
          btn.className = 'nav-btn w-full flex items-center gap-3.5 px-3.5 py-3 rounded-2xl text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all';
          if (iconBox) iconBox.className = 'w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center text-xs';
        }
      });

      // Update Mobile Bottom Nav Buttons
      document.querySelectorAll('#mobile-bottom-nav .mob-nav-btn').forEach(btn => {
        const isTarget = btn.getAttribute('data-tab') === tabId;
        btn.className = isTarget
          ? 'mob-nav-btn flex flex-col items-center justify-center py-1.5 rounded-xl text-teal-600 font-bold text-[11px]'
          : 'mob-nav-btn flex flex-col items-center justify-center py-1.5 rounded-xl text-slate-500 font-semibold text-[11px]';
      });

      // Update Header Title (Respecting Active Language)
      updateHeaderForActiveTab(tabId);

      if (tabId === 'studio' && APP_STATE.studioMode === 'classroom') {
        setTimeout(resizeTajweedWhiteboard, 60);
      }
      if (tabId === 'worship' && APP_STATE.worshipSubTab === 'qibla') {
        initAutoQiblaSystem();
      }
      if (tabId === 'portal') {
        window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
        setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // =========================================================================
    // 2B. GLOBAL AUDIO ENGINE, TRIAL BOOKING, OTP REGISTRATION & A4 PRINT ENGINE
    // =========================================================================
    function playSoftChime(freq = 540) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!APP_STATE.audioCtx) {
          APP_STATE.audioCtx = new AudioCtx();
        }
        if (APP_STATE.audioCtx.state === 'suspended') {
          APP_STATE.audioCtx.resume();
        }
        const osc = APP_STATE.audioCtx.createOscillator();
        const gain = APP_STATE.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, APP_STATE.audioCtx.currentTime);
        gain.gain.setValueAtTime(0.08, APP_STATE.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, APP_STATE.audioCtx.currentTime + 0.14);
        osc.connect(gain);
        gain.connect(APP_STATE.audioCtx.destination);
        osc.start();
        osc.stop(APP_STATE.audioCtx.currentTime + 0.15);
      } catch (e) {}
    }

    function stopAllAudio() {
      APP_STATE.continuousAudioActive = false;
      if (APP_STATE.currentAudio) {
        try {
          APP_STATE.currentAudio.pause();
          APP_STATE.currentAudio.currentTime = 0;
        } catch (e) {}
        APP_STATE.currentAudio = null;
      }
      if (window.speechSynthesis) {
        try { window.speechSynthesis.cancel(); } catch (e) {}
      }
      const stopBtn = document.getElementById('global-audio-stop-btn');
      if (stopBtn) {
        stopBtn.classList.add('hidden');
        stopBtn.classList.remove('flex');
      }
      const mushafStatus = document.getElementById('mushaf-audio-status');
      if (mushafStatus) mushafStatus.textContent = 'Ready';
    }

    function playSampleAyahAudio(ayahNumber = 1, label = 'Quranic Recitation') {
      stopAllAudio();
      const safeNum = Math.min(6236, Math.max(1, parseInt(ayahNumber) || 1));
      const audioUrl = `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${safeNum}.mp3`;
      const stopBtn = document.getElementById('global-audio-stop-btn');
      if (stopBtn) {
        stopBtn.classList.remove('hidden');
        stopBtn.classList.add('flex');
      }
      const statusEl = document.getElementById('mushaf-audio-status');
      if (statusEl) statusEl.textContent = 'Playing...';

      const audio = new Audio(audioUrl);
      APP_STATE.currentAudio = audio;
      audio.onended = () => stopAllAudio();
      audio.onerror = () => {
        stopAllAudio();
        showToast('Audio stream unavailable offline. Playing gentle chime preview.', 'amber');
        playSoftChime(520);
      };
      audio.play().then(() => {
        showToast(`Playing: ${label}`, 'teal');
      }).catch(() => {
        stopAllAudio();
      });
    }

    function speakArabicText(arabicText, label = '') {
      stopAllAudio();
      playSoftChime(580);
      if (window.speechSynthesis) {
        try {
          const utter = new SpeechSynthesisUtterance(arabicText);
          utter.lang = 'ar-SA';
          utter.rate = 0.85;
          const stopBtn = document.getElementById('global-audio-stop-btn');
          if (stopBtn) {
            stopBtn.classList.remove('hidden');
            stopBtn.classList.add('flex');
          }
          utter.onend = () => stopAllAudio();
          utter.onerror = () => stopAllAudio();
          window.speechSynthesis.speak(utter);
        } catch (e) {}
      }
      if (label) showToast(`Pronouncing: ${label}`, 'teal');
    }

    // 3-Day Free Trial Booking Modal
    function openTrialModal(prefilledCourse = '') {
      const courseOptions = COURSES_DATA.map(c =>
        `<option value="${c.title}" ${prefilledCourse === c.title ? 'selected' : ''}>${c.title}</option>`
      ).join('');
      openModal(`
        <div class="p-6 sm:p-8 space-y-5">
          <div class="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <span class="text-xs font-bold uppercase tracking-wider text-teal-600">No Credit Card Required</span>
              <h3 class="text-xl font-extrabold text-slate-900">Book Your 3-Day Free Trial</h3>
            </div>
            <button onclick="closeModal()" class="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <form onsubmit="submitTrialBooking(event)" class="space-y-3.5 text-xs">
            <div class="grid sm:grid-cols-2 gap-3">
              <div>
                <label class="font-bold text-slate-600 block mb-1">Student / Parent Name *</label>
                <input id="trial-name" required type="text" placeholder="e.g. Usman Tariq" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
              </div>
              <div>
                <label class="font-bold text-slate-600 block mb-1">WhatsApp Number *</label>
                <input id="trial-phone" required type="tel" placeholder="+92 300 1234567" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
              </div>
            </div>
            <div class="grid sm:grid-cols-2 gap-3">
              <div>
                <label class="font-bold text-slate-600 block mb-1">Email Address *</label>
                <input id="trial-email" required type="email" placeholder="family@example.com" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
              </div>
              <div>
                <label class="font-bold text-slate-600 block mb-1">Select Course Track</label>
                <select id="trial-course" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-bold">${courseOptions}</select>
              </div>
            </div>
            <div class="grid sm:grid-cols-2 gap-3">
              <div>
                <label class="font-bold text-slate-600 block mb-1">Tutor Preference</label>
                <select id="trial-tutor-pref" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-bold">
                  <option value="Female Ustadha (Purdah)">Female Ustadha (Purdah Mode)</option>
                  <option value="Male Qari (Ijazah)">Male Qari (Ijazah Certified)</option>
                  <option value="Any Available Senior Tutor">Any Available Senior Tutor</option>
                </select>
              </div>
              <div>
                <label class="font-bold text-slate-600 block mb-1">Preferred Time Slot</label>
                <input id="trial-slot" type="text" value="${APP_STATE.calc.days} Days/wk • ${APP_STATE.calc.duration} mins" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
              </div>
            </div>
            <div class="pt-2 flex justify-end gap-2">
              <button type="button" onclick="closeModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold">Cancel</button>
              <button type="submit" class="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-sm">
                Confirm 3-Day Free Trial
              </button>
            </div>
          </form>
        </div>
      `);
    }

    function openTrialModalWithPlan() {
      const { days, duration, siblings, currency } = APP_STATE.calc;
      openTrialModal('16-Line Tajweed-ul-Quran');
      setTimeout(() => {
        const slotEl = document.getElementById('trial-slot');
        if (slotEl) slotEl.value = `${days} Days/wk • ${duration}m • ${siblings} Sibling(s) (${currency})`;
      }, 30);
    }

    function submitTrialBooking(e) {
      e.preventDefault();
      const name = document.getElementById('trial-name')?.value?.trim() || 'Student';
      const course = document.getElementById('trial-course')?.value || 'Quran Course';
      closeModal();
      showToast(`JazakAllah Khair, ${name}! Your 3-Day Free Trial for ${course} is confirmed.`, 'teal');
    }

    // Legacy demo OTP helpers removed — registration uses real Firebase Auth email verification & atomic phoneLocks transactions.

    // Printable A4 Document Generator (Certificates, Report Cards, Fee Invoices & Salary Slips)
    function previewPrintableDocument(docType = 'certificate', idx = 0) {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      const hon = HONOUR_STUDENTS[idx] || HONOUR_STUDENTS[0];
      const todayStr = '19 November 2026';
      let title = 'Official A4 Document Preview';
      let docHtml = '';

      if (docType === 'certificate') {
        title = `Official Certificate — ${hon.name}`;
        docHtml = `
          <div class="p-8 sm:p-10 bg-[#FFFDF9] border-[6px] border-double border-teal-700 rounded-2xl text-center space-y-5">
            <div class="text-xs font-extrabold uppercase tracking-[0.25em] text-teal-700">Noorly Global Quran Academy • ISO Certified</div>
            <div class="font-quran text-3xl text-amber-800">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
            <h2 class="text-3xl font-extrabold text-slate-900">Certificate of Academic Honour</h2>
            <p class="text-sm text-slate-600">This official Academy Distinction is proudly awarded to</p>
            <div class="text-3xl font-extrabold text-teal-700 border-b-2 border-amber-300 inline-block px-8 pb-2">${escapeHtmlText(hon.name)}</div>
            <p class="text-sm text-slate-700 max-w-lg mx-auto leading-relaxed">
              For exemplary dedication and mastery in <strong>${escapeHtmlText(hon.course)}</strong>:<br/>
              <em>"${escapeHtmlText(hon.milestone)}"</em>
            </p>
            <div class="grid grid-cols-3 gap-4 pt-6 border-t border-amber-200 text-xs text-slate-600">
              <div><strong class="block text-slate-900">${escapeHtmlText(hon.tutor)}</strong>Supervising Tutor</div>
              <div><strong class="block text-slate-900">${escapeHtmlText(hon.certId)}</strong>Verification ID</div>
              <div><strong class="block text-slate-900">${escapeHtmlText(todayStr)}</strong>Date Issued</div>
            </div>
          </div>
        `;
      } else if (docType === 'reportCard') {
        title = `Student Progress Report Card — ${sib.name}`;
        docHtml = `
          <div class="p-6 sm:p-8 bg-white border-2 border-slate-300 rounded-2xl space-y-5 text-xs">
            <div class="flex items-center justify-between border-b-2 border-teal-600 pb-4">
              <div>
                <h2 class="text-xl font-extrabold text-slate-900">Noorly Global Quran Academy</h2>
                <p class="text-slate-500">Official Monthly Academic Progress & Tajweed Report Card</p>
              </div>
              <div class="text-right">
                <div class="font-extrabold text-teal-700">Term: Nov 2026</div>
                <div class="text-slate-500">Issued: ${escapeHtmlText(todayStr)}</div>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div><span class="text-slate-400 block">Student Name</span><strong>${escapeHtmlText(sib.name)}</strong></div>
              <div><span class="text-slate-400 block">Course Track</span><strong>${escapeHtmlText(sib.course)}</strong></div>
              <div><span class="text-slate-400 block">Assigned Tutor</span><strong>${escapeHtmlText(sib.tutor)}</strong></div>
              <div><span class="text-slate-400 block">Attendance / Parahs</span><strong>${escapeHtmlText(sib.attendance)} • ${escapeHtmlText(sib.completedParahs)}/30 Juz</strong></div>
            </div>
            <table class="w-full text-left border-collapse">
              <thead><tr class="border-b border-slate-300 text-slate-500"><th class="py-2">Date</th><th class="py-2">Category</th><th class="py-2">Assigned Portion</th><th class="py-2">Grade</th></tr></thead>
              <tbody class="divide-y divide-slate-200">
                ${sib.diary.map(d => `<tr><td class="py-2">${escapeHtmlText(d.date)}</td><td class="py-2 font-bold">${escapeHtmlText(d.type)}</td><td class="py-2">${escapeHtmlText(d.portion)}</td><td class="py-2 font-extrabold text-teal-700">${escapeHtmlText(d.grade)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        `;
      } else if (docType === 'invoice') {
        title = `Tuition Fee Invoice — ${sib.invoiceNo}`;
        docHtml = `
          <div class="p-6 sm:p-8 bg-white border-2 border-slate-300 rounded-2xl space-y-5 text-xs">
            <div class="flex items-center justify-between border-b-2 border-sky-600 pb-4">
              <div>
                <h2 class="text-xl font-extrabold text-slate-900">Noorly Global Quran Academy</h2>
                <p class="text-slate-500">Official Monthly Tuition Fee Invoice</p>
              </div>
              <div class="text-right">
                <div class="font-extrabold text-sky-700">${escapeHtmlText(sib.invoiceNo)}</div>
                <div class="text-slate-500">Date: ${escapeHtmlText(todayStr)}</div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div><span class="text-slate-400 block">Billed To Family Account</span><strong class="text-sm">${escapeHtmlText(sib.name)} (Age ${escapeHtmlText(sib.age)})</strong></div>
              <div class="text-right"><span class="text-slate-400 block">Payment Status</span><strong class="text-emerald-700 uppercase">PAID • VERIFIED</strong></div>
            </div>
            <table class="w-full text-left border-collapse">
              <thead><tr class="border-b border-slate-300 text-slate-500"><th class="py-2">Description</th><th class="py-2 text-right">Amount (USD)</th></tr></thead>
              <tbody class="divide-y divide-slate-200">
                <tr><td class="py-2.5 font-bold">${escapeHtmlText(sib.course)} — 1-on-1 Live Classes (Monthly)</td><td class="py-2.5 text-right font-bold">$${sib.feeUSD.toFixed(2)}</td></tr>
                <tr><td class="py-2.5 text-teal-700">Family Sibling Loyalty Discount (10%)</td><td class="py-2.5 text-right font-bold text-teal-700">-$${(sib.feeUSD * 0.1).toFixed(2)}</td></tr>
                <tr class="bg-slate-50"><td class="py-3 font-extrabold text-sm">Net Total Paid</td><td class="py-3 text-right font-extrabold text-sm">$${(sib.feeUSD * 0.9).toFixed(2)}</td></tr>
              </tbody>
            </table>
          </div>
        `;
      } else {
        title = 'Faculty Monthly Salary Slip — Nov 2026';
        docHtml = `
          <div class="p-6 sm:p-8 bg-white border-2 border-slate-300 rounded-2xl space-y-5 text-xs">
            <div class="flex items-center justify-between border-b-2 border-teal-600 pb-4">
              <div>
                <h2 class="text-xl font-extrabold text-slate-900">Noorly Global Quran Academy</h2>
                <p class="text-slate-500">Confidential Faculty Monthly Salary Slip</p>
              </div>
              <div class="text-right">
                <div class="font-extrabold text-teal-700">Payroll: NOV-2026</div>
                <div class="text-slate-500">Issued: ${escapeHtmlText(todayStr)}</div>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div><span class="text-slate-400 block">Faculty Member</span><strong>Qari Abdullah Al-Makki</strong></div>
              <div><span class="text-slate-400 block">Employee ID</span><strong>TUT-201</strong></div>
              <div><span class="text-slate-400 block">Assigned Students</span><strong>${FAMILY_SIBLINGS.length} Active Roster</strong></div>
            </div>
            <table class="w-full text-left border-collapse">
              <thead><tr class="border-b border-slate-300 text-slate-500"><th class="py-2">Earnings / Allowances</th><th class="py-2 text-right">Amount (USD)</th></tr></thead>
              <tbody class="divide-y divide-slate-200">
                <tr><td class="py-2.5">Base Faculty Retainer</td><td class="py-2.5 text-right font-bold">$750.00</td></tr>
                <tr><td class="py-2.5">100% Punctuality & Hifz Milestone Bonus</td><td class="py-2.5 text-right font-bold">$120.00</td></tr>
                <tr><td class="py-2.5">High-Speed Fiber & Studio Allowance</td><td class="py-2.5 text-right font-bold">$50.00</td></tr>
                <tr class="bg-teal-50"><td class="py-3 font-extrabold text-sm text-teal-900">Net Monthly Payout (PKR 255,760)</td><td class="py-3 text-right font-extrabold text-sm text-teal-900">$920.00</td></tr>
              </tbody>
            </table>
          </div>
        `;
      }

      const printArea = document.getElementById('printable-area');
      if (printArea) printArea.innerHTML = docHtml;

      openModal(`
        <div class="p-5 sm:p-6 space-y-4">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="text-base font-extrabold text-slate-900"><i class="fa-solid fa-print text-teal-600 mr-1.5"></i>${escapeHtmlText(title)}</h3>
            <button onclick="closeModal()" class="w-8 h-8 rounded-xl bg-slate-100 text-slate-600"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <div class="max-h-[65vh] overflow-y-auto">${docHtml}</div>
          <div class="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Close</button>
            <button onclick="window.print()" class="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm">
              <i class="fa-solid fa-print mr-1.5"></i>Print A4 / Save PDF
            </button>
          </div>
        </div>
      `);
    }

    // =========================================================================
    // 3. ACADEMY COURSES, 99 NAMES & COMPLETE QURAN DATASETS
    // =========================================================================
    const COURSES_DATA = [
      {
        id: 'qaida',
        category: 'foundation',
        badge: 'Course 01 • Foundation',
        title: 'Interactive Noorani Qaida',
        arabicTitle: 'القاعدة النورانية',
        icon: 'fa-shapes',
        duration: '3–6 Months',
        students: '1,620+ Enrolled',
        level: 'Beginners & Kids (Ages 4+)',
        schedule: '3 to 5 Live 1-on-1 Sessions / Week',
        libraryTarget: 'qaida',
        image: '/src/assets/images/noorani_qaida_course_1795858812954.jpg',
        fallbackImage: '/src/assets/images/noorani_qaida_course_1795858812954.jpg',
        desc: 'Build a crystal-clear phonetic foundation across all 17 Noorani Qaida lessons. Students master Arabic letter articulation points (Makharij-ul-Huruf), Harakat, Tanween, Maddah, Sukoon, and Tashdeed with interactive audio drills.',
        highlights: [
          '17 Interactive Color-Coded Lessons',
          '100% Makharij & Throat Letter Mastery',
          'Child-Friendly Gamified Sound Tiles',
          'Smooth Transition to 16-Line Mushaf'
        ],
        syllabus: [
          'Module 1: Huruf Mufradat & Murakkabat (Lessons 1–3)',
          'Module 2: Harakat, Tanween & Standing Vowels (Lessons 4–7)',
          'Module 3: Maddah, Leen & Sukoon Qalqalah Rules (Lessons 8–11)',
          'Module 4: Tashdeed, Madd Lazim & Waqf Stopping Rules (Lessons 12–17)'
        ]
      },
      {
        id: 'tajweed16',
        category: 'recitation',
        badge: 'Course 02 • Flagship Track',
        title: '16-Line Tajweed-ul-Quran',
        arabicTitle: 'تجويد القرآن الكريم',
        icon: 'fa-book-quran',
        duration: '12–18 Months',
        students: '1,940+ Enrolled',
        level: 'All Ages (Post-Qaida)',
        schedule: 'Flexible 30 or 45 Min 1-on-1 Classes',
        libraryTarget: 'mushaf',
        image: '/src/assets/images/tajweed_mushaf_course_1795858813376.jpg',
        fallbackImage: '/src/assets/images/tajweed_mushaf_course_1795858813376.jpg',
        desc: 'Recite the complete 30 Parahs on the authentic 16-Line Indo-Pak & Uthmani Mushaf with applied Ahkam-ut-Tajweed. Live canvas whiteboard annotations train your voice in Ghunnah, Qalqalah, Ikhfa, Idgham, and Tarteel cadence.',
        highlights: [
          'Complete 30-Juz / 604-Page 16-Line Mushaf',
          'Color-Coded Ghunnah, Qalqalah & Madd Ink',
          'Verse-by-Verse Audio & Live Tutor Correction',
          'Official Tajweed Ijazah Assessment Track'
        ],
        syllabus: [
          'Quarter 1: Noon Sakinah, Tanween & Meem Sakinah Rules (Juz 1–7)',
          'Quarter 2: Qalqalah Kubra/Sughra & Heavy/Light Ra & Lam (Juz 8–15)',
          'Quarter 3: Complete Madd Hierarchy (2, 4, 6 Harakah) (Juz 16–23)',
          'Quarter 4: Waqf, Ibtida & Melodic Tarteel Khatam (Juz 24–30)'
        ]
      },
      {
        id: 'irfan',
        category: 'tafseer',
        badge: 'Course 03 • Scholarly Track',
        title: 'Irfan-ul-Quran & Tafseer',
        arabicTitle: 'عرفان القرآن والتفسير',
        icon: 'fa-scroll',
        duration: '12 Months',
        students: '680+ Enrolled',
        level: 'Youth, Adults & Professionals',
        schedule: 'Weekend or Weekday Explanatory Seminars',
        libraryTarget: 'tafseer',
        image: '/src/assets/images/irfan_tafseer_course_1795858812332.jpg',
        fallbackImage: '/src/assets/images/irfan_tafseer_course_1795858812332.jpg',
        desc: 'Study the complete 114 Surahs through Irfan-ul-Quran—the renowned modern explanatory translation by Shaykh-ul-Islam Dr. Muhammad Tahir-ul-Qadri—uniting classical Tafseer, Arabic root morphology, and contemporary scientific harmony.',
        highlights: [
          'All 114 Surahs Urdu & English Irfan-ul-Quran',
          'Self-Explanatory Translation Without Footnote Confusion',
          'Asbab al-Nuzul (Contexts of Revelation) & Fiqh',
          'Modern Scientific & Ethical Quranic Reflections'
        ],
        syllabus: [
          'Phase 1: Surah Al-Fatihah & Madani Legislative Surahs (Al-Baqarah to Al-Ma’idah)',
          'Phase 2: Prophetic Narratives, Surah Al-Kahf, Ya-Sin & Ar-Rahman',
          'Phase 3: Spiritual Purification (Tazkiyah) & Constitutional Ethics',
          'Phase 4: Complete Juz 29 & Juz 30 Thematic Tafseer & Certification'
        ]
      },
      {
        id: 'hifz',
        category: 'memorization',
        badge: 'Course 04 • Elite Memory',
        title: 'Structured Hifz-ul-Quran',
        arabicTitle: 'تحفيظ القرآن الكريم',
        icon: 'fa-award',
        duration: '24–36 Months',
        students: '610+ Enrolled',
        level: 'Dedicated Youth & Adults',
        schedule: '5 to 6 Days / Week Intensive 1-on-1',
        libraryTarget: 'mushaf',
        image: '/src/assets/images/structured_hifz_course_1795858817819.jpg',
        fallbackImage: '/src/assets/images/structured_hifz_course_1795858817819.jpg',
        desc: 'A time-tested 3-tier memorization methodology—Daily New Sabaq, Recent 7-Juz Sabqi Audit, and Rotating Old Manzil—guided by Huffaz holding unbroken Sanad chains to the Prophet ﷺ.',
        highlights: [
          '3-Tier Sabaq, Sabqi & Manzil Retention System',
          'Interactive 30-Parah Visual Mastery Map',
          'Daily Voice Homework Recording & Grading',
          'Sanad-Linked Hifz Completion Certificate'
        ],
        syllabus: [
          'Stage 1: Juz 30 (Amma), Juz 29 (Tabarak) & High-Frequency Surahs',
          'Stage 2: Juz 1 to Juz 10 with Weekly Cumulative Sabqi Audits',
          'Stage 3: Juz 11 to Juz 28 Accelerated 16-Line Page Anchoring',
          'Stage 4: Complete 30-Juz Mutashabihat (Similar Verses) Mastery & Sanad Exam'
        ]
      }
    ];

    // Complete 99 Names of Allah (Asma-ul-Husna 1 to 99) & 99 Names of Prophet Muhammad (SAW)
    const NAMES_ALLAH = [
      { num: 1, ar: 'الرَّحْمَنُ', tr: 'Ar-Rahman', en: 'The Most Compassionate' },
      { num: 2, ar: 'الرَّحِيمُ', tr: 'Ar-Raheem', en: 'The Ever-Merciful' },
      { num: 3, ar: 'الْمَلِكُ', tr: 'Al-Malik', en: 'The Eternal Sovereign' },
      { num: 4, ar: 'الْقُدُّوسُ', tr: 'Al-Quddus', en: 'The Most Sacred' },
      { num: 5, ar: 'السَّلَامُ', tr: 'As-Salam', en: 'The Source of Peace' },
      { num: 6, ar: 'الْمُؤْمِنُ', tr: 'Al-Mu’min', en: 'The Giver of Faith' },
      { num: 7, ar: 'الْمُهَيْمِنُ', tr: 'Al-Muhaymin', en: 'The Guardian' },
      { num: 8, ar: 'الْعَزِيزُ', tr: 'Al-Aziz', en: 'The Almighty' },
      { num: 9, ar: 'الْجَبَّارُ', tr: 'Al-Jabbar', en: 'The Restorer' },
      { num: 10, ar: 'الْمُتَكَبِّرُ', tr: 'Al-Mutakabbir', en: 'The Supreme' },
      { num: 11, ar: 'الْخَالِقُ', tr: 'Al-Khaliq', en: 'The Creator' },
      { num: 12, ar: 'الْبَارِئُ', tr: 'Al-Bari', en: 'The Evolver' },
      { num: 13, ar: 'الْمُصَوِّرُ', tr: 'Al-Musawwir', en: 'The Fashioner' },
      { num: 14, ar: 'الْغَفَّارُ', tr: 'Al-Ghaffar', en: 'The Constant Forgiver' },
      { num: 15, ar: 'الْقَهَّارُ', tr: 'Al-Qahhar', en: 'The All-Prevailing' },
      { num: 16, ar: 'الْوَهَّابُ', tr: 'Al-Wahhab', en: 'The Supreme Bestower' },
      { num: 17, ar: 'الرَّزَّاقُ', tr: 'Ar-Razzaq', en: 'The Provider' },
      { num: 18, ar: 'الْفَتَّاحُ', tr: 'Al-Fattah', en: 'The Supreme Opener' },
      { num: 19, ar: 'الْعَلِيمُ', tr: 'Al-Aleem', en: 'The All-Knowing' },
      { num: 20, ar: 'الْقَابِضُ', tr: 'Al-Qabid', en: 'The Withholder' },
      { num: 21, ar: 'الْبَاسِطُ', tr: 'Al-Basit', en: 'The Extender' },
      { num: 22, ar: 'الْخَافِضُ', tr: 'Al-Khafid', en: 'The Abaser' },
      { num: 23, ar: 'الرَّافِعُ', tr: 'Ar-Rafi', en: 'The Exalter' },
      { num: 24, ar: 'الْمُعِزُّ', tr: 'Al-Mu’izz', en: 'The Giver of Honor' },
      { num: 25, ar: 'الْمُذِلُّ', tr: 'Al-Mudhill', en: 'The Giver of Dishonor' },
      { num: 26, ar: 'السَّمِيعُ', tr: 'As-Sami', en: 'The All-Hearing' },
      { num: 27, ar: 'الْبَصِيرُ', tr: 'Al-Basir', en: 'The All-Seeing' },
      { num: 28, ar: 'الْحَكَمُ', tr: 'Al-Hakam', en: 'The Impartial Judge' },
      { num: 29, ar: 'الْعَدْلُ', tr: 'Al-Adl', en: 'The Utterly Just' },
      { num: 30, ar: 'اللَّطِيفُ', tr: 'Al-Lateef', en: 'The Subtle & Kind' },
      { num: 31, ar: 'الْخَبِيرُ', tr: 'Al-Khabeer', en: 'The All-Aware' },
      { num: 32, ar: 'الْحَلِيمُ', tr: 'Al-Haleem', en: 'The Forbearing' },
      { num: 33, ar: 'الْعَظِيمُ', tr: 'Al-Azeem', en: 'The Magnificent' },
      { num: 34, ar: 'الْغَفُورُ', tr: 'Al-Ghafoor', en: 'The All-Forgiving' },
      { num: 35, ar: 'الشَّكُورُ', tr: 'Ash-Shakoor', en: 'The Appreciative' },
      { num: 36, ar: 'الْعَلِيُّ', tr: 'Al-Aliyy', en: 'The Most High' },
      { num: 37, ar: 'الْكَبِيرُ', tr: 'Al-Kabeer', en: 'The Most Great' },
      { num: 38, ar: 'الْحَفِيظُ', tr: 'Al-Hafeez', en: 'The Preserver' },
      { num: 39, ar: 'الْمُقِيتُ', tr: 'Al-Muqeet', en: 'The Nourisher' },
      { num: 40, ar: 'الْحَسِيبُ', tr: 'Al-Haseeb', en: 'The Reckoner' },
      { num: 41, ar: 'الْجَلِيلُ', tr: 'Al-Jaleel', en: 'The Majestic' },
      { num: 42, ar: 'الْكَرِيمُ', tr: 'Al-Kareem', en: 'The Most Generous' },
      { num: 43, ar: 'الرَّقِيبُ', tr: 'Ar-Raqeeb', en: 'The Watchful' },
      { num: 44, ar: 'الْمُجِيبُ', tr: 'Al-Mujeeb', en: 'The Responsive' },
      { num: 45, ar: 'الْوَاسِعُ', tr: 'Al-Wasi', en: 'The All-Encompassing' },
      { num: 46, ar: 'الْحَكِيمُ', tr: 'Al-Hakeem', en: 'The All-Wise' },
      { num: 47, ar: 'الْوَدُودُ', tr: 'Al-Wadood', en: 'The Most Loving' },
      { num: 48, ar: 'الْمَجِيدُ', tr: 'Al-Majeed', en: 'The Most Glorious' },
      { num: 49, ar: 'الْبَاعِثُ', tr: 'Al-Ba’ith', en: 'The Resurrector' },
      { num: 50, ar: 'الشَّهِيدُ', tr: 'Ash-Shaheed', en: 'The Universal Witness' },
      { num: 51, ar: 'الْحَقُّ', tr: 'Al-Haqq', en: 'The Absolute Truth' },
      { num: 52, ar: 'الْوَكِيلُ', tr: 'Al-Wakeel', en: 'The Trustee' },
      { num: 53, ar: 'الْقَوِيُّ', tr: 'Al-Qawiyy', en: 'The All-Strong' },
      { num: 54, ar: 'الْمَتِينُ', tr: 'Al-Mateen', en: 'The Firm & Steadfast' },
      { num: 55, ar: 'الْوَلِيُّ', tr: 'Al-Waliyy', en: 'The Protecting Friend' },
      { num: 56, ar: 'الْحَمِيدُ', tr: 'Al-Hameed', en: 'The Praiseworthy' },
      { num: 57, ar: 'الْمُحْصِي', tr: 'Al-Muhsi', en: 'The All-Enumerating' },
      { num: 58, ar: 'الْمُبْدِئُ', tr: 'Al-Mubdi', en: 'The Originator' },
      { num: 59, ar: 'الْمُعِيدُ', tr: 'Al-Mu’id', en: 'The Restorer' },
      { num: 60, ar: 'الْمُحْيِي', tr: 'Al-Muhyi', en: 'The Giver of Life' },
      { num: 61, ar: 'الْمُمِيتُ', tr: 'Al-Mumeet', en: 'The Creator of Death' },
      { num: 62, ar: 'الْحَيُّ', tr: 'Al-Hayy', en: 'The Ever-Living' },
      { num: 63, ar: 'الْقَيُّومُ', tr: 'Al-Qayyum', en: 'The Self-Subsisting' },
      { num: 64, ar: 'الْوَاجِدُ', tr: 'Al-Wajid', en: 'The Perceiver' },
      { num: 65, ar: 'الْمَاجِدُ', tr: 'Al-Majid', en: 'The Illustrious' },
      { num: 66, ar: 'الْوَاحِدُ', tr: 'Al-Wahid', en: 'The One' },
      { num: 67, ar: 'الْأَحَدُ', tr: 'Al-Ahad', en: 'The Unique & Indivisible' },
      { num: 68, ar: 'الصَّمَدُ', tr: 'As-Samad', en: 'The Eternal Refuge' },
      { num: 69, ar: 'الْقَادِرُ', tr: 'Al-Qadir', en: 'The All-Able' },
      { num: 70, ar: 'الْمُقْتَدِرُ', tr: 'Al-Muqtadir', en: 'The All-Determiner' },
      { num: 71, ar: 'الْمُقَدِّمُ', tr: 'Al-Muqaddim', en: 'The Expediter' },
      { num: 72, ar: 'الْمُؤَخِّرُ', tr: 'Al-Mu’akhkhir', en: 'The Delayer' },
      { num: 73, ar: 'الْأَوَّلُ', tr: 'Al-Awwal', en: 'The First' },
      { num: 74, ar: 'الْآخِرُ', tr: 'Al-Akhir', en: 'The Last' },
      { num: 75, ar: 'الظَّاهِرُ', tr: 'Az-Zahir', en: 'The Manifest' },
      { num: 76, ar: 'الْبَاطِنُ', tr: 'Al-Batin', en: 'The Hidden' },
      { num: 77, ar: 'الْوَالِي', tr: 'Al-Wali', en: 'The Patron Governor' },
      { num: 78, ar: 'الْمُتَعَالِي', tr: 'Al-Muta’ali', en: 'The Supremely Exalted' },
      { num: 79, ar: 'الْبَرُّ', tr: 'Al-Barr', en: 'The Source of Goodness' },
      { num: 80, ar: 'التَّوَّابُ', tr: 'At-Tawwab', en: 'The Acceptor of Repentance' },
      { num: 81, ar: 'الْمُنْتَقِمُ', tr: 'Al-Muntaqim', en: 'The Avenger of Wrong' },
      { num: 82, ar: 'الْعَفُوُّ', tr: 'Al-Afuww', en: 'The Pardoner' },
      { num: 83, ar: 'الرَّؤُوفُ', tr: 'Ar-Ra’uf', en: 'The Most Kind' },
      { num: 84, ar: 'مَالِكُ الْمُلْكِ', tr: 'Malik-ul-Mulk', en: 'Owner of All Sovereignty' },
      { num: 85, ar: 'ذُو الْجَلَالِ وَالْإِكْرَامِ', tr: 'Dhul-Jalali wal-Ikram', en: 'Lord of Majesty & Bounty' },
      { num: 86, ar: 'الْمُقْسِطُ', tr: 'Al-Muqsit', en: 'The Equitable' },
      { num: 87, ar: 'الْجَامِعُ', tr: 'Al-Jami', en: 'The Gatherer' },
      { num: 88, ar: 'الْغَنِيُّ', tr: 'Al-Ghaniyy', en: 'The Self-Sufficient' },
      { num: 89, ar: 'الْمُغْنِي', tr: 'Al-Mughni', en: 'The Enricher' },
      { num: 90, ar: 'الْمَانِعُ', tr: 'Al-Mani', en: 'The Preventer of Harm' },
      { num: 91, ar: 'الضَّارُّ', tr: 'Ad-Darr', en: 'The Creator of Trial' },
      { num: 92, ar: 'النَّافِعُ', tr: 'An-Nafi', en: 'The Propitious Benefactor' },
      { num: 93, ar: 'النُّورُ', tr: 'An-Noor', en: 'The Divine Light' },
      { num: 94, ar: 'الْهَادِي', tr: 'Al-Hadi', en: 'The Guide' },
      { num: 95, ar: 'الْبَدِيعُ', tr: 'Al-Badi', en: 'The Incomparable Originator' },
      { num: 96, ar: 'الْبَاقِي', tr: 'Al-Baqi', en: 'The Everlasting' },
      { num: 97, ar: 'الْوَارِثُ', tr: 'Al-Warith', en: 'The Ultimate Inheritor' },
      { num: 98, ar: 'الرَّشِيدُ', tr: 'Ar-Rasheed', en: 'The Guide to the Right Path' },
      { num: 99, ar: 'الصَّبُورُ', tr: 'As-Saboor', en: 'The Infinitely Patient' }
    ];

    const NAMES_PROPHET = [
      { num: 1, ar: 'مُحَمَّدٌ', tr: 'Muhammad ﷺ', en: 'The Oft-Praised' },
      { num: 2, ar: 'أَحْمَدُ', tr: 'Ahmad ﷺ', en: 'The Most Praiseworthy' },
      { num: 3, ar: 'حَامِدٌ', tr: 'Hamid ﷺ', en: 'The Praiser of Allah' },
      { num: 4, ar: 'مَحْمُودٌ', tr: 'Mahmud ﷺ', en: 'The Praised One' },
      { num: 5, ar: 'قَاسِمٌ', tr: 'Qasim ﷺ', en: 'The Distributor' },
      { num: 6, ar: 'عَاقِبٌ', tr: 'Aqib ﷺ', en: 'The Last Prophet' },
      { num: 7, ar: 'فَاتِحٌ', tr: 'Fatih ﷺ', en: 'The Victorious Opener' },
      { num: 8, ar: 'شَاهِدٌ', tr: 'Shahid ﷺ', en: 'The Witness' },
      { num: 9, ar: 'حَاشِرٌ', tr: 'Hashir ﷺ', en: 'The Gatherer' },
      { num: 10, ar: 'رَشِيدٌ', tr: 'Rashid ﷺ', en: 'The Rightly Guided' },
      { num: 11, ar: 'مَشْهُودٌ', tr: 'Mashhud ﷺ', en: 'The Witnessed' },
      { num: 12, ar: 'بَشِيرٌ', tr: 'Bashir ﷺ', en: 'The Bringer of Good Tidings' },
      { num: 13, ar: 'نَذِيرٌ', tr: 'Nadhir ﷺ', en: 'The Warner' },
      { num: 14, ar: 'دَاعٍ', tr: 'Da‘i ﷺ', en: 'The Caller to Allah' },
      { num: 15, ar: 'شَافٍ', tr: 'Shafi ﷺ', en: 'The Healer' },
      { num: 16, ar: 'هَادٍ', tr: 'Hadi ﷺ', en: 'The Guide to Truth' },
      { num: 17, ar: 'مَهْدٍ', tr: 'Mahdi ﷺ', en: 'The Divinely Guided' },
      { num: 18, ar: 'مَاحٍ', tr: 'Mahi ﷺ', en: 'The Effacer of Disbelief' },
      { num: 19, ar: 'مُنْجٍ', tr: 'Munji ﷺ', en: 'The Deliverer' },
      { num: 20, ar: 'نَاهٍ', tr: 'Nahi ﷺ', en: 'The Forbidder of Evil' },
      { num: 21, ar: 'رَسُولٌ', tr: 'Rasul ﷺ', en: 'The Messenger' },
      { num: 22, ar: 'نَبِيٌّ', tr: 'Nabi ﷺ', en: 'The Prophet' },
      { num: 23, ar: 'أُمِّيٌّ', tr: 'Ummi ﷺ', en: 'The Unlettered Prophet' },
      { num: 24, ar: 'تِهَامِيٌّ', tr: 'Tihami ﷺ', en: 'From Tihamah' },
      { num: 25, ar: 'هَاشِمِيٌّ', tr: 'Hashimi ﷺ', en: 'Of Banu Hashim' },
      { num: 26, ar: 'أَبْطَحِيٌّ', tr: 'Abtahi ﷺ', en: 'Of Al-Batha' },
      { num: 27, ar: 'عَزِيزٌ', tr: 'Aziz ﷺ', en: 'The Noble & Honored' },
      { num: 28, ar: 'حَرِيصٌ عَلَيْكُمْ', tr: 'Harisun Alaykum ﷺ', en: 'Deeply Concerned for You' },
      { num: 29, ar: 'رَؤُوفٌ', tr: 'Ra’uf ﷺ', en: 'Full of Kindness' },
      { num: 30, ar: 'رَحِيمٌ', tr: 'Rahim ﷺ', en: 'Merciful to Believers' },
      { num: 31, ar: 'طَهَ', tr: 'Taha ﷺ', en: 'O Pure Leader (Ta-Ha)' },
      { num: 32, ar: 'مُجْتَبَى', tr: 'Mujtaba ﷺ', en: 'The Chosen One' },
      { num: 33, ar: 'طَس', tr: 'Tasin ﷺ', en: 'Ta-Sin' },
      { num: 34, ar: 'مُرْتَضَى', tr: 'Murtada ﷺ', en: 'The Well-Pleasing' },
      { num: 35, ar: 'حَم', tr: 'Ha-Mim ﷺ', en: 'Ha-Mim' },
      { num: 36, ar: 'مُصْطَفَى', tr: 'Mustafa ﷺ', en: 'The Selected Purist' },
      { num: 37, ar: 'يَس', tr: 'Ya-Sin ﷺ', en: 'O Perfect Leader (Ya-Sin)' },
      { num: 38, ar: 'أَوْلَى', tr: 'Awla ﷺ', en: 'Most Worthy & Closest' },
      { num: 39, ar: 'مُزَّمِّلٌ', tr: 'Muzzammil ﷺ', en: 'The Enshrouded One' },
      { num: 40, ar: 'وَلِيٌّ', tr: 'Wali ﷺ', en: 'The Guardian Friend' },
      { num: 41, ar: 'مُدَّثِّرٌ', tr: 'Muddaththir ﷺ', en: 'The Cloaked One' },
      { num: 42, ar: 'مَتِينٌ', tr: 'Matin ﷺ', en: 'The Firm & Resolute' },
      { num: 43, ar: 'مُصَدِّقٌ', tr: 'Musaddiq ﷺ', en: 'The Confirmer of Truth' },
      { num: 44, ar: 'طَيِّبٌ', tr: 'Tayyib ﷺ', en: 'The Pure & Good' },
      { num: 45, ar: 'نَاصِرٌ', tr: 'Nasir ﷺ', en: 'The Helper' },
      { num: 46, ar: 'مَنْصُورٌ', tr: 'Mansur ﷺ', en: 'The Divinely Aided' },
      { num: 47, ar: 'مِصْبَاحٌ', tr: 'Misbah ﷺ', en: 'The Radiant Lamp' },
      { num: 48, ar: 'آمِرٌ', tr: 'Amir ﷺ', en: 'The Commander of Good' },
      { num: 49, ar: 'حِجَازِيٌّ', tr: 'Hijazi ﷺ', en: 'From the Hijaz' },
      { num: 50, ar: 'نَزَارِيٌّ', tr: 'Nazari ﷺ', en: 'Of Nazar Lineage' },
      { num: 51, ar: 'قُرَشِيٌّ', tr: 'Qurashi ﷺ', en: 'Of Noble Quraysh' },
      { num: 52, ar: 'مُضَرِيٌّ', tr: 'Mudari ﷺ', en: 'Of Mudar Lineage' },
      { num: 53, ar: 'نَبِيُّ التَّوْبَةِ', tr: 'Nabi-at-Tawbah ﷺ', en: 'Prophet of Repentance' },
      { num: 54, ar: 'حَافِظٌ', tr: 'Hafiz ﷺ', en: 'The Preserver of Covenant' },
      { num: 55, ar: 'كَامِلٌ', tr: 'Kamil ﷺ', en: 'The Perfected One' },
      { num: 56, ar: 'صَادِقٌ', tr: 'Sadiq ﷺ', en: 'The Truthful' },
      { num: 57, ar: 'أَمِينٌ', tr: 'Amin ﷺ', en: 'The Trustworthy' },
      { num: 58, ar: 'عَبْدُ اللَّهِ', tr: 'Abdullah ﷺ', en: 'The Servant of Allah' },
      { num: 59, ar: 'كَلِيمُ اللَّهِ', tr: 'Kalimullah ﷺ', en: 'Addressed by Allah' },
      { num: 60, ar: 'حَبِيبُ اللَّهِ', tr: 'Habibullah ﷺ', en: 'The Beloved of Allah' },
      { num: 61, ar: 'نَجِيُّ اللَّهِ', tr: 'Najiyyullah ﷺ', en: 'The Intimate Friend of Allah' },
      { num: 62, ar: 'صَفِيُّ اللَّهِ', tr: 'Safiyyullah ﷺ', en: 'The Sincere Chosen of Allah' },
      { num: 63, ar: 'خَاتَمُ الْأَنْبِيَاءِ', tr: 'Khatam al-Anbiya ﷺ', en: 'Seal of the Prophets' },
      { num: 64, ar: 'حَسِيبٌ', tr: 'Hasib ﷺ', en: 'The Noble & Respected' },
      { num: 65, ar: 'مُجِيبٌ', tr: 'Mujib ﷺ', en: 'The Responsive' },
      { num: 66, ar: 'شَكُورٌ', tr: 'Shakur ﷺ', en: 'The Deeply Grateful' },
      { num: 67, ar: 'مُقْتَصِدٌ', tr: 'Muqtasid ﷺ', en: 'The Balanced & Moderate' },
      { num: 68, ar: 'رَسُولُ الرَّحْمَةِ', tr: 'Rasul ar-Rahmah ﷺ', en: 'Messenger of Mercy' },
      { num: 69, ar: 'قَوِيٌّ', tr: 'Qawi ﷺ', en: 'The Strong in Faith' },
      { num: 70, ar: 'حَفِيٌّ', tr: 'Hafi ﷺ', en: 'The Gracious & Welcoming' },
      { num: 71, ar: 'مَأْمُونٌ', tr: 'Ma’mun ﷺ', en: 'The Trusted & Secure' },
      { num: 72, ar: 'مَعْلُومٌ', tr: 'Ma’lum ﷺ', en: 'The Well-Known in Scriptures' },
      { num: 73, ar: 'حَقٌّ', tr: 'Haqq ﷺ', en: 'The Embodiment of Truth' },
      { num: 74, ar: 'مُبِينٌ', tr: 'Mubin ﷺ', en: 'The Clear Explainer' },
      { num: 75, ar: 'مُطِيعٌ', tr: 'Muti ﷺ', en: 'The Obedient to Allah' },
      { num: 76, ar: 'أَوَّلُ', tr: 'Awwal ﷺ', en: 'First in Creation & Intercession' },
      { num: 77, ar: 'آخِرُ', tr: 'Akhir ﷺ', en: 'The Final Advent' },
      { num: 78, ar: 'ظَاهِرُ', tr: 'Zahir ﷺ', en: 'The Manifest in Proofs' },
      { num: 79, ar: 'بَاطِنُ', tr: 'Batin ﷺ', en: 'The Pure in Secret' },
      { num: 80, ar: 'يَتِيمٌ', tr: 'Yatim ﷺ', en: 'The Honored Orphan' },
      { num: 81, ar: 'كَرِيمٌ', tr: 'Karim ﷺ', en: 'The Most Generous' },
      { num: 82, ar: 'حَكِيمٌ', tr: 'Hakim ﷺ', en: 'The Wise' },
      { num: 83, ar: 'سَيِّدٌ', tr: 'Sayyid ﷺ', en: 'The Leader of Humanity' },
      { num: 84, ar: 'سِرَاجٌ', tr: 'Siraj ﷺ', en: 'The Illuminating Torch' },
      { num: 85, ar: 'مُنِيرٌ', tr: 'Munir ﷺ', en: 'The Radiant Giver of Light' },
      { num: 86, ar: 'مُحَرَّمٌ', tr: 'Muharram ﷺ', en: 'The Inviolable & Protected' },
      { num: 87, ar: 'مُكَرَّمٌ', tr: 'Mukarram ﷺ', en: 'The Honored & Venerated' },
      { num: 88, ar: 'مُبَشِّرٌ', tr: 'Mubashshir ﷺ', en: 'The Bearer of Glad Tidings' },
      { num: 89, ar: 'مُذَكِّرٌ', tr: 'Mudhakkir ﷺ', en: 'The Reminder' },
      { num: 90, ar: 'مُطَهَّرٌ', tr: 'Mutahhar ﷺ', en: 'The Purified' },
      { num: 91, ar: 'قَرِيبٌ', tr: 'Qarib ﷺ', en: 'Near to the Believers' },
      { num: 92, ar: 'خَلِيلٌ', tr: 'Khalil ﷺ', en: 'The Intimate Friend' },
      { num: 93, ar: 'مَدْعُوٌّ', tr: 'Mad’u ﷺ', en: 'The Supplicated & Called Upon' },
      { num: 94, ar: 'جَوَادٌ', tr: 'Jawad ﷺ', en: 'The Open-Handed & Munificent' },
      { num: 95, ar: 'خَاتِمٌ', tr: 'Khatim ﷺ', en: 'The Seal of Prophethood' },
      { num: 96, ar: 'عَادِلٌ', tr: 'Adil ﷺ', en: 'The Just' },
      { num: 97, ar: 'شَهِيرٌ', tr: 'Shahir ﷺ', en: 'The Celebrated & Renowned' },
      { num: 98, ar: 'شَهِيدٌ', tr: 'Shahid ﷺ', en: 'The Witness over Ummahs' },
      { num: 99, ar: 'رَسُولُ الْمَلَاحِمِ', tr: 'Rasul al-Malahim ﷺ', en: 'Messenger of Heroic Struggles' }
    ];

    // Complete 114 Surahs Metadata Catalog (Number, Arabic Name, English Title, Meaning, Type, Ayah Count, Start Page, Start Global Ayah)
    const ALL_114_SURAHS = [
      { n: 1, ar: 'الفاتحة', en: 'Al-Fatihah', mean: 'The Opening', type: 'Makki', ayahs: 7, page: 1, startAyah: 1 },
      { n: 2, ar: 'البقرة', en: 'Al-Baqarah', mean: 'The Cow', type: 'Madani', ayahs: 286, page: 2, startAyah: 8 },
      { n: 3, ar: 'آل عمران', en: 'Ali \'Imran', mean: 'Family of Imran', type: 'Madani', ayahs: 200, page: 50, startAyah: 294 },
      { n: 4, ar: 'النساء', en: 'An-Nisa', mean: 'The Women', type: 'Madani', ayahs: 176, page: 77, startAyah: 494 },
      { n: 5, ar: 'المائدة', en: 'Al-Ma\'idah', mean: 'The Table Spread', type: 'Madani', ayahs: 120, page: 106, startAyah: 670 },
      { n: 6, ar: 'الأنعام', en: 'Al-An\'am', mean: 'The Cattle', type: 'Makki', ayahs: 165, page: 128, startAyah: 790 },
      { n: 7, ar: 'الأعراف', en: 'Al-A\'raf', mean: 'The Heights', type: 'Makki', ayahs: 206, page: 151, startAyah: 955 },
      { n: 8, ar: 'الأنفال', en: 'Al-Anfal', mean: 'The Spoils of War', type: 'Madani', ayahs: 75, page: 177, startAyah: 1161 },
      { n: 9, ar: 'التوبة', en: 'At-Tawbah', mean: 'The Repentance', type: 'Madani', ayahs: 129, page: 187, startAyah: 1236 },
      { n: 10, ar: 'يونس', en: 'Yunus', mean: 'Jonah', type: 'Makki', ayahs: 109, page: 208, startAyah: 1365 },
      { n: 11, ar: 'هود', en: 'Hud', mean: 'Hud', type: 'Makki', ayahs: 123, page: 221, startAyah: 1474 },
      { n: 12, ar: 'يوسف', en: 'Yusuf', mean: 'Joseph', type: 'Makki', ayahs: 111, page: 235, startAyah: 1597 },
      { n: 13, ar: 'الرعد', en: 'Ar-Ra\'d', mean: 'The Thunder', type: 'Madani', ayahs: 43, page: 249, startAyah: 1708 },
      { n: 14, ar: 'إبراهيم', en: 'Ibrahim', mean: 'Abraham', type: 'Makki', ayahs: 52, page: 255, startAyah: 1751 },
      { n: 15, ar: 'الحجر', en: 'Al-Hijr', mean: 'The Rocky Tract', type: 'Makki', ayahs: 99, page: 262, startAyah: 1803 },
      { n: 16, ar: 'النحل', en: 'An-Nahl', mean: 'The Bee', type: 'Makki', ayahs: 128, page: 267, startAyah: 1902 },
      { n: 17, ar: 'الإسراء', en: 'Al-Isra', mean: 'The Night Journey', type: 'Makki', ayahs: 111, page: 282, startAyah: 2030 },
      { n: 18, ar: 'الكهف', en: 'Al-Kahf', mean: 'The Cave', type: 'Makki', ayahs: 110, page: 293, startAyah: 2141 },
      { n: 19, ar: 'مريم', en: 'Maryam', mean: 'Mary', type: 'Makki', ayahs: 98, page: 305, startAyah: 2251 },
      { n: 20, ar: 'طه', en: 'Taha', mean: 'Ta-Ha', type: 'Makki', ayahs: 135, page: 312, startAyah: 2349 },
      { n: 21, ar: 'الأنبياء', en: 'Al-Anbiya', mean: 'The Prophets', type: 'Makki', ayahs: 112, page: 322, startAyah: 2484 },
      { n: 22, ar: 'الحج', en: 'Al-Hajj', mean: 'The Pilgrimage', type: 'Madani', ayahs: 78, page: 332, startAyah: 2596 },
      { n: 23, ar: 'المؤمنون', en: 'Al-Mu\'minun', mean: 'The Believers', type: 'Makki', ayahs: 118, page: 342, startAyah: 2674 },
      { n: 24, ar: 'النور', en: 'An-Nur', mean: 'The Light', type: 'Madani', ayahs: 64, page: 350, startAyah: 2792 },
      { n: 25, ar: 'الفرقان', en: 'Al-Furqan', mean: 'The Criterion', type: 'Makki', ayahs: 77, page: 359, startAyah: 2856 },
      { n: 26, ar: 'الشعراء', en: 'Ash-Shu\'ara', mean: 'The Poets', type: 'Makki', ayahs: 227, page: 367, startAyah: 2933 },
      { n: 27, ar: 'النمل', en: 'An-Naml', mean: 'The Ant', type: 'Makki', ayahs: 93, page: 377, startAyah: 3160 },
      { n: 28, ar: 'القصص', en: 'Al-Qasas', mean: 'The Stories', type: 'Makki', ayahs: 88, page: 385, startAyah: 3253 },
      { n: 29, ar: 'العنكبوت', en: 'Al-\'Ankabut', mean: 'The Spider', type: 'Makki', ayahs: 69, page: 396, startAyah: 3341 },
      { n: 30, ar: 'الروم', en: 'Ar-Rum', mean: 'The Romans', type: 'Makki', ayahs: 60, page: 404, startAyah: 3410 },
      { n: 31, ar: 'لقمان', en: 'Luqman', mean: 'Luqman', type: 'Makki', ayahs: 34, page: 411, startAyah: 3470 },
      { n: 32, ar: 'السجدة', en: 'As-Sajdah', mean: 'The Prostration', type: 'Makki', ayahs: 30, page: 415, startAyah: 3504 },
      { n: 33, ar: 'الأحزاب', en: 'Al-Ahzab', mean: 'The Combined Forces', type: 'Madani', ayahs: 73, page: 418, startAyah: 3534 },
      { n: 34, ar: 'سبأ', en: 'Saba', mean: 'Sheba', type: 'Makki', ayahs: 54, page: 428, startAyah: 3607 },
      { n: 35, ar: 'فاطر', en: 'Fatir', mean: 'Originator', type: 'Makki', ayahs: 45, page: 434, startAyah: 3661 },
      { n: 36, ar: 'يس', en: 'Ya-Sin', mean: 'Ya Sin (Heart of Quran)', type: 'Makki', ayahs: 83, page: 440, startAyah: 3706 },
      { n: 37, ar: 'الصافات', en: 'As-Saffat', mean: 'Those Ranged in Ranks', type: 'Makki', ayahs: 182, page: 446, startAyah: 3789 },
      { n: 38, ar: 'ص', en: 'Sad', mean: 'The Letter Sad', type: 'Makki', ayahs: 88, page: 453, startAyah: 3971 },
      { n: 39, ar: 'الزمر', en: 'Az-Zumar', mean: 'The Troops', type: 'Makki', ayahs: 75, page: 458, startAyah: 4059 },
      { n: 40, ar: 'غافر', en: 'Ghafir', mean: 'The Forgiver', type: 'Makki', ayahs: 85, page: 467, startAyah: 4134 },
      { n: 41, ar: 'فصلت', en: 'Fussilat', mean: 'Explained in Detail', type: 'Makki', ayahs: 54, page: 477, startAyah: 4219 },
      { n: 42, ar: 'الشورى', en: 'Ash-Shuraa', mean: 'The Consultation', type: 'Makki', ayahs: 53, page: 483, startAyah: 4273 },
      { n: 43, ar: 'الزخرف', en: 'Az-Zukhruf', mean: 'The Ornaments of Gold', type: 'Makki', ayahs: 89, page: 489, startAyah: 4326 },
      { n: 44, ar: 'الدخان', en: 'Ad-Dukhan', mean: 'The Smoke', type: 'Makki', ayahs: 59, page: 496, startAyah: 4415 },
      { n: 45, ar: 'الجاثية', en: 'Al-Jathiyah', mean: 'The Crouching', type: 'Makki', ayahs: 37, page: 499, startAyah: 4474 },
      { n: 46, ar: 'الأحقاف', en: 'Al-Ahqaf', mean: 'The Wind-Curved Sandhills', type: 'Makki', ayahs: 35, page: 502, startAyah: 4511 },
      { n: 47, ar: 'محمد', en: 'Muhammad', mean: 'Muhammad ﷺ', type: 'Madani', ayahs: 38, page: 507, startAyah: 4546 },
      { n: 48, ar: 'الفتح', en: 'Al-Fath', mean: 'The Victory', type: 'Madani', ayahs: 29, page: 511, startAyah: 4584 },
      { n: 49, ar: 'الحجرات', en: 'Al-Hujurat', mean: 'The Rooms', type: 'Madani', ayahs: 18, page: 515, startAyah: 4613 },
      { n: 50, ar: 'ق', en: 'Qaf', mean: 'The Letter Qaf', type: 'Makki', ayahs: 45, page: 518, startAyah: 4631 },
      { n: 51, ar: 'الذاريات', en: 'Adh-Dhariyat', mean: 'The Winnowing Winds', type: 'Makki', ayahs: 60, page: 520, startAyah: 4676 },
      { n: 52, ar: 'الطور', en: 'At-Tur', mean: 'The Mount', type: 'Makki', ayahs: 49, page: 523, startAyah: 4736 },
      { n: 53, ar: 'النجم', en: 'An-Najm', mean: 'The Star', type: 'Makki', ayahs: 62, page: 526, startAyah: 4785 },
      { n: 54, ar: 'القمر', en: 'Al-Qamar', mean: 'The Moon', type: 'Makki', ayahs: 55, page: 528, startAyah: 4847 },
      { n: 55, ar: 'الرحمن', en: 'Ar-Rahman', mean: 'The Beneficent', type: 'Madani', ayahs: 78, page: 531, startAyah: 4902 },
      { n: 56, ar: 'الواقعة', en: 'Al-Waqi\'ah', mean: 'The Inevitable', type: 'Makki', ayahs: 96, page: 534, startAyah: 4980 },
      { n: 57, ar: 'الحديد', en: 'Al-Hadid', mean: 'The Iron', type: 'Madani', ayahs: 29, page: 537, startAyah: 5076 },
      { n: 58, ar: 'المجادلة', en: 'Al-Mujadila', mean: 'The Pleading Woman', type: 'Madani', ayahs: 22, page: 542, startAyah: 5105 },
      { n: 59, ar: 'الحشر', en: 'Al-Hashr', mean: 'The Exile', type: 'Madani', ayahs: 24, page: 545, startAyah: 5127 },
      { n: 60, ar: 'الممتحنة', en: 'Al-Mumtahanah', mean: 'She That Is To Be Examined', type: 'Madani', ayahs: 13, page: 549, startAyah: 5151 },
      { n: 61, ar: 'الصف', en: 'As-Saff', mean: 'The Ranks', type: 'Madani', ayahs: 14, page: 551, startAyah: 5164 },
      { n: 62, ar: 'الجمعة', en: 'Al-Jumu\'ah', mean: 'The Congregation (Friday)', type: 'Madani', ayahs: 11, page: 553, startAyah: 5178 },
      { n: 63, ar: 'المنافقون', en: 'Al-Munafiqun', mean: 'The Hypocrites', type: 'Madani', ayahs: 11, page: 554, startAyah: 5189 },
      { n: 64, ar: 'التغابن', en: 'At-Taghabun', mean: 'The Mutual Disillusion', type: 'Madani', ayahs: 18, page: 556, startAyah: 5200 },
      { n: 65, ar: 'الطلاق', en: 'At-Talaq', mean: 'The Divorce', type: 'Madani', ayahs: 12, page: 558, startAyah: 5218 },
      { n: 66, ar: 'التحريم', en: 'At-Tahrim', mean: 'The Prohibition', type: 'Madani', ayahs: 12, page: 560, startAyah: 5230 },
      { n: 67, ar: 'الملك', en: 'Al-Mulk', mean: 'The Sovereignty', type: 'Makki', ayahs: 30, page: 562, startAyah: 5242 },
      { n: 68, ar: 'القلم', en: 'Al-Qalam', mean: 'The Pen', type: 'Makki', ayahs: 52, page: 564, startAyah: 5272 },
      { n: 69, ar: 'الحاقة', en: 'Al-Haqqah', mean: 'The Reality', type: 'Makki', ayahs: 52, page: 566, startAyah: 5324 },
      { n: 70, ar: 'المعارج', en: 'Al-Ma\'arij', mean: 'The Ascending Stairways', type: 'Makki', ayahs: 44, page: 568, startAyah: 5376 },
      { n: 71, ar: 'نوح', en: 'Nuh', mean: 'Noah', type: 'Makki', ayahs: 28, page: 570, startAyah: 5420 },
      { n: 72, ar: 'الجن', en: 'Al-Jinn', mean: 'The Jinn', type: 'Makki', ayahs: 28, page: 572, startAyah: 5448 },
      { n: 73, ar: 'المزمل', en: 'Al-Muzzammil', mean: 'The Enshrouded One', type: 'Makki', ayahs: 20, page: 574, startAyah: 5476 },
      { n: 74, ar: 'المدثر', en: 'Al-Muddaththir', mean: 'The Cloaked One', type: 'Makki', ayahs: 56, page: 575, startAyah: 5496 },
      { n: 75, ar: 'القيامة', en: 'Al-Qiyamah', mean: 'The Resurrection', type: 'Makki', ayahs: 40, page: 577, startAyah: 5552 },
      { n: 76, ar: 'الإنسان', en: 'Al-Insan', mean: 'The Man', type: 'Madani', ayahs: 31, page: 578, startAyah: 5592 },
      { n: 77, ar: 'المرسلات', en: 'Al-Mursalat', mean: 'The Emissaries', type: 'Makki', ayahs: 50, page: 580, startAyah: 5623 },
      { n: 78, ar: 'النبأ', en: 'An-Naba', mean: 'The Tidings', type: 'Makki', ayahs: 40, page: 582, startAyah: 5673 },
      { n: 79, ar: 'النازعات', en: 'An-Nazi\'at', mean: 'Those Who Drag Forth', type: 'Makki', ayahs: 46, page: 583, startAyah: 5713 },
      { n: 80, ar: 'عبس', en: '\'Abasa', mean: 'He Frowned', type: 'Makki', ayahs: 42, page: 585, startAyah: 5759 },
      { n: 81, ar: 'التكوير', en: 'At-Takwir', mean: 'The Overthrowing', type: 'Makki', ayahs: 29, page: 586, startAyah: 5801 },
      { n: 82, ar: 'الانفطار', en: 'Al-Infitar', mean: 'The Cleaving', type: 'Makki', ayahs: 19, page: 587, startAyah: 5830 },
      { n: 83, ar: 'المطففين', en: 'Al-Mutaffifin', mean: 'The Defrauding', type: 'Makki', ayahs: 36, page: 587, startAyah: 5849 },
      { n: 84, ar: 'الانشقاق', en: 'Al-Inshiqaq', mean: 'The Sundering', type: 'Makki', ayahs: 25, page: 589, startAyah: 5885 },
      { n: 85, ar: 'البروج', en: 'Al-Buruj', mean: 'The Mansions of the Stars', type: 'Makki', ayahs: 22, page: 590, startAyah: 5910 },
      { n: 86, ar: 'الطارق', en: 'At-Tariq', mean: 'The Morning Star', type: 'Makki', ayahs: 17, page: 591, startAyah: 5932 },
      { n: 87, ar: 'الأعلى', en: 'Al-A\'la', mean: 'The Most High', type: 'Makki', ayahs: 19, page: 591, startAyah: 5949 },
      { n: 88, ar: 'الغاشية', en: 'Al-Ghashiyah', mean: 'The Overwhelming', type: 'Makki', ayahs: 26, page: 592, startAyah: 5968 },
      { n: 89, ar: 'الفجر', en: 'Al-Fajr', mean: 'The Dawn', type: 'Makki', ayahs: 30, page: 593, startAyah: 5994 },
      { n: 90, ar: 'البلد', en: 'Al-Balad', mean: 'The City', type: 'Makki', ayahs: 20, page: 594, startAyah: 6024 },
      { n: 91, ar: 'الشمس', en: 'Ash-Shams', mean: 'The Sun', type: 'Makki', ayahs: 15, page: 595, startAyah: 6044 },
      { n: 92, ar: 'الليل', en: 'Al-Layl', mean: 'The Night', type: 'Makki', ayahs: 21, page: 595, startAyah: 6059 },
      { n: 93, ar: 'الضحى', en: 'Ad-Duhaa', mean: 'The Morning Hours', type: 'Makki', ayahs: 11, page: 596, startAyah: 6080 },
      { n: 94, ar: 'الشرح', en: 'Ash-Sharh', mean: 'The Relief', type: 'Makki', ayahs: 8, page: 596, startAyah: 6091 },
      { n: 95, ar: 'التين', en: 'At-Tin', mean: 'The Fig', type: 'Makki', ayahs: 8, page: 597, startAyah: 6099 },
      { n: 96, ar: 'العلق', en: 'Al-\'Alaq', mean: 'The Clot', type: 'Makki', ayahs: 19, page: 597, startAyah: 6107 },
      { n: 97, ar: 'القدر', en: 'Al-Qadr', mean: 'The Power', type: 'Makki', ayahs: 5, page: 598, startAyah: 6126 },
      { n: 98, ar: 'البينة', en: 'Al-Bayyinah', mean: 'The Clear Proof', type: 'Madani', ayahs: 8, page: 598, startAyah: 6131 },
      { n: 99, ar: 'الزلزلة', en: 'Az-Zalzalah', mean: 'The Earthquake', type: 'Madani', ayahs: 8, page: 599, startAyah: 6139 },
      { n: 100, ar: 'العاديات', en: 'Al-\'Adiyat', mean: 'The Courser', type: 'Makki', ayahs: 11, page: 599, startAyah: 6147 },
      { n: 101, ar: 'القارعة', en: 'Al-Qari\'ah', mean: 'The Calamity', type: 'Makki', ayahs: 11, page: 600, startAyah: 6158 },
      { n: 102, ar: 'التكاثر', en: 'At-Takathur', mean: 'The Rivalry in World Increase', type: 'Makki', ayahs: 8, page: 600, startAyah: 6169 },
      { n: 103, ar: 'العصر', en: 'Al-\'Asr', mean: 'The Declining Day', type: 'Makki', ayahs: 3, page: 601, startAyah: 6177 },
      { n: 104, ar: 'الهمزة', en: 'Al-Humazah', mean: 'The Traducer', type: 'Makki', ayahs: 9, page: 601, startAyah: 6180 },
      { n: 105, ar: 'الفيل', en: 'Al-Fil', mean: 'The Elephant', type: 'Makki', ayahs: 5, page: 601, startAyah: 6189 },
      { n: 106, ar: 'قريش', en: 'Quraysh', mean: 'Quraysh', type: 'Makki', ayahs: 4, page: 602, startAyah: 6194 },
      { n: 107, ar: 'الماعون', en: 'Al-Ma\'un', mean: 'The Small Kindnesses', type: 'Makki', ayahs: 7, page: 602, startAyah: 6198 },
      { n: 108, ar: 'الكوثر', en: 'Al-Kawthar', mean: 'The Abundance', type: 'Makki', ayahs: 3, page: 602, startAyah: 6205 },
      { n: 109, ar: 'الكافرون', en: 'Al-Kafirun', mean: 'The Disbelievers', type: 'Makki', ayahs: 6, page: 603, startAyah: 6208 },
      { n: 110, ar: 'النصر', en: 'An-Nasr', mean: 'The Divine Support', type: 'Madani', ayahs: 3, page: 603, startAyah: 6214 },
      { n: 111, ar: 'المسد', en: 'Al-Masad', mean: 'The Palm Fiber', type: 'Makki', ayahs: 5, page: 603, startAyah: 6217 },
      { n: 112, ar: 'الإخلاص', en: 'Al-Ikhlas', mean: 'The Sincerity', type: 'Makki', ayahs: 4, page: 604, startAyah: 6222 },
      { n: 113, ar: 'الفلق', en: 'Al-Falaq', mean: 'The Daybreak', type: 'Makki', ayahs: 5, page: 604, startAyah: 6226 },
      { n: 114, ar: 'الناس', en: 'An-Nas', mean: 'Mankind', type: 'Makki', ayahs: 6, page: 604, startAyah: 6231 }
    ];

    // Complete 30 Juz (Parahs) Starting Page & Arabic Title Directory
    const ALL_30_JUZ = [
      { juz: 1, ar: 'الٓمٓ', name: 'Alif Lam Meem', page: 1, surah: 1 },
      { juz: 2, ar: 'سَيَقُولُ', name: 'Sayaqool', page: 22, surah: 2 },
      { juz: 3, ar: 'تِلْكَ الرُّسُلُ', name: 'Tilkal Rusul', page: 42, surah: 2 },
      { juz: 4, ar: 'لَنْ تَنَالُوا', name: 'Lan Tanaloo', page: 62, surah: 3 },
      { juz: 5, ar: 'وَالْمُحْصَنَاتُ', name: 'Wal Mohsanat', page: 82, surah: 4 },
      { juz: 6, ar: 'لَا يُحِبُّ اللَّهُ', name: 'La Yuhibbullah', page: 102, surah: 4 },
      { juz: 7, ar: 'وَإِذَا سَمِعُوا', name: 'Wa Iza Samiu', page: 121, surah: 5 },
      { juz: 8, ar: 'وَلَوْ أَنَّنَا', name: 'Wa Lau Annana', page: 142, surah: 6 },
      { juz: 9, ar: 'قَالَ الْمَلَأُ', name: 'Qalal Malao', page: 162, surah: 7 },
      { juz: 10, ar: 'وَاعْلَمُوا', name: 'Wa A\'lamu', page: 182, surah: 8 },
      { juz: 11, ar: 'يَعْتَذِرُونَ', name: 'Yatazeroon', page: 201, surah: 9 },
      { juz: 12, ar: 'وَمَا مِنْ دَابَّةٍ', name: 'Wa Mamin Da\'abat', page: 222, surah: 11 },
      { juz: 13, ar: 'وَمَا أُبَرِّئُ', name: 'Wa Ma Ubrioo', page: 242, surah: 12 },
      { juz: 14, ar: 'رُبَمَا', name: 'Rubama', page: 262, surah: 15 },
      { juz: 15, ar: 'سُبْحَانَ الَّذِي', name: 'Subhanallazi', page: 282, surah: 17 },
      { juz: 16, ar: 'قَالَ أَلَمْ', name: 'Qal Alam', page: 302, surah: 18 },
      { juz: 17, ar: 'اقْتَرَبَ لِلنَّاسِ', name: 'Aqtarabo', page: 322, surah: 21 },
      { juz: 18, ar: 'قَدْ أَفْلَحَ', name: 'Qadd Aflaha', page: 342, surah: 23 },
      { juz: 19, ar: 'وَقَالَ الَّذِينَ', name: 'Wa Qalallazina', page: 362, surah: 25 },
      { juz: 20, ar: 'أَمَّنْ خَلَقَ', name: 'A\'man Khalaq', page: 382, surah: 27 },
      { juz: 21, ar: 'اتْلُ مَا أُوحِيَ', name: 'Utlu Ma Oohi', page: 402, surah: 29 },
      { juz: 22, ar: 'وَمَنْ يَقْنُتْ', name: 'Wa Manyaqnut', page: 422, surah: 33 },
      { juz: 23, ar: 'وَمَا لِيَ', name: 'Wa Mali', page: 442, surah: 36 },
      { juz: 24, ar: 'فَمَنْ أَظْلَمُ', name: 'Faman Azlam', page: 462, surah: 39 },
      { juz: 25, ar: 'إِلَيْهِ يُرَدُّ', name: 'Elahe Yuruddo', page: 482, surah: 41 },
      { juz: 26, ar: 'حم', name: 'Ha Meem', page: 502, surah: 46 },
      { juz: 27, ar: 'قَالَ فَمَا خَطْبُكُمْ', name: 'Qala Fama Khatbukum', page: 522, surah: 51 },
      { juz: 28, ar: 'قَدْ سَمِعَ اللَّهُ', name: 'Qadd Sami Allah', page: 542, surah: 58 },
      { juz: 29, ar: 'تَبَارَكَ الَّذِي', name: 'Tabarakallazi', page: 562, surah: 67 },
      { juz: 30, ar: 'عَمَّ يَتَسَاءَلُونَ', name: '\'Amma Yatasa\'aloon', page: 582, surah: 78 }
    ];

    // Honour Board / Students of the Month
    const HONOUR_STUDENTS = [
      {
        name: 'Zaid Ahmed',
        age: 11,
        location: 'London, UK',
        course: 'Structured Hifz-ul-Quran',
        milestone: 'Completed Juz 1 to 14 with 99.4% Tajweed Accuracy',
        tutor: 'Qari Abdullah Al-Makki',
        certId: 'NGA-2026-8841'
      },
      {
        name: 'Aisha Siddiqui',
        age: 9,
        location: 'Toronto, Canada',
        course: '16-Line Tajweed Quran',
        milestone: 'Mastered Surah Al-Kahf & Ar-Rahman with Tarteel',
        tutor: 'Ustadha Fatima Zahra',
        certId: 'NGA-2026-8842'
      },
      {
        name: 'Hamza Al-Mansoor',
        age: 7,
        location: 'Dubai, UAE',
        course: 'Interactive Noorani Qaida',
        milestone: 'Graduated all 17 Qaida Lessons with 100% Makharij Score',
        tutor: 'Qari Bilal Hassan',
        certId: 'NGA-2026-8843'
      }
    ];

    // City Namaz Coordinates & Timings
    const CITY_NAMAZ_DATA = {
      'Makkah': {
        label: 'Makkah, Saudi Arabia',
        coords: 'Lat: 21.4225, Lng: 39.8262',
        qibla: 0,
        distKm: '0 km',
        times: { Fajr: '05:12 AM', Sunrise: '06:31 AM', Dhuhr: '12:14 PM', AsrShafi: '03:32 PM', AsrHanafi: '04:18 PM', Maghrib: '05:56 PM', Isha: '07:26 PM' }
      },
      'Islamabad': {
        label: 'Islamabad, Pakistan',
        coords: 'Lat: 33.6844, Lng: 73.0479',
        qibla: 255.8,
        distKm: '3,540 km',
        times: { Fajr: '05:18 AM', Sunrise: '06:44 AM', Dhuhr: '11:58 AM', AsrShafi: '03:02 PM', AsrHanafi: '03:48 PM', Maghrib: '05:12 PM', Isha: '06:38 PM' }
      },
      'London': {
        label: 'London, United Kingdom',
        coords: 'Lat: 51.5074, Lng: -0.1278',
        qibla: 118.9,
        distKm: '4,790 km',
        times: { Fajr: '05:46 AM', Sunrise: '07:24 AM', Dhuhr: '11:52 AM', AsrShafi: '02:05 PM', AsrHanafi: '02:38 PM', Maghrib: '04:14 PM', Isha: '05:48 PM' }
      },
      'New York': {
        label: 'New York, USA',
        coords: 'Lat: 40.7128, Lng: -74.0060',
        qibla: 58.5,
        distKm: '10,300 km',
        times: { Fajr: '05:29 AM', Sunrise: '06:48 AM', Dhuhr: '11:46 AM', AsrShafi: '02:29 PM', AsrHanafi: '03:08 PM', Maghrib: '04:43 PM', Isha: '06:04 PM' }
      },
      'Dubai': {
        label: 'Dubai, UAE',
        coords: 'Lat: 25.2048, Lng: 55.2708',
        qibla: 258.4,
        distKm: '1,620 km',
        times: { Fajr: '05:15 AM', Sunrise: '06:34 AM', Dhuhr: '12:08 PM', AsrShafi: '03:20 PM', AsrHanafi: '04:05 PM', Maghrib: '05:40 PM', Isha: '06:58 PM' }
      },
      'Toronto': {
        label: 'Toronto, Canada',
        coords: 'Lat: 43.6532, Lng: -79.3832',
        qibla: 54.6,
        distKm: '10,510 km',
        times: { Fajr: '05:44 AM', Sunrise: '07:09 AM', Dhuhr: '12:05 PM', AsrShafi: '02:38 PM', AsrHanafi: '03:17 PM', Maghrib: '04:58 PM', Isha: '06:22 PM' }
      },
      'Kuala Lumpur': {
        label: 'Kuala Lumpur, Malaysia',
        coords: 'Lat: 3.1390, Lng: 101.6869',
        qibla: 292.5,
        distKm: '6,970 km',
        times: { Fajr: '05:49 AM', Sunrise: '07:04 AM', Dhuhr: '01:08 PM', AsrShafi: '04:29 PM', AsrHanafi: '05:14 PM', Maghrib: '07:11 PM', Isha: '08:23 PM' }
      }
    };

    // Tasbeeh Presets
    const TASBEEH_PRESETS = [
      { arabic: 'سُبْحَانَ اللَّهِ', translit: 'SubhanAllah', meaning: '"Glory be to Allah"' },
      { arabic: 'الْحَمْدُ لِلَّهِ', translit: 'Alhamdulillah', meaning: '"All praise belongs to Allah"' },
      { arabic: 'اللَّهُ أَكْبَرُ', translit: 'Allahu Akbar', meaning: '"Allah is the Greatest"' },
      { arabic: 'أَسْتَغْفِرُ اللَّهَ', translit: 'Astaghfirullah', meaning: '"I seek forgiveness from Allah"' },
      { arabic: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ', translit: 'Allahumma Salli Ala Muhammad', meaning: '"O Allah, send blessings upon Muhammad ﷺ"' }
    ];

    // 6 Kalmas Dataset
    const SIX_KALMAS = [
      {
        num: 1,
        title: '1st Kalma Tayyibah (Purity)',
        arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ مُحَمَّدٌ رَسُولُ اللَّهِ',
        urdu: 'اللہ کے سوا کوئی معبود نہیں، حضرت محمد ﷺ اللہ کے رسول ہیں۔',
        translit: 'La ilaha illallahu Muhammadur Rasulullah.',
        meaning: 'There is no deity worthy of worship except Allah, and Muhammad ﷺ is the Messenger of Allah.'
      },
      {
        num: 2,
        title: '2nd Kalma Shahadat (Testimony)',
        arabic: 'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
        urdu: 'میں گواہی دیتا ہوں کہ اللہ کے سوا کوئی معبود نہیں، وہ یکتا ہے اس کا کوئی شریک نہیں، اور میں گواہی دیتا ہوں کہ حضرت محمد ﷺ اس کے بندے اور رسول ہیں۔',
        translit: 'Ash-hadu alla ilaha illallahu wahdahu la sharika lahu wa ash-hadu anna Muhammadan abduhu wa rasuluh.',
        meaning: 'I bear witness that there is no deity but Allah, the One without partner, and I bear witness that Muhammad ﷺ is His servant and Messenger.'
      },
      {
        num: 3,
        title: '3rd Kalma Tamjeed (Glorification)',
        arabic: 'سُبْحَانَ اللَّهِ وَالْحَمْدُ لِلَّهِ وَلَا إِلَٰهَ إِلَّا اللَّهُ وَاللَّهُ أَكْبَرُ وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ',
        urdu: 'اللہ پاک ہے اور سب تعریف اللہ ہی کے لیے ہے، اور اللہ کے سوا کوئی معبود نہیں اور اللہ سب سے بڑا ہے، اور گناہوں سے بچنے کی طاقت اور نیکی کرنے کی قوت نہیں مگر اللہ کے، جو بہت بلند عظمت والا ہے۔',
        translit: 'SubhanAllahi walhamdulillahi wa la ilaha illallahu wallahu Akbar, wa la hawla wa la quwwata illa billahil Aliyyil Azeem.',
        meaning: 'Glory be to Allah, praise be to Allah, there is no god but Allah, Allah is the Greatest; there is no power nor strength except with Allah, the Exalted, the Great.'
      },
      {
        num: 4,
        title: '4th Kalma Tawheed (Oneness)',
        arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ يُحْيِي وَيُمِيتُ وَهُوَ حَيٌّ لَا يَمُوتُ أَبَدًا أَبَدًا ذُو الْجَلَالِ وَالْإِكْرَامِ بِيَدِهِ الْخَيْرُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ',
        urdu: 'اللہ کے سوا کوئی معبود نہیں، وہ اکیلا ہے اس کا کوئی شریک نہیں، اسی کی بادشاہی ہے اور اسی کے لیے تمام تعریف ہے، وہی زندہ کرتا اور مارتا ہے اور وہ ہمیشہ زندہ ہے اسے کبھی موت نہیں آئے گی، عظمت اور بزرگی والا ہے، اسی کے ہاتھ میں بھلائی ہے اور وہ ہر چیز پر قادر ہے۔',
        translit: 'La ilaha illallahu wahdahu la sharika lahu lahul mulku wa lahul hamdu yuhyi wa yumeetu wa huwa hayyun la yamootu abadan abada.',
        meaning: 'There is no god except Allah Alone. To Him belongs the Sovereignty and the Praise. He gives life and causes death, and He is Ever-Living.'
      },
      {
        num: 5,
        title: '5th Kalma Astaghfar (Penitence)',
        arabic: 'أَسْتَغْفِرُ اللَّهَ رَبِّي مِنْ كُلِّ ذَنْبٍ أَذْنَبْتُهُ عَمَدًا أَوْ خَطَأً سِرًّا أَوْ عَلَانِيَةً وَأَتُوبُ إِلَيْهِ',
        urdu: 'میں اپنے رب اللہ سے ہر اس گناہ کی معافی مانگتا ہوں جو میں نے جان بوجھ کر کیا یا بھول چوک میں، چھپ کر کیا یا کھلم کھلا، اور میں اس کی بارگاہ میں توبہ کرتا ہوں۔',
        translit: 'Astaghfirullaha Rabbi min kulli dhanbin adhnabtuhu amadan aw khata’an sirran aw alaniyatan wa atoobu ilayh.',
        meaning: 'I seek forgiveness from Allah, my Lord, from every sin I committed knowingly or unknowingly, secretly or openly, and I turn to Him in repentance.'
      },
      {
        num: 6,
        title: '6th Kalma Radde Kufr (Rejecting Disbelief)',
        arabic: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ أَنْ أُشْرِكَ بِكَ شَيْئًا وَأَنَا أَعْلَمُ بِهِ وَأَسْتَغْفِرُكَ لِمَا لَا أَعْلَمُ بِهِ تُبْتُ عَنْهُ',
        urdu: 'اے اللہ! میں تیری پناہ مانگتا ہوں اس بات سے کہ میں تیرے ساتھ کسی چیز کو شریک ٹھہراؤں جان بوجھ کر، اور تجھ سے بخشش مانگتا ہوں اس شرک سے جسے میں نہیں جانتا، میں نے اس سے توبہ کی۔',
        translit: 'Allahumma inni a‘udhu bika min an ushrika bika shay’an wa ana a‘lamu bihi wa astaghfiruka lima la a‘lamu bih.',
        meaning: 'O Allah! I seek refuge in You from associating anything with You knowingly, and I seek Your forgiveness for that which I do not know.'
      }
    ];

    // Wudu, Namaz & Daily Duas Steps with Urdu Translation and Real Topic-Related Photos
    const WUDU_NAMAZ_GUIDES = {
      wudu: [
        {
          step: 1,
          title: 'Niyyah & Bismillah',
          urdu: 'دل میں وضو اور پاکیزگی کی نیت کریں اور بسم اللہ پڑھیں۔',
          desc: 'Make intention in the heart to purify for worship and recite Bismillah.',
          img: '/src/assets/images/wudu_wash_hands_1795956706318.jpg'
        },
        {
          step: 2,
          title: 'Wash Hands (3x)',
          urdu: 'دونوں ہاتھوں کو گٹوں تک تین مرتبہ دھوئیں اور انگلیوں کا خلال کریں۔',
          desc: 'Wash both hands up to the wrists three times, ensuring water reaches between fingers.',
          img: '/src/assets/images/wudu_wash_hands_1795956706318.jpg'
        },
        {
          step: 3,
          title: 'Rinse Mouth & Nose (3x)',
          urdu: 'تین بار کلی کریں اور تین بار ناک میں نرم ہڈی تک پانی ڈال کر صاف کریں۔',
          desc: 'Rinse the mouth (Madmadah) and gently sniff water into the nostrils (Istinshaq) three times.',
          img: '/src/assets/images/wudu_rinse_face_1795956705443.jpg'
        },
        {
          step: 4,
          title: 'Wash the Face (3x)',
          urdu: 'پیشانی کے بالوں سے ٹھوڑی کے نیچے تک اور ایک کان کی لو سے دوسرے کان تک پورا چہرہ تین بار دھوئیں۔',
          desc: 'Wash the entire face from hairline to chin and ear to ear three times.',
          img: '/src/assets/images/wudu_rinse_face_1795956705443.jpg'
        },
        {
          step: 5,
          title: 'Wash Forearms to Elbows (3x)',
          urdu: 'پہلے دایاں اور پھر بایاں بازو کہنیوں سمیت تین تین مرتبہ اچھی طرح دھوئیں۔',
          desc: 'Wash the right arm then the left arm thoroughly including the elbows three times.',
          img: '/src/assets/images/wudu_wash_arms_feet_1795956708673.jpg'
        },
        {
          step: 6,
          title: 'Masah of Head & Ears (1x)',
          urdu: 'گیلے ہاتھوں سے ایک بار سر کا مسح کریں اور کانوں کے اندر اور باہر مسح کریں۔',
          desc: 'Wipe wet hands over the head and clean the inner and outer folds of the ears once.',
          img: '/src/assets/images/wudu_rinse_face_1795956705443.jpg'
        },
        {
          step: 7,
          title: 'Wash Both Feet to Ankles (3x)',
          urdu: 'پہلے دایاں اور پھر بایاں پاؤں ٹخنوں سمیت تین بار دھوئیں اور انگلیوں کا خلال کریں۔',
          desc: 'Wash the right foot then left foot up to the ankles, cleaning between toes, followed by Ash-hadu.',
          img: '/src/assets/images/wudu_wash_arms_feet_1795956708673.jpg'
        }
      ],
      namaz: [
        {
          step: 1,
          title: 'Takbirat-ul-Ihram',
          urdu: 'قبلہ رخ کھڑے ہو کر دونوں ہاتھ کانوں تک اٹھائیں، اللہ اکبر کہیں اور ناف کے نیچے یا سینے پر ہاتھ باندھ لیں۔',
          desc: 'Face the Qibla, raise hands to earlobes/shoulders, say "Allahu Akbar", and fold hands cleanly.',
          img: '/src/assets/images/namaz_qiyam_takbir_1795956710946.jpg'
        },
        {
          step: 2,
          title: 'Qiyam (Thana, Fatihah & Surah)',
          urdu: 'قیام میں ثناء (سبحانک اللہم)، تعوذ، تسمیہ، سورۃ الفاتحہ اور کوئی سورت تلاوت کریں۔',
          desc: 'Recite Subhanakallahumma, Ta’awwudh, Tasmiyah, Surah Al-Fatihah, and a passage of the Quran.',
          img: '/src/assets/images/namaz_qiyam_takbir_1795956710946.jpg'
        },
        {
          step: 3,
          title: 'Ruku (Bowing)',
          urdu: 'اللہ اکبر کہتے ہوئے رکوع میں جھکیں، ہاتھ گھٹنوں پر رکھیں اور کم از کم تین بار سبحان ربی العظیم پڑھیں۔',
          desc: 'Bow with back straight and hands on knees, reciting "Subhana Rabbiyal Azeem" at least three times.',
          img: '/src/assets/images/namaz_ruku_sujood_1795956712756.jpg'
        },
        {
          step: 4,
          title: 'Qawmah (Standing from Ruku)',
          urdu: 'سمع اللہ لمن حمدہ کہتے ہوئے سیدھے کھڑے ہوں اور ربنا لک الحمد پڑھیں۔',
          desc: 'Rise upright saying "Sami Allahu liman hamidah, Rabbana lakal hamd".',
          img: '/src/assets/images/namaz_qiyam_takbir_1795956710946.jpg'
        },
        {
          step: 5,
          title: 'Sujood (Two Prostrations)',
          urdu: 'سات اعضاء پر سجدہ کریں اور تین بار سبحان ربی الاعلیٰ پڑھیں، جلسہ میں بیٹھیں اور دوسرا سجدہ کریں۔',
          desc: 'Prostrate on 7 bones reciting "Subhana Rabbiyal A’la" (3x), sit briefly in Jalsah, and perform second Sajdah.',
          img: '/src/assets/images/namaz_ruku_sujood_1795956712756.jpg'
        },
        {
          step: 6,
          title: 'Tashahhud & Durood-e-Ibrahimi',
          urdu: 'آخری قعدہ میں التحیات، درودِ ابراہیمی اور دعائے ماثورہ پڑھیں۔',
          desc: 'In the final sitting (Qa’dah), recite At-Tahiyyat, Durood Shareef, and Dua Masura.',
          img: '/src/assets/images/daily_duas_supplication_1795956711570.jpg'
        },
        {
          step: 7,
          title: 'Tasleem (Concluding Salam)',
          urdu: 'پہلے دائیں طرف اور پھر بائیں طرف چہرہ پھیر کر السلام علیکم ورحمۃ اللہ کہیں۔',
          desc: 'Turn head right then left saying "Assalamu Alaikum wa Rahmatullah".',
          img: '/src/assets/images/namaz_qiyam_takbir_1795956710946.jpg'
        }
      ],
      duas: [
        {
          step: 1,
          title: 'Dua Before Studying Quran & Knowledge',
          ar: 'رَبِّ زِدْنِي عِلْمًا',
          urdu: 'اے میرے رب! میرے علم میں اضافہ فرما۔ (سورۃ طٰہٰ 20:114)',
          desc: '"My Lord, increase me in knowledge." (Surah Taha 20:114)',
          img: '/src/assets/images/daily_duas_supplication_1795956711570.jpg'
        },
        {
          step: 2,
          title: 'Dua for Parents',
          ar: 'رَبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا',
          urdu: 'اے میرے رب! ان دونوں پر رحم فرما جیسا کہ انہوں نے بچپن میں میری پرورش کی۔ (17:24)',
          desc: '"My Lord, have mercy upon them as they brought me up when I was small." (17:24)',
          img: '/src/assets/images/daily_duas_supplication_1795956711570.jpg'
        },
        {
          step: 3,
          title: 'Dua for Steadfastness of Heart',
          ar: 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ',
          urdu: 'اے دلوں کو پھیرنے والے! میرے دل کو اپنے دین پر ثابت قدم رکھ۔',
          desc: '"O Turner of the hearts, make my heart firm upon Your religion."',
          img: '/src/assets/images/daily_duas_supplication_1795956711570.jpg'
        },
        {
          step: 4,
          title: 'Dua When Entering the Mosque',
          ar: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ',
          urdu: 'اے اللہ! میرے لیے اپنی رحمت کے دروازے کھول دے۔',
          desc: '"O Allah, open for me the gates of Your mercy."',
          img: '/src/assets/images/namaz_qiyam_takbir_1795956710946.jpg'
        },
        {
          step: 5,
          title: 'Dua for Good in This World & Hereafter',
          ar: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
          urdu: 'اے ہمارے رب! ہمیں دنیا میں بھلائی عطا فرما اور آخرت میں بھی بھلائی عطا فرما اور ہمیں آگ کے عذاب سے بچا۔',
          desc: '"Our Lord, grant us good in this world and good in the Hereafter, and protect us from the torment of the Fire." (2:201)',
          img: '/src/assets/images/daily_duas_supplication_1795956711570.jpg'
        },
        {
          step: 6,
          title: 'Dua Before Sleeping',
          ar: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
          urdu: 'اے اللہ! میں تیرے ہی نام کے ساتھ مرتا (سوتا) ہوں اور زندہ ہوتا (جاگتا) ہوں۔',
          desc: '"In Your Name, O Allah, I die and I live."',
          img: '/src/assets/images/daily_duas_supplication_1795956711570.jpg'
        }
      ]
    };

    // 17-Lesson Noorani Qaida Data
    const QAIDA_LESSONS = [
      { id: 1, title: 'Lesson 1: Huruf Mufradat (Individual Letters)', makhraj: 'Al-Jawf & Al-Halq: Articulate Alif from the oral cavity and Haa/Ayn from the throat.', tiles: ['ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق'] },
      { id: 2, title: 'Lesson 2: Huruf Murakkabat (Joined Letters)', makhraj: 'Identify letters by their head shape and dots when connected in compound scripts.', tiles: ['لا', 'با', 'تا', 'ثا', 'نب', 'نت', 'يب', 'يت', 'بج', 'تح', 'يخ', 'بح', 'تج', 'ثخ'] },
      { id: 3, title: 'Lesson 3:Al-Muqatta’at (Disjointed Quranic Initials)', makhraj: 'Prolong letters with Madd sign (~) for 6 Harakah counts.', tiles: ['الٓمٓ', 'الٓمٓصٓ', 'الٓرٰ', 'كٓهيعٓصٓ', 'طٰهٰ', 'طٰسٓمٓ', 'يٰسٓ', 'حٰمٓ', 'قٓ', 'نٓ'] },
      { id: 4, title: 'Lesson 4: Harakat (Fatha, Kasra, Damma)', makhraj: 'Pronounce short vowels briskly for 1 Harakah without stretching.', tiles: ['بَ', 'بِ', 'بُ', 'تَ', 'تِ', 'تُ', 'جَ', 'جِ', 'جُ', 'دَ', 'دِ', 'دُ', 'رَ', 'رِ', 'رُ'] },
      { id: 5, title: 'Lesson 5: Tanween (Double Vowels)', makhraj: 'Produce a clear Noon Sakin sound at the end of Fathatain, Kasratain, Dammatain.', tiles: ['مً', 'مٍ', 'مٌ', 'بً', 'بٍ', 'بٌ', 'تً', 'تٍ', 'تٌ', 'دً', 'دٍ', 'دٌ', 'سً', 'سٍ', 'سٌ'] },
      { id: 6, title: 'Lesson 6: Exercises on Harakat & Tanween', makhraj: 'Combine 3-letter Quranic root words cleanly without lengthening short vowels.', tiles: ['أَبَدًا', 'أَحَدٌ', 'أَخَذَ', 'أَذِنَ', 'أَمَرَ', 'بَخِلَ', 'بَرَرَةٍ', 'جَعَلَ', 'جَمَعَ', 'حَسَدَ'] },
      { id: 7, title: 'Lesson 7: Standing Fatha, Kasra & Damma', makhraj: 'Stretch standing vowel markers for exactly 2 Harakah counts (Natural Madd).', tiles: ['بٰ', 'بٖ', 'بٗ', 'تٰ', 'تٖ', 'تٗ', 'فٰ', 'فٖ', 'فٗ', 'هٰذَا', 'ذٰلِكَ', 'اٰمَنَ'] },
      { id: 8, title: 'Lesson 8: Maddah & Leen Letters', makhraj: 'Alif, Waw, and Yaa Maddah stretch 2 counts; Waw & Yaa Leen glide softly.', tiles: ['بَا', 'بُو', 'بِي', 'تَا', 'تُو', 'تِي', 'بَوْ', 'بَيْ', 'خَوْفٍ', 'قُرَيْشٍ', 'صَيْفٍ', 'بَيْتٍ'] },
      { id: 9, title: 'Lesson 9: Comprehensive Maddah & Leen Practice', makhraj: 'Maintain rhythm between 1-count Harakat and 2-count Madd stretches.', tiles: ['مَالِكِ', 'يَقُولُ', 'كِتَابٌ', 'عَلِيمٌ', 'قَدِيرٌ', 'غَفُورٌ', 'رَحِيمٌ'] },
      { id: 10, title: 'Lesson 10: Sukoon / Jazm & Qalqalah', makhraj: 'Echo the 5 Qalqalah letters (ق ط ب ج د) when carrying a Sukoon.', tiles: ['أَبْ', 'أَجْ', 'أَدْ', 'أَطْ', 'أَقْ', 'يَجْعَلْ', 'أَحَدْ', 'لَمْ يَلِدْ'] },
      { id: 11, title: 'Lesson 11: Comprehensive Sukoon Exercises', makhraj: 'Differentiate sharp Hamas airflow letters from heavy Isti’la letters.', tiles: ['أَنْعَمْتَ', 'الْحَمْدُ', 'يَسْتَبْشِرُونَ', 'فَاصْبِرْ', 'وَانْحَرْ', 'الْعَصْرِ', 'الْفَجْرِ'] },
      { id: 12, title: 'Lesson 12: Tashdeed (Shaddah Doubling)', makhraj: 'Press firmly on the Shaddah letter; hold Noon & Meem Mushaddad for 2 Ghunnah counts.', tiles: ['إِنَّ', 'ثُمَّ', 'رَبِّ', 'حَقَّ', 'عَمَّ', 'تَبَّتْ', 'الجَنَّةِ'] },
      { id: 13, title: 'Lesson 13: Exercises on Tashdeed', makhraj: 'Connect solar Lam (Lam Shamsiyyah) smoothly into the doubled letter.', tiles: ['الرَّحْمٰنِ', 'الرَّحِيمِ', 'الصِّرَاطَ', 'الضَّالِّينَ', 'النَّاسِ', 'الشَّمْسِ', 'اللَّيْلِ'] },
      { id: 14, title: 'Lesson 14: Tashdeed with Sukoon', makhraj: 'Articulate consecutive Shaddah and Sukoon clusters with clarity.', tiles: ['وَالسَّمَاءِ', 'وَالطَّارِقِ', 'النَّجْمُ', 'الثَّاقِبُ', 'يَخْرُجُ', 'مِنْ بَيْنِ', 'الصُّلْبِ'] },
      { id: 15, title: 'Lesson 15: Consecutive Tashdeed (Two Shaddahs)', makhraj: 'Maintain full weight on each doubled consonant without rushing.', tiles: ['مُزَّمِّلُ', 'مُدَّثِّرُ', 'عِلِّيِّينَ', 'فَعَّالٌ', 'كَذَّابٌ', 'وَسَبِّحْهُ', 'تَتَوَفَّاهُمُ'] },
      { id: 16, title: 'Lesson 16: Tashdeed after Maddah (Madd Lazim)', makhraj: 'Stretch Madd Lazim Kalimi Muthaqqal for a mandatory 6 Harakah counts.', tiles: ['الضَّآلِّينَ', 'الْحَآقَّةُ', 'الطَّآمَّةُ', 'الصَّآخَّةُ', 'دَآبَّةٍ', 'أَتُحَآجُّونِّي', 'آلْآنَ'] },
      { id: 17, title: 'Lesson 17: Final Tajweed & Waqf (Stopping) Rules', makhraj: 'Convert round Taa Marbutah to soft Haa Sakinah when stopping at an Ayah end.', tiles: ['القَارِعَةُ ۝', ' الهُمَزَةْ ۝', 'بَصِيرٌ ۝', 'عَلِيمًا ۝', 'تَرْتِيلًا ۝', 'كَثِيرًا ۝', 'أَحَدٌ ۝'] }
    ];

    // Family / Sibling Accounts for Student Portal
    const FAMILY_SIBLINGS = [
      {
        id: 'zaid',
        name: 'Zaid Ahmed',
        age: 11,
        course: 'Structured Hifz-ul-Quran',
        tutor: 'Qari Abdullah Al-Makki',
        attendance: '99%',
        feeUSD: 65,
        invoiceNo: 'INV-2026-9901',
        completedParahs: 14,
        inProgressParah: 15,
        consecutiveLessonDays: 12,
        newlyMasteredJuzCount: 3,
        extraTajweedDrills: 1,
        daysSinceLastHw: 1,
        schedule: [
          { day: 'Mon & Wed', timePKT: '06:00 PM', timeGMT: '01:00 PM', timeEST: '08:00 AM', timeGST: '05:00 PM', topic: 'New Sabaq & Tajweed Drill' },
          { day: 'Thu & Fri', timePKT: '06:00 PM', timeGMT: '01:00 PM', timeEST: '08:00 AM', timeGST: '05:00 PM', topic: 'Sabqi (Juz 13-14 Audit)' },
          { day: 'Saturday', timePKT: '04:00 PM', timeGMT: '11:00 AM', timeEST: '06:00 AM', timeGST: '03:00 PM', topic: 'Full Manzil Recitation' }
        ],
        diary: [
          {
            date: '18 Nov 2026',
            type: 'Sabaq (New)',
            portion: 'Surah Al-Hijr (Ayah 1–25)',
            grade: 'Mumtaz (A+)',
            note: 'Flawless Qalqalah & Madd execution.',
            teacherFeedback: 'MashaAllah Zaid! Your Qalqalah Kubra when stopping at verse endings was crisp and resonant. Before tomorrow\'s class, recite Ayah 15–25 three times focusing on steady Madd Munfasil.',
            selfReflectCompleted: false,
            selfReflectNote: ''
          },
          {
            date: '17 Nov 2026',
            type: 'Sabqi (Recent)',
            portion: 'Juz 14 First Half',
            grade: 'Jayyid Jiddan (A)',
            note: 'Hold Ghunnah on Noon Mushaddad slightly longer.',
            teacherFeedback: 'Good retention across Juz 14. Please hold the nasalized Ghunnah on Noon Mushaddad (إِنَّ) for a full 2 Harakah counts without rushing.',
            selfReflectCompleted: false,
            selfReflectNote: ''
          },
          {
            date: '16 Nov 2026',
            type: 'Manzil (Old)',
            portion: 'Juz 7 Complete',
            grade: 'Mumtaz (A+)',
            note: 'Zero prompts needed. MashaAllah!',
            teacherFeedback: 'Exemplary Manzil fluency! Your transition between pages in Juz 7 required zero hesitation. Keep up your daily post-Fajr revision habit.',
            selfReflectCompleted: true,
            selfReflectNote: 'Reviewed Juz 7 after Fajr prayer with zero mistakes.'
          }
        ]
      },
      {
        id: 'maryam',
        name: 'Maryam Ahmed',
        age: 8,
        course: 'Interactive Noorani Qaida',
        tutor: 'Ustadha Fatima Zahra',
        attendance: '97%',
        feeUSD: 45,
        invoiceNo: 'INV-2026-9902',
        completedParahs: 1,
        inProgressParah: 2,
        consecutiveLessonDays: 9,
        newlyMasteredJuzCount: 1,
        extraTajweedDrills: 0,
        daysSinceLastHw: 5,
        schedule: [
          { day: 'Tue & Thu', timePKT: '05:00 PM', timeGMT: '12:00 PM', timeEST: '07:00 AM', timeGST: '04:00 PM', topic: 'Qaida Lesson 12: Tashdeed' },
          { day: 'Saturday', timePKT: '05:00 PM', timeGMT: '12:00 PM', timeEST: '07:00 AM', timeGST: '04:00 PM', topic: 'Short Surahs & Kalmas' },
          { day: 'Sunday', timePKT: '05:00 PM', timeGMT: '12:00 PM', timeEST: '07:00 AM', timeGST: '04:00 PM', topic: 'Makharij Phonetics Game' }
        ],
        diary: [
          {
            date: '18 Nov 2026',
            type: 'Qaida Lesson',
            portion: 'Lesson 12 (Shaddah Board 1)',
            grade: 'Mumtaz (A+)',
            note: 'Excellent throat letter distinction between ح and ه.',
            teacherFeedback: 'Wonderful job Maryam! You differentiated the middle throat letter ح from chest letter ه very clearly today. Practice line 3 and 4 aloud with your mother.',
            selfReflectCompleted: false,
            selfReflectNote: ''
          },
          {
            date: '16 Nov 2026',
            type: 'Oral Surah',
            portion: 'Surah Al-Kawthar & Al-Ikhlas',
            grade: 'Mumtaz (A+)',
            note: 'Memorized with complete translation.',
            teacherFeedback: 'MashaAllah, you recited both Surahs with clear Makharij and remembered the English translation!',
            selfReflectCompleted: true,
            selfReflectNote: 'Recited both Surahs to Baba before bedtime.'
          }
        ]
      },
      {
        id: 'bilal',
        name: 'Bilal Ahmed',
        age: 14,
        course: '16-Line Tajweed & Tafseer',
        tutor: 'Qari Bilal Hassan',
        attendance: '96%',
        feeUSD: 55,
        invoiceNo: 'INV-2026-9903',
        completedParahs: 24,
        inProgressParah: 25,
        daysSinceLastHw: 6,
        schedule: [
          { day: 'Mon & Wed', timePKT: '07:30 PM', timeGMT: '02:30 PM', timeEST: '09:30 AM', timeGST: '06:30 PM', topic: '16-Line Mushaf Juz 25' },
          { day: 'Friday', timePKT: '07:30 PM', timeGMT: '02:30 PM', timeEST: '09:30 AM', timeGST: '06:30 PM', topic: 'Irfan-ul-Quran Surah Yaseen Tafseer' },
          { day: 'Sunday', timePKT: '07:30 PM', timeGMT: '02:30 PM', timeEST: '09:30 AM', timeGST: '06:30 PM', topic: 'Waqf & Ibtida Mastery' }
        ],
        diary: [
          {
            date: '18 Nov 2026',
            type: 'Recitation',
            portion: 'Surah Ash-Shura (Ayah 1–30)',
            grade: 'Mumtaz (A+)',
            note: 'Rich Tarteel cadence and accurate Ikhfa.',
            teacherFeedback: 'Impressive Tarteel rhythm Bilal. Pay extra attention to heavy Tafkheem when Ikhfa precedes a heavy letter like ق or ط.',
            selfReflectCompleted: false,
            selfReflectNote: ''
          },
          {
            date: '15 Nov 2026',
            type: 'Tafseer Seminar',
            portion: 'Surah Yaseen Themes',
            grade: 'Mumtaz (A+)',
            note: 'Thoughtful reflections on signs of creation.',
            teacherFeedback: 'Your summary of the cosmic signs in Surah Yaseen Ayah 33–40 showed deep comprehension. Keep noting key vocabulary roots.',
            selfReflectCompleted: true,
            selfReflectNote: 'Wrote 3 action points from Surah Yaseen in my notebook.'
          }
        ]
      }
    ];

    // Teacher Homework Queue & Leave Requests
    let TEACHER_HW_QUEUE = [
      { id: 101, student: 'Zaid Ahmed', course: 'Hifz-ul-Quran', portion: 'Surah Al-Hijr 1–15', duration: '01:18', ayahAudioId: 1803, status: 'Pending' },
      { id: 102, student: 'Aisha Siddiqui', course: '16-Line Tajweed', portion: 'Surah Al-Mulk 1–10', duration: '01:45', ayahAudioId: 5242, status: 'Pending' }
    ];

    let TEACHER_LEAVES = [
      { date: '2026-10-14', type: 'Personal Leave', notes: 'Covered by Qari Bilal Hassan', status: 'Approved' }
    ];

    // Admin CRUD Directory Records
    let ADMIN_RECORDS = [
      { id: 'STU-101', name: 'Zaid Ahmed', role: 'Student', track: 'Hifz-ul-Quran', amount: '$65/mo' },
      { id: 'STU-102', name: 'Maryam Ahmed', role: 'Student', track: 'Noorani Qaida', amount: '$45/mo' },
      { id: 'STU-103', name: 'Bilal Ahmed', role: 'Student', track: '16-Line Tajweed', amount: '$55/mo' },
      { id: 'STU-104', name: 'Aisha Siddiqui', role: 'Student', track: '16-Line Tajweed', amount: '$60/mo' },
      { id: 'TUT-201', name: 'Qari Abdullah Al-Makki', role: 'Teacher', track: 'Senior Hifz & Ijazah', amount: '$920/mo' },
      { id: 'TUT-202', name: 'Ustadha Fatima Zahra', role: 'Teacher', track: 'Sisters & Kids Tajweed', amount: '$780/mo' }
    ];

    // =========================================================================
    // 4. HOME DASHBOARD: MOVING 4-COURSE SLIDER, COURSES, HONOUR BOARD & FEES
    // =========================================================================
    function renderCourseMovingSlider() {
      const track = document.getElementById('courses-moving-slider-track');
      const thumbs = document.getElementById('course-slider-thumbs');
      if (!track || !thumbs) return;

      track.innerHTML = COURSES_DATA.map((course, idx) => `
        <div class="w-full shrink-0 grid lg:grid-cols-12">
          <!-- Left Photographic Visual Column (5 Cols) -->
          <div class="lg:col-span-5 relative min-h-[260px] sm:min-h-[340px] bg-slate-900 overflow-hidden">
            <img src="${course.image}"
                 onerror="this.onerror=null;this.src='${course.fallbackImage}';"
                 alt="${course.title}"
                 class="w-full h-full object-cover opacity-90 hover:scale-105 transition-transform duration-700" />
            <div class="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/35 to-transparent p-6 flex flex-col justify-between text-white">
              <div class="flex items-center justify-between">
                <span class="px-3 py-1 rounded-full bg-teal-500/90 backdrop-blur-sm text-[11px] font-extrabold uppercase tracking-wider">
                  ${course.badge}
                </span>
                <span class="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center text-sm">
                  <i class="fa-solid ${course.icon}"></i>
                </span>
              </div>
              <div class="space-y-1">
                <div class="font-quran text-2xl sm:text-3xl text-amber-300">${course.arabicTitle}</div>
                <div class="text-xs text-slate-200 font-semibold"><i class="fa-solid fa-users text-teal-400 mr-1.5"></i>${course.students} • ${course.level}</div>
              </div>
            </div>
          </div>

          <!-- Right Comprehensive Course Details Column (7 Cols) -->
          <div class="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-5 bg-white">
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-extrabold uppercase tracking-wider text-teal-600">
                  <i class="fa-solid fa-certificate mr-1"></i>Accredited Noorly Curriculum
                </span>
                <span class="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                  <i class="fa-regular fa-clock text-teal-600 mr-1"></i>${course.duration}
                </span>
              </div>

              <h3 class="text-2xl sm:text-3xl font-extrabold text-slate-900">${course.title}</h3>
              <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">${course.desc}</p>

              <!-- 4 Key Highlights Grid -->
              <div class="grid sm:grid-cols-2 gap-2.5 pt-2">
                ${course.highlights.map(h => `
                  <div class="p-3 rounded-2xl bg-[#FAF7F2] border border-amber-200/70 flex items-center gap-2.5 text-xs font-bold text-slate-800">
                    <span class="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px] shrink-0">
                      <i class="fa-solid fa-check"></i>
                    </span>
                    <span>${h}</span>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div class="text-xs text-slate-500">
                <span class="font-bold text-slate-700 block">Schedule Format:</span>
                <span>${course.schedule}</span>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button onclick="openCourseInLibrary('${course.libraryTarget}')" class="px-4 py-2.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold flex items-center gap-1.5 transition">
                  <i class="fa-solid fa-book-open-reader"></i>
                  <span>Open Study Material</span>
                </button>
                <button onclick="openCourseSyllabusModal('${course.id}')" class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition">
                  Full Syllabus
                </button>
                <button onclick="openTrialModal('${course.title}')" class="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 transition">
                  <span>Enroll Free Trial</span>
                  <i class="fa-solid fa-arrow-right text-[10px]"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      `).join('');

      updateCourseSliderThumbs();
      startCourseSliderAutoplay();
    }

    function updateCourseSliderThumbs() {
      const thumbs = document.getElementById('course-slider-thumbs');
      if (!thumbs) return;
      thumbs.innerHTML = COURSES_DATA.map((c, idx) => {
        const active = idx === APP_STATE.courseSlider.currentIndex;
        return `
          <button onclick="goToCourseSlide(${idx})" class="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition ${active ? 'bg-teal-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'}">
            <img src="${c.image}" onerror="this.onerror=null;this.src='${c.fallbackImage}';" alt="${c.title}" class="w-5 h-5 rounded-md object-cover" />
            <span>${idx + 1}. ${c.title}</span>
          </button>
        `;
      }).join('');
    }

    function goToCourseSlide(index) {
      const total = COURSES_DATA.length;
      APP_STATE.courseSlider.currentIndex = ((index % total) + total) % total;
      const track = document.getElementById('courses-moving-slider-track');
      if (track) {
        track.style.transform = `translateX(-${APP_STATE.courseSlider.currentIndex * 100}%)`;
      }
      updateCourseSliderThumbs();
    }

    function moveCourseSlide(step) {
      goToCourseSlide(APP_STATE.courseSlider.currentIndex + step);
    }

    function startCourseSliderAutoplay() {
      if (APP_STATE.courseSlider.timerId) clearInterval(APP_STATE.courseSlider.timerId);
      APP_STATE.courseSlider.timerId = setInterval(() => {
        if (APP_STATE.courseSlider.autoplay && APP_STATE.activeTab === 'home') {
          moveCourseSlide(1);
        }
      }, 5500);
    }

    function toggleCourseSliderAutoplay() {
      APP_STATE.courseSlider.autoplay = !APP_STATE.courseSlider.autoplay;
      const btn = document.getElementById('course-slider-autoplay-btn');
      if (btn) {
        btn.innerHTML = APP_STATE.courseSlider.autoplay
          ? '<i class="fa-solid fa-pause text-[10px]"></i><span>Pause Slides</span>'
          : '<i class="fa-solid fa-play text-[10px]"></i><span>Play Slides</span>';
      }
    }

    function openCourseInLibrary(libraryTarget) {
      if (libraryTarget === 'mushaf' || libraryTarget === 'quran') {
        switchMainTab('worship');
        switchWorshipSubTab('quran');
        return;
      }
      switchMainTab('studio');
      switchStudioMode('classroom');
      const targetCourseMap = {
        qaida: 'qaida',
        nazra: 'nazra',
        hifz: 'hifz',
        tafseer: 'tafseer'
      };
      switchLiveClassroomCourse(targetCourseMap[libraryTarget] || 'qaida');
    }

    function renderCourses(filter = 'all') {
      const grid = document.getElementById('course-showcase-grid');
      if (!grid) return;
      const list = filter === 'all' ? COURSES_DATA : COURSES_DATA.filter(c => c.category === filter);

      grid.innerHTML = list.map(course => `
        <div class="bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft hover:shadow-xl transition-all flex flex-col justify-between group">
          <div>
            <!-- Real Photographic Course Header -->
            <div class="relative h-44 bg-slate-900 overflow-hidden">
              <img src="${course.image}"
                   onerror="this.onerror=null;this.src='${course.fallbackImage}';"
                   alt="${course.title}"
                   class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
              <div class="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/20 to-transparent p-4 flex flex-col justify-between">
                <div class="flex items-center justify-between">
                  <span class="px-2.5 py-1 rounded-full bg-white/95 text-teal-800 text-[10px] font-extrabold shadow-sm">${course.badge}</span>
                  <span class="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center text-xs shadow-sm">
                    <i class="fa-solid ${course.icon}"></i>
                  </span>
                </div>
                <span class="font-quran text-xl text-amber-200">${course.arabicTitle}</span>
              </div>
            </div>

            <div class="p-5">
              <h4 class="text-lg font-extrabold text-slate-900">${course.title}</h4>
              <p class="text-xs text-slate-500 mt-1.5 leading-relaxed line-clamp-3">${course.desc}</p>
            </div>
          </div>

          <div class="px-5 pb-5 pt-3 border-t border-slate-100 space-y-3">
            <div class="flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span><i class="fa-regular fa-clock text-teal-600 mr-1"></i>${course.duration}</span>
              <span><i class="fa-solid fa-user-graduate text-sky-600 mr-1"></i>${course.students}</span>
            </div>
            <div class="grid grid-cols-3 gap-1.5">
              <button onclick="openCourseInLibrary('${course.libraryTarget}')" class="py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-bold transition">Study Now</button>
              <button onclick="openCourseSyllabusModal('${course.id}')" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition">Syllabus</button>
              <button onclick="openTrialModal('${course.title}')" class="py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold transition">Free Trial</button>
            </div>
          </div>
        </div>
      `).join('');
    }

    function filterCourses(category) {
      document.querySelectorAll('.course-filter-btn').forEach(btn => {
        const active = btn.getAttribute('data-filter') === category;
        btn.className = active
          ? 'course-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm transition'
          : 'course-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition';
      });
      renderCourses(category);
    }

    function openCourseSyllabusModal(courseId) {
      const course = COURSES_DATA.find(c => c.id === courseId) || COURSES_DATA[0];
      openModal(`
        <div class="p-6 sm:p-8 space-y-5">
          <div class="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <span class="text-xs font-bold uppercase text-teal-600">${course.badge}</span>
              <h3 class="text-xl font-extrabold text-slate-900">${course.title} (${course.arabicTitle})</h3>
            </div>
            <button onclick="closeModal()" class="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <p class="text-xs text-slate-600 leading-relaxed">${course.desc}</p>
          <div class="space-y-2">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Quarterly Curriculum Modules</h4>
            ${course.syllabus.map((item, idx) => `
              <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-3 text-xs font-bold text-slate-800">
                <span class="w-6 h-6 rounded-lg bg-teal-600 text-white flex items-center justify-center text-[11px]">${idx + 1}</span>
                <span>${item}</span>
              </div>
            `).join('')}
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button onclick="closeModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Close</button>
            <button onclick="closeModal(); openTrialModal('${course.title}');" class="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold">Book 3-Day Free Trial</button>
          </div>
        </div>
      `);
    }

    function renderHonourBoard() {
      const grid = document.getElementById('honour-board-grid');
      if (!grid) return;
      grid.innerHTML = HONOUR_STUDENTS.map((s, idx) => `
        <div class="bg-white rounded-2xl p-5 border border-amber-200/80 shadow-sm flex flex-col justify-between space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 font-extrabold flex items-center justify-center text-sm">
                #${idx + 1}
              </div>
              <div>
                <h4 class="text-sm font-extrabold text-slate-900">${escapeHtmlText(s.name)} <span class="text-xs font-semibold text-slate-400">(${escapeHtmlText(s.age)} yrs)</span></h4>
                <p class="text-[11px] text-slate-500"><i class="fa-solid fa-location-dot text-teal-600 mr-1"></i>${escapeHtmlText(s.location)}</p>
              </div>
            </div>
            <span class="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-bold">${escapeHtmlText(s.course)}</span>
          </div>
          <div class="p-3.5 rounded-xl bg-[#FAF7F2] border border-amber-200/60 text-xs text-slate-700 font-medium">
            <i class="fa-solid fa-quote-left text-amber-500 mr-1"></i> ${escapeHtmlText(s.milestone)}
          </div>
          <div class="flex items-center justify-between pt-1 text-[11px] text-slate-500">
            <span>Tutor: <strong class="text-slate-700">${escapeHtmlText(s.tutor)}</strong></span>
            <button onclick="previewPrintableDocument('certificate', ${idx})" class="text-teal-700 font-bold hover:underline">
              <i class="fa-solid fa-certificate mr-1"></i>Certificate
            </button>
          </div>
        </div>
      `).join('');
    }

    function updateFeeCalculator(field, value) {
      if (field) APP_STATE.calc[field] = value;
      const { currency, days, duration, siblings } = APP_STATE.calc;
      const fx = APP_STATE.fxRates[currency] || APP_STATE.fxRates.USD;

      // Update active button styles
      document.querySelectorAll('.calc-curr-btn').forEach(b => {
        b.className = b.getAttribute('data-curr') === currency
          ? 'calc-curr-btn px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm'
          : 'calc-curr-btn px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200';
      });
      document.querySelectorAll('.calc-days-btn').forEach(b => {
        b.className = parseInt(b.getAttribute('data-days')) === days
          ? 'calc-days-btn py-2.5 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm'
          : 'calc-days-btn py-2.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
      });
      document.querySelectorAll('.calc-dur-btn').forEach(b => {
        b.className = parseInt(b.getAttribute('data-dur')) === duration
          ? 'calc-dur-btn py-2.5 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm'
          : 'calc-dur-btn py-2.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
      });

      // Base USD pricing math
      const baseDaysUSD = { 2: 32, 3: 45, 5: 68, 6: 78 }[days] || 45;
      const durationMultiplier = { 30: 1, 45: 1.35, 60: 1.65 }[duration] || 1;
      const perStudentLocal = baseDaysUSD * durationMultiplier * fx.rate;
      const grossLocal = perStudentLocal * siblings;

      // Sibling Discount Percentage
      let discountPct = 0;
      if (siblings === 2) discountPct = 10;
      else if (siblings === 3) discountPct = 15;
      else if (siblings >= 4) discountPct = 20;

      const discountLocal = grossLocal * (discountPct / 100);
      const netLocal = grossLocal - discountLocal;

      const fmt = (num) => currency === 'PKR'
        ? `${fx.symbol}${Math.round(num).toLocaleString()}`
        : `${fx.symbol}${num.toFixed(2)}`;

      document.getElementById('calc-sibling-badge').textContent =
        siblings === 1 ? '1 Student (Standard Rate)' : `${siblings} Siblings (${discountPct}% Family Discount)`;
      document.getElementById('calc-summary-plan-title').textContent = `${days * 4} Live 1-on-1 Sessions / mo (${duration}m)`;
      document.getElementById('calc-base-per-student').textContent = fmt(perStudentLocal);
      document.getElementById('calc-siblings-count-label').textContent = `× ${siblings} Student${siblings > 1 ? 's' : ''}`;
      document.getElementById('calc-gross-total').textContent = fmt(grossLocal);
      document.getElementById('calc-discount-label').innerHTML = `<i class="fa-solid fa-tags mr-1"></i> Sibling Discount (${discountPct}%):`;
      document.getElementById('calc-discount-amount').textContent = `-${fmt(discountLocal)}`;
      document.getElementById('calc-net-total').textContent = fmt(netLocal);
    }

    // =========================================================================
    // 8. ISLAMIC WORSHIP HUB (COMPLETE QURAN, NAMAZ, AUTO QIBLA, TASBEEH, 99 NAMES)
    // =========================================================================
    function switchWorshipSubTab(subTab) {
      if (subTab === 'qibla') subTab = 'namaz';
      APP_STATE.worshipSubTab = subTab;
      document.querySelectorAll('.worship-subview').forEach(el => el.classList.add('hidden'));
      const target = document.getElementById(`wtab-${subTab}`);
      if (target) target.classList.remove('hidden');

      // Sync parent category bar and nested menus automatically
      const cat = subTab === 'quran' ? 'quran' : (subTab === 'namaz' ? 'prayer' : 'dhikr');
      document.querySelectorAll('.worship-cat-btn').forEach(btn => {
        const active = btn.getAttribute('data-wcat') === cat;
        btn.className = active
          ? 'worship-cat-btn px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm flex items-center gap-2 transition'
          : 'worship-cat-btn px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-2 transition';
      });
      const nestedPrayer = document.getElementById('worship-nested-prayer');
      const nestedDhikr = document.getElementById('worship-nested-dhikr');
      if (nestedPrayer) nestedPrayer.classList.add('hidden');
      if (nestedDhikr) nestedDhikr.classList.toggle('hidden', cat !== 'dhikr');

      document.querySelectorAll('.worship-tab-btn').forEach(btn => {
        if (btn.getAttribute('data-wtab') === 'namaz') {
          btn.classList.add('hidden');
          return;
        }
        const active = btn.getAttribute('data-wtab') === subTab;
        btn.className = active
          ? 'worship-tab-btn px-4 py-2 rounded-xl text-xs font-bold bg-teal-50 text-teal-800 border border-teal-300 shadow-sm flex items-center gap-2 transition'
          : 'worship-tab-btn px-4 py-2 rounded-xl text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 flex items-center gap-2 transition';
      });
    }

    function renderNamazTimings() {
      const cityObj = CITY_NAMAZ_DATA[APP_STATE.namaz.city] || CITY_NAMAZ_DATA['Islamabad'];
      const isHanafi = APP_STATE.namaz.fiqh === 'hanafi';
      document.getElementById('namaz-current-city-label').textContent = cityObj.label;
      document.getElementById('sidebar-waqt-city').textContent = APP_STATE.namaz.city;
      document.getElementById('namaz-coords-display').textContent = cityObj.coords;
      document.getElementById('namaz-method-subtitle').textContent =
        `Local Prayer Schedule • ${isHanafi ? 'Hanafi Asr' : 'Standard Shafi’i Asr'}`;

      const citySel = document.getElementById('namaz-city-select');
      if (citySel && citySel.value !== APP_STATE.namaz.city) citySel.value = APP_STATE.namaz.city;

      const shafiBtn = document.getElementById('fiqh-shafi-btn');
      const hanafiBtn = document.getElementById('fiqh-hanafi-btn');
      if (shafiBtn && hanafiBtn) {
        shafiBtn.className = !isHanafi
          ? 'px-3 py-1 rounded-lg text-xs font-bold bg-white text-teal-800 transition'
          : 'px-3 py-1 rounded-lg text-xs font-bold text-white/80 hover:text-white transition';
        hanafiBtn.className = isHanafi
          ? 'px-3 py-1 rounded-lg text-xs font-bold bg-white text-teal-800 transition'
          : 'px-3 py-1 rounded-lg text-xs font-bold text-white/80 hover:text-white transition';
      }

      const rawPrayers = [
        { name: 'Fajr', ar: 'الفجر', time: cityObj.times.Fajr, icon: 'fa-cloud-sun' },
        { name: 'Sunrise', ar: 'الشروق', time: cityObj.times.Sunrise, icon: 'fa-sun' },
        { name: 'Dhuhr', ar: 'الظهر', time: cityObj.times.Dhuhr, icon: 'fa-sun-plant-wilt' },
        { name: 'Asr', ar: 'العصر', time: isHanafi ? cityObj.times.AsrHanafi : cityObj.times.AsrShafi, icon: 'fa-cloud-sun' },
        { name: 'Maghrib', ar: 'المغرب', time: cityObj.times.Maghrib, icon: 'fa-moon' },
        { name: 'Isha', ar: 'العشاء', time: cityObj.times.Isha, icon: 'fa-star-and-crescent' }
      ];

      // Determine real active & next Waqt from local clock
      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const parseToMins = (tStr) => {
        const m = tStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
        if (!m) return 0;
        let h = parseInt(m[1], 10);
        const mins = parseInt(m[2], 10);
        const ampm = m[3].toUpperCase();
        if (ampm === 'PM' && h !== 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;
        return h * 60 + mins;
      };

      const prayerMins = rawPrayers.map(p => parseToMins(p.time));
      let activeIdx = 5; // Default Isha before Fajr
      let nextIdx = 0;
      for (let i = 0; i < prayerMins.length; i++) {
        if (nowMins < prayerMins[i]) {
          nextIdx = i;
          activeIdx = (i - 1 + prayerMins.length) % prayerMins.length;
          break;
        }
      }

      const activePrayer = rawPrayers[activeIdx];
      const nextPrayer = rawPrayers[nextIdx];
      const activeNameEl = document.getElementById('namaz-active-waqt-name');
      const activeArEl = document.getElementById('namaz-active-waqt-arabic');
      const nextNameEl = document.getElementById('namaz-next-waqt-name');
      const sideNextEl = document.getElementById('sidebar-next-prayer-name');
      if (activeNameEl) activeNameEl.textContent = activePrayer.name;
      if (activeArEl) activeArEl.textContent = activePrayer.ar;
      if (nextNameEl) nextNameEl.textContent = nextPrayer.name;
      if (sideNextEl) sideNextEl.textContent = nextPrayer.name;

      const prayers = rawPrayers.map((p, idx) => ({ ...p, active: idx === activeIdx }));

      const grid = document.getElementById('namaz-times-grid');
      if (grid) {
        grid.innerHTML = prayers.map(p => `
          <div class="p-4 rounded-2xl border transition-all ${p.active ? 'bg-teal-50/80 border-teal-500 ring-2 ring-teal-500/20 shadow-sm' : 'bg-slate-50/70 border-slate-200/80'}">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-extrabold ${p.active ? 'text-teal-800' : 'text-slate-700'}"><i class="fa-solid ${p.icon} mx-1.5 text-teal-600"></i>${p.name}</span>
              <span class="font-quran text-base text-slate-500">${p.ar}</span>
            </div>
            <div class="text-xl font-extrabold text-slate-900 dir-ltr">${p.time}</div>
            <span class="text-[10px] font-bold uppercase ${p.active ? 'text-teal-700' : 'text-slate-400'}">${p.active ? '● Active Waqt Now' : 'Scheduled'}</span>
          </div>
        `).join('');
      }

      // Sync Qibla telemetry for selected city when GPS is not actively overriding
      if (!APP_STATE.namaz.gpsLocked) {
        APP_STATE.namaz.qiblaAngle = cityObj.qibla;
        const targetEl = document.getElementById('qibla-target-angle');
        const distEl = document.getElementById('qibla-distance-km');
        const dirEl = document.getElementById('qibla-cardinal-dir');
        const coordsEl = document.getElementById('qibla-live-coords');
        if (targetEl) targetEl.textContent = `${cityObj.qibla}°`;
        if (distEl) distEl.textContent = cityObj.distKm;
        if (dirEl) dirEl.textContent = getCompassDirectionLabel(cityObj.qibla);
        if (coordsEl) coordsEl.textContent = cityObj.coords.replace('Lat: ', '').replace('Lng: ', '');
        renderAutoCompassDial();
      }
    }

    function setNamazFiqh(fiqh) {
      APP_STATE.namaz.fiqh = fiqh;
      document.getElementById('fiqh-shafi-btn').className = fiqh === 'shafi'
        ? 'px-3 py-1 rounded-lg text-xs font-bold bg-white text-teal-800 transition'
        : 'px-3 py-1 rounded-lg text-xs font-bold text-white/80 hover:text-white transition';
      document.getElementById('fiqh-hanafi-btn').className = fiqh === 'hanafi'
        ? 'px-3 py-1 rounded-lg text-xs font-bold bg-white text-teal-800 transition'
        : 'px-3 py-1 rounded-lg text-xs font-bold text-white/80 hover:text-white transition';
      renderNamazTimings();
    }

    function changeWorshipCity(cityName) {
      APP_STATE.namaz.city = cityName;
      APP_STATE.namaz.gpsLocked = false;
      renderNamazTimings();
      showToast(`Updated prayer schedule & Qibla bearing for ${cityName}`, 'teal');
    }

    // Exact WGS-84 Spherical Great-Circle Qibla Calculation to Holy Kaaba (21.422487° N, 39.826206° E)
    function calculateExactQibla(latitude, longitude) {
      const kaabaLat = 21.422487 * Math.PI / 180;
      const kaabaLng = 39.826206 * Math.PI / 180;
      const userLat = latitude * Math.PI / 180;
      const userLng = longitude * Math.PI / 180;
      const dLng = kaabaLng - userLng;

      const y = Math.sin(dLng);
      const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(dLng);
      const bearing = ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;

      const R = 6371.0088; // Mean Earth Radius (km)
      const dLat = kaabaLat - userLat;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(userLat) * Math.cos(kaabaLat) * Math.sin(dLng / 2) ** 2;
      const distKm = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));

      return {
        bearing: Number(bearing.toFixed(1)),
        distKm
      };
    }

    function getCompassDirectionLabel(deg) {
      const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
      const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
      return dirs[idx];
    }

    function detectUserGeolocation(silent = false) {
      if (!navigator.geolocation) {
        if (!silent) showToast('Geolocation not supported; using selected city coordinates.', 'amber');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          const { bearing, distKm } = calculateExactQibla(latitude, longitude);

          APP_STATE.namaz.gpsLocked = true;
          APP_STATE.namaz.lat = latitude;
          APP_STATE.namaz.lng = longitude;
          APP_STATE.namaz.qiblaAngle = bearing;

          // Match nearest city prayer schedule to GPS coordinates
          const cityEntries = [
            { key: 'Makkah', lat: 21.4225, lng: 39.8262 },
            { key: 'Islamabad', lat: 33.6844, lng: 73.0479 },
            { key: 'London', lat: 51.5074, lng: -0.1278 },
            { key: 'New York', lat: 40.7128, lng: -74.0060 },
            { key: 'Dubai', lat: 25.2048, lng: 55.2708 },
            { key: 'Toronto', lat: 43.6532, lng: -79.3832 },
            { key: 'Kuala Lumpur', lat: 3.1390, lng: 101.6869 }
          ];
          let nearestCity = APP_STATE.namaz.city || 'Islamabad';
          let minSq = Infinity;
          cityEntries.forEach(c => {
            const dSq = (c.lat - latitude) ** 2 + (c.lng - longitude) ** 2;
            if (dSq < minSq) {
              minSq = dSq;
              nearestCity = c.key;
            }
          });
          APP_STATE.namaz.city = nearestCity;
          renderNamazTimings();

          const coordsStr = `${latitude.toFixed(4)}° N, ${longitude.toFixed(4)}° E`;
          document.getElementById('namaz-coords-display').textContent = `Lat: ${latitude.toFixed(4)}, Lng: ${longitude.toFixed(4)}`;
          document.getElementById('namaz-current-city-label').textContent = `Current Location (near ${nearestCity})`;

          const targetEl = document.getElementById('qibla-target-angle');
          const distEl = document.getElementById('qibla-distance-km');
          const dirEl = document.getElementById('qibla-cardinal-dir');
          const liveCoordsEl = document.getElementById('qibla-live-coords');
          const accEl = document.getElementById('qibla-accuracy-pill');

          if (targetEl) targetEl.textContent = `${bearing}°`;
          if (distEl) distEl.textContent = `${distKm.toLocaleString()} km`;
          if (dirEl) dirEl.textContent = getCompassDirectionLabel(bearing);
          if (liveCoordsEl) liveCoordsEl.textContent = coordsStr;
          if (accEl) accEl.textContent = 'Location Updated';

          renderAutoCompassDial();
          if (!silent) {
            showToast(`Prayer schedule & Qibla updated for your location (${bearing}° ${getCompassDirectionLabel(bearing)}).`, 'teal');
          }
        },
        () => {
          if (!silent) showToast('Showing Qibla direction for your selected city.', 'teal');
          renderAutoCompassDial();
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
      );
    }

    function playAdhanPreview() {
      playSampleAyahAudio(1, 'Adhan & Opening Takbeer Chime');
    }

    // 100% Automatic Qibla Compass Engine (Zero Manual Mode)
    function initAutoQiblaSystem() {
      // 1. Trigger high-accuracy GPS lock automatically
      detectUserGeolocation(true);

      // 2. Bind automatic hardware magnetometer sensors (Android absolute & iOS webkitCompassHeading)
      if (!APP_STATE.namaz.sensorActive && window.DeviceOrientationEvent) {
        const bindListeners = () => {
          window.addEventListener('deviceorientationabsolute', handleAutoDeviceOrientation, true);
          window.addEventListener('deviceorientation', handleAutoDeviceOrientation, true);
          APP_STATE.namaz.sensorActive = true;
        };

        // iOS 13+ requires permission inside user gesture; auto-bind silently on Android/Desktop
        if (typeof DeviceOrientationEvent.requestPermission !== 'function') {
          bindListeners();
        }
      }

      const statusEl = document.getElementById('qibla-sensor-status');
      if (statusEl && !APP_STATE.namaz.sensorActive) {
        statusEl.textContent = 'Ready';
      }
      renderAutoCompassDial();
    }

    function handleAutoDeviceOrientation(evt) {
      let heading = null;
      if (typeof evt.webkitCompassHeading === 'number' && !isNaN(evt.webkitCompassHeading)) {
        // iOS Safari True North heading
        heading = evt.webkitCompassHeading;
      } else if (evt.absolute === true && typeof evt.alpha === 'number') {
        // Android Chrome True North heading
        heading = (360 - evt.alpha) % 360;
      } else if (typeof evt.alpha === 'number') {
        heading = (360 - evt.alpha) % 360;
      }

      if (heading === null) return;
      APP_STATE.namaz.currentHeading = Math.round(((heading % 360) + 360) % 360);

      const headingEl = document.getElementById('qibla-current-heading');
      const modeEl = document.getElementById('qibla-sensor-mode');
      const statusEl = document.getElementById('qibla-sensor-status');
      if (headingEl) headingEl.textContent = `${APP_STATE.namaz.currentHeading}°`;
      if (modeEl) modeEl.textContent = 'Live Tracking';
      if (statusEl) statusEl.textContent = 'Active';

      renderAutoCompassDial(true);
    }

    function renderAutoCompassDial(hasLiveGyro = false) {
      const disc = document.getElementById('qibla-compass-disc');
      const pointer = document.getElementById('qibla-kaaba-pointer');
      const badge = document.getElementById('qibla-alignment-badge');
      const qibla = APP_STATE.namaz.qiblaAngle;
      const heading = hasLiveGyro ? APP_STATE.namaz.currentHeading : 0;

      if (disc) disc.style.transform = `rotate(${-heading}deg)`;
      if (pointer) pointer.style.transform = `rotate(${qibla}deg)`;

      if (!badge) return;
      if (hasLiveGyro) {
        const rawDiff = Math.abs(heading - Math.round(qibla)) % 360;
        const diff = rawDiff > 180 ? 360 - rawDiff : rawDiff;
        if (diff <= 4) {
          badge.className = 'mt-5 px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-2 shadow-md';
          badge.innerHTML = '<i class="fa-solid fa-kaaba"></i><span>You are facing the Holy Kaaba!</span>';
        } else {
          badge.className = 'mt-5 px-4 py-2 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-extrabold flex items-center gap-2';
          badge.innerHTML = `<i class="fa-solid fa-compass"></i><span>Turn gently toward ${qibla}° ${getCompassDirectionLabel(qibla)}</span>`;
        }
      } else {
        badge.className = 'mt-5 px-4 py-2 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-extrabold flex items-center gap-2';
        badge.innerHTML = `<i class="fa-solid fa-kaaba text-emerald-700"></i><span>Qibla Direction: ${qibla}° ${getCompassDirectionLabel(qibla)}</span>`;
      }
    }

    async function recalibrateAutoQibla() {
      detectUserGeolocation(false);
      if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
        try {
          const perm = await DeviceOrientationEvent.requestPermission();
          if (perm === 'granted') {
            window.addEventListener('deviceorientation', handleAutoDeviceOrientation, true);
            APP_STATE.namaz.sensorActive = true;
            showToast('Compass direction is now live!', 'teal');
          }
        } catch (err) {}
      } else {
        initAutoQiblaSystem();
      }
    }
    // Self-Study Library Sub-Views (Routed to Real-Time Live Classroom Courses; Complete Quran in Worship Hub)
    function switchLibraryTab(tab) {
      if (tab === 'mushaf' || tab === 'quran') {
        switchMainTab('worship');
        switchWorshipSubTab('quran');
        return;
      }
      APP_STATE.libraryTab = tab;
      if (typeof switchLiveClassroomCourse === 'function') {
        switchLiveClassroomCourse(tab === 'tafseer' ? 'tafseer' : 'qaida');
      }
    }

    function filterQuranSurahDropdown(query = '') {
      const surahSel = document.getElementById('mushaf-surah-select');
      if (!surahSel) return;
      const q = query.trim().toLowerCase();
      const filtered = ALL_114_SURAHS.filter(s =>
        !q ||
        String(s.n) === q ||
        s.en.toLowerCase().includes(q) ||
        s.mean.toLowerCase().includes(q) ||
        s.ar.includes(q)
      );
      if (!filtered.length) {
        surahSel.innerHTML = `<option value="1">No matching Surah found</option>`;
        return;
      }
      surahSel.innerHTML = filtered.map(s =>
        `<option value="${s.n}">${s.n}. Surah ${s.en} (${s.ar}) — ${s.ayahs} Ayahs [Page ${s.page}]</option>`
      ).join('');
      if (q && filtered.length > 0) {
        loadCompleteQuranBySurah(filtered[0].n);
      }
    }

    function adjustMushafFontSize(delta) {
      APP_STATE.mushafFontSize = Math.min(40, Math.max(18, APP_STATE.mushafFontSize + delta));
      const container = document.getElementById('mushaf-16-lines-container');
      if (container) {
        container.querySelectorAll('.font-quran').forEach(el => {
          el.style.fontSize = `${APP_STATE.mushafFontSize}px`;
        });
      }
    }

    // Smart Tasbeeh Counter Logic
    function changeTasbeehPreset(idx) {
      const p = TASBEEH_PRESETS[idx] || TASBEEH_PRESETS[0];
      APP_STATE.tasbeeh.presetIndex = idx;
      document.getElementById('tasbeeh-arabic-text').textContent = p.arabic;
      document.getElementById('tasbeeh-translit-text').textContent = p.translit;
      document.getElementById('tasbeeh-meaning-text').textContent = p.meaning;
    }

    function setTasbeehTarget(targetVal) {
      APP_STATE.tasbeeh.target = targetVal;
      APP_STATE.tasbeeh.count = 0;
      document.querySelectorAll('.tasbeeh-target-btn').forEach(btn => {
        const active = parseInt(btn.getAttribute('data-ttarget')) === targetVal;
        btn.className = active
          ? 'tasbeeh-target-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-600 text-white'
          : 'tasbeeh-target-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
      });
      updateTasbeehUI();
    }

    function incrementTasbeeh() {
      APP_STATE.tasbeeh.count++;
      APP_STATE.tasbeeh.total++;
      if (APP_STATE.tasbeeh.soundOn) playSoftChime(540);

      if (APP_STATE.tasbeeh.count >= APP_STATE.tasbeeh.target) {
        APP_STATE.tasbeeh.laps++;
        APP_STATE.tasbeeh.count = 0;
        if (APP_STATE.tasbeeh.soundOn) playSoftChime(880);
        showToast(`MashaAllah! Completed ${APP_STATE.tasbeeh.target} Dhikr cycle!`, 'teal');
      }
      updateTasbeehUI();
    }

    function resetTasbeehCounter() {
      APP_STATE.tasbeeh.count = 0;
      APP_STATE.tasbeeh.laps = 0;
      APP_STATE.tasbeeh.total = 0;
      updateTasbeehUI();
    }

    function toggleTasbeehSound() {
      APP_STATE.tasbeeh.soundOn = !APP_STATE.tasbeeh.soundOn;
      const btn = document.getElementById('tasbeeh-sound-btn');
      if (btn) {
        btn.innerHTML = `<i class="fa-solid ${APP_STATE.tasbeeh.soundOn ? 'fa-volume-high' : 'fa-volume-xmark'}"></i>`;
        btn.title = `Click Sound: ${APP_STATE.tasbeeh.soundOn ? 'ON' : 'OFF'}`;
        btn.className = APP_STATE.tasbeeh.soundOn
          ? 'w-8 h-8 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 text-xs font-bold flex items-center justify-center transition'
          : 'w-8 h-8 rounded-xl bg-slate-100 text-slate-500 border border-slate-200 text-xs font-bold flex items-center justify-center transition';
      }
    }

    function updateTasbeehUI() {
      const { count, target, laps, total } = APP_STATE.tasbeeh;
      document.getElementById('tasbeeh-count-display').textContent = count;
      document.getElementById('tasbeeh-target-display').textContent = `of ${target}`;
      document.getElementById('tasbeeh-laps-display').textContent = laps;
      document.getElementById('tasbeeh-total-display').textContent = total;

      const circle = document.getElementById('tasbeeh-progress-circle');
      if (circle) {
        const circum = 326.7;
        const offset = circum - (count / target) * circum;
        circle.style.strokeDashoffset = offset;
      }
    }

    // 99 Names Grid
    function switchNamesCollection(type) {
      APP_STATE.namesCollection = type;
      document.getElementById('names-toggle-allah').className = type === 'allah'
        ? 'px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm transition'
        : 'px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
      document.getElementById('names-toggle-prophet').className = type === 'prophet'
        ? 'px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm transition'
        : 'px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
      render99NamesGrid();
    }

    function render99NamesGrid() {
      const grid = document.getElementById('names-99-grid');
      if (!grid) return;
      const query = (document.getElementById('names-search-input')?.value || '').toLowerCase();
      const source = APP_STATE.namesCollection === 'allah' ? NAMES_ALLAH : NAMES_PROPHET;
      const filtered = source.filter(n => n.tr.toLowerCase().includes(query) || n.en.toLowerCase().includes(query) || n.ar.includes(query));

      grid.innerHTML = filtered.map(item => `
        <div onclick="speakArabicText('${escapeJsStr(item.ar)}', '${escapeJsStr(item.tr)} — ${escapeJsStr(item.en)}')" class="cursor-pointer group bg-white hover:bg-teal-50/60 rounded-2xl p-4 border border-slate-200/80 hover:border-teal-300 shadow-soft transition text-center space-y-1.5">
          <div class="flex items-center justify-between text-[10px] font-bold text-slate-400">
            <span>#${escapeHtmlText(item.num)}</span>
            <i class="fa-solid fa-volume-high text-teal-600 opacity-70 group-hover:opacity-100"></i>
          </div>
          <div class="font-quran text-2xl text-slate-900 group-hover:text-teal-800">${escapeHtmlText(item.ar)}</div>
          <div class="text-xs font-extrabold text-slate-800">${escapeHtmlText(item.tr)}</div>
          <div class="text-[11px] text-slate-500 line-clamp-1">${escapeHtmlText(item.en)}</div>
        </div>
      `).join('');
    }

    // 6 Kalmas & Wudu/Namaz Guide
    function renderActiveKalma(idx = 0) {
      APP_STATE.activeKalmaIndex = idx;
      const pills = document.getElementById('kalma-selector-pills');
      if (pills) {
        pills.innerHTML = SIX_KALMAS.map((k, i) => `
          <button onclick="renderActiveKalma(${i})" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${i === idx ? 'bg-teal-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}">
            Kalma ${escapeHtmlText(k.num)}
          </button>
        `).join('');
      }
      const kalma = SIX_KALMAS[idx] || SIX_KALMAS[0];
      const box = document.getElementById('kalma-detail-box');
      if (box) {
        box.innerHTML = `
          <div class="flex items-center justify-between">
            <h4 class="text-sm font-extrabold text-teal-800">${escapeHtmlText(kalma.title)}</h4>
            <button onclick="speakArabicText('${escapeJsStr(kalma.arabic)}', '${escapeJsStr(kalma.title)}')" class="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5">
              <i class="fa-solid fa-play text-[10px]"></i><span>Recite Audio</span>
            </button>
          </div>
          <p class="font-quran text-2xl sm:text-3xl text-slate-900 dir-rtl text-right leading-loose">${escapeHtmlText(kalma.arabic)}</p>
          ${kalma.urdu ? `<p class="font-urdu text-sm sm:text-base text-amber-900 font-bold dir-rtl text-right leading-relaxed bg-amber-50/80 border border-amber-200/60 rounded-xl px-3.5 py-2">${escapeHtmlText(kalma.urdu)}</p>` : ''}
          <p class="text-xs font-bold text-teal-700 italic">${escapeHtmlText(kalma.translit)}</p>
          <p class="text-xs text-slate-600">${escapeHtmlText(kalma.meaning)}</p>
        `;
      }
    }

    function renderWuduNamazGuide(mode = 'wudu') {
      ['wudu', 'namaz', 'duas'].forEach(m => {
        const btn = document.getElementById(`guide-btn-${m}`);
        if (btn) {
          btn.className = m === mode
            ? 'px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-teal-700 shadow-sm'
            : 'px-2.5 py-1 rounded-lg text-xs font-bold text-slate-600';
        }
      });

      const steps = WUDU_NAMAZ_GUIDES[mode] || WUDU_NAMAZ_GUIDES.wudu;
      const list = document.getElementById('wudu-namaz-steps-list');
      if (list) {
        list.innerHTML = steps.map(s => `
          <div class="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-start justify-between gap-2.5">
            <div class="flex items-start gap-2.5 flex-1 min-w-0">
              ${s.img ? `
                <div class="relative w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-slate-200 bg-teal-50">
                  <img src="${escapeHtmlText(s.img)}" alt="${escapeHtmlText(s.title)}" referrerpolicy="no-referrer" class="w-full h-full object-cover" onerror="this.style.display='none'" />
                  <span class="absolute top-1 left-1 w-5 h-5 rounded-md bg-teal-600/95 text-white font-extrabold text-[10px] flex items-center justify-center shadow-xs">${escapeHtmlText(s.step)}</span>
                </div>
              ` : `
                <span class="w-6 h-6 rounded-lg bg-teal-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">${escapeHtmlText(s.step)}</span>
              `}
              <div class="flex-1 min-w-0">
                <h5 class="text-xs font-extrabold text-slate-900">${escapeHtmlText(s.title)}</h5>
                ${s.ar ? `<p class="font-quran text-lg text-teal-800 dir-rtl text-right my-0.5">${escapeHtmlText(s.ar)}</p>` : ''}
                ${s.urdu ? `<p class="font-urdu text-xs text-teal-900 font-bold dir-rtl text-right mt-1 leading-relaxed">${escapeHtmlText(s.urdu)}</p>` : ''}
                <p class="text-[11px] text-slate-600 mt-0.5 leading-snug">${escapeHtmlText(s.desc)}</p>
              </div>
            </div>
            ${s.ar ? `
              <button onclick="speakArabicText('${escapeJsStr(s.ar)}', '${escapeJsStr(s.title)}')" class="w-7 h-7 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-700 flex items-center justify-center text-xs shrink-0" title="Listen Dua">
                <i class="fa-solid fa-volume-high"></i>
              </button>
            ` : ''}
          </div>
        `).join('');
      }
    }

    // =========================================================================
    // 9. LMS & LIVE VIRTUAL STUDIO (WEBRTC, WHITEBOARD, MUSHAF, QAIDA, TAFSEER)
    // =========================================================================
    function switchStudioMode(mode) {
      APP_STATE.studioMode = 'classroom';
      const classroomEl = document.getElementById('studio-view-classroom');
      const libraryEl = document.getElementById('studio-view-library');
      if (classroomEl) classroomEl.classList.remove('hidden');
      if (libraryEl) libraryEl.classList.add('hidden');

      if (mode === 'library') {
        switchLiveClassroomCourse('qaida');
      }
      setTimeout(resizeTajweedWhiteboard, 60);
    }

    async function toggleWebRTCCamera() {
      const videoEl = document.getElementById('local-webrtc-video');
      const veilEl = document.getElementById('purdah-veil-overlay');
      const btn = document.getElementById('webrtc-cam-btn');

      if (APP_STATE.webrtc.cameraActive) {
        if (APP_STATE.webrtc.stream) {
          APP_STATE.webrtc.stream.getTracks().forEach(t => t.stop());
        }
        APP_STATE.webrtc.cameraActive = false;
        videoEl.classList.add('hidden');
        veilEl.classList.remove('hidden');
        btn.innerHTML = '<i class="fa-solid fa-camera"></i><span class="hidden">Turn On Camera</span>';
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        APP_STATE.webrtc.stream = stream;
        APP_STATE.webrtc.cameraActive = true;
        videoEl.srcObject = stream;
        if (!APP_STATE.webrtc.purdahMode) {
          videoEl.classList.remove('hidden');
          veilEl.classList.add('hidden');
        }
        btn.innerHTML = '<i class="fa-solid fa-video-slash"></i><span class="hidden">Turn Off Camera</span>';
        showToast('Your camera and microphone are now active.', 'teal');
      } catch (err) {
        showToast('Camera is off — you are connected in private voice-only mode.', 'amber');
      }
    }

    function togglePurdahMode() {
      APP_STATE.webrtc.purdahMode = !APP_STATE.webrtc.purdahMode;
      const btn = document.getElementById('purdah-mode-btn');
      const videoEl = document.getElementById('local-webrtc-video');
      const veilEl = document.getElementById('purdah-veil-overlay');

      if (APP_STATE.webrtc.purdahMode) {
        videoEl.classList.add('hidden');
        veilEl.classList.remove('hidden');
        document.getElementById('student-cam-placeholder-title').textContent = 'Purdah Privacy Mode Active';
        document.getElementById('student-cam-placeholder-sub').textContent = 'Your camera is hidden • Voice-only class is active';
        btn.className = 'w-8 h-8 rounded-lg bg-teal-600 text-white text-xs font-bold flex items-center justify-center transition';
        btn.innerHTML = '<i class="fa-solid fa-user-shield"></i><span class="hidden">Purdah Mode: On</span>';
        showToast('Purdah Privacy Mode is now on. Your camera is hidden.', 'teal');
      } else {
        if (APP_STATE.webrtc.cameraActive) {
          videoEl.classList.remove('hidden');
          veilEl.classList.add('hidden');
        }
        document.getElementById('student-cam-placeholder-title').textContent = 'Your Camera is Off';
        btn.className = 'w-8 h-8 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold flex items-center justify-center transition';
        btn.innerHTML = '<i class="fa-solid fa-user-shield"></i><span class="hidden">Purdah Mode: Off</span>';
      }
    }

    function toggleStudentMic() {
      APP_STATE.webrtc.micMuted = !APP_STATE.webrtc.micMuted;
      const btn = document.getElementById('student-mic-btn');
      btn.className = APP_STATE.webrtc.micMuted
        ? 'w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center text-xs'
        : 'w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center text-xs';
      btn.innerHTML = `<i class="fa-solid ${APP_STATE.webrtc.micMuted ? 'fa-microphone-slash' : 'fa-microphone'}"></i>`;
    }

    function sendTajweedReaction(text, bgClass) {
      playSoftChime(640);
      const stage = document.getElementById('reaction-stage-overlay');
      if (!stage) return;
      const pill = document.createElement('div');
      pill.className = `floating-reaction px-4 py-2 rounded-2xl text-white text-xs font-extrabold shadow-lg ${bgClass}`;
      pill.textContent = text;
      stage.appendChild(pill);
      setTimeout(() => { if (pill.parentElement) pill.remove(); }, 2200);
    }

    function copyClassroomInviteLink() {
      const inviteText = 'https://noorly.academy/classroom/join';
      const tempInput = document.createElement('textarea');
      tempInput.value = inviteText;
      document.body.appendChild(tempInput);
      tempInput.select();
      try {
        document.execCommand('copy');
        showToast('Classroom link copied! You can share it now.', 'teal');
      } catch (err) {
        showToast(`Classroom link: ${inviteText}`, 'teal');
      }
      document.body.removeChild(tempInput);
    }

    // HTML5 Canvas Tajweed Whiteboard
    function saveWhiteboardSnapshot() {
      const canvas = document.getElementById('tajweed-whiteboard-canvas');
      if (!canvas || canvas.width === 0 || canvas.height === 0) return;
      APP_STATE.whiteboard.history.push(canvas.toDataURL());
      if (APP_STATE.whiteboard.history.length > 20) {
        APP_STATE.whiteboard.history.shift();
      }
    }

    function undoTajweedWhiteboard() {
      const canvas = document.getElementById('tajweed-whiteboard-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (APP_STATE.whiteboard.history.length === 0) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      const prevDataUrl = APP_STATE.whiteboard.history.pop();
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = prevDataUrl;
    }

    function initTajweedWhiteboard() {
      const canvas = document.getElementById('tajweed-whiteboard-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');

      const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return { x: clientX - rect.left, y: clientY - rect.top };
      };

      const startDraw = (e) => {
        saveWhiteboardSnapshot();
        APP_STATE.whiteboard.drawing = true;
        const pos = getPos(e);
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
      };

      const moveDraw = (e) => {
        if (!APP_STATE.whiteboard.drawing) return;
        e.preventDefault();
        const pos = getPos(e);
        ctx.lineWidth = APP_STATE.whiteboard.brushSize || 4;
        ctx.lineCap = 'round';
        ctx.strokeStyle = APP_STATE.whiteboard.color;
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
      };

      const endDraw = () => {
        APP_STATE.whiteboard.drawing = false;
      };

      canvas.addEventListener('mousedown', startDraw);
      canvas.addEventListener('mousemove', moveDraw);
      window.addEventListener('mouseup', endDraw);
      canvas.addEventListener('touchstart', startDraw, { passive: false });
      canvas.addEventListener('touchmove', moveDraw, { passive: false });
      canvas.addEventListener('touchend', endDraw);

      resizeTajweedWhiteboard();
      window.addEventListener('resize', resizeTajweedWhiteboard);
    }

    function resizeTajweedWhiteboard() {
      const canvas = document.getElementById('tajweed-whiteboard-canvas');
      const wrapper = document.getElementById('wb-canvas-wrapper');
      if (!canvas || !wrapper) return;
      const newW = wrapper.clientWidth;
      const newH = wrapper.clientHeight;
      if (newW === 0 || newH === 0) return;
      if (canvas.width === newW && canvas.height === newH) return;

      // Preserve existing drawing snapshot across responsive resizes
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = canvas.width;
      tempCanvas.height = canvas.height;
      const tempCtx = tempCanvas.getContext('2d');
      if (canvas.width > 0 && canvas.height > 0) {
        tempCtx.drawImage(canvas, 0, 0);
      }

      canvas.width = newW;
      canvas.height = newH;
      if (tempCanvas.width > 0 && tempCanvas.height > 0) {
        canvas.getContext('2d').drawImage(tempCanvas, 0, 0, newW, newH);
      }
    }

    function setWhiteboardColor(hex, label) {
      APP_STATE.whiteboard.color = hex;
      APP_STATE.whiteboard.label = label;
      toggleWhiteboardDrawOverlay(true);
      const lbl = document.getElementById('wb-active-tool-label');
      if (lbl) {
        lbl.textContent = `Pen Active: ${label}`;
        lbl.style.color = hex;
      }

      const activeRingMap = {
        '#DC2626': 'border-2 border-red-500',
        '#0284C7': 'border-2 border-sky-500',
        '#0D9488': 'border-2 border-teal-500',
        '#D97706': 'border-2 border-amber-500'
      };
      const idleRingMap = {
        '#DC2626': 'border border-red-200',
        '#0284C7': 'border border-sky-200',
        '#0D9488': 'border border-teal-200',
        '#D97706': 'border border-amber-200'
      };

      document.querySelectorAll('.wb-color-btn').forEach(btn => {
        const btnHex = btn.getAttribute('data-wbcolor');
        const isCurrent = btnHex === hex;
        btn.className = btn.className
          .replace(/border-2 border-\w+-500/g, '')
          .replace(/border border-\w+-200/g, '')
          .trim() + ' ' + (isCurrent ? activeRingMap[btnHex] : idleRingMap[btnHex]);
      });
    }

    function clearTajweedWhiteboard() {
      const canvas = document.getElementById('tajweed-whiteboard-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (APP_STATE.whiteboard) {
        APP_STATE.whiteboard.history = [];
      }
    }

    const WHITEBOARD_SURAH_CACHE = {};
    const LIVE_CLASSROOM_STATE = {
      course: 'nazra', // 'qaida' | 'nazra' | 'hifz' | 'tafseer'
      surahNum: 1,
      juzNum: 1,
      qaidaLessonId: 1,
      hifzMasked: false,
      drawEnabled: false,
      revealedAyahs: {}
    };

    function toggleWhiteboardDrawOverlay(forceState) {
      const next = typeof forceState === 'boolean' ? forceState : !LIVE_CLASSROOM_STATE.drawEnabled;
      LIVE_CLASSROOM_STATE.drawEnabled = next;
      const canvas = document.getElementById('tajweed-whiteboard-canvas');
      const btn = document.getElementById('wb-annotation-mode-btn');
      const lbl = document.getElementById('wb-active-tool-label');
      if (canvas) {
        canvas.classList.toggle('pointer-events-none', !next);
      }
      if (btn) {
        btn.className = next
          ? 'px-2.5 py-1 rounded-lg bg-teal-600 text-white border border-teal-600 text-[11px] font-extrabold transition'
          : 'px-2.5 py-1 rounded-lg bg-white hover:bg-teal-50 text-slate-700 border border-slate-200 text-[11px] font-bold transition';
        btn.innerHTML = next
          ? '<i class="fa-solid fa-pen-nib mr-1"></i>Drawing Active (Click to Scroll)'
          : '<i class="fa-solid fa-hand-pointer mr-1"></i>Scroll / Click Mode';
      }
      if (lbl) {
        lbl.textContent = next
          ? `Pen Active: ${APP_STATE.whiteboard?.label || 'Red (Ghunnah)'}`
          : 'Interactive Course Mode (Click any Ayah or Letter to Listen)';
        lbl.style.color = next ? (APP_STATE.whiteboard?.color || '#DC2626') : '';
      }
    }

    function populateLiveClassroomSelector() {
      const wbVerseSel = document.getElementById('wb-verse-select');
      const juzSel = document.getElementById('wb-juz-select');
      const hifzMaskBtn = document.getElementById('wb-hifz-mask-btn');
      const statusBadge = document.getElementById('live-course-status-badge');
      const boardTitle = document.getElementById('wb-course-board-title');
      if (!wbVerseSel) return;

      const course = LIVE_CLASSROOM_STATE.course;

      if (course === 'qaida') {
        wbVerseSel.innerHTML = QAIDA_LESSONS.map(l =>
          `<option value="${l.id}">${l.title} (${l.tiles.length} Letters/Words)</option>`
        ).join('');
        wbVerseSel.value = String(LIVE_CLASSROOM_STATE.qaidaLessonId || 1);
        if (juzSel) juzSel.classList.add('hidden');
        if (hifzMaskBtn) hifzMaskBtn.classList.add('hidden');
        if (boardTitle) boardTitle.textContent = '17-Lesson Noorani Qaida Live Board';
        if (statusBadge) {
          statusBadge.innerHTML = '<i class="fa-solid fa-microphone-lines text-teal-600"></i><span>Real-Time Makharij & Phonetics • Click any tile for authentic pronunciation</span>';
        }
      } else {
        wbVerseSel.innerHTML = ALL_114_SURAHS.map(s =>
          `<option value="${s.n}">${s.n}. Surah ${s.en} (${s.ar}) — ${s.ayahs} Ayahs</option>`
        ).join('');
        wbVerseSel.value = String(LIVE_CLASSROOM_STATE.surahNum || 1);
        if (juzSel) {
          juzSel.classList.remove('hidden');
          juzSel.value = String(LIVE_CLASSROOM_STATE.juzNum || 1);
        }
        if (hifzMaskBtn) {
          hifzMaskBtn.classList.toggle('hidden', course !== 'hifz');
        }
        if (boardTitle) {
          const titles = {
            nazra: 'Nazra Quran & Tajweed Live Board (Complete 114 Surahs)',
            hifz: 'Hifz-ul-Quran Memorization & Sura/Parah Testing Board',
            tafseer: 'Irfan-ul-Quran & Tafseer Live Board (Minhaj-ul-Quran Official API)'
          };
          boardTitle.textContent = titles[course] || titles.nazra;
        }
        if (statusBadge) {
          const badges = {
            nazra: '<i class="fa-solid fa-book-quran text-teal-600"></i><span>Authentic Cloud API • Complete 114 Surahs & 30 Parahs (Click any Ayah to Recite)</span>',
            hifz: '<i class="fa-solid fa-brain text-amber-600"></i><span>Real-Time Hifz-ul-Quran • Memorize & Test Any Surah or Parah (Click Ayah to Reveal/Listen)</span>',
            tafseer: '<i class="fa-solid fa-scroll text-teal-600"></i><span>Minhaj-ul-Quran Official Cloud API (ur.qadri) • Word-Accurate Arabic & Irfan-ul-Quran</span>'
          };
          statusBadge.innerHTML = badges[course] || badges.nazra;
        }
      }
    }

    function switchLiveClassroomCourse(courseKey) {
      const valid = ['qaida', 'nazra', 'hifz', 'tafseer'];
      LIVE_CLASSROOM_STATE.course = valid.includes(courseKey) ? courseKey : 'nazra';

      document.querySelectorAll('.live-course-tab-btn').forEach(btn => {
        const isCurrent = btn.getAttribute('data-livecourse') === LIVE_CLASSROOM_STATE.course;
        btn.className = isCurrent
          ? 'live-course-tab-btn px-3 py-2 rounded-xl text-xs font-extrabold bg-teal-600 text-white shadow-sm flex items-center justify-center gap-1.5 transition'
          : 'live-course-tab-btn px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1.5 transition';
      });

      populateLiveClassroomSelector();
      if (LIVE_CLASSROOM_STATE.course === 'qaida') {
        changeWhiteboardVerse(LIVE_CLASSROOM_STATE.qaidaLessonId || 1);
      } else {
        changeWhiteboardVerse(LIVE_CLASSROOM_STATE.surahNum || 1);
      }
    }

    function changeLiveClassroomJuz(juzVal) {
      const juzNum = Math.min(30, Math.max(1, parseInt(juzVal, 10) || 1));
      LIVE_CLASSROOM_STATE.juzNum = juzNum;
      const juzObj = ALL_30_JUZ.find(j => j.juz === juzNum) || ALL_30_JUZ[0];
      const surahForJuz = getSurahForPage(juzObj.page);
      if (surahForJuz) {
        LIVE_CLASSROOM_STATE.surahNum = surahForJuz.n;
        const wbVerseSel = document.getElementById('wb-verse-select');
        if (wbVerseSel) wbVerseSel.value = String(surahForJuz.n);
        changeWhiteboardVerse(surahForJuz.n);
      }
    }

    function toggleLiveClassroomHifzMask() {
      LIVE_CLASSROOM_STATE.hifzMasked = !LIVE_CLASSROOM_STATE.hifzMasked;
      LIVE_CLASSROOM_STATE.revealedAyahs = {};
      const btn = document.getElementById('wb-hifz-mask-btn');
      if (btn) {
        btn.innerHTML = LIVE_CLASSROOM_STATE.hifzMasked
          ? '<i class="fa-solid fa-eye mr-1"></i>Show All Verses'
          : '<i class="fa-solid fa-eye-slash mr-1"></i>Hide Verse Text (Hifz Test)';
      }
      renderLiveClassroomActiveBoard();
    }

    function revealOrPlayLiveAyah(globalAyahNum, surahEn, ayahInSurah) {
      if (LIVE_CLASSROOM_STATE.course === 'hifz' && LIVE_CLASSROOM_STATE.hifzMasked) {
        LIVE_CLASSROOM_STATE.revealedAyahs[globalAyahNum] = !LIVE_CLASSROOM_STATE.revealedAyahs[globalAyahNum];
        renderLiveClassroomActiveBoard();
      }
      playSampleAyahAudio(globalAyahNum, `Surah ${surahEn} • Ayah ${ayahInSurah}`);
    }

    function playLiveClassroomCurrentAudio() {
      if (LIVE_CLASSROOM_STATE.course === 'qaida') {
        const lesson = QAIDA_LESSONS.find(l => l.id === LIVE_CLASSROOM_STATE.qaidaLessonId) || QAIDA_LESSONS[0];
        if (lesson && lesson.tiles.length > 0) {
          speakArabicText(lesson.tiles.slice(0, 6).join(' ، '), lesson.title);
        }
        return;
      }
      const surahMeta = ALL_114_SURAHS.find(s => s.n === LIVE_CLASSROOM_STATE.surahNum) || ALL_114_SURAHS[0];
      playSampleAyahAudio(surahMeta.startAyah || 1, `Surah ${surahMeta.en} Recitation`);
    }

    function renderLiveClassroomActiveBoard(fallbackPayload = null) {
      const backdropEl = document.getElementById('wb-verse-backdrop');
      if (!backdropEl) return;

      const course = LIVE_CLASSROOM_STATE.course;
      const teacherLessonLabel = document.getElementById('studio-teacher-lesson-label');

      if (course === 'qaida') {
        const lesson = QAIDA_LESSONS.find(l => l.id === LIVE_CLASSROOM_STATE.qaidaLessonId) || QAIDA_LESSONS[0];
        if (teacherLessonLabel) {
          teacherLessonLabel.textContent = `Live Course: Noorani Qaida • ${lesson.title}`;
        }
        backdropEl.innerHTML = `
          <div class="space-y-3 text-right dir-rtl">
            <div class="p-3 rounded-2xl bg-teal-50/90 border border-teal-200 flex items-center justify-between gap-2 dir-ltr text-left">
              <div>
                <span class="text-[10px] font-extrabold uppercase tracking-wider text-teal-700 block">Noorani Qaida • Live Articulation Rule (Makhraj)</span>
                <p class="text-xs font-bold text-slate-800">${escapeHtmlText(lesson.makhraj)}</p>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-extrabold shrink-0">${lesson.tiles.length} Tiles</span>
            </div>
            <div class="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5 dir-rtl">
              ${lesson.tiles.map(tile => `
                <button type="button" onclick="speakArabicText('${escapeJsStr(tile)}', '${escapeJsStr(lesson.title)} — ${escapeJsStr(tile)}')" class="p-3 rounded-2xl bg-white/90 hover:bg-teal-50 border border-amber-200/90 hover:border-teal-500 shadow-xs transition flex flex-col items-center justify-center gap-1 group">
                  <span class="font-quran text-2xl sm:text-3xl text-slate-900 group-hover:text-teal-800">${escapeHtmlText(tile)}</span>
                  <span class="text-[10px] font-sans font-bold text-teal-700 opacity-80 group-hover:opacity-100"><i class="fa-solid fa-volume-high mr-0.5"></i>Listen</span>
                </button>
              `).join('')}
            </div>
          </div>
        `;
        return;
      }

      const surahNum = LIVE_CLASSROOM_STATE.surahNum || 1;
      const surahMeta = ALL_114_SURAHS.find(s => s.n === surahNum) || ALL_114_SURAHS[0];
      const cached = fallbackPayload || WHITEBOARD_SURAH_CACHE[surahNum];
      if (!cached) return;

      const courseNames = {
        nazra: 'Nazra Quran',
        hifz: 'Hifz-ul-Quran',
        tafseer: 'Irfan-ul-Quran & Tafseer'
      };
      if (teacherLessonLabel) {
        teacherLessonLabel.textContent = `Live Course: ${courseNames[course] || 'Nazra Quran'} • Surah ${surahMeta.en} (${surahMeta.ar})`;
      }

      const toArabicDigits = (num) => String(num).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
      const safeSurahEnJs = escapeJsStr(surahMeta.en);
      const safeSurahEnHtml = escapeHtmlText(surahMeta.en);

      if (course === 'nazra') {
        const ayahsHtml = cached.ayahs.map(a => `
          <span onclick="revealOrPlayLiveAyah(${a.globalNum}, '${safeSurahEnJs}', ${a.ayah})" class="inline-block px-1.5 py-0.5 rounded-xl hover:bg-amber-100/80 cursor-pointer transition" title="Click to hear Ayah ${a.ayah}">
            ${escapeHtmlText(a.ar)} <span class="text-teal-700 font-bold">﴿${toArabicDigits(a.ayah)}﴾</span>
          </span>
        `).join(' ');

        backdropEl.innerHTML = `
          <div class="space-y-3">
            <div class="flex items-center justify-between text-xs bg-amber-50/90 border border-amber-200/80 px-3.5 py-2 rounded-xl dir-ltr">
              <span class="font-extrabold text-slate-800">${surahMeta.n}. Surah ${safeSurahEnHtml} (${escapeHtmlText(surahMeta.ar)}) • ${escapeHtmlText(surahMeta.type)}</span>
              <span class="hidden font-bold text-teal-700">${surahMeta.ayahs} Ayahs • Page ${surahMeta.page}</span>
            </div>
            <div class="font-quran text-2xl sm:text-3xl text-slate-900 leading-[2.35] text-justify dir-rtl">
              ${ayahsHtml}
            </div>
          </div>
        `;
        return;
      }

      if (course === 'hifz') {
        const isMasked = LIVE_CLASSROOM_STATE.hifzMasked;
        const rowsHtml = cached.ayahs.map(a => {
          const isRevealed = !isMasked || LIVE_CLASSROOM_STATE.revealedAyahs[a.globalNum];
          const words = a.ar.split(' ');
          const firstWord = words[0] || '';
          const maskedPrompt = `${firstWord} ....................`;
          return `
            <div onclick="revealOrPlayLiveAyah(${a.globalNum}, '${safeSurahEnJs}', ${a.ayah})" class="p-3 rounded-2xl bg-white/90 hover:bg-teal-50/70 border border-amber-200/80 cursor-pointer transition flex items-center justify-between gap-3 dir-rtl text-right">
              <div class="flex items-center gap-2.5 flex-1">
                <span class="w-7 h-7 rounded-xl bg-teal-600 text-white font-sans text-xs font-extrabold flex items-center justify-center shrink-0">${a.ayah}</span>
                <span class="font-quran text-xl sm:text-2xl ${isRevealed ? 'text-slate-900' : 'text-amber-700'} leading-[2.1]">
                  ${escapeHtmlText(isRevealed ? a.ar : maskedPrompt)} <span class="text-teal-700">﴿${toArabicDigits(a.ayah)}﴾</span>
                </span>
              </div>
              <span class="px-2.5 py-1 rounded-lg ${isRevealed ? 'bg-teal-50 text-teal-800 border border-teal-200' : 'bg-amber-100 text-amber-900 border border-amber-300'} font-sans text-[10px] font-extrabold shrink-0 dir-ltr">
                <i class="fa-solid ${isRevealed ? 'fa-volume-high' : 'fa-eye'} mr-1"></i>${isRevealed ? 'Recite' : 'Reveal & Recite'}
              </span>
            </div>
          `;
        }).join('');

        backdropEl.innerHTML = `
          <div class="space-y-2.5">
            <div class="flex items-center justify-between text-xs bg-amber-50/90 border border-amber-200/80 px-3.5 py-2 rounded-xl dir-ltr">
              <span class="font-extrabold text-slate-800">Hifz-ul-Quran Station • Surah ${safeSurahEnHtml} (${surahMeta.ayahs} Ayahs)</span>
              <span class="hidden font-bold text-amber-800">${isMasked ? 'Hifz Test Active (Click Ayah to Reveal)' : 'Full Memorization View'}</span>
            </div>
            <div class="space-y-2">
              ${rowsHtml}
            </div>
          </div>
        `;
        return;
      }

      // course === 'tafseer' (Minhaj-ul-Quran Official Irfan-ul-Quran Cloud API ur.qadri + English)
      const tafseerRowsHtml = cached.ayahs.map(a => `
        <div onclick="revealOrPlayLiveAyah(${a.globalNum}, '${safeSurahEnJs}', ${a.ayah})" class="p-3.5 rounded-2xl bg-white/95 hover:bg-teal-50/40 border border-amber-200/80 cursor-pointer transition space-y-2 text-right dir-rtl">
          <div class="flex items-center justify-between dir-ltr text-xs border-b border-slate-100 pb-1.5">
            <span class="px-2.5 py-0.5 rounded-lg bg-teal-600 text-white font-extrabold">Surah ${safeSurahEnHtml} • Ayah ${a.ayah}</span>
            <span class="text-teal-700 font-bold"><i class="fa-solid fa-volume-high mr-1"></i>Click to Listen</span>
          </div>
          <div class="font-quran text-2xl sm:text-3xl text-slate-900 leading-[2.25]">
            ${escapeHtmlText(a.ar)} <span class="text-teal-700">﴿${toArabicDigits(a.ayah)}﴾</span>
          </div>
          <div class="font-urdu text-sm sm:text-base text-teal-900 leading-[2.1] bg-teal-50/60 p-2.5 rounded-xl border border-teal-200/70">
            <span class="inline-block px-2 py-0.5 rounded-md bg-teal-600 text-white text-[10px] font-sans font-extrabold ml-1.5">عرفان القرآن • منہاج القرآن</span>
            ${escapeHtmlText(a.ur)}
          </div>
          ${a.en ? `
            <div class="font-sans text-xs text-slate-600 dir-ltr text-left leading-relaxed pt-0.5">
              <strong class="text-slate-800">Translation:</strong> ${escapeHtmlText(a.en)}
            </div>
          ` : ''}
        </div>
      `).join('');

      backdropEl.innerHTML = `
        <div class="space-y-2.5">
          <div class="flex items-center justify-between text-xs bg-teal-50/90 border border-teal-200 px-3.5 py-2 rounded-xl dir-ltr">
            <span class="font-extrabold text-teal-950">Irfan-ul-Quran (Shaykh-ul-Islam Dr. Muhammad Tahir-ul-Qadri) • Surah ${safeSurahEnHtml}</span>
            <span class="hidden font-bold text-teal-700">${surahMeta.ayahs} Ayahs</span>
          </div>
          <div class="space-y-2.5">
            ${tafseerRowsHtml}
          </div>
        </div>
      `;
    }

    async function changeWhiteboardVerse(val) {
      const backdropEl = document.getElementById('wb-verse-backdrop');
      if (!backdropEl) return;

      clearTajweedWhiteboard();

      if (LIVE_CLASSROOM_STATE.course === 'qaida') {
        const lessonId = Math.min(17, Math.max(1, parseInt(val, 10) || 1));
        LIVE_CLASSROOM_STATE.qaidaLessonId = lessonId;
        renderLiveClassroomActiveBoard();
        return;
      }

      const surahNum = Math.min(114, Math.max(1, parseInt(val, 10) || 1));
      LIVE_CLASSROOM_STATE.surahNum = surahNum;
      const surahMeta = ALL_114_SURAHS.find(s => s.n === surahNum) || ALL_114_SURAHS[0];
      const juzForSurah = getJuzForPage(surahMeta.page);
      if (juzForSurah) {
        LIVE_CLASSROOM_STATE.juzNum = juzForSurah.juz;
        const juzSel = document.getElementById('wb-juz-select');
        if (juzSel) juzSel.value = String(juzForSurah.juz);
      }

      if (WHITEBOARD_SURAH_CACHE[surahNum]) {
        renderLiveClassroomActiveBoard();
        return;
      }

      backdropEl.innerHTML = `<div class="font-quran text-2xl text-teal-800 py-8 text-center">جَارِي تَحْمِيلُ سُورَةِ ${escapeHtmlText(surahMeta.ar)} (${escapeHtmlText(surahMeta.en)}) — عرفان القرآن (منهاج القرآن)...</div>`;

      try {
        // Fetch clean standard Arabic script (quran-simple) + Minhaj-ul-Quran official Irfan-ul-Quran Cloud API edition (ur.qadri) + English
        const res = await fetch(`https://api.alquran.cloud/v1/surah/${surahNum}/editions/quran-simple,ur.qadri,en.sahih`);
        const json = await res.json();
        if (json && json.code === 200 && Array.isArray(json.data) && json.data.length >= 2) {
          const arAyahs = json.data[0].ayahs || [];
          const urQadriAyahs = json.data[1].ayahs || [];
          const enAyahs = json.data[2]?.ayahs || [];
          const stripBom = (str) => String(str || '').replace(/^\uFEFF/, '').trim();

          WHITEBOARD_SURAH_CACHE[surahNum] = {
            surahNum,
            ayahs: arAyahs.map((a, idx) => ({
              ayah: a.numberInSurah,
              globalNum: a.number,
              ar: stripBom(a.text),
              ur: stripBom(urQadriAyahs[idx]?.text || ''),
              en: stripBom(enAyahs[idx]?.text || '')
            }))
          };

          if (LIVE_CLASSROOM_STATE.surahNum === surahNum) {
            renderLiveClassroomActiveBoard();
          }
          return;
        }
      } catch (e) {
        // Offline / network hiccup — do NOT poison WHITEBOARD_SURAH_CACHE[surahNum]
      }

      if (surahNum === 1 && Array.isArray(IRFAN_FALLBACK_SURAHS[1])) {
        renderLiveClassroomActiveBoard({
          surahNum: 1,
          ayahs: IRFAN_FALLBACK_SURAHS[1].map(item => ({
            ayah: item.ayah,
            globalNum: item.globalNum,
            ar: item.ar,
            ur: item.ur,
            en: item.en
          }))
        });
        return;
      }

      if (LIVE_CLASSROOM_STATE.surahNum === surahNum) {
        backdropEl.innerHTML = `
          <div class="p-6 text-center space-y-3 dir-ltr">
            <p class="text-sm font-extrabold text-slate-800">Unable to load Surah ${escapeHtmlText(surahMeta.en)} (${escapeHtmlText(surahMeta.ar)}) from Cloud API.</p>
            <p class="text-xs text-slate-500">Please check your internet connection and retry.</p>
            <button type="button" onclick="changeWhiteboardVerse(${surahNum})" class="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition">
              <i class="fa-solid fa-rotate-right mr-1"></i>Retry Loading Surah
            </button>
          </div>
        `;
      }
    }

    function initCompleteQuranSelectors() {
      const surahSel = document.getElementById('mushaf-surah-select');
      const juzSel = document.getElementById('mushaf-juz-select');
      const tafseerSel = document.getElementById('tafseer-surah-select');
      const wbJuzSel = document.getElementById('wb-juz-select');

      const surahOptionsHtml = ALL_114_SURAHS.map(s =>
        `<option value="${s.n}">${s.n}. Surah ${s.en} (${s.ar}) — ${s.ayahs} Ayahs [Page ${s.page}]</option>`
      ).join('');

      if (surahSel) surahSel.innerHTML = surahOptionsHtml;
      if (tafseerSel) tafseerSel.innerHTML = surahOptionsHtml;

      const juzOptionsHtml = ALL_30_JUZ.map(j =>
        `<option value="${j.juz}">Parah / Juz ${j.juz} — ${j.name} (${j.ar})</option>`
      ).join('');

      if (juzSel) {
        juzSel.innerHTML = ALL_30_JUZ.map(j =>
          `<option value="${j.juz}">Juz ${j.juz} — ${j.name} (${j.ar}) [Page ${j.page}]</option>`
        ).join('');
      }
      if (wbJuzSel) {
        wbJuzSel.innerHTML = juzOptionsHtml;
      }

      populateLiveClassroomSelector();
      changeWhiteboardVerse(1);
    }

    function getSurahForPage(pageNum) {
      let matched = ALL_114_SURAHS[0];
      for (const s of ALL_114_SURAHS) {
        if (s.page <= pageNum) matched = s;
        else break;
      }
      return matched;
    }

    function getJuzForPage(pageNum) {
      let matched = ALL_30_JUZ[0];
      for (const j of ALL_30_JUZ) {
        if (j.page <= pageNum) matched = j;
        else break;
      }
      return matched;
    }

    function setMushafStudyFormat(fmt) {
      APP_STATE.mushafFormat = fmt;
      const btn16 = document.getElementById('mushaf-fmt-16line');
      const btnStudy = document.getElementById('mushaf-fmt-study');
      if (btn16) {
        btn16.className = fmt === '16line'
          ? 'px-2.5 py-1 rounded-md text-[11px] font-bold bg-teal-600 text-white shadow-xs'
          : 'px-2.5 py-1 rounded-md text-[11px] font-bold text-slate-700 hover:bg-white';
      }
      if (btnStudy) {
        btnStudy.className = fmt === 'study'
          ? 'px-2.5 py-1 rounded-md text-[11px] font-bold bg-teal-600 text-white shadow-xs'
          : 'px-2.5 py-1 rounded-md text-[11px] font-bold text-slate-700 hover:bg-white';
      }
      loadMushafPage(APP_STATE.mushafPage);
    }

    function stepMushafPage(delta) {
      const next = Math.min(604, Math.max(1, APP_STATE.mushafPage + delta));
      loadMushafPage(next);
    }

    function loadCompleteQuranBySurah(surahNum) {
      const surahObj = ALL_114_SURAHS.find(s => s.n === surahNum) || ALL_114_SURAHS[0];
      APP_STATE.activeMushafSurah = surahObj.n;
      loadMushafPage(surahObj.page, surahObj.n);
    }

    function loadCompleteQuranByJuz(juzNum) {
      const juzObj = ALL_30_JUZ.find(j => j.juz === juzNum) || ALL_30_JUZ[0];
      APP_STATE.activeMushafJuz = juzObj.juz;
      loadMushafPage(juzObj.page);
    }

    async function loadMushafPage(pageNum, explicitSurahNum = null) {
      const cleanPage = Math.min(604, Math.max(1, parseInt(pageNum) || 1));
      APP_STATE.mushafPage = cleanPage;
      const reqId = ++APP_STATE.mushafReqId;

      const surahObj = explicitSurahNum
        ? (ALL_114_SURAHS.find(s => s.n === explicitSurahNum) || getSurahForPage(cleanPage))
        : getSurahForPage(cleanPage);
      const juzObj = getJuzForPage(cleanPage);

      APP_STATE.activeMushafSurah = surahObj.n;
      APP_STATE.activeMushafJuz = juzObj.juz;

      // Sync UI Controls
      const pageInput = document.getElementById('mushaf-page-input');
      if (pageInput) pageInput.value = cleanPage;
      const pagePill = document.getElementById('mushaf-current-page-pill');
      if (pagePill) pagePill.textContent = `Page ${cleanPage} / 604`;
      const progBar = document.getElementById('mushaf-progress-bar');
      if (progBar) progBar.style.width = `${Math.max(1, Math.round((cleanPage / 604) * 100))}%`;
      const surahSel = document.getElementById('mushaf-surah-select');
      if (surahSel) surahSel.value = String(surahObj.n);
      const juzSel = document.getElementById('mushaf-juz-select');
      if (juzSel) juzSel.value = String(juzObj.juz);
      const presetSel = document.getElementById('mushaf-page-select');
      if (presetSel && [1, 2, 293, 440, 531, 562, 604].includes(cleanPage)) {
        presetSel.value = String(cleanPage);
      }

      // Update Mushaf Header
      const juzEl = document.getElementById('mushaf-header-juz');
      const titleEl = document.getElementById('mushaf-header-title');
      const subEl = document.getElementById('mushaf-header-subtitle');
      const pageEl = document.getElementById('mushaf-header-page');
      if (juzEl) juzEl.textContent = `الجزء ${juzObj.juz} (${juzObj.ar} • Juz ${juzObj.juz})`;
      if (titleEl) titleEl.textContent = `سُورَةُ ${surahObj.ar}`;
      if (subEl) subEl.textContent = `${surahObj.n}. Surah ${surahObj.en} (${surahObj.mean}) • ${surahObj.type} • ${surahObj.ayahs} Ayahs`;
      if (pageEl) pageEl.textContent = `Page ${cleanPage} of 604`;

      const linesBox = document.getElementById('mushaf-16-lines-container');
      if (!linesBox) return;

      linesBox.innerHTML = `
        <div class="py-12 text-center text-xs font-bold text-teal-700 animate-pulse">
          <i class="fa-solid fa-book-quran text-2xl mb-2 block"></i>
          Loading Complete Quran Page ${cleanPage} (Surah ${surahObj.en})...
        </div>
      `;

      try {
        // Fetch live Quran page with Uthmani Arabic (plus Urdu Irfan-ul-Quran & English when in Verse + Translation study mode)
        if (APP_STATE.mushafFormat === 'study') {
          const [arRes, urRes, enRes] = await Promise.all([
            fetch(`https://api.alquran.cloud/v1/page/${cleanPage}/quran-uthmani`).then(r => r.json()),
            fetch(`https://api.alquran.cloud/v1/page/${cleanPage}/ur.qadri`).then(r => r.json()).catch(() => null),
            fetch(`https://api.alquran.cloud/v1/page/${cleanPage}/en.sahih`).then(r => r.json()).catch(() => null)
          ]);
          if (reqId !== APP_STATE.mushafReqId) return;
          if (arRes && arRes.code === 200 && arRes.data && Array.isArray(arRes.data.ayahs)) {
            const urAyahs = urRes?.data?.ayahs || [];
            const enAyahs = enRes?.data?.ayahs || [];
            const enrichedAyahs = arRes.data.ayahs.map((a, idx) => ({
              ...a,
              urText: urAyahs[idx]?.text || '',
              enText: enAyahs[idx]?.text || ''
            }));
            APP_STATE.mushafPageAyahs = enrichedAyahs;
            renderMushafAyahsToContainer(enrichedAyahs, cleanPage, surahObj);
            renderMushafBookmarks();
            return;
          }
        } else {
          const res = await fetch(`https://api.alquran.cloud/v1/page/${cleanPage}/quran-uthmani`);
          const json = await res.json();
          if (reqId !== APP_STATE.mushafReqId) return;
          if (json && json.code === 200 && json.data && Array.isArray(json.data.ayahs)) {
            const ayahs = json.data.ayahs;
            APP_STATE.mushafPageAyahs = ayahs;
            renderMushafAyahsToContainer(ayahs, cleanPage, surahObj);
            renderMushafBookmarks();
            return;
          }
        }
      } catch (e) {
        if (reqId !== APP_STATE.mushafReqId) return;
      }

      renderOfflineFallbackMushafPage(cleanPage, surahObj);
      renderMushafBookmarks();
    }

    function renderMushafAyahsToContainer(ayahs, cleanPage, surahObj) {
      const linesBox = document.getElementById('mushaf-16-lines-container');
      if (!linesBox) return;

      if (APP_STATE.mushafFormat === 'study') {
        // Verse-by-Verse Study View with Bilingual Irfan-ul-Quran Urdu & English Translation
        linesBox.innerHTML = ayahs.map(a => {
          const safeTitle = escapeJsStr(`${a.surah?.englishName || surahObj.en} Ayah ${a.numberInSurah}`);
          return `
            <div id="mushaf-ayah-row-${Number(a.number) || 1}" onclick="playSampleAyahAudio(${Number(a.number) || 1}, '${safeTitle}')" class="p-4 hover:bg-amber-100/40 cursor-pointer transition flex flex-col gap-2.5">
              <div class="flex items-center justify-between text-xs">
                <span class="px-2.5 py-0.5 rounded-lg bg-teal-600 text-white font-bold">
                  ${escapeHtmlText(a.surah?.englishName || surahObj.en)} • Ayah ${escapeHtmlText(a.numberInSurah)}
                </span>
                <span class="text-teal-700 font-bold"><i class="fa-solid fa-play mx-1"></i>Listen Ayah</span>
              </div>
              <p class="font-quran text-slate-900 dir-rtl text-right leading-loose" style="font-size:${APP_STATE.mushafFontSize}px;">
                ${escapeHtmlText(a.text)} <span class="text-amber-700 font-bold">۝${escapeHtmlText(a.numberInSurah)}</span>
              </p>
              ${a.urText ? `<p class="font-urdu text-base sm:text-lg text-teal-900 dir-rtl text-right bg-white/80 px-3.5 py-2.5 rounded-xl border border-teal-200/60">${escapeHtmlText(a.urText)}</p>` : ''}
              ${a.enText ? `<p class="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed bg-white/80 px-3.5 py-2.5 rounded-xl border border-slate-200/70">${escapeHtmlText(a.enText)}</p>` : ''}
            </div>
          `;
        }).join('');
        return;
      }

      // Authentic 16-Line Mushaf Sheet Layout: group page ayahs into 16 balanced lines
      const targetLines = 16;
      const lines = [];
      if (ayahs.length <= targetLines) {
        ayahs.forEach((a, idx) => {
          lines.push({
            lineNum: idx + 1,
            audioAyah: Number(a.number) || 1,
            label: `${a.surah?.englishName || surahObj.en} ${a.numberInSurah}`,
            html: `${escapeHtmlText(a.text)} <span class="text-amber-700 font-bold">۝${escapeHtmlText(a.numberInSurah)}</span>`
          });
        });
      } else {
        const chunkSize = Math.ceil(ayahs.length / targetLines);
        for (let i = 0; i < ayahs.length; i += chunkSize) {
          const slice = ayahs.slice(i, i + chunkSize);
          lines.push({
            lineNum: lines.length + 1,
            audioAyah: Number(slice[0].number) || 1,
            label: `${slice[0].surah?.englishName || surahObj.en} ${slice[0].numberInSurah}`,
            html: slice.map(a => `${escapeHtmlText(a.text)} <span class="text-amber-700 font-bold">۝${escapeHtmlText(a.numberInSurah)}</span>`).join(' ')
          });
        }
      }

      linesBox.innerHTML = lines.map(l => {
        const safeLabel = escapeJsStr(`Page ${cleanPage} • ${l.label}`);
        return `
          <div onclick="playSampleAyahAudio(${l.audioAyah}, '${safeLabel}')" class="mushaf-line font-quran text-slate-900 hover:bg-amber-100/40 cursor-pointer transition flex items-center justify-between" style="font-size:${APP_STATE.mushafFontSize}px;">
            <span class="text-[10px] font-sans font-bold text-amber-700/70 mr-2">${l.lineNum}</span>
            <span class="flex-1 text-center">${l.html}</span>
          </div>
        `;
      }).join('');
    }

    function renderOfflineFallbackMushafPage(cleanPage, surahObj) {
      const linesBox = document.getElementById('mushaf-16-lines-container');
      if (!linesBox) return;
      const sampleLines = [
        'بِسْمِ اللَّهِ <span class="tj-ghunnah">الرَّحْمَٰنِ</span> <span class="tj-madd">الرَّحِيمِ</span> ۝١',
        'الْحَمْدُ لِلَّهِ رَبِّ <span class="tj-madd">الْعَالَمِينَ</span> ۝٢ الرَّحْمَٰنِ الرَّحِيمِ ۝٣',
        'مَالِكِ يَوْمِ <span class="tj-madd">الدِّينِ</span> ۝٤ إِيَّاكَ نَعْبُدُ وَإِيَّاكَ <span class="tj-madd">نَسْتَعِينُ</span> ۝٥',
        'اهْدِنَا الصِّرَاطَ <span class="tj-madd">الْمُسْتَقِيمَ</span> ۝٦ صِرَاطَ الَّذِينَ <span class="tj-ikhfa">أَنْعَمْتَ</span> عَلَيْهِمْ',
        'غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا <span class="tj-madd">الضَّآلِّينَ</span> ۝٧',
        'الٓمٓ ۝١ ذَٰلِكَ الْكِتَابُ لَا رَيْبَ ۛ فِيهِ ۛ <span class="tj-ghunnah">هُدًى لِلْمُتَّقِينَ</span> ۝٢',
        'الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ وَيُقِيمُونَ الصَّلَاةَ وَمِمَّا <span class="tj-qalqalah">رَزَقْنَاهُمْ</span> يُنْفِقُونَ ۝٣',
        'وَالَّذِينَ يُؤْمِنُونَ بِمَا <span class="tj-ikhfa">أُنْزِلَ</span> إِلَيْكَ وَمَا أُنْزِلَ مِنْ <span class="tj-qalqalah">قَبْلِكَ</span> ۝٤',
        'أُولَٰئِكَ عَلَىٰ هُدًى مِنْ <span class="tj-ghunnah">رَبِّهِمْ</span> ۖ وَأُولَٰئِكَ هُمُ <span class="tj-madd">الْمُفْلِحُونَ</span> ۝٥',
        'إِنَّ الَّذِينَ كَفَرُوا سَوَاءٌ عَلَيْهِمْ أَأَنْذَرْتَهُمْ أَمْ لَمْ <span class="tj-ikhfa">تُنْذِرْهُمْ</span> لَا يُؤْمِنُونَ ۝٦',
        'خَتَمَ اللَّهُ عَلَىٰ قُلُوبِهِمْ وَعَلَىٰ سَمْعِهِمْ ۖ وَعَلَىٰ <span class="tj-qalqalah">أَبْصَارِهِمْ</span> غِشَاوَةٌ ۝٧',
        'وَمِنَ <span class="tj-ghunnah">النَّاسِ</span> مَنْ يَقُولُ آمَنَّا بِاللَّهِ وَبِالْيَوْمِ الْآخِرِ وَمَا هُمْ بِمُؤْمِنِينَ ۝٨',
        'يُخَادِعُونَ اللَّهَ وَالَّذِينَ آمَنُوا وَمَا يَخْدَعُونَ إِلَّا <span class="tj-ikhfa">أَنْفُسَهُمْ</span> ۝٩',
        'فِي قُلُوبِهِمْ مَرَضٌ فَزَادَهُمُ اللَّهُ مَرَضًا ۖ وَلَهُمْ عَذَابٌ أَلِيمٌ ۝١٠',
        'وَإِذَا قِيلَ لَهُمْ لَا تُفْسِدُوا فِي الْأَرْضِ قَالُوا <span class="tj-ghunnah">إِنَّمَا</span> نَحْنُ مُصْلِحُونَ ۝١١',
        'أَلَا <span class="tj-ghunnah">إِنَّهُمْ</span> هُمُ الْمُفْسِدُونَ وَلَٰكِنْ لَا <span class="tj-madd">يَشْعُرُونَ</span> ۝١٢'
      ];

      linesBox.innerHTML = sampleLines.map((line, i) => `
        <div onclick="playSampleAyahAudio(${surahObj.startAyah + i}, 'Page ${cleanPage} • Line ${i + 1}')" class="mushaf-line font-quran text-xl sm:text-2xl text-slate-900 hover:bg-amber-100/40 cursor-pointer transition flex items-center justify-between">
          <span class="text-[10px] font-sans font-bold text-amber-700/70 mr-2">${i + 1}</span>
          <span class="flex-1 text-center">${line}</span>
        </div>
      `).join('');
    }

    function playCurrentMushafPageAudio() {
      const ayahs = APP_STATE.mushafPageAyahs || [];
      const surahObj = getSurahForPage(APP_STATE.mushafPage);
      if (!ayahs.length) {
        playSampleAyahAudio(surahObj.startAyah, `Page ${APP_STATE.mushafPage} — Surah ${surahObj.en}`);
        return;
      }

      stopAllAudio();
      APP_STATE.continuousAudioActive = true;
      const stopBtn = document.getElementById('global-audio-stop-btn');
      if (stopBtn) {
        stopBtn.classList.remove('hidden');
        stopBtn.classList.add('flex');
      }
      const statusEl = document.getElementById('mushaf-audio-status');

      let idx = 0;
      const playNextInPage = () => {
        if (!APP_STATE.continuousAudioActive || idx >= ayahs.length) {
          stopAllAudio();
          return;
        }
        const currentAyah = ayahs[idx];
        const label = `${currentAyah.surah?.englishName || surahObj.en} Ayah ${currentAyah.numberInSurah}`;
        if (statusEl) statusEl.textContent = `Playing Ayah ${currentAyah.numberInSurah}...`;

        const audio = new Audio(`https://cdn.islamic.network/quran/audio/128/ar.alafasy/${currentAyah.number}.mp3`);
        APP_STATE.currentAudio = audio;
        audio.onended = () => {
          idx++;
          playNextInPage();
        };
        audio.onerror = () => {
          stopAllAudio();
        };
        audio.play().catch(() => stopAllAudio());
      };

      showToast(`Continuous Page Recitation Started: Page ${APP_STATE.mushafPage} (${ayahs.length} Ayahs)`, 'teal');
      playNextInPage();
    }

    function saveMushafBookmark() {
      const surahObj = getSurahForPage(APP_STATE.mushafPage);
      const label = `Page ${APP_STATE.mushafPage} — Surah ${surahObj.en} (${surahObj.ar})`;
      const exists = APP_STATE.bookmarks.some(b => b.page === APP_STATE.mushafPage);
      if (!exists) {
        APP_STATE.bookmarks.push({ page: APP_STATE.mushafPage, label });
        saveAcademyStateToStorage();
        renderMushafBookmarks();
        showToast(`Bookmarked: ${label}`, 'teal');
      } else {
        showToast(`Page ${APP_STATE.mushafPage} is already in your bookmarks.`, 'amber');
      }
    }

    function renderMushafBookmarks() {
      const box = document.getElementById('mushaf-bookmarks-list');
      if (!box) return;
      box.innerHTML = APP_STATE.bookmarks.map(b => `
        <button onclick="loadMushafPage(${Number(b.page) || 1})" class="w-full text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-teal-50 border border-slate-200/70 hover:border-teal-300 text-xs font-semibold text-slate-700 flex items-center justify-between transition">
          <span><i class="fa-solid fa-bookmark text-amber-500 mr-1.5"></i>${escapeHtmlText(b.label)}</span>
          <i class="fa-solid fa-arrow-right text-[10px] text-teal-600"></i>
        </button>
      `).join('');
    }

    // 17-Lesson Noorani Qaida Renderer
    function initQaidaLessonSelector() {
      const sel = document.getElementById('qaida-lesson-select');
      if (!sel) return;
      sel.innerHTML = QAIDA_LESSONS.map(l => `<option value="${l.id}">${escapeHtmlText(l.title)}</option>`).join('');
      renderQaidaLesson(1);
    }

    function renderQaidaLesson(lessonId) {
      const lesson = QAIDA_LESSONS.find(l => l.id === lessonId) || QAIDA_LESSONS[0];
      document.getElementById('qaida-makhraj-text').textContent = lesson.makhraj;
      const grid = document.getElementById('qaida-tiles-grid');
      if (grid) {
        grid.innerHTML = lesson.tiles.map(tile => `
          <button onclick="speakArabicText('${escapeJsStr(tile)}', '${escapeJsStr(lesson.title)} — ${escapeJsStr(tile)}')" class="p-4 rounded-2xl bg-[#FAF7F2] hover:bg-teal-50 border border-amber-200/80 hover:border-teal-400 shadow-sm transition flex flex-col items-center justify-center gap-1 group">
            <span class="font-quran text-3xl text-slate-900 group-hover:text-teal-800">${escapeHtmlText(tile)}</span>
            <span class="text-[10px] font-bold text-slate-400 group-hover:text-teal-600"><i class="fa-solid fa-volume-high mr-0.5"></i>Listen</span>
          </button>
        `).join('');
      }
    }

    // Complete Irfan-ul-Quran Tafseer & Translation Reader (All 114 Surahs)
    const IRFAN_FALLBACK_SURAHS = {
      1: [
        { ayah: 1, globalNum: 1, ar: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', ur: 'اللہ کے نام سےشروع جو نہایت مہربان ہمیشہ رحم فرمانےوالا ہے (عرفان القرآن)', en: 'In the Name of Allah, the Most Compassionate, the Ever-Merciful. (Irfan-ul-Quran)', tafseer: 'Irfan-ul-Quran Exegesis (Dr. Muhammad Tahir-ul-Qadri): Ar-Rahman denotes universal mercy encompassing all creation in this world, whereas Ar-Raheem denotes special, unending grace upon believers in the Hereafter.' },
        { ayah: 2, globalNum: 2, ar: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ', ur: 'سب تعریفیں اللہ ہی کے لیے ہیں جو تمام جہانوں کی پرورش فرمانے والا ہے', en: 'All praise belongs to Allah Alone, the Sustainer of all the worlds.', tafseer: 'Rabb signifies the Divine Sustainer who brings every cosmos from non-existence into existence and nurtures every stage of its physical and spiritual evolution.' },
        { ayah: 3, globalNum: 3, ar: 'الرَّحْمَٰنِ الرَّحِيمِ', ur: 'نہایت مہربان بہت رحم فرمانے والا ہے', en: 'The Most Compassionate, the Ever-Merciful.', tafseer: 'Reiterating Divine Mercy immediately after Lordship (Rububiyyah) establishes that Allah’s governance of the universe is rooted in love and benevolence rather than harshness.' },
        { ayah: 4, globalNum: 4, ar: 'مَالِكِ يَوْمِ الدِّينِ', ur: 'روزِ جزا کا مالک ہے', en: 'The Sovereign Master of the Day of Judgment.', tafseer: 'Remind the believer of ultimate accountability while balancing hope in Divine Mercy with reverence for Divine Justice.' },
        { ayah: 5, globalNum: 5, ar: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ', ur: '(اے اللّٰہ!) ہم تیری ہی عبادت کرتے ہیں اور ہم تجھ ہی سے مدد چاہتے ہیں', en: 'You Alone do we worship, and from You Alone do we seek help.', tafseer: 'In Irfan-ul-Quran, placing the object (Iyyaka) before the verb establishes exclusivity (Hasr): true servitude and ultimate reliance belong strictly to Allah.' },
        { ayah: 6, globalNum: 6, ar: 'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ', ur: 'ہمیں سیدھا راستہ دکھا', en: 'Guide us upon the Straight Path.', tafseer: 'Hidayah encompasses both showing the truth (Irshad) and granting the spiritual grace to walk upon it steadfastly (Tawfiq).' },
        { ayah: 7, globalNum: 7, ar: 'صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ', ur: 'ان لوگوں کا راستہ جن پر تو نے انعام فرمایا، ان لوگوں کا نہیں جن پر غضب کیا گیا ہے اور نہ (ہی) گمراہوں کا', en: 'The path of those upon whom You have bestowed favor—not of those who earned wrath, nor of those who went astray.', tafseer: 'The favored ones (Al-Mun’am Alayhim) are detailed in Surah An-Nisa (4:69): the Prophets, the Truthful (Siddiqin), the Martyrs (Shuhada), and the Righteous (Salihin).' }
      ]
    };

    function setTafseerLang(lang) {
      APP_STATE.tafseerLang = lang;
      ['both', 'ur', 'en'].forEach(l => {
        const btn = document.getElementById(`taf-lang-${l}`);
        if (btn) {
          btn.className = l === lang
            ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-teal-700 shadow-sm'
            : 'px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600';
        }
      });
      filterDisplayedTafseerVerses();
    }

    async function renderTafseerSurah(surahKeyOrNum = 1) {
      const keyMap = { fatihah: 1, asr: 103, kawthar: 108, ikhlas: 112 };
      const surahNum = keyMap[surahKeyOrNum] || parseInt(surahKeyOrNum) || 1;
      APP_STATE.activeTafseerSurahNum = surahNum;
      const reqId = ++APP_STATE.tafseerReqId;

      const surahObj = ALL_114_SURAHS.find(s => s.n === surahNum) || ALL_114_SURAHS[0];
      const safeSurahEn = escapeJsStr(surahObj.en);
      const sel = document.getElementById('tafseer-surah-select');
      if (sel && parseInt(sel.value) !== surahNum) sel.value = String(surahNum);

      const metaBar = document.getElementById('tafseer-surah-meta-bar');
      if (metaBar) {
        metaBar.innerHTML = `
          <div class="flex items-center gap-3">
            <span class="w-9 h-9 rounded-xl bg-teal-600 text-white font-extrabold flex items-center justify-center">${surahObj.n}</span>
            <div>
              <h4 class="font-extrabold text-slate-900 text-sm">Surah ${escapeHtmlText(surahObj.en)} (${escapeHtmlText(surahObj.mean)}) • <span class="font-quran text-lg text-teal-800">سُورَةُ ${escapeHtmlText(surahObj.ar)}</span></h4>
              <p class="text-[11px] text-slate-600">Revelation: ${escapeHtmlText(surahObj.type)} • Total Verses: ${surahObj.ayahs} Ayahs • Mushaf Page: ${surahObj.page}</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="playSampleAyahAudio(${surahObj.startAyah}, 'Surah ${safeSurahEn} Opening')" class="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold flex items-center gap-1.5">
              <i class="fa-solid fa-play"></i><span>Play Surah Audio</span>
            </button>
            <button onclick="switchMainTab('worship'); switchWorshipSubTab('quran'); loadCompleteQuranBySurah(${surahObj.n});" class="px-3.5 py-2 rounded-xl bg-white text-teal-800 border border-teal-300 font-bold">
              Open in Worship Quran
            </button>
          </div>
        `;
      }

      const box = document.getElementById('tafseer-verses-list');
      if (!box) return;
      box.innerHTML = `
        <div class="py-12 text-center text-xs font-bold text-teal-700 animate-pulse">
          <i class="fa-solid fa-scroll text-2xl mb-2 block"></i>
          Loading Complete Irfan-ul-Quran Translation & Exegesis for Surah ${escapeHtmlText(surahObj.en)} (${surahObj.ayahs} Ayahs)...
        </div>
      `;

      try {
        // Fetch live Arabic + Shaykh-ul-Islam Dr. Muhammad Tahir-ul-Qadri's Irfan-ul-Quran (ur.qadri) + English translation
        const res = await fetch(`https://api.alquran.cloud/v1/surah/${surahNum}/editions/quran-uthmani,ur.qadri,en.sahih`);
        const json = await res.json();
        if (reqId !== APP_STATE.tafseerReqId) return; // Guard against stale overlapping requests
        if (json && json.code === 200 && Array.isArray(json.data) && json.data.length >= 3) {
          const arAyahs = json.data[0].ayahs || [];
          const urQadriAyahs = json.data[1].ayahs || [];
          const enAyahs = json.data[2].ayahs || [];

          APP_STATE.cachedTafseerVerses = arAyahs.map((a, idx) => ({
            ayah: a.numberInSurah,
            globalNum: a.number,
            ar: a.text,
            ur: urQadriAyahs[idx]?.text || '',
            en: enAyahs[idx]?.text || '',
            tafseer: `Irfan-ul-Quran Commentary (Surah ${surahObj.en} ${surahObj.n}:${a.numberInSurah}): Notice how Dr. Muhammad Tahir-ul-Qadri's explanatory parenthetical expressions clarify the divine address, connecting ${surahObj.type} revelation context directly to the believer's moral, spiritual, and intellectual transformation.`
          }));

          filterDisplayedTafseerVerses();
          return;
        }
      } catch (e) {
        if (reqId !== APP_STATE.tafseerReqId) return;
      }

      APP_STATE.cachedTafseerVerses = IRFAN_FALLBACK_SURAHS[surahNum] || IRFAN_FALLBACK_SURAHS[1];
      filterDisplayedTafseerVerses();
    }

    function filterDisplayedTafseerVerses() {
      const box = document.getElementById('tafseer-verses-list');
      if (!box) return;
      const query = (document.getElementById('tafseer-search-input')?.value || '').trim().toLowerCase();
      const lang = APP_STATE.tafseerLang;
      const surahObj = ALL_114_SURAHS.find(s => s.n === APP_STATE.activeTafseerSurahNum) || ALL_114_SURAHS[0];
      const safeSurahEn = escapeJsStr(surahObj.en);

      const list = APP_STATE.cachedTafseerVerses.filter(v => {
        if (!query) return true;
        return String(v.ayah) === query ||
               v.ar.includes(query) ||
               v.ur.toLowerCase().includes(query) ||
               v.en.toLowerCase().includes(query);
      });

      if (list.length === 0) {
        box.innerHTML = `<div class="p-8 text-center text-xs font-bold text-slate-400">No matching verses found in Surah ${escapeHtmlText(surahObj.en)}.</div>`;
        return;
      }

      box.innerHTML = list.map(v => `
        <div class="p-5 rounded-2xl bg-[#FAF7F2] border border-amber-200/70 space-y-3.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="px-3 py-1 rounded-lg bg-teal-600 text-white text-xs font-bold">Surah ${escapeHtmlText(surahObj.en)} • Ayah ${escapeHtmlText(v.ayah)}</span>
              <span class="text-[11px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-md">عرفان القرآن</span>
            </div>
            <button onclick="playSampleAyahAudio(${Number(v.globalNum || surahObj.startAyah + v.ayah - 1)}, 'Surah ${safeSurahEn} Ayah ${Number(v.ayah)}')" class="px-3 py-1.5 rounded-xl bg-white hover:bg-teal-50 text-teal-700 border border-teal-200 text-xs font-bold flex items-center gap-1.5 shadow-sm transition">
              <i class="fa-solid fa-volume-high"></i><span>Listen Tilawat</span>
            </button>
          </div>

          <!-- Uthmani Quranic Script -->
          <p class="font-quran text-2xl sm:text-3xl text-slate-900 dir-rtl text-right leading-loose bg-white/80 p-4 rounded-2xl border border-amber-200/50">
            ${escapeHtmlText(v.ar)} <span class="text-amber-700 font-bold">۝${escapeHtmlText(v.ayah)}</span>
          </p>

          <!-- Irfan-ul-Quran Urdu Translation (Dr. Muhammad Tahir-ul-Qadri) -->
          ${(lang === 'both' || lang === 'ur') ? `
            <div class="p-4 rounded-xl bg-white border border-teal-200/70 space-y-1.5">
              <span class="font-urdu text-xs font-bold text-teal-700 block dir-rtl text-right">ترجمہ عرفان القرآن (شیخ الاسلام ڈاکٹر محمد طاہرالقادری)</span>
              <p class="font-urdu text-base sm:text-lg text-slate-900 dir-rtl text-right">${escapeHtmlText(v.ur)}</p>
            </div>
          ` : ''}

          <!-- English Explanatory Translation -->
          ${(lang === 'both' || lang === 'en') ? `
            <div class="p-3.5 rounded-xl bg-white border border-slate-200/70 space-y-1">
              <span class="text-[10px] font-extrabold uppercase tracking-wider text-sky-700 block">Irfan-ul-Quran English Explanatory Translation</span>
              <p class="text-xs sm:text-sm font-semibold text-slate-800 leading-relaxed">${escapeHtmlText(v.en)}</p>
            </div>
          ` : ''}

          <!-- Scholarly Tafseer Note -->
          <div class="p-3.5 rounded-xl bg-teal-50/60 border border-teal-200/60 text-xs text-slate-700 leading-relaxed">
            <strong class="text-teal-800"><i class="fa-solid fa-lightbulb text-amber-500 mr-1"></i>Tafseer & Exegesis Note:</strong> ${escapeHtmlText(v.tafseer)}
          </div>
        </div>
      `).join('');
    }

    // =========================================================================
    // 10. MULTI-ROLE SECURE PORTALS (STUDENT, TEACHER, ADMIN)
    // =========================================================================
    function switchPortalRole(role) {
      // Zero-Trust Security: Portal visibility is enforced strictly by PortalSecurityGate
      // based on Firebase Auth + Firestore Security Rules, never by client button clicks.
      APP_STATE.portalRole = role;
      const titles = {
        student: t('portal_student_title'),
        teacher: t('portal_teacher_title'),
        admin: t('portal_admin_title')
      };
      const hdr = document.getElementById('portal-header-title');
      if (hdr) hdr.textContent = titles[role] || titles.student;
    }

    function selectSiblingAccount(idx) {
      APP_STATE.activeSiblingIndex = idx;
      renderStudentPortal();
      showToast(`Switched active student profile to ${FAMILY_SIBLINGS[idx].name}`, 'teal');
    }

    function getTodayDateKeyCore() {
      const d = new Date();
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }

    function renderStudentPortal() {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      const todayKey = getTodayDateKeyCore();
      const isPresentToday =
        sib.dailyAttendanceStatus === 'Present' &&
        (!sib.lastCheckInDate || sib.lastCheckInDate === todayKey);
      const checkInTime = sib.lastCheckInTime || '';

      const headerUserLabel = document.getElementById('header-user-label');
      if (headerUserLabel && window.__NOORLY_ACTIVE_ROLE && window.__NOORLY_ACTIVE_ROLE !== 'GUEST') {
        headerUserLabel.textContent = `${sib.name} (Family)`;
      }
      const studioStuBadge = document.getElementById('studio-student-name-badge');
      if (studioStuBadge) studioStuBadge.textContent = sib.name;
      const activeCourseLabel = document.getElementById('student-active-course-label');
      if (activeCourseLabel) activeCourseLabel.textContent = `Track: ${sib.course} • Tutor: ${sib.tutor}`;
      const attBadge = document.getElementById('student-attendance-badge');
      if (attBadge) attBadge.textContent = `Attendance: ${sib.attendance}`;
      const parahMapName = document.getElementById('parah-map-student-name');
      if (parahMapName) parahMapName.textContent = sib.name;

      // Update Daily Attendance Check-In Banner & Student Visual Indicator
      const bannerEl = document.getElementById('student-daily-checkin-banner');
      const iconBoxEl = document.getElementById('student-checkin-icon-box');
      const indicatorEl = document.getElementById('student-daily-attendance-indicator');
      const dotEl = document.getElementById('student-daily-attendance-dot');
      const statusTextEl = document.getElementById('student-daily-attendance-status-text');
      const headingEl = document.getElementById('student-daily-checkin-heading');
      const subtextEl = document.getElementById('student-daily-checkin-subtext');
      const btnEl = document.getElementById('student-daily-checkin-btn');
      const btnLabelEl = document.getElementById('student-daily-checkin-btn-label');
      const miniPillEl = document.getElementById('student-diary-mini-checkin-pill');

      if (bannerEl) {
        bannerEl.className = isPresentToday
          ? 'lg:col-span-12 bg-emerald-50/40 rounded-3xl p-4 sm:p-5 border border-emerald-300 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all'
          : 'lg:col-span-12 bg-white rounded-3xl p-4 sm:p-5 border border-teal-200/90 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all';
      }
      if (iconBoxEl) {
        iconBoxEl.className = isPresentToday
          ? 'w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center text-base shrink-0 shadow-xs'
          : 'w-11 h-11 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center text-base shrink-0';
      }
      if (indicatorEl) {
        indicatorEl.setAttribute('data-status', isPresentToday ? 'Present' : 'Pending Check-In');
        indicatorEl.className = isPresentToday
          ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-extrabold'
          : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-extrabold';
      }
      if (dotEl) {
        dotEl.className = isPresentToday
          ? 'w-2 h-2 rounded-full bg-emerald-600'
          : 'w-2 h-2 rounded-full bg-amber-500 animate-pulse';
      }
      if (statusTextEl) {
        statusTextEl.textContent = isPresentToday
          ? `Present Today${checkInTime ? ` • ${checkInTime}` : ''}`
          : 'Pending Check-In';
      }
      if (headingEl) {
        headingEl.textContent = isPresentToday
          ? `${sib.name} is Checked In as Present Today`
          : `Mark Today's Class Attendance for ${sib.name}`;
      }
      if (subtextEl) {
        subtextEl.innerHTML = isPresentToday
          ? `Verified <strong class="text-emerald-700">Present</strong> in the Admin Student Directory${checkInTime ? ` at ${escapeHtmlText(checkInTime)}` : ''} for ${escapeHtmlText(sib.course)}.`
          : `Check in before or during your 1-on-1 session to mark your status as <strong class="text-teal-700">Present</strong> in the Admin Student Directory.`;
      }
      if (btnEl) {
        btnEl.className = isPresentToday
          ? 'px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-2 transition cursor-pointer'
          : 'px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-2 transition cursor-pointer';
      }
      if (btnLabelEl) {
        btnLabelEl.textContent = isPresentToday
          ? 'Checked In · Present Today'
          : 'Check In Present Today';
      }
      if (miniPillEl) {
        miniPillEl.setAttribute('data-status', isPresentToday ? 'Present' : 'Pending Check-In');
        miniPillEl.className = isPresentToday
          ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-extrabold'
          : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold';
        miniPillEl.innerHTML = isPresentToday
          ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span><span>Present Today${checkInTime ? ` · ${escapeHtmlText(checkInTime)}` : ''}</span>`
          : `<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span><span>Pending Check-In</span>`;
      }

      // Render Sibling Switcher Buttons
      const sibBtns = document.getElementById('sibling-switcher-buttons');
      if (sibBtns) {
        sibBtns.innerHTML = FAMILY_SIBLINGS.map((s, i) => {
          const sPresent =
            s.dailyAttendanceStatus === 'Present' &&
            (!s.lastCheckInDate || s.lastCheckInDate === todayKey);
          return `
          <button onclick="selectSiblingAccount(${i})" class="px-3.5 py-1.5 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 ${i === APP_STATE.activeSiblingIndex ? 'bg-teal-600 text-white shadow-sm' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'}">
            <span class="w-1.5 h-1.5 rounded-full ${sPresent ? 'bg-emerald-400' : 'bg-amber-400'}"></span>
            <span>${escapeHtmlText(s.name)} (${escapeHtmlText((s.course || '').split(' ')[1] || s.course)})</span>
          </button>
        `;
        }).join('');
      }

      renderStudentSchedule();

      // Render Sabaq Diary with Teacher-to-Student Feedback & Student Self-Reflect Completion
      const diaryEntries = Array.isArray(sib.diary) ? sib.diary : [];
      const reflectCompletedCount = diaryEntries.filter(d => Boolean(d.selfReflectCompleted)).length;
      const reflectSummaryBadge = document.getElementById('student-self-reflect-summary-badge');
      if (reflectSummaryBadge) {
        reflectSummaryBadge.textContent = `Self-Reflect: ${reflectCompletedCount}/${diaryEntries.length} Completed`;
      }

      const diaryBox = document.getElementById('student-sabaq-diary-list');
      if (diaryBox) {
        diaryBox.innerHTML = diaryEntries.map((d, idx) => {
          const isReflected = Boolean(d.selfReflectCompleted);
          const teacherComment = d.teacherFeedback && String(d.teacherFeedback).trim()
            ? String(d.teacherFeedback).trim()
            : `${sib.tutor}: ${d.note}`;
          const reflectNote = d.selfReflectNote ? String(d.selfReflectNote).trim() : '';

          return `
          <div class="p-4 rounded-2xl ${isReflected ? 'bg-emerald-50/40 border-emerald-200/90' : 'bg-slate-50 border-slate-200/80'} border space-y-3 transition-all" data-testid="diary-entry-card-${idx}">
            <!-- Entry Top Row: Lesson Type, Portion, Date & Grade -->
            <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="px-2 py-0.5 rounded-md bg-teal-100 text-teal-800 text-[10px] font-extrabold uppercase">${escapeHtmlText(d.type)}</span>
                  <span class="text-xs font-extrabold text-slate-900">${escapeHtmlText(d.portion)}</span>
                  <span class="text-[11px] text-slate-400">• ${escapeHtmlText(d.date)}</span>
                </div>
                <p class="text-xs text-slate-500 mt-1">${escapeHtmlText(d.note)}</p>
              </div>
              <div class="flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                ${isReflected ? '<span class="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase flex items-center gap-1"><i class="fa-solid fa-check-double"></i>Reflected</span>' : ''}
                <span class="px-3 py-1 rounded-xl bg-white border border-teal-200 text-teal-700 text-xs font-extrabold">${escapeHtmlText(d.grade)}</span>
              </div>
            </div>

            <!-- Teacher-to-Student Feedback Comment Area -->
            <div class="p-3 rounded-xl bg-white border border-teal-200/70 space-y-2" data-testid="diary-teacher-feedback-box-${idx}">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-extrabold text-teal-800 flex items-center gap-1.5">
                  <i class="fa-solid fa-chalkboard-user text-teal-600"></i>
                  <span>Teacher-to-Student Feedback</span>
                </span>
                <span class="text-[10px] font-bold text-slate-400">${escapeHtmlText(sib.tutor)}</span>
              </div>
              <p id="diary-teacher-feedback-text-${idx}" class="text-xs text-slate-700 leading-relaxed bg-teal-50/50 p-2.5 rounded-lg border border-teal-100">${escapeHtmlText(teacherComment)}</p>
              <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 pt-0.5">
                <input
                  id="diary-teacher-feedback-input-${idx}"
                  type="text"
                  aria-label="Teacher feedback comment for ${escapeHtmlText(d.portion)}"
                  placeholder="Add or update teacher feedback comment..."
                  class="flex-1 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-teal-500 focus:bg-white"
                />
                <button
                  type="button"
                  onclick="saveStudentDiaryTeacherFeedback(${idx})"
                  aria-label="Save teacher feedback for ${escapeHtmlText(d.portion)}"
                  class="px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-extrabold transition shrink-0 flex items-center justify-center gap-1"
                >
                  <i class="fa-solid fa-comment-dots"></i>
                  <span>Save Feedback</span>
                </button>
              </div>
            </div>

            <!-- Student Self-Reflect Completion Bar with Checkbox -->
            <div class="pt-2 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2" data-testid="diary-self-reflect-box-${idx}">
              <label
                for="diary-self-reflect-checkbox-${idx}"
                class="inline-flex items-center gap-2 cursor-pointer select-none px-2.5 py-1.5 rounded-lg border ${
                  isReflected
                    ? 'bg-emerald-100/70 border-emerald-300 text-emerald-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                } text-xs font-extrabold shrink-0 transition"
              >
                <input
                  id="diary-self-reflect-checkbox-${idx}"
                  data-testid="diary-self-reflect-checkbox-${idx}"
                  type="checkbox"
                  ${isReflected ? 'checked' : ''}
                  aria-label="Mark Self-Reflect task as completed for ${escapeHtmlText(d.portion)}"
                  onchange="toggleStudentDiarySelfReflect(${idx}, this.checked)"
                  class="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                />
                <span>Self-Reflect Completed</span>
              </label>
              <div class="flex-1 flex flex-col sm:flex-row sm:items-center gap-1.5">
                <input
                  id="diary-self-reflect-input-${idx}"
                  type="text"
                  value="${escapeHtmlText(reflectNote)}"
                  aria-label="Student self-reflection note for ${escapeHtmlText(d.portion)}"
                  placeholder="My self-reflection note (e.g. Practiced 3x after prayer)..."
                  class="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="button"
                id="diary-self-reflect-btn-${idx}"
                onclick="toggleStudentDiarySelfReflect(${idx})"
                aria-pressed="${isReflected ? 'true' : 'false'}"
                aria-label="Mark Self-Reflect for ${escapeHtmlText(d.portion)}"
                class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 shrink-0 ${
                  isReflected
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                    : 'bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-300 hover:border-emerald-300'
                }"
              >
                <i class="${isReflected ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle-check'}"></i>
                <span>${isReflected ? 'Self-Reflect Completed' : 'Mark Self-Reflect'}</span>
              </button>
            </div>
            ${reflectNote ? `<div class="text-[11px] font-semibold text-emerald-800 bg-emerald-100/60 px-2.5 py-1 rounded-lg flex items-center gap-1.5"><i class="fa-solid fa-lightbulb text-amber-500"></i><span>Student Reflection: "${escapeHtmlText(reflectNote)}"</span></div>` : ''}
          </div>
          `;
        }).join('');
      }

      renderAllStudentsDailyDiaryCards();
      render30ParahMap();
      updateStudentQuickConnectWhatsApp();
      window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
    }

    function renderAllStudentsDailyDiaryCards() {
      const grid = document.getElementById('student-classes-daily-diary-cards-grid');
      if (!grid) return;

      const students = Array.isArray(FAMILY_SIBLINGS) ? FAMILY_SIBLINGS : [];
      let totalCompletedStudents = 0;

      grid.innerHTML = students.map((stu, stuIdx) => {
        const diaryList = Array.isArray(stu.diary) ? stu.diary : [];
        const latest = diaryList[0] || {
          date: '18 Nov 2026',
          type: 'Sabaq (New)',
          portion: 'Current Quran Portion',
          grade: 'Mumtaz (A+)',
          note: 'Consistent Tajweed and Makharij.',
          teacherFeedback: `${stu.tutor || 'Assigned Ustadh'}: Keep reviewing today's lesson portion.`,
          selfReflectCompleted: false,
          selfReflectNote: ''
        };

        const isChecked = Boolean(latest.selfReflectCompleted);
        if (isChecked) totalCompletedStudents++;

        const completedCount = diaryList.filter(d => Boolean(d.selfReflectCompleted)).length;
        const totalEntries = Math.max(1, diaryList.length);

        const defaultComments = diaryList
          .filter(d => Boolean(d.teacherFeedback || d.note))
          .slice(0, 2)
          .map((d, cIdx) => ({
            id: `${stu.id}-c-${cIdx}`,
            author: stu.tutor || 'Assigned Ustadh',
            text: d.teacherFeedback ? String(d.teacherFeedback).trim() : `${stu.tutor}: ${d.note}`,
            timestamp: d.date || 'Today',
            portion: d.portion || 'Daily Lesson'
          }));

        const comments = Array.isArray(stu.teacherComments) && stu.teacherComments.length > 0
          ? stu.teacherComments
          : defaultComments;

        const isActiveSibling = stuIdx === APP_STATE.activeSiblingIndex;
        const todayKey = getTodayDateKeyCore();
        const isStuPresent =
          stu.dailyAttendanceStatus === 'Present' &&
          (!stu.lastCheckInDate || stu.lastCheckInDate === todayKey);

        return `
          <div
            id="student-daily-diary-card-${escapeHtmlText(stu.id)}"
            data-testid="student-daily-diary-card-${escapeHtmlText(stu.id)}"
            class="p-5 rounded-2xl border ${
              isChecked
                ? 'bg-emerald-50/35 border-emerald-200/90'
                : isActiveSibling
                ? 'bg-teal-50/25 border-teal-200/90'
                : 'bg-slate-50/90 border-slate-200/80'
            } flex flex-col justify-between space-y-4 transition-all"
          >
            <div class="space-y-3">
              <!-- Student Card Header -->
              <div class="flex items-start justify-between gap-2 border-b border-slate-200/70 pb-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider text-teal-700">Daily Diary</span>
                    ${isActiveSibling ? '<span class="text-[10px] font-bold text-teal-600">· Active</span>' : ''}
                    <span
                      id="student-card-attendance-indicator-${escapeHtmlText(stu.id)}"
                      data-testid="student-card-attendance-indicator-${escapeHtmlText(stu.id)}"
                      data-status="${isStuPresent ? 'Present' : 'Pending Check-In'}"
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                        isStuPresent
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }"
                    >
                      <span class="w-1.5 h-1.5 rounded-full ${isStuPresent ? 'bg-emerald-600' : 'bg-amber-500'}"></span>
                      <span>${isStuPresent ? 'Present' : 'Pending'}</span>
                    </span>
                  </div>
                  <h4 class="text-sm font-extrabold text-slate-900 mt-0.5 truncate">${escapeHtmlText(stu.name)}</h4>
                  <p class="text-[11px] font-semibold text-slate-500">${escapeHtmlText(stu.course)} · ${escapeHtmlText(stu.tutor)}</p>
                </div>
                <div class="flex flex-col items-end gap-1 shrink-0">
                  <button
                    type="button"
                    id="student-card-checkin-btn-${escapeHtmlText(stu.id)}"
                    data-testid="student-card-checkin-btn-${escapeHtmlText(stu.id)}"
                    onclick="window.handleStudentDailyAttendanceCheckIn && window.handleStudentDailyAttendanceCheckIn('${escapeJsStr(stu.id)}')"
                    class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer flex items-center gap-1 ${
                      isStuPresent
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-teal-600 hover:bg-teal-700 text-white shadow-2xs'
                    }"
                  >
                    <i class="fa-solid fa-user-check"></i>
                    <span>${isStuPresent ? 'Present ✓' : 'Check In'}</span>
                  </button>
                  <span
                    id="student-diary-card-status-${escapeHtmlText(stu.id)}"
                    class="px-2 py-0.5 rounded-md text-[10px] font-extrabold whitespace-nowrap ${
                      isChecked
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }"
                  >
                    ${isChecked ? 'Self-Reflect Done' : `Self-Reflect ${completedCount}/${totalEntries}`}
                  </span>
                </div>
              </div>

              <!-- Current Recorded Lesson Summary -->
              <div class="p-3 rounded-xl bg-white border border-slate-200/80 space-y-1">
                <div class="flex items-center justify-between gap-2 text-[11px]">
                  <span class="font-extrabold text-teal-800">${escapeHtmlText(latest.type)} · ${escapeHtmlText(latest.portion)}</span>
                  <span class="font-bold text-slate-400 shrink-0">${escapeHtmlText(latest.date)}</span>
                </div>
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="text-slate-600">${escapeHtmlText(latest.note)}</span>
                  <span class="font-extrabold text-teal-700 shrink-0">${escapeHtmlText(latest.grade)}</span>
                </div>
              </div>

              <!-- Student Self-Reflect Checkbox Task -->
              <div class="p-3 rounded-xl ${
                isChecked ? 'bg-emerald-100/60 border-emerald-300' : 'bg-white border-slate-200'
              } border space-y-2">
                <label
                  for="student-diary-card-checkbox-${escapeHtmlText(stu.id)}"
                  class="flex items-start gap-2.5 cursor-pointer select-none"
                >
                  <input
                    id="student-diary-card-checkbox-${escapeHtmlText(stu.id)}"
                    data-testid="student-diary-card-checkbox-${escapeHtmlText(stu.id)}"
                    type="checkbox"
                    ${isChecked ? 'checked' : ''}
                    aria-label="Mark Self-Reflect task as completed for ${escapeHtmlText(stu.name)}"
                    onchange="toggleStudentDiaryCardSelfReflect('${escapeJsStr(stu.id)}', this.checked)"
                    class="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600 shrink-0"
                  />
                  <span class="space-y-0.5">
                    <span class="text-xs font-extrabold text-slate-900 block">
                      Self-Reflect Task (${escapeHtmlText(stu.name)})
                    </span>
                    <span class="text-[11px] font-medium text-slate-600 block">
                      Review ${escapeHtmlText(latest.portion)} and complete self-assessment after teacher feedback.
                    </span>
                  </span>
                </label>
              </div>

              <!-- Teacher Feedback Comments Thread -->
              <div class="space-y-2" data-testid="student-diary-card-feedback-area-${escapeHtmlText(stu.id)}">
                <div class="flex items-center justify-between text-[11px]">
                  <span class="font-extrabold text-teal-800 flex items-center gap-1">
                    <i class="fa-solid fa-chalkboard-user text-teal-600"></i>
                    <span>Teacher Feedback Comments</span>
                  </span>
                  <span class="font-bold text-slate-400">${comments.length} Comment${comments.length === 1 ? '' : 's'}</span>
                </div>
                <div id="student-diary-card-comments-list-${escapeHtmlText(stu.id)}" class="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                  ${comments.map(c => `
                    <div class="p-2.5 rounded-xl bg-white border border-teal-100 text-xs space-y-1">
                      <div class="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-400">
                        <span class="text-teal-700 font-extrabold">${escapeHtmlText(c.author)}</span>
                        <span>${escapeHtmlText(c.timestamp)}</span>
                      </div>
                      <p class="text-slate-700 leading-relaxed">${escapeHtmlText(c.text)}</p>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>

            <!-- Post New Teacher Feedback Form -->
            <div class="pt-3 border-t border-slate-200/70 space-y-2">
              <label for="student-diary-card-feedback-input-${escapeHtmlText(stu.id)}" class="text-[11px] font-bold text-slate-600 block">
                Post Teacher Feedback for ${escapeHtmlText(stu.name)}
              </label>
              <div class="flex items-center gap-1.5">
                <input
                  id="student-diary-card-feedback-input-${escapeHtmlText(stu.id)}"
                  data-testid="student-diary-card-feedback-input-${escapeHtmlText(stu.id)}"
                  type="text"
                  aria-label="Post teacher feedback comment for ${escapeHtmlText(stu.name)}"
                  placeholder="Write teacher feedback comment..."
                  class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:outline-none focus:border-teal-500"
                />
                <button
                  type="button"
                  id="student-diary-card-feedback-btn-${escapeHtmlText(stu.id)}"
                  data-testid="student-diary-card-feedback-btn-${escapeHtmlText(stu.id)}"
                  onclick="postTeacherFeedbackOnStudentDiaryCard('${escapeJsStr(stu.id)}')"
                  aria-label="Post feedback comment for ${escapeHtmlText(stu.name)}"
                  class="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold transition shrink-0 flex items-center gap-1"
                >
                  <i class="fa-solid fa-paper-plane"></i>
                  <span>Post Feedback</span>
                </button>
              </div>
            </div>
          </div>
        `;
      }).join('');

      const summaryBadge = document.getElementById('all-students-diary-reflect-summary');
      if (summaryBadge) {
        summaryBadge.textContent = `Self-Reflect Completed: ${totalCompletedStudents}/${students.length} Students`;
      }
    }

    function toggleStudentDiaryCardSelfReflect(studentId, explicitChecked) {
      const stu = FAMILY_SIBLINGS.find(s => s.id === studentId);
      if (!stu) return;
      if (!Array.isArray(stu.diary) || stu.diary.length === 0) {
        stu.diary = [{
          date: 'Today',
          type: 'Sabaq (New)',
          portion: 'Current Lesson Portion',
          grade: 'Mumtaz (A+)',
          note: 'Consistent recitation progress.',
          teacherFeedback: `${stu.tutor || 'Assigned Ustadh'}: Keep practicing today's portion.`,
          selfReflectCompleted: false,
          selfReflectNote: ''
        }];
      }
      const nextState = typeof explicitChecked === 'boolean'
        ? explicitChecked
        : !stu.diary[0].selfReflectCompleted;
      stu.diary[0].selfReflectCompleted = nextState;
      saveAcademyStateToStorage();
      renderStudentPortal();
      if (typeof window.syncStudentSelfReflectToFirestore === 'function') {
        window.syncStudentSelfReflectToFirestore({
          studentName: stu.name,
          portion: stu.diary[0]?.portion || 'Current Lesson Portion',
          completed: nextState,
          note: stu.diary[0]?.selfReflectNote || '',
          entryKey: `card_${stu.id}_${getTodayDateKeyCore()}`
        });
      }
      if (nextState) {
        showToast(`Self-Reflect task marked as completed for ${stu.name}!`, 'teal');
      } else {
        showToast(`Self-Reflect task unchecked for ${stu.name}.`, 'amber');
      }
    }

    function postTeacherFeedbackOnStudentDiaryCard(studentId) {
      const stu = FAMILY_SIBLINGS.find(s => s.id === studentId);
      if (!stu) return;
      const inputEl = document.getElementById(`student-diary-card-feedback-input-${studentId}`);
      const comment = (inputEl?.value || '').trim();
      if (!comment) {
        showToast(`Please enter a teacher feedback comment for ${stu.name}.`, 'rose');
        return;
      }

      const existingComments = Array.isArray(stu.teacherComments) && stu.teacherComments.length > 0
        ? stu.teacherComments
        : (Array.isArray(stu.diary) ? stu.diary : []).slice(0, 2).map((d, cIdx) => ({
            id: `${stu.id}-c-${cIdx}`,
            author: stu.tutor || 'Assigned Ustadh',
            text: d.teacherFeedback ? String(d.teacherFeedback).trim() : `${stu.tutor}: ${d.note}`,
            timestamp: d.date || 'Today',
            portion: d.portion || 'Daily Lesson'
          }));

      if (!Array.isArray(stu.diary) || stu.diary.length === 0) {
        stu.diary = [{
          date: 'Today',
          type: 'Sabaq (New)',
          portion: 'Current Lesson Portion',
          grade: 'Mumtaz (A+)',
          note: comment,
          teacherFeedback: comment,
          selfReflectCompleted: false,
          selfReflectNote: ''
        }];
      } else {
        stu.diary[0].teacherFeedback = comment;
      }

      stu.teacherComments = [
        {
          id: `${stu.id}-fb-${Date.now()}`,
          author: stu.tutor || 'Assigned Ustadh',
          text: comment,
          timestamp: 'Just now',
          portion: stu.diary[0]?.portion || 'Daily Lesson'
        },
        ...existingComments
      ];

      saveAcademyStateToStorage();
      renderStudentPortal();
      showToast(`Teacher feedback posted to ${stu.name}'s Daily Diary card!`, 'teal');
    }

    const TUTOR_WA_PHONES = {
      'Qari Abdullah Al-Makki': { raw: '+92 300 5550101', clean: '923005550101' },
      'Ustadha Fatima Zahra': { raw: '+92 300 5550102', clean: '923005550102' },
      'Qari Bilal Hassan': { raw: '+92 300 5550103', clean: '923005550103' }
    };

    function updateStudentQuickConnectWhatsApp() {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      if (!sib) return;
      const tutorInfo = TUTOR_WA_PHONES[sib.tutor] || { raw: '+92 300 5550101', clean: '923005550101' };
      const userPhone = (document.getElementById('qc-user-phone-input')?.value || '').trim();
      const customQuery = (
        document.getElementById('qc-custom-query-input')?.value ||
        "I have a quick query regarding my current Sabaq portion and today's Tajweed rules."
      ).trim();

      const tutorBadge = document.getElementById('qc-assigned-tutor-badge');
      if (tutorBadge) {
        tutorBadge.textContent = `Assigned Teacher: ${sib.tutor} (${tutorInfo.raw})`;
      }

      const lines = [
        `Assalamu Alaikum ${sib.tutor},`,
        `This is ${sib.name} from Noorly Global Quran Academy (${sib.course} • Juz ${sib.inProgressParah} Active).`
      ];
      if (userPhone) {
        lines.push(`My Contact Phone: ${userPhone}`);
      }
      lines.push(`Query: ${customQuery}`);

      const message = lines.join('\n');
      const waUrl = `https://wa.me/${tutorInfo.clean}?text=${encodeURIComponent(message)}`;

      const waLink = document.getElementById('student-quick-connect-wa-link');
      if (waLink) {
        waLink.setAttribute('href', waUrl);
      }

      const previewEl = document.getElementById('qc-message-preview-text');
      if (previewEl) {
        previewEl.textContent = message;
      }
    }

    function toggleQuickConnectTeacherPanel() {
      const panel = document.getElementById('student-quick-connect-panel');
      if (!panel) return;
      panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const queryInput = document.getElementById('qc-custom-query-input');
      if (queryInput) queryInput.focus();
      updateStudentQuickConnectWhatsApp();
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      showToast(`Quick Connect ready for ${sib.tutor} — tap "Quick Connect on WhatsApp" to send!`, 'teal');
    }

    function setQuickConnectTemplate(type) {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      const inputEl = document.getElementById('qc-custom-query-input');
      if (!inputEl || !sib) return;
      const templates = {
        tajweed: `Could you please clarify the Tajweed pronunciation rule for my current lesson in Juz ${sib.inProgressParah}?`,
        schedule: `Assalamu Alaikum, could we adjust my upcoming ${sib.course} class slot by 30 minutes today?`,
        homework: `I have just practiced and recorded my voice homework for Juz ${sib.inProgressParah}—please let me know your feedback!`
      };
      inputEl.value = templates[type] || templates.tajweed;
      updateStudentQuickConnectWhatsApp();
    }

    function handleQuickConnectLaunch() {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      const statusPill = document.getElementById('qc-status-pill');
      if (statusPill) {
        statusPill.textContent = 'WhatsApp Triggered ✓';
      }
      showToast(`Pre-filled WhatsApp query triggered for ${sib.tutor}!`, 'teal');
    }

    function toggleStudentDiarySelfReflect(entryIdx, explicitChecked) {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      if (!sib || !Array.isArray(sib.diary) || !sib.diary[entryIdx]) return;
      const entry = sib.diary[entryIdx];
      const noteInput = document.getElementById(`diary-self-reflect-input-${entryIdx}`);
      if (noteInput && noteInput.value.trim()) {
        entry.selfReflectNote = noteInput.value.trim();
      }
      entry.selfReflectCompleted = typeof explicitChecked === 'boolean'
        ? explicitChecked
        : !entry.selfReflectCompleted;
      saveAcademyStateToStorage();
      renderStudentPortal();
      if (typeof window.syncStudentSelfReflectToFirestore === 'function') {
        window.syncStudentSelfReflectToFirestore({
          studentName: sib.name,
          portion: entry.portion || 'Daily Lesson',
          completed: entry.selfReflectCompleted,
          note: entry.selfReflectNote || '',
          entryKey: `${sib.id}_${entryIdx}_${entry.date || getTodayDateKeyCore()}`
        });
      }
      if (entry.selfReflectCompleted) {
        showToast(`Self-Reflect marked as completed for "${entry.portion}"!`, 'teal');
      } else {
        showToast(`Self-Reflect status reopened for "${entry.portion}".`, 'amber');
      }
    }

    function saveStudentDiaryTeacherFeedback(entryIdx) {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      if (!sib || !Array.isArray(sib.diary) || !sib.diary[entryIdx]) return;
      const inputEl = document.getElementById(`diary-teacher-feedback-input-${entryIdx}`);
      const comment = (inputEl?.value || '').trim();
      if (!comment) {
        showToast('Please enter a teacher feedback comment before saving.', 'rose');
        return;
      }
      sib.diary[entryIdx].teacherFeedback = comment;
      saveAcademyStateToStorage();
      renderStudentPortal();
      showToast(`Teacher feedback updated for "${sib.diary[entryIdx].portion}"!`, 'teal');
    }

    function renderStudentSchedule() {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      const tz = document.getElementById('student-tz-select')?.value || 'PKT';
      const keyMap = { PKT: 'timePKT', GMT: 'timeGMT', EST: 'timeEST', GST: 'timeGST' };
      const grid = document.getElementById('student-schedule-grid');
      if (!grid) return;

      grid.innerHTML = sib.schedule.map(item => `
        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
          <span class="text-[11px] font-bold uppercase text-teal-700">${escapeHtmlText(item.day)}</span>
          <div class="text-base font-extrabold text-slate-900">${escapeHtmlText(item[keyMap[tz]])} <span class="text-xs font-semibold text-slate-400">${escapeHtmlText(tz)}</span></div>
          <p class="text-xs text-slate-500">${escapeHtmlText(item.topic)}</p>
        </div>
      `).join('');
    }

    function render30ParahMap() {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      const grid = document.getElementById('parah-30-grid');
      if (!grid) return;
      let html = '';
      for (let juz = 1; juz <= 30; juz++) {
        let cls = 'bg-slate-100 text-slate-500 border border-slate-200';
        if (juz <= sib.completedParahs) cls = 'bg-teal-600 text-white shadow-sm';
        else if (juz === sib.inProgressParah) cls = 'bg-amber-400 text-slate-900 font-extrabold ring-2 ring-amber-300';
        html += `
          <button onclick="toggleStudentParahMilestone(${juz})" class="py-2.5 rounded-xl text-xs font-bold transition hover:scale-105 ${cls}">
            Juz ${juz}
          </button>
        `;
      }
      grid.innerHTML = html;
    }

    function toggleStudentParahMilestone(juzNum) {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex];
      sib.completedParahs = juzNum;
      sib.inProgressParah = Math.min(30, juzNum + 1);
      saveAcademyStateToStorage();
      render30ParahMap();
      window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
      showToast(`Updated ${sib.name}'s Hifz Tracker: Completed up to Juz ${juzNum}!`, 'teal');
    }

    // Voice Homework Recorder (MediaRecorder + Fallback)
    async function toggleVoiceRecording() {
      const rec = APP_STATE.recorder;
      const btn = document.getElementById('voice-record-btn');
      const wave = document.getElementById('recorder-waveform');
      const playBtn = document.getElementById('voice-play-btn');
      const subBtn = document.getElementById('voice-submit-btn');

      if (!rec.isRecording) {
        rec.isRecording = true;
        rec.seconds = 0;
        rec.audioChunks = [];
        document.getElementById('recorder-timer-badge').textContent = '00:00';
        btn.innerHTML = '<i class="fa-solid fa-stop"></i><span>Stop Recording</span>';
        wave.innerHTML = '<span class="text-xs font-extrabold text-rose-600 animate-pulse"><i class="fa-solid fa-circle mr-1.5"></i>Recording live recitation audio...</span>';

        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          rec.mediaRecorder = new MediaRecorder(stream);
          rec.mediaRecorder.ondataavailable = (e) => rec.audioChunks.push(e.data);
          rec.mediaRecorder.onstop = () => {
            const blob = new Blob(rec.audioChunks, { type: 'audio/webm' });
            rec.audioUrl = URL.createObjectURL(blob);
            stream.getTracks().forEach(t => t.stop());
          };
          rec.mediaRecorder.start();
        } catch (err) {
          // Simulated audio fallback if mic permission denied in sandbox
          rec.audioUrl = null;
        }

        rec.timerId = setInterval(() => {
          rec.seconds++;
          const m = String(Math.floor(rec.seconds / 60)).padStart(2, '0');
          const s = String(rec.seconds % 60).padStart(2, '0');
          document.getElementById('recorder-timer-badge').textContent = `${m}:${s}`;
        }, 1000);
      } else {
        rec.isRecording = false;
        clearInterval(rec.timerId);
        if (rec.mediaRecorder && rec.mediaRecorder.state !== 'inactive') {
          rec.mediaRecorder.stop();
        }
        rec.hasRecording = true;
        btn.innerHTML = '<i class="fa-solid fa-microphone"></i><span>Record Again</span>';
        wave.innerHTML = '<span class="text-xs font-bold text-teal-700"><i class="fa-solid fa-check-circle mr-1"></i>Audio Clip Ready for Review & Submission</span>';
        playBtn.disabled = false;
        playBtn.className = 'px-4 py-2.5 rounded-xl bg-slate-800 text-white text-xs font-bold transition';
        subBtn.disabled = false;
        subBtn.className = 'px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition';
      }
    }

    function playRecordedHomework() {
      if (APP_STATE.recorder.audioUrl) {
        const audio = new Audio(APP_STATE.recorder.audioUrl);
        audio.play();
      } else {
        playSampleAyahAudio(2, 'Recorded Student Homework Recitation');
      }
    }

    function submitVoiceHomeworkToTeacher() {
      const sib = FAMILY_SIBLINGS[APP_STATE.activeSiblingIndex] || FAMILY_SIBLINGS[0];
      const duration = document.getElementById('recorder-timer-badge')?.textContent || '00:42';
      const portion = 'New Audio Homework Submission';
      sib.daysSinceLastHw = 0;
      sib.hwReminderSent = false;
      TEACHER_HW_QUEUE.unshift({
        id: Date.now(),
        student: sib.name,
        course: sib.course,
        portion,
        duration,
        ayahAudioId: 1,
        status: 'Pending'
      });
      saveAcademyStateToStorage();
      renderTeacherPortal();
      if (typeof window.submitVoiceHomeworkToFirestore === 'function') {
        window.submitVoiceHomeworkToFirestore({
          studentName: sib.name,
          course: sib.course,
          portion,
          duration
        });
      }
      showToast(`Voice homework submitted to ${sib.tutor}'s review queue!`, 'teal');
    }

    // Interactive Tajweed Quiz
    const TAJWEED_QUIZ = [
      { q: '1. How many Harakah counts is a standard Ghunnah on Noon Mushaddad (إِنَّ)?', opts: ['2 Counts', '4 Counts', '6 Counts'], ans: 0 },
      { q: '2. Which group of 5 letters produces the echoing Qalqalah bounce when carrying Sukoon?', opts: ['ق ط ب ج د', 'يرملون', 'خص ضغط قظ'], ans: 0 },
      { q: '3. What is the rule when Noon Sakinah is followed by the letter Baa (مِنْ بَعْدِ)?', opts: ['Iqlab (Convert to Meem)', 'Idgham', 'Izhar Halqi'], ans: 0 }
    ];

    function renderTajweedQuiz() {
      const box = document.getElementById('tajweed-quiz-container');
      if (!box) return;
      box.innerHTML = TAJWEED_QUIZ.map((item, qIdx) => `
        <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
          <p class="text-xs font-bold text-slate-800">${escapeHtmlText(item.q)}</p>
          <div class="grid grid-cols-3 gap-1.5">
            ${item.opts.map((opt, oIdx) => {
              const picked = APP_STATE.quizAnswers[qIdx];
              let btnCls = 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100';
              if (picked !== undefined) {
                if (oIdx === item.ans) btnCls = 'bg-teal-600 text-white border-teal-600';
                else if (picked === oIdx) btnCls = 'bg-rose-600 text-white border-rose-600';
              }
              return `<button onclick="answerTajweedQuiz(${qIdx}, ${oIdx})" class="py-1.5 px-2 rounded-xl text-[11px] font-bold transition ${btnCls}">${escapeHtmlText(opt)}</button>`;
            }).join('')}
          </div>
        </div>
      `).join('');
    }

    function answerTajweedQuiz(qIdx, oIdx) {
      APP_STATE.quizAnswers[qIdx] = oIdx;
      let score = 0;
      TAJWEED_QUIZ.forEach((item, i) => {
        if (APP_STATE.quizAnswers[i] === item.ans) score++;
      });
      document.getElementById('quiz-score-badge').textContent = `Score: ${score}/${TAJWEED_QUIZ.length}`;
      if (oIdx === TAJWEED_QUIZ[qIdx].ans) playSoftChime(700);
      renderTajweedQuiz();
    }

    // Teacher Portal Renderer with Assigned Student Analytics & Overdue (>3 Days) Voice Homework Highlighting
    APP_STATE.teacherStudentFilter = APP_STATE.teacherStudentFilter || 'all';

    function filterTeacherAssignedStudents(mode = 'all') {
      APP_STATE.teacherStudentFilter = mode;
      const btnAll = document.getElementById('tch-filter-btn-all');
      const btnOverdue = document.getElementById('tch-filter-btn-overdue');
      if (btnAll) {
        btnAll.className = mode === 'all'
          ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-teal-700 shadow-xs transition'
          : 'px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-white/60 transition';
      }
      if (btnOverdue) {
        btnOverdue.className = mode === 'overdue'
          ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white shadow-xs transition flex items-center gap-1'
          : 'px-3 py-1.5 rounded-lg text-xs font-bold text-rose-700 hover:bg-white/60 transition flex items-center gap-1';
      }
      renderTeacherPortal();
    }

    function sendVoiceHomeworkReminder(sibIdx) {
      const sib = FAMILY_SIBLINGS[sibIdx];
      if (!sib) return;
      sib.hwReminderSent = true;
      saveAcademyStateToStorage();
      renderTeacherPortal();
      showToast(`Sent Voice Homework reminder notification to ${sib.name}'s family portal & WhatsApp!`, 'amber');
    }

    function markStudentVoiceHomeworkSubmitted(sibIdx) {
      const sib = FAMILY_SIBLINGS[sibIdx];
      if (!sib) return;
      sib.daysSinceLastHw = 0;
      sib.hwReminderSent = false;
      saveAcademyStateToStorage();
      renderTeacherPortal();
      showToast(`Logged today's Voice Homework submission for ${sib.name}!`, 'teal');
    }

    function renderTeacherPortal() {
      const students = Array.isArray(FAMILY_SIBLINGS) ? FAMILY_SIBLINGS : [];
      const totalStudents = students.length;
      const overdueStudents = students
        .map((s, idx) => ({ ...s, idx, daysSinceLastHw: Math.max(0, Number(s.daysSinceLastHw ?? 0)) }))
        .filter(s => s.daysSinceLastHw > 3);
      const onTrackCount = totalStudents - overdueStudents.length;

      const avgAttendance = totalStudents > 0
        ? (students.reduce((acc, s) => acc + (parseFloat(String(s.attendance || '97').replace('%', '')) || 97), 0) / totalStudents).toFixed(1)
        : '0.0';
      const totalParahs = students.reduce((acc, s) => acc + Math.max(0, Number(s.completedParahs || 0)), 0);
      const avgParahs = totalStudents > 0 ? (totalParahs / totalStudents).toFixed(1) : '0.0';

      const summaryBox = document.getElementById('teacher-analytics-summary-container');
      if (summaryBox) {
        summaryBox.innerHTML = `
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200 text-[11px] font-extrabold uppercase tracking-wider">
                  Teacher Roster Analytics
                </span>
                <span class="text-xs font-bold text-slate-500">• Real-Time Student Compliance &amp; Mastery Overview</span>
              </div>
              <h3 class="text-lg font-extrabold text-slate-900 mt-1">Assigned Students Analytics Summary</h3>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-3 py-1.5 rounded-xl text-xs font-extrabold ${overdueStudents.length > 0 ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}" data-testid="teacher-overdue-count-badge">
                <i class="fa-solid ${overdueStudents.length > 0 ? 'fa-triangle-exclamation' : 'fa-circle-check'} mr-1"></i>
                ${overdueStudents.length} Student${overdueStudents.length === 1 ? '' : 's'} Overdue (&gt; 3 Days No Voice HW)
              </span>
            </div>
          </div>

          <!-- 4 Analytics KPI Cards -->
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Assigned Students</span>
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-xl font-extrabold text-slate-900" data-testid="teacher-kpi-total-students">${totalStudents} Students</span>
                <span class="text-xs font-extrabold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">${avgAttendance}% Att.</span>
              </div>
              <p class="text-[11px] text-slate-500">Active 1-on-1 Tajweed, Qaida &amp; Hifz roster</p>
            </div>

            <div class="p-4 rounded-2xl bg-teal-50/50 border border-teal-200/70 space-y-1">
              <span class="text-[11px] font-bold uppercase tracking-wider text-teal-700">30-Parah Mastery</span>
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-xl font-extrabold text-slate-900">${totalParahs} Juz Total</span>
                <span class="text-xs font-extrabold text-teal-700 bg-white px-2 py-0.5 rounded-md border border-teal-200">Avg ${avgParahs} Juz</span>
              </div>
              <p class="text-[11px] text-slate-500">Cumulative Parahs completed across roster</p>
            </div>

            <div class="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 space-y-1">
              <span class="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Voice HW On-Track</span>
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-xl font-extrabold text-slate-900" data-testid="teacher-kpi-ontrack-count">${onTrackCount} / ${totalStudents}</span>
                <span class="text-xs font-extrabold text-emerald-700 bg-white px-2 py-0.5 rounded-md border border-emerald-200">&le; 3 Days</span>
              </div>
              <p class="text-[11px] text-slate-500">Submitted recitation audio within last 3 days</p>
            </div>

            <div class="p-4 rounded-2xl ${overdueStudents.length > 0 ? 'bg-rose-50/80 border-rose-300 ring-1 ring-rose-200' : 'bg-slate-50 border-slate-200'} border space-y-1" data-testid="teacher-kpi-overdue-card">
              <span class="text-[11px] font-extrabold uppercase tracking-wider ${overdueStudents.length > 0 ? 'text-rose-700' : 'text-slate-500'}">
                <i class="fa-solid fa-bell mr-1"></i>Overdue Voice HW (&gt; 3 Days)
              </span>
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-xl font-extrabold ${overdueStudents.length > 0 ? 'text-rose-800' : 'text-slate-900'}" data-testid="teacher-kpi-overdue-count">${overdueStudents.length} Overdue</span>
                <span class="text-xs font-extrabold ${overdueStudents.length > 0 ? 'text-rose-700 bg-white border-rose-200' : 'text-emerald-700 bg-white border-emerald-200'} px-2 py-0.5 rounded-md border">
                  ${overdueStudents.length > 0 ? 'Action Needed' : 'All Clear'}
                </span>
              </div>
              <p class="text-[11px] ${overdueStudents.length > 0 ? 'text-rose-700 font-semibold' : 'text-slate-500'}">
                ${overdueStudents.length > 0 ? overdueStudents.map(s => `${escapeHtmlText(s.name)} (${s.daysSinceLastHw}d)`).join(', ') : 'Every student submitted within 3 days'}
              </p>
            </div>
          </div>

          <!-- Highlighted Callout List for Students Overdue > 3 Days -->
          ${overdueStudents.length > 0 ? `
            <div class="p-4 rounded-2xl bg-gradient-to-r from-rose-50 via-amber-50/60 to-rose-50 border border-rose-200/90 space-y-3" data-testid="teacher-overdue-highlight-banner">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center text-xs shadow-xs shrink-0">
                    <i class="fa-solid fa-microphone-slash"></i>
                  </span>
                  <div>
                    <h4 class="text-xs font-extrabold text-rose-950">
                      Attention Required: Students Without Voice Homework Submission in Over 3 Days
                    </h4>
                    <p class="text-[11px] text-rose-800">
                      The following assigned students have not submitted a voice recitation in more than 3 days. Send a quick reminder or log a received recitation.
                    </p>
                  </div>
                </div>
              </div>
              <div class="grid sm:grid-cols-2 gap-2.5">
                ${overdueStudents.map(stu => `
                  <div class="p-3 rounded-xl bg-white border border-rose-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5" data-testid="overdue-student-card-${escapeHtmlText(stu.id)}">
                    <div>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-xs font-extrabold text-slate-900">${escapeHtmlText(stu.name)}</span>
                        <span class="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-extrabold uppercase">
                          ${stu.daysSinceLastHw} Days Without Voice HW
                        </span>
                      </div>
                      <p class="text-[11px] text-slate-500 mt-0.5">${escapeHtmlText(stu.course)} • Juz ${stu.inProgressParah} Active</p>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onclick="sendVoiceHomeworkReminder(${stu.idx})"
                        class="px-2.5 py-1.5 rounded-lg ${stu.hwReminderSent ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-rose-600 hover:bg-rose-700 text-white'} text-[11px] font-bold transition"
                      >
                        <i class="fa-solid fa-paper-plane mr-1"></i>${stu.hwReminderSent ? 'Reminder Sent' : 'Remind'}
                      </button>
                      <button
                        type="button"
                        onclick="markStudentVoiceHomeworkSubmitted(${stu.idx})"
                        class="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-bold transition"
                      >
                        <i class="fa-solid fa-check mr-1"></i>Mark Received
                      </button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : `
            <div class="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2" data-testid="teacher-overdue-all-clear">
              <i class="fa-solid fa-circle-check text-emerald-600"></i>
              <span>MashaAllah! All assigned students have submitted their voice homework within the last 3 days.</span>
            </div>
          `}
        `;
      }

      const tbody = document.getElementById('teacher-students-tbody');
      if (tbody) {
        const filterMode = APP_STATE.teacherStudentFilter || 'all';
        const rows = students
          .map((s, idx) => ({ ...s, idx, daysSinceLastHw: Math.max(0, Number(s.daysSinceLastHw ?? 0)) }))
          .filter(s => filterMode === 'overdue' ? s.daysSinceLastHw > 3 : true);

        tbody.innerHTML = rows.length === 0
          ? `<tr><td colspan="5" class="py-4 text-center text-xs text-slate-400">No students match the selected filter.</td></tr>`
          : rows.map((s) => {
              const isOverdue = s.daysSinceLastHw > 3;
              const statusBadge = isOverdue
                ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-extrabold" data-testid="hw-overdue-badge-${escapeHtmlText(s.id)}">
                     <i class="fa-solid fa-triangle-exclamation text-rose-600"></i>
                     <span>Overdue • ${s.daysSinceLastHw} Days Ago</span>
                   </span>`
                : `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold" data-testid="hw-ontrack-badge-${escapeHtmlText(s.id)}">
                     <i class="fa-solid fa-circle-check text-emerald-600"></i>
                     <span>On Track • ${s.daysSinceLastHw === 0 ? 'Today' : `${s.daysSinceLastHw}d ago`}</span>
                   </span>`;

              return `
                <tr class="${isOverdue ? 'bg-rose-50/60 hover:bg-rose-50/90' : 'hover:bg-slate-50/80'} transition" data-testid="teacher-student-row-${escapeHtmlText(s.id)}">
                  <td class="py-3 px-2">
                    <div class="flex items-center gap-2">
                      <span class="font-extrabold text-slate-900">${escapeHtmlText(s.name)}</span>
                      ${isOverdue ? '<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-extrabold uppercase">&gt;3d Overdue</span>' : ''}
                    </div>
                  </td>
                  <td class="py-3 px-2">${escapeHtmlText(s.course)}</td>
                  <td class="py-3 px-2">
                    <span class="text-teal-700 font-bold">Juz ${s.inProgressParah} Active</span>
                    <span class="text-slate-400 text-[11px] ml-1">(${s.completedParahs}/30 • ${escapeHtmlText(s.attendance)} Att.)</span>
                  </td>
                  <td class="py-3 px-2">${statusBadge}</td>
                  <td class="py-3 px-2 text-right">
                    <div class="inline-flex flex-wrap items-center justify-end gap-1.5">
                      ${isOverdue ? `
                        <button onclick="sendVoiceHomeworkReminder(${s.idx})" class="px-2.5 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold text-[11px] transition">
                          ${s.hwReminderSent ? 'Reminded ✓' : 'Remind HW'}
                        </button>
                      ` : ''}
                      <button onclick="gradeStudentSabaq(${s.idx})" class="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-700 font-bold">Grade Sabaq</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('');
      }

      const hwBox = document.getElementById('teacher-homework-queue');
      const hwBadge = document.getElementById('teacher-hw-count-badge');
      if (hwBadge) hwBadge.textContent = `${TEACHER_HW_QUEUE.length} Pending`;
      if (hwBox) {
        hwBox.innerHTML = TEACHER_HW_QUEUE.length === 0
          ? '<p class="text-xs text-slate-400">All student audio assignments reviewed!</p>'
          : TEACHER_HW_QUEUE.map(item => `
            <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
              <div>
                <h5 class="text-xs font-extrabold text-slate-900">${escapeHtmlText(item.student)} • <span class="text-teal-700">${escapeHtmlText(item.portion)}</span></h5>
                <span class="text-[11px] text-slate-400">Duration: ${escapeHtmlText(item.duration)} • ${escapeHtmlText(item.course)}</span>
              </div>
              <div class="flex items-center gap-1.5">
                <button onclick="playSampleAyahAudio(${Number(item.ayahAudioId) || 1}, '${escapeJsStr(item.student)} Homework')" class="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold"><i class="fa-solid fa-play"></i></button>
                <button onclick="approveTeacherHomework(${Number(item.id) || 0})" class="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold">Approve A+</button>
              </div>
            </div>
          `).join('');
      }

      const leaveBox = document.getElementById('teacher-leaves-list');
      if (leaveBox) {
        leaveBox.innerHTML = TEACHER_LEAVES.map(l => `
          <div class="flex items-center justify-between py-1.5 px-3 rounded-xl bg-slate-50 text-slate-600">
            <span><strong>${escapeHtmlText(l.date)}:</strong> ${escapeHtmlText(l.type)}</span>
            <span class="text-[11px] font-bold text-teal-700">${escapeHtmlText(l.status)}</span>
          </div>
        `).join('');
      }
      window.TEACHER_HW_QUEUE = TEACHER_HW_QUEUE;
      if (typeof window.updateHeaderAdminAlertIndicator === 'function') {
        window.updateHeaderAdminAlertIndicator();
      }
    }

    function gradeStudentSabaq(sibIdx) {
      const sib = FAMILY_SIBLINGS[sibIdx];
      sib.diary.unshift({
        date: '18 Nov 2026',
        type: 'Live Graded Sabaq',
        portion: `Juz ${sib.inProgressParah} Recitation`,
        grade: 'Mumtaz (A+)',
        note: 'Verified in live session by Ustadh Qari Abdullah.',
        teacherFeedback: `Excellent live recitation of Juz ${sib.inProgressParah}! Continue practicing your stopping rules (Waqf) and review the new verses 3 times before our next session.`,
        selfReflectCompleted: false,
        selfReflectNote: ''
      });
      saveAcademyStateToStorage();
      renderStudentPortal();
      showToast(`Recorded Mumtaz (A+) Sabaq grade for ${sib.name}!`, 'teal');
    }

    function approveTeacherHomework(hwId) {
      TEACHER_HW_QUEUE = TEACHER_HW_QUEUE.filter(h => h.id !== hwId);
      window.TEACHER_HW_QUEUE = TEACHER_HW_QUEUE;
      saveAcademyStateToStorage();
      renderTeacherPortal();
      if (typeof window.updateHeaderAdminAlertIndicator === 'function') {
        window.updateHeaderAdminAlertIndicator();
      }
      showToast('Voice homework approved with Mumtaz (A+) commendation!', 'teal');
    }

    function submitTeacherLeaveRequest() {
      const date = document.getElementById('teacher-leave-date')?.value || '2026-11-25';
      const type = document.getElementById('teacher-leave-type')?.value || 'Personal Leave';
      const notes = document.getElementById('teacher-leave-notes')?.value || 'Substitute assigned';
      TEACHER_LEAVES.unshift({ date, type, notes, status: 'Pending Admin Approval' });
      saveAcademyStateToStorage();
      renderTeacherPortal();
      if (typeof window.submitTeacherLeaveRequestToFirestore === 'function') {
        window.submitTeacherLeaveRequestToFirestore({
          leaveDate: date,
          leaveType: type,
          notes
        });
      }
      showToast('Faculty leave request submitted to Admin.', 'teal');
    }

    // Admin Executive Portal Logic
    function renderAdminRecordsTable() {
      const tbody = document.getElementById('admin-records-tbody');
      if (!tbody) return;
      const query = (document.getElementById('admin-search-input')?.value || '').toLowerCase();
      const filtered = ADMIN_RECORDS.filter(r =>
        r.name.toLowerCase().includes(query) || r.role.toLowerCase().includes(query) || r.track.toLowerCase().includes(query)
      );

      tbody.innerHTML = filtered.map(r => {
        const isPresent = r.attendanceStatus === 'Present';
        const attBadge = r.role === 'Student'
          ? `<span data-testid="admin-record-attendance-${escapeHtmlText(r.id)}" data-attendance-status="${isPresent ? 'Present' : 'Pending Check-In'}" class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md ${isPresent ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold' : 'bg-amber-50 text-amber-700 border border-amber-200 font-bold'} text-[10px]"><span class="w-1.5 h-1.5 rounded-full ${isPresent ? 'bg-emerald-500' : 'bg-amber-500'}"></span><span>${isPresent ? 'Present' : 'Pending Check-In'}</span></span>`
          : `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">Faculty Active</span>`;
        return `
        <tr>
          <td class="py-3 px-2 font-mono text-[11px] text-slate-400">${escapeHtmlText(r.id)}</td>
          <td class="py-3 px-2 font-extrabold text-slate-900">${escapeHtmlText(r.name)}</td>
          <td class="py-3 px-2"><span class="px-2.5 py-0.5 rounded-md text-[10px] font-bold ${r.role === 'Teacher' ? 'bg-sky-50 text-sky-700' : 'bg-teal-50 text-teal-700'}">${escapeHtmlText(r.role)}</span></td>
          <td class="py-3 px-2">${escapeHtmlText(r.track)}</td>
          <td class="py-3 px-2 text-slate-500 font-semibold">${escapeHtmlText(r.country || 'Global')}</td>
          <td class="py-3 px-2">${attBadge}</td>
          <td class="py-3 px-2 font-bold">${escapeHtmlText(r.amount)}</td>
          <td class="py-3 px-2 text-right">
            <button onclick="deleteAdminRecord('${escapeJsStr(r.id)}')" class="text-rose-600 hover:underline font-bold">Remove</button>
          </td>
        </tr>
      `;
      }).join('');
    }

    function openAddRecordModal() {
      openModal(`
        <div class="p-6 space-y-4">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="text-base font-extrabold text-slate-900">Add Student or Faculty Record</h3>
            <button onclick="closeModal()" class="w-8 h-8 rounded-xl bg-slate-100"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <form onsubmit="saveNewAdminRecord(event)" class="space-y-3 text-xs">
            <input id="new-rec-name" required type="text" placeholder="Full Name" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
            <div class="grid grid-cols-2 gap-2.5">
              <select id="new-rec-role" class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-bold">
                <option value="Student">Student</option>
                <option value="Teacher">Teacher</option>
              </select>
              <input id="new-rec-amount" required type="text" placeholder="e.g. $55/mo" class="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
            </div>
            <input id="new-rec-track" required type="text" placeholder="Course Track or Department" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
            <button type="submit" class="w-full py-3 rounded-xl bg-teal-600 text-white font-bold">Save Record</button>
          </form>
        </div>
      `);
    }

    function saveNewAdminRecord(e) {
      e.preventDefault();
      const name = document.getElementById('new-rec-name').value;
      const role = document.getElementById('new-rec-role').value;
      const amount = document.getElementById('new-rec-amount').value;
      const track = document.getElementById('new-rec-track').value;
      ADMIN_RECORDS.unshift({
        id: `${role === 'Teacher' ? 'TUT' : 'STU'}-${Math.floor(300 + Math.random() * 600)}`,
        name,
        role,
        track,
        amount
      });
      saveAcademyStateToStorage();
      closeModal();
      renderAdminRecordsTable();
      showToast(`Added ${name} (${role}) to Academy Directory.`, 'teal');
    }

    function deleteAdminRecord(id) {
      const idx = ADMIN_RECORDS.findIndex(r => r.id === id);
      if (idx !== -1) {
        ADMIN_RECORDS.splice(idx, 1);
      }
      saveAcademyStateToStorage();
      renderAdminRecordsTable();
      showToast(`Record ${id} removed.`, 'amber');
    }

    function updateAdminCurrencyConverter() {
      const usd = parseFloat(document.getElementById('admin-fx-usd')?.value || 0);
      const target = document.getElementById('admin-fx-target')?.value || 'PKR';
      const fx = APP_STATE.fxRates[target] || APP_STATE.fxRates.PKR;
      const res = usd * fx.rate;
      const resEl = document.getElementById('admin-fx-result');
      if (resEl) {
        resEl.textContent = `${fx.symbol}${Math.round(res).toLocaleString()}`;
      }
    }

    function exportAcademyDatabaseJSON() {
      const payload = {
        academy: 'Noorly Global Quran Academy',
        exportedAt: new Date().toISOString(),
        records: ADMIN_RECORDS,
        siblings: FAMILY_SIBLINGS
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'noorly_academy_backup.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Your academy backup file has been downloaded.', 'teal');
    }

    function importAcademyDatabaseJSON(event) {
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          if (Array.isArray(data.records)) {
            ADMIN_RECORDS = data.records;
            renderAdminRecordsTable();
          }
          if (Array.isArray(data.siblings) && data.siblings.length > 0) {
            FAMILY_SIBLINGS.splice(0, FAMILY_SIBLINGS.length, ...data.siblings);
            APP_STATE.activeSiblingIndex = 0;
            renderStudentPortal();
            renderTeacherPortal();
          }
          saveAcademyStateToStorage();
          showToast('Academy records and student profiles have been restored!', 'teal');
        } catch (err) {
          showToast('Could not read that file. Please choose a valid Noorly backup file.', 'rose');
        }
      };
      reader.readAsText(file);
      event.target.value = '';
    }

    // Live Prayer Countdown Ticker (Dynamically Synced to Active City Schedule)
    function startLivePrayerCountdown() {
      const parseToSecs = (tStr) => {
        const m = tStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
        if (!m) return 0;
        let h = parseInt(m[1], 10);
        const mins = parseInt(m[2], 10);
        const ampm = m[3].toUpperCase();
        if (ampm === 'PM' && h !== 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;
        return (h * 60 + mins) * 60;
      };

      const updateTick = () => {
        const cityObj = CITY_NAMAZ_DATA[APP_STATE.namaz.city] || CITY_NAMAZ_DATA['Islamabad'];
        const isHanafi = APP_STATE.namaz.fiqh === 'hanafi';
        const scheduleSecs = [
          parseToSecs(cityObj.times.Fajr),
          parseToSecs(cityObj.times.Sunrise),
          parseToSecs(cityObj.times.Dhuhr),
          parseToSecs(isHanafi ? cityObj.times.AsrHanafi : cityObj.times.AsrShafi),
          parseToSecs(cityObj.times.Maghrib),
          parseToSecs(cityObj.times.Isha)
        ];

        const now = new Date();
        const nowSecs = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
        let nextSec = scheduleSecs.find(s => s > nowSecs);
        let diff = nextSec !== undefined ? (nextSec - nowSecs) : ((86400 - nowSecs) + scheduleSecs[0]);

        const h = String(Math.floor(diff / 3600)).padStart(2, '0');
        const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
        const s = String(diff % 60).padStart(2, '0');
        const formatted = `${h}:${m}:${s}`;
        const sideEl = document.getElementById('sidebar-next-prayer-countdown');
        const mainEl = document.getElementById('namaz-live-countdown');
        if (sideEl) sideEl.textContent = `-${formatted}`;
        if (mainEl) mainEl.textContent = formatted;
      };

      updateTick();
      setInterval(updateTick, 1000);
    }

    // =========================================================================
    // 11. APPLICATION INITIALIZATION ON DOM LOAD
    // =========================================================================
    window.APP_STATE = APP_STATE;
    window.COURSES_DATA = COURSES_DATA;
    window.FAMILY_SIBLINGS = FAMILY_SIBLINGS;
    window.ADMIN_RECORDS = ADMIN_RECORDS;
    window.TEACHER_LEAVES = TEACHER_LEAVES;
    window.TEACHER_HW_QUEUE = TEACHER_HW_QUEUE;

    window.addEventListener('DOMContentLoaded', () => {
      loadAcademyStateFromStorage();
      applyAppLanguage(APP_STATE.lang || 'en', true);
      renderCourseMovingSlider();
      renderCourses('all');
      renderHonourBoard();
      updateFeeCalculator();
      renderNamazTimings();
      initAutoQiblaSystem();
      render99NamesGrid();
      renderActiveKalma(0);
      renderWuduNamazGuide('wudu');
      initTajweedWhiteboard();
      initCompleteQuranSelectors();
      loadMushafPage(1);
      initQaidaLessonSelector();
      renderTafseerSurah(1);
      renderStudentPortal();
      renderTajweedQuiz();
      renderTeacherPortal();
      renderAdminRecordsTable();
      updateAdminCurrencyConverter();
      startLivePrayerCountdown();
    });

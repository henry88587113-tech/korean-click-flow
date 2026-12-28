// 🧩🌧️ 2026-12-28 링고 매치 · 링고 클릭: 워드 레인 정식 탑재 — 문구 i18n (10개 언어)
//   p24.lingo.*                     : 게임 화면(래퍼) 문구 · 게임 목록 입구 카드
//   game.catalog.lingo_match.*      : 게임 카탈로그 이름·설명
//   game.catalog.word_rain.*        : 게임 카탈로그 이름·설명
//   기존 locale JSON 은 건드리지 않고 locales/index.js 에서 deep-merge 한다.
//
//   각 행은 [ko, en, my, hi, vi, id, th, es, ar, ja] 순서 — 10개 언어 모두 빈 값 없이 채운다.
//   게임 안쪽 단어·문장은 학습 내용이라 번역하지 않는다 — 여기에는 화면 문구만 둔다.

export const P24_LANG_ORDER = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

// prettier-ignore
const UI_ROWS = {
  matchTitle: ["링고 매치", "Lingo Match", "လင်ဂိုကိုက်စ်", "लिंगो मैच", "Lingo Match", "Lingo Match", "ลิงโก้ แมตช์", "Lingo Match", "لينغو ماتش", "リンゴマッチ"],
  matchSub: ["타일 연결 단어 퍼즐", "Tile-link word puzzle", "ကတ်ပြားချိတ်ဆက်စကားလုံးဂိမ်း", "टाइल-जोड़ शब्द पहेली", "Ghép thẻ từ", "Teka-teki sambung kata", "ปริศนาต่อคำ", "Puzle de palabras", "لغز ربط الكلمات", "タイルつなぎ単語パズル"],
  rainTitle: ["링고 클릭: 워드 레인", "Lingo Click: Word Rain", "လင်ဂိုကိုက်စ် — ဝါဒ်ရိန်း", "लिंगो क्लिक: वर्ड रेन", "Lingo Click: Mưa từ", "Lingo Click: Hujan Kata", "ลิงโก้คลิก: เวิร์ดเรน", "Lingo Click: Lluvia de palabras", "لينغو كليك: مطر الكلمات", "リンゴクリック：ワードレイン"],
  rainSub: ["낙하 단어 타이핑 & 음성", "Falling-word typing & voice", "ကျလာသောစကားလုံးရိုက်ခြင်းနှင့်အသံ", "गिरते शब्द टाइपिंग और आवाज़", "Gõ từ rơi & giọng nói", "Ketik kata jatuh & suara", "พิมพ์คำที่โปรยลงและเสียง", "Escribir palabras y voz", "كتابة الكلمات الساقطة والصوت", "落ちてくる単語タイピング＆音声"],
  homeAria: ["게임 목록으로", "Back to games", "ဂိမ်းစာရင်းသို့ ပြန်သွားရန်", "गेम सूची पर वापस", "Về danh sách trò chơi", "Kembali ke daftar game", "กลับไปหน้ารวมเกม", "Volver a los juegos", "العودة إلى قائمة الألعاب", "ゲーム一覧へ"],
  rewardsAria: ["학습 보상 보기", "View learning rewards", "သင်ယူမှုဆုများ ကြည့်ရန်", "लर्निंग रिवार्ड देखें", "Xem phần thưởng học tập", "Lihat hadiah belajar", "ดูรางวัลการเรียนรู้", "Ver recompensas de aprendizaje", "عرض مكافآت التعلم", "学習報酬を見る"],
  switchAria: ["다른 게임으로 바꾸기", "Switch to the other game", "အခြားဂိမ်းသို့ ပြောင်းရန်", "दूसरा गेम चुनें", "Chuyển sang trò kia", "Ganti ke game lain", "สลับไปเกมอื่น", "Cambiar al otro juego", "التبديل إلى اللعبة الأخرى", "もう一つのゲームに切り替え"],
  rewardToast: ["학습 보상 적립! 정확도 {n}%", "Learning reward earned! Accuracy {n}%", "သင်ယူမှုဆု ရရှိပြီ! တိကျမှု {n}%", "लर्निंग रिवार्ड मिला! शुद्धता {n}%", "Đã nhận thưởng học tập! Chính xác {n}%", "Hadiah belajar masuk! Akurasi {n}%", "ได้รับรางวัลการเรียนรู้! ความแม่นยำ {n}%", "¡Recompensa obtenida! Precisión {n}%", "تم الحصول على مكافأة التعلم! الدقة {n}%", "学習報酬を獲得！正解率 {n}%"],
  matchEntryTitle: ["🧩 링고 매치", "🧩 Lingo Match", "🧩 လင်ဂိုကိုက်စ်", "🧩 लिंगो मैच", "🧩 Lingo Match", "🧩 Lingo Match", "🧩 ลิงโก้ แมตช์", "🧩 Lingo Match", "🧩 لينغو ماتش", "🧩 リンゴマッチ"],
  matchEntryDesc: [
    "그림과 한국어·영어 단어를 두 번까지 꺾이는 선으로 이어 지우는 타일 연결 단어 퍼즐이에요. 🇰🇷 한국어 / 🇺🇸 영어 / 한·영 · 4×4·6×4·6×6 · L1·L2·L3 · 카드를 누르면 원어민 MP3 발음!",
    "A tile-link word puzzle: connect a picture with its Korean or English word by a line with up to two turns. 🇰🇷 Korean / 🇺🇸 English / both · 4×4·6×4·6×6 · L1·L2·L3 · tap a tile to hear native MP3 audio!",
    "ပုံနှင့် ကိုရီးယား/အင်္ဂလိပ်စကားလုံးကို နှစ်ချက်ထက်မပိုသော လမ်းကြောင်းဖြင့် ချိတ်ဆက်ပြီး ဖျက်သည့် စကားလုံးပဟေဠိ။ ကိုရီးယား / အင်္ဂလိပ် / နှစ်မျိုးလုံး · 4×4·6×4·6×6 · L1·L2·L3 · ကတ်နှိပ်လျှင် မိခင်ဘာသာစကား MP3 အသံ!",
    "तस्वीर को कोरियाई या अंग्रेज़ी शब्द से दो मोड़ तक की रेखा से जोड़कर मिटाने वाली टाइल पहेली। 🇰🇷 कोरियाई / 🇺🇸 अंग्रेज़ी / दोनों · 4×4·6×4·6×6 · L1·L2·L3 · टाइल दबाते ही असली उच्चारण MP3!",
    "Trò chơi ghép thẻ: nối hình với từ tiếng Hàn hoặc tiếng Anh bằng đường gấp khúc tối đa hai lần để xóa. 🇰🇷 Tiếng Hàn / 🇺🇸 Tiếng Anh / cả hai · 4×4·6×4·6×6 · L1·L2·L3 · chạm thẻ là nghe phát âm MP3 bản xứ!",
    "Puzzle ubin: hubungkan gambar dengan kata Korea atau Inggris memakai garis yang boleh berbelok dua kali lalu hapus. 🇰🇷 Korea / 🇺🇸 Inggris / keduanya · 4×4·6×4·6×6 · L1·L2·L3 · ketuk ubin langsung terdengar MP3 penutur asli!",
    "ปริศนาต่อแผ่น: ลากเส้นเชื่อมภาพกับคำภาษาเกาหลีหรืออังกฤษโดยหักได้ไม่เกินสองครั้งเพื่อลบ 🇰🇷 เกาหลี / 🇺🇸 อังกฤษ / ทั้งสอง · 4×4·6×4·6×6 · L1·L2·L3 · แตะแผ่นแล้วได้ยินเสียง MP3 เจ้าของภาษา!",
    "Puzle de fichas: une la imagen con la palabra en coreano o inglés mediante una línea con hasta dos giros y elimínalas. 🇰🇷 Coreano / 🇺🇸 Inglés / ambos · 4×4·6×4·6×6 · L1·L2·L3 · ¡toca una ficha y escucha el MP3 nativo!",
    "لغز بلاطات: صل الصورة بالكلمة الكورية أو الإنجليزية بخط يتجه مرتين على الأكثر ثم احذفهما. 🇰🇷 كوري / 🇺🇸 إنجليزي / معًا · 4×4·6×4·6×6 · L1·L2·L3 · المس البلاطة فتسمع نطق MP3 الأصلي!",
    "絵と言葉を2回以内の折れ線でつないで消すタイルパズル。🇰🇷 韓国語 / 🇺🇸 英語 / 両方 · 4×4·6×4·6×6 · L1·L2·L3 · カードを押すとネイティブのMP3音声！",
  ],
  matchEntryCta: ["지금 매치", "Play now", "ယခုကစားပါ", "अभी खेलें", "Chơi ngay", "Main sekarang", "เล่นเลย", "Jugar ahora", "العب الآن", "今すぐ遊ぶ"],
  matchEntryAria: ["링고 매치 게임 시작하기", "Start Lingo Match", "လင်ဂိုကိုက်စ် စတင်ရန်", "लिंगो मैच शुरू करें", "Bắt đầu Lingo Match", "Mulai Lingo Match", "เริ่มลิงโก้ แมตช์", "Empezar Lingo Match", "ابدأ لينغو ماتش", "リンゴマッチを始める"],
  rainEntryTitle: ["🌧️ 링고 클릭: 워드 레인", "🌧️ Lingo Click: Word Rain", "🌧️ လင်ဂိုကိုက်စ် — ဝါဒ်ရိန်း", "🌧️ लिंगो क्लिक: वर्ड रेन", "🌧️ Lingo Click: Mưa từ", "🌧️ Lingo Click: Hujan Kata", "🌧️ ลิงโก้คลิก: เวิร์ดเรน", "🌧️ Lingo Click: Lluvia de palabras", "🌧️ لينغو كليك: مطر الكلمات", "🌧️ リンゴクリック：ワードレイン"],
  rainEntryDesc: [
    "위에서 내려오는 영단어(또는 한국어 단어)를 타이핑하거나 🎤 말해서 맞히는 낙하 단어 게임이에요. 20단어를 끝내면 스테이지 클리어! 원어민 MP3 발음 · 키보드를 올려도 낙하 공간이 넉넉해요.",
    "Type the English word (or the Korean word) as it falls — or tap 🎤 and say it. Clear 20 words to finish the stage! Native MP3 audio · plenty of falling space even with the keyboard up.",
    "အပေါ်မှကျလာသော အင်္ဂလိပ်(သို့) ကိုရီးယားစကားလုံးကို ရိုက်၍ သို့မဟုတ် 🎤 ပြော၍ ဖြေပါ။ ၂၀ လုံးပြီးလျှင် စတေ့ဂျ်အောင်မြင်! မိခင်ဘာသာစကား MP3 အသံ · ကီးဘုတ်တက်လာလည်း ကျရာ နေရာကျယ်။",
    "ऊपर से गिरते अंग्रेज़ी (या कोरियाई) शब्द को टाइप करें या 🎤 बोलकर पहचानें। 20 शब्द पूरे हुए तो स्टेज क्लियर! असली उच्चारण MP3 · कीबोर्ड खुलने पर भी गिरने की जगह खुली।",
    "Gõ từ tiếng Anh (hoặc tiếng Hàn) đang rơi từ trên xuống, hoặc nhấn 🎤 để nói. Xong 20 từ là qua màn! Âm MP3 bản xứ · bàn phím mở lên vẫn đủ chỗ cho từ rơi.",
    "Ketik kata Inggris (atau Korea) yang jatuh dari atas, atau ketuk 🎤 dan ucapkan. Selesaikan 20 kata untuk lulus tahap! MP3 penutur asli · ruang jatuh tetap lega meski keyboard terbuka.",
    "พิมพ์คำอังกฤษ (หรือคำเกาหลี) ที่โปรยลงมา หรือแตะ 🎤 แล้วพูดให้ถูก ครบ 20 คำคือผ่านด่าน! เสียง MP3 เจ้าของภาษา · เปิดคีย์บอร์ดก็ยังมีพื้นที่ให้คำโปรยลงเยอะ",
    "Escribe la palabra en inglés (o en coreano) mientras cae, o pulsa 🎤 y dila. ¡Completa 20 palabras para pasar la etapa! MP3 nativo · espacio de sobra aunque el teclado esté abierto.",
    "اكتب الكلمة الإنجليزية (أو الكورية) الساقطة من الأعلى، أو اضغط 🎤 وقلها. أكمل 20 كلمة لإنهاء المرحلة! صوت MP3 أصلي · مساحة كبيرة للكلمات حتى مع لوحة المفاتيح.",
    "上から落ちてくる英単語（または韓国語）をタイプするか、🎤 を押して話して当てよう。20語クリアでステージクリア！ネイティブMP3音声・キーボードを上げても落ちる余裕あり。",
  ],
  rainEntryCta: ["지금 레인", "Play now", "ယခုကစားပါ", "अभी खेलें", "Chơi ngay", "Main sekarang", "เล่นเลย", "Jugar ahora", "العب الآن", "今すぐ遊ぶ"],
  rainEntryAria: ["링고 클릭 워드 레인 게임 시작하기", "Start Lingo Click Word Rain", "ဝါဒ်ရိန်း စတင်ရန်", "वर्ड रेन शुरू करें", "Bắt đầu Word Rain", "Mulai Word Rain", "เริ่มเวิร์ดเรน", "Empezar Word Rain", "ابدأ مطر الكلمات", "ワードレインを始める"],
};

// prettier-ignore
const CATALOG_ROWS = {
  lingo_match: {
    name: ["링고 매치", "Lingo Match", "လင်ဂိုကိုက်စ်", "लिंगो मैच", "Lingo Match", "Lingo Match", "ลิงโก้ แมตช์", "Lingo Match", "لينغو ماتش", "リンゴマッチ"],
    desc: [
      "그림과 한국어·영어 단어를 두 번 이하로 꺾이는 선으로 이어 지우는 타일 연결 단어 퍼즐입니다. 한국어·영어·한·영 모드, 4×4·6×4·6×6 판, L1·L2·L3 학습 모드를 고를 수 있습니다.",
      "A tile-link word puzzle: connect a picture with its Korean or English word using a line with up to two turns. Choose Korean, English or both, a 4×4·6×4·6×6 board and L1·L2·L3 learning modes.",
      "ပုံနှင့် ကိုရီးယား/အင်္ဂလိပ်စကားလုံးကို နှစ်ချက်ထက်မပိုသော လမ်းကြောင်းဖြင့် ချိတ်ဆက်ဖျက်သည့် စကားလုံးပဟေဠိဖြစ်သည်။ ကိုရီးယား·အင်္ဂလိပ်·နှစ်မျိုးလုံး၊ 4×4·6×4·6×6၊ L1·L2·L3 ရွေးနိုင်သည်။",
      "तस्वीर को कोरियाई या अंग्रेज़ी शब्द से दो मोड़ तक की रेखा से जोड़कर मिटाने वाली टाइल पहेली। कोरियाई·अंग्रेज़ी·दोनों, 4×4·6×4·6×6, L1·L2·L3 चुन सकते हैं।",
      "Trò chơi ghép thẻ: nối hình với từ tiếng Hàn hoặc tiếng Anh bằng đường gấp khúc tối đa hai lần để xóa. Chọn tiếng Hàn·tiếng Anh·cả hai, bàn 4×4·6×4·6×6 và chế độ L1·L2·L3.",
      "Puzzle ubin: hubungkan gambar dengan kata Korea atau Inggris memakai garis yang boleh berbelok dua kali. Pilih Korea·Inggris·keduanya, papan 4×4·6×4·6×6, dan mode L1·L2·L3.",
      "ปริศนาต่อแผ่น: ลากเส้นเชื่อมภาพกับคำเกาหลีหรืออังกฤษโดยหักได้ไม่เกินสองครั้งเพื่อลบ เลือกภาษาเกาหลี·อังกฤษ·ทั้งสอง บอร์ด 4×4·6×4·6×6 และโหมด L1·L2·L3",
      "Puzle de fichas: une la imagen con la palabra en coreano o inglés mediante una línea con hasta dos giros y elimínalas. Elige coreano·inglés·ambos, tablero 4×4·6×4·6×6 y modos L1·L2·L3.",
      "لغز بلاطات: صل الصورة بالكلمة الكورية أو الإنجليزية بخط يتجه مرتين على الأكثر ثم احذفهما. اختر كوري·إنجليزي·معًا ولوح 4×4·6×4·6×6 وأنماط L1·L2·L3.",
      "絵と言葉を2回以内の折れ線でつないで消すタイルパズル。韓国語・英語・両方、4×4·6×4·6×6 の盤、L1·L2·L3 学習モードを選べます。",
    ],
  },
  word_rain: {
    name: ["링고 클릭: 워드 레인", "Lingo Click: Word Rain", "လင်ဂိုကိုက်စ် — ဝါဒ်ရိန်း", "लिंगो क्लिक: वर्ड रेन", "Lingo Click: Mưa từ", "Lingo Click: Hujan Kata", "ลิงโก้คลิก: เวิร์ดเรน", "Lingo Click: Lluvia de palabras", "لينغو كليك: مطر الكلمات", "リンゴクリック：ワードレイン"],
    desc: [
      "위에서 천천히 내려오는 영단어(또는 한국어 단어)를 타이핑하거나 말해서 맞히는 낙하 단어 게임입니다. 20단어를 끝내면 스테이지 클리어!",
      "A falling-word game: type (or say) the English word — or the Korean word — as it slowly drops from above. Clear 20 words to finish the stage!",
      "အပေါ်မှ ဖြည်းညင်းစွာ ကျလာသော အင်္ဂလိပ်(သို့) ကိုရီးယားစကားလုံးကို ရိုက်၍ သို့မဟုတ် ပြော၍ ဖြေသည့် ဂိမ်း။ ၂၀ လုံးပြီးလျှင် စတေ့ဂျ်အောင်မြင်!",
      "ऊपर से धीरे-धीरे गिरते अंग्रेज़ी (या कोरियाई) शब्द को टाइप करें या बोलकर पहचानें। 20 शब्द पूरे हुए तो स्टेज क्लियर!",
      "Trò chơi từ rơi: gõ (hoặc nói) từ tiếng Anh — hay từ tiếng Hàn — đang rơi chậm từ trên xuống. Xong 20 từ là qua màn!",
      "Game kata jatuh: ketik (atau ucapkan) kata Inggris — atau kata Korea — yang turun perlahan dari atas. Selesaikan 20 kata untuk lulus tahap!",
      "เกมคำโปรยลง: พิมพ์ (หรือพูด) คำอังกฤษ — หรือคำเกาหลี — ที่ค่อย ๆ โปรยลงมาจากด้านบน ครบ 20 คำคือผ่านด่าน!",
      "Juego de palabras que caen: escribe (o di) la palabra en inglés — o en coreano — mientras baja lentamente. ¡Completa 20 palabras para pasar la etapa!",
      "لعبة الكلمات الساقطة: اكتب (أو انطق) الكلمة الإنجليزية — أو الكورية — وهي تنزل ببطء من الأعلى. أكمل 20 كلمة لإنهاء المرحلة!",
      "上からゆっくり落ちてくる英単語（または韓国語）をタイプしたり話したりして当てるゲーム。20語クリアでステージクリア！",
    ],
  },
};

const P24_TRANSLATIONS = {};
P24_LANG_ORDER.forEach((lang, i) => {
  const lingo = {};
  for (const key of Object.keys(UI_ROWS)) lingo[key] = UI_ROWS[key][i];
  P24_TRANSLATIONS[lang] = {
    p24: { lingo },
    game: {
      catalog: {
        lingo_match: { name: CATALOG_ROWS.lingo_match.name[i], desc: CATALOG_ROWS.lingo_match.desc[i] },
        word_rain: { name: CATALOG_ROWS.word_rain.name[i], desc: CATALOG_ROWS.word_rain.desc[i] },
      },
    },
  };
});

export { P24_TRANSLATIONS, UI_ROWS as P24_LINGO_UI_ROWS, CATALOG_ROWS as P24_LINGO_CATALOG_ROWS };

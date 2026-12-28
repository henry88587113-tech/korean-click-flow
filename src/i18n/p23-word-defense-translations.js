// 👾 2026-12-28 몬스터 단어 막기 (Word Defense) 정식 탑재 — 문구 i18n (10개 언어)
//   p23.wordDefense.*               : 게임 화면·3단계 안내·게임 오버·힌트
//   game.catalog.word_defense.*     : 게임 목록 카드 이름·설명
//   기존 locale JSON 은 건드리지 않고 locales/index.js 에서 deep-merge 한다.
//
//   각 행은 [ko, en, my, hi, vi, id, th, es, ar, ja] 순서 — 10개 언어 모두 빈 값 없이 채운다.
//   내용(한국어 문장·한국어 뜻)은 학습 내용이라 번역하지 않는다 — 여기에는 화면 문구만 둔다.

export const P23_LANG_ORDER = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

// prettier-ignore
const UI_ROWS = {
  title: ["몬스터 단어 막기", "Monster Word Defense", "မွန်စတာစကားလုံးကာကွယ်ခြင်း", "मॉन्स्टर शब्द डिफ़ेंस", "Phòng thủ từ vựng quái vật", "Pertahanan Kata Monster", "ป้องกันคำศัพท์จากมอนสเตอร์", "Defensa de palabras monstruo", "دفاع كلمات الوحوش", "モンスター単語防衛"],
  sub: ["타워 디펜스", "Tower Defense", "မျှော်စင်ကာကွယ်ရေးဂိမ်း", "टावर डिफ़ेंस", "Tháp phòng thủ", "Tower defense", "เกมป้องกันฐาน", "Defensa de torre", "دفاع الأبراج", "タワーディフェンス"],
  homeAria: ["게임 목록으로", "Back to games", "ဂိမ်းစာရင်းသို့ ပြန်သွားရန်", "गेम सूची पर वापस", "Về danh sách trò chơi", "Kembali ke daftar game", "กลับไปหน้ารวมเกม", "Volver a los juegos", "العودة إلى قائمة الألعاب", "ゲーム一覧へ"],
  installAria: ["앱 설치 안내", "Install app", "အက်ပ်ထည့်သွင်းရန်", "ऐप इंस्टॉल करें", "Cài ứng dụng", "Pasang aplikasi", "ติดตั้งแอป", "Instalar app", "تثبيت التطبيق", "アプリのインストール"],
  soundOnAria: ["소리 켜짐 — 누르면 끄기", "Sound on — tap to mute", "အသံဖွင့်ထားသည် — ပိတ်ရန် နှိပ်ပါ", "आवाज़ चालू — बंद करने के लिए दबाएँ", "Bật âm — nhấn để tắt", "Suara aktif — ketuk untuk matikan", "เปิดเสียง — แตะเพื่อปิด", "Sonido activado — toca para silenciar", "الصوت مفعّل — اضغط للكتم", "音あり — 押すと消音"],
  soundOffAria: ["소리 꺼짐 — 누르면 켜기", "Sound off — tap to turn on", "အသံပိတ်ထားသည် — ဖွင့်ရန် နှိပ်ပါ", "आवाज़ बंद — चालू करने के लिए दबाएँ", "Tắt âm — nhấn để bật", "Suara mati — ketuk untuk nyalakan", "ปิดเสียง — แตะเพื่อเปิด", "Sonido desactivado — toca para activar", "الصوت مكتوم — اضغط للتشغيل", "消音中 — 押すと音を出す"],
  helpAria: ["어떻게 하는지 다시 보기", "Show how to play again", "ကစားနည်းကို ထပ်ကြည့်ရန်", "फिर से देखें कैसे खेलें", "Xem lại cách chơi", "Lihat cara main lagi", "ดูวิธีเล่นอีกครั้ง", "Ver cómo se juega otra vez", "عرض طريقة اللعب مرة أخرى", "あそび方をもう一度見る"],
  score: ["점수", "Score", "အမှတ်", "स्कोर", "Điểm", "Skor", "คะแนน", "Puntos", "النقاط", "スコア"],
  combo: ["콤보", "Combo", "ကွန်ဘို", "कॉम्बो", "Chuỗi", "Kombo", "คอมโบ", "Combo", "الكومبو", "コンボ"],
  wave: ["웨이브", "Wave", "လှိုင်း", "वेव", "Đợt", "Gelombang", "เวฟ", "Oleada", "الموجة", "ウェーブ"],
  heartsAria: ["하트 {n}개", "{n} hearts", "နှလုံး {n} ခု", "{n} दिल", "{n} trái tim", "{n} hati", "หัวใจ {n} ดวง", "{n} corazones", "{n} قلوب", "ハート{n}個"],
  guide1Title: ["몬스터가 걸어와요", "Monsters are coming!", "မွန်စတာတွေ လာနေပြီ!", "मॉन्स्टर आ रहे हैं!", "Quái vật đang tới!", "Monster datang!", "มอนสเตอร์กำลังมา!", "¡Vienen los monstruos!", "الوحوش قادمة!", "モンスターが歩いてくる"],
  guide1Desc: ["몬스터가 머리에 문제를 쓰고 우리 집으로 걸어와요.", "Each monster wears a question on its head and walks toward our house.", "မွန်စတာတစ်ကိုင်းချင်းစီက ခေါင်းပေါ်မှာ မေးခွန်းတစ်ခုထားပြီး အိမ်ဆီ လျှောက်လာတယ်။", "हर मॉन्स्टर के सिर पर एक सवाल लिखा है और वह हमारे घर की ओर चलता आता है।", "Mỗi con quái vật mang một câu hỏi trên đầu và đi về phía ngôi nhà của chúng ta.", "Setiap monster membawa soal di kepalanya dan berjalan menuju rumah kita.", "มอนสเตอร์แต่ละตัวมีคำถามอยู่บนหัวและเดินมาที่บ้านของเรา", "Cada monstruo lleva una pregunta en la cabeza y camina hacia nuestra casa.", "يحمل كل وحش سؤالاً على رأسه ويسير نحو بيتنا.", "モンスターが頭に問題を書いて家に向かって歩いてきます。"],
  guide2Title: ["3색 대포로 정답을 쏴요", "Fire the right cannon", "အရောင်သုံးမျိုးအမြောက်နဲ့ အဖြေမှန်ကို ပစ်ပါ", "सही तोप से निशाना लगाएँ", "Bắn đại bác đúng", "Tembak meriam yang benar", "ยิงปืนใหญ่สามสีให้ถูก", "Dispara el cañón correcto", "أطلق المدفع الصحيح", "3色の大砲で正解を撃とう"],
  guide2Desc: ["맨 앞 몬스터의 문제를 보고, 아래 3색 대포에서 정답(과거·현재·미래 또는 뜻)을 누르면 빔이 펑!", "Read the front monster and press the right cannon below (past · present · future or the meaning). BOOM!", "ရှေ့ဆုံးမွန်စတာရဲ့ မေးခွန်းကိုကြည့်ပြီး အောက်က အရောင်သုံးမျိုးအမြောက်ထဲက အဖြေမှန် (အတိတ် · ပစ္စုပ္ပန် · အနာဂတ် သို့မဟုတ် အဓိပ္ပာယ်) ကို နှိပ်ပါ။ ဗွန်!", "सबसे आगे वाले मॉन्स्टर का सवाल पढ़ें और नीचे की सही रंगीन तोप दबाएँ (भूत · वर्तमान · भविष्य या अर्थ)। बूम!", "Đọc con quái vật đi đầu rồi nhấn đại bác đúng bên dưới (quá khứ · hiện tại · tương lai hoặc nghĩa). BÙM!", "Baca monster paling depan, lalu tekan meriam yang benar di bawah (lampau · kini · akan datang atau arti). BOOM!", "อ่านคำถามของมอนสเตอร์ตัวหน้าสุด แล้วกดปืนใหญ่สีที่ถูกด้านล่าง (อดีต · ปัจจุบัน · อนาคต หรือความหมาย) บูม!", "Lee al monstruo de adelante y pulsa el cañón correcto de abajo (pasado · presente · futuro o el significado). ¡BOOM!", "اقرأ سؤال الوحش في المقدمة واضغط المدفع الصحيح في الأسفل (الماضي · المضارع · المستقبل أو المعنى). بووم!", "先頭のモンスターの問題を見て、下の3色の大砲から正解（過去・現在・未来または意味）を押すとビームが発射！"],
  guide3Title: ["하트 3개를 지켜요", "Protect your 3 hearts", "နှလုံး ၃ ခုကို ကာကွယ်ပါ", "3 दिल बचाएँ", "Bảo vệ 3 trái tim", "Lindungi 3 hatimu", "ปกป้องหัวใจ 3 ดวง", "Protege tus 3 corazones", "احمِ قلوبك الثلاثة", "ハート3つを守ろう"],
  guide3Desc: ["틀리거나 몬스터가 집에 닿으면 하트가 줄어요. 콤보를 쌓으면 점수가 쑥쑥 올라요!", "A wrong answer or a monster reaching the house costs a heart. Build your combo for more points!", "မှားရင် ဒါမှမဟုတ် မွန်စတာအိမ်ကိုရောက်ရင် နှလုံးတစ်ခုလျော့တယ်။ ကွန်ဘိုမြှင့်ရင် အမှတ်ပိုရတယ်!", "गलत जवाब या मॉन्स्टर के घर पहुँचने पर एक दिल कम होता है। कॉम्बो बढ़ाएँ ताकि स्कोर और ऊपर जाए!", "Trả lời sai hoặc quái vật chạm tới nhà sẽ mất một trái tim. Nhân chuỗi để được nhiều điểm hơn!", "Jawaban salah atau monster yang sampai ke rumah mengurangi satu hati. Kumpulkan kombo untuk skor lebih tinggi!", "ตอบผิดหรือมอนสเตอร์ถึงบ้านจะเสียหัวใจหนึ่งดวง สะสมคอมโบเพื่อคะแนนที่สูงขึ้น!", "Una respuesta incorrecta o un monstruo que llega a la casa quita un corazón. ¡Encadena combos para más puntos!", "الإجابة الخاطئة أو وصول الوحش إلى البيت ينقص قلباً. اجمع الكومبو لنقاط أكثر!", "間違えたりモンスターが家に着くとハートが減ります。コンボを重ねるとスコアがぐんぐん上がります！"],
  prev: ["이전", "Back", "နောက်သို့", "पीछे", "Lùi", "Kembali", "ย้อนกลับ", "Atrás", "السابق", "前へ"],
  next: ["다음", "Next", "ရှေ့သို့", "आगे", "Tiếp", "Lanjut", "ถัดไป", "Siguiente", "التالي", "次へ"],
  start: ["시작!", "Start!", "စတင်ပါ!", "शुरू!", "Bắt đầu!", "Mulai!", "เริ่ม!", "¡Empezar!", "ابدأ!", "スタート！"],
  tensePast: ["과거", "Past", "အတိတ်", "भूत", "Quá khứ", "Lampau", "อดีต", "Pasado", "الماضي", "過去"],
  tensePresent: ["현재", "Present", "ပစ္စုပ္ပန်", "वर्तमान", "Hiện tại", "Kini", "ปัจจุบัน", "Presente", "المضارع", "現在"],
  tenseFuture: ["미래", "Future", "အနာဂတ်", "भविष्य", "Tương lai", "Nanti", "อนาคต", "Futuro", "المستقبل", "未来"],
  overTitle: ["하트를 다 잃었어요!", "You lost all hearts!", "နှလုံးအားလုံးကုန်သွားပြီ!", "सारे दिल खत्म हो गए!", "Hết cả trái tim rồi!", "Semua hati habis!", "หัวใจหมดแล้ว!", "¡Perdiste todos los corazones!", "خسرت كل القلوب!", "ハートがなくなりました！"],
  again: ["다시 하기", "Play again", "ထပ်ကစားရန်", "फिर खेलें", "Chơi lại", "Main lagi", "เล่นอีกครั้ง", "Jugar otra vez", "العب مرة أخرى", "もう一度プレイ"],
  toGames: ["다른 게임 고르기", "Pick another game", "တခြားဂိမ်းရွေးရန်", "दूसरा गेम चुनें", "Chọn trò khác", "Pilih game lain", "เลือกเกมอื่น", "Elegir otro juego", "اختر لعبة أخرى", "別のゲームを選ぶ"],
  best: ["최고 점수", "Best score", "အကောင်းဆုံးအမှတ်", "सर्वश्रेष्ठ स्कोर", "Điểm cao nhất", "Skor terbaik", "คะแนนสูงสุด", "Mejor puntuación", "أفضل نتيجة", "最高スコア"],
  newBest: ["신기록!", "New record!", "စံချိန်သစ်!", "नया रिकॉर्ड!", "Kỷ lục mới!", "Rekor baru!", "สถิติใหม่!", "¡Nuevo récord!", "رقم قياسي جديد!", "新記録！"],
  correct: ["정답!", "Correct!", "မှန်တယ်!", "सही!", "Đúng rồi!", "Benar!", "ถูกต้อง!", "¡Correcto!", "إجابة صحيحة!", "正解！"],
  wrongPrefix: ["앗! 정답은", "Oops! Answer:", "အိုး! အဖြေမှန်က", "ओह! सही जवाब है", "Ối! Đáp án là", "Ups! Jawabannya", "อ๊ะ! คำตอบคือ", "¡Ups! La respuesta es", "عذراً! الإجابة:", "おしい！正解は"],
  reached: ["집에 닿았어요!", "Reached the house!", "အိမ်ကိုရောက်သွားပြီ!", "घर तक पहुँच गया!", "Chạm tới nhà!", "Sampai di rumah!", "ถึงบ้านแล้ว!", "¡Llegó a la casa!", "وصل إلى البيت!", "家に着いた！"],
  waveUp: ["웨이브 {n}! 빨라져요", "Wave {n}! Faster now", "လှိုင်း {n}! ပိုမြန်လာပြီ", "वेव {n}! और तेज़", "Đợt {n}! Nhanh hơn", "Gelombang {n}! Lebih cepat", "เวฟ {n}! เร็วขึ้น", "¡Oleada {n}! Más rápido", "الموجة {n}! أسرع الآن", "ウェーブ{n}！速くなるよ"],
  hintLabel: ["정답", "Answer", "အဖြေ", "जवाब", "Đáp án", "Jawaban", "คำตอบ", "Respuesta", "الإجابة", "正解"],
  entryTitle: ["👾 몬스터 단어 막기", "👾 Monster Word Defense", "👾 မွန်စတာစကားလုံးကာကွယ်ခြင်း", "👾 मॉन्स्टर शब्द डिफ़ेंस", "👾 Phòng thủ từ vựng quái vật", "👾 Pertahanan Kata Monster", "👾 ป้องกันคำศัพท์จากมอนสเตอร์", "👾 Defensa de palabras monstruo", "👾 دفاع كلمات الوحوش", "👾 モンスター単語防衛"],
  entryDesc: ["몬스터가 머리에 쓴 과거·현재·미래 문장과 영어 낱말을 3색 대포로 막아요. 하트 3개를 지키고 콤보를 쌓아 최고 점수에 도전!", "Block monsters that carry past, present and future sentences and English words on their heads — fire the right one of three cannons. Guard your 3 hearts and build your combo for a high score!", "မွန်စတာတွေရဲ့ ခေါင်းပေါ်က အတိတ်·ပစ္စုပ္ပန်·အနာဂတ် စာကြောင်းတွေနဲ့ အင်္ဂလိပ်စကားလုံးတွေကို အရောင်သုံးမျိုးအမြောက်နဲ့ ကာကွယ်ပါ။ နှလုံး ၃ ခုကိုထိန်းပြီး ကွန်ဘိုမြှင့်ကာ အမှတ်မြင့်မြင့်ရယူပါ!", "मॉन्स्टर के सिर पर लिखे भूत-वर्तमान-भविष्य वाक्य और अंग्रेज़ी शब्दों को तीन रंगीन तोपों से रोकें। 3 दिल बचाएँ और कॉम्बो जोड़कर ऊँचा स्कोर बनाएँ!", "Dùng ba khẩu đại bác đầy màu sắc để chặn quái vật mang câu quá khứ, hiện tại, tương lai và từ tiếng Anh trên đầu. Giữ 3 trái tim và nhân chuỗi để đạt điểm cao!", "Hentikan monster yang membawa kalimat lampau, kini, nanti dan kata bahasa Inggris di kepalanya dengan tiga meriam warna. Jaga 3 hati dan kumpulkan kombo untuk skor tertinggi!", "ใช้ปืนใหญ่สามสีป้องกันมอนสเตอร์ที่มีประโยคอดีต ปัจจุบัน อนาคต และคำภาษาอังกฤษอยู่บนหัว ปกป้องหัวใจ 3 ดวงและสะสมคอมโบเพื่อทำคะแนนสูงสุด!", "Bloquea monstruos que llevan en la cabeza frases en pasado, presente y futuro y palabras en inglés: dispara el cañón correcto de los tres. ¡Protege tus 3 corazones y haz combos para lograr un gran puntaje!", "أوقف الوحوش التي تحمل على رأسها جملاً في الماضي والمضارع والمستقبل وكلمات إنجليزية، بأحد المدافع الثلاثة الملوّنة. احمِ قلوبك الثلاثة واجمع الكومبو لأعلى نتيجة!", "モンスターが頭にのせた過去・現在・未来の文や英単語を、3色の大砲で防ごう。ハート3つを守ってコンボでハイスコアに挑戦！"],
  entryCta: ["지금 막기", "Play now", "ယခုကစားပါ", "अभी खेलें", "Chơi ngay", "Main sekarang", "เล่นเลย", "Jugar ahora", "العب الآن", "今すぐ遊ぶ"],
  entryAria: ["몬스터 단어 막기 게임 시작하기", "Start Monster Word Defense", "မွန်စတာစကားလုံးကာကွယ်ခြင်း စတင်ရန်", "मॉन्स्टर शब्द डिफ़ेंस शुरू करें", "Bắt đầu Phòng thủ từ vựng quái vật", "Mulai Pertahanan Kata Monster", "เริ่มเกมป้องกันคำศัพท์จากมอนสเตอร์", "Empezar Defensa de palabras monstruo", "ابدأ دفاع كلمات الوحوش", "モンスター単語防衛をはじめる"],
};

// prettier-ignore
const CATALOG_ROWS = {
  name: ["몬스터 단어 막기", "Monster Word Defense", "မွန်စတာစကားလုံးကာကွယ်ခြင်း", "मॉन्स्टर शब्द डिफ़ेंस", "Phòng thủ từ vựng quái vật", "Pertahanan Kata Monster", "ป้องกันคำศัพท์จากมอนสเตอร์", "Defensa de palabras monstruo", "دفاع كلمات الوحوش", "モンスター単語防衛"],
  desc: [
    "몬스터가 머리에 쓴 한국어 문장의 시제(과거·현재·미래)와 영어 낱말의 뜻을 3색 대포로 막아 집을 지키는 타워 디펜스 단어 게임입니다.",
    "A tower-defense word game: read the tense of the Korean sentence (past · present · future) or the meaning of the English word on each monster's head, then fire the right one of three cannons to protect your house.",
    "မျှော်စင်ကာကွယ်ရေးပုံစံ စကားလုံးဂိမ်း — မွန်စတာခေါင်းပေါ်က ကိုရီးယားစာကြောင်းရဲ့ ကာလ (အတိတ် · ပစ္စုပ္ပန် · အနာဂတ်) သို့မဟုတ် အင်္ဂလိပ်စကားလုံးရဲ့ အဓိပ္ပာယ်ကို ဖတ်ပြီး အမြောက်မှန်ကိုပစ်ကာ အိမ်ကို ကာကွယ်ပါ။",
    "टावर डिफ़ेंस शब्द गेम: हर मॉन्स्टर के सिर पर लिखे कोरियाई वाक्य का काल (भूत · वर्तमान · भविष्य) या अंग्रेज़ी शब्द का अर्थ पढ़ें और सही तोप दागकर घर बचाएँ।",
    "Trò chơi từ vựng kiểu tháp phòng thủ: đọc thì của câu tiếng Hàn (quá khứ · hiện tại · tương lai) hoặc nghĩa của từ tiếng Anh trên đầu quái vật rồi bắn đại bác đúng để bảo vệ ngôi nhà.",
    "Game kata bergaya tower defense: baca kala kalimat Korea (lampau · kini · nanti) atau arti kata bahasa Inggris di kepala monster, lalu tembak meriam yang benar untuk menjaga rumah.",
    "เกมคำศัพท์แบบป้องกันฐาน: อ่านกาลของประโยคภาษาเกาหลี (อดีต · ปัจจุบัน · อนาคต) หรือความหมายของคำภาษาอังกฤษบนหัวมอนสเตอร์ แล้วยิงปืนใหญ่ให้ถูกเพื่อปกป้องบ้าน",
    "Juego de palabras tipo torre: lee el tiempo del verbo coreano (pasado · presente · futuro) o el significado de una palabra en inglés en la cabeza de cada monstruo y dispara el cañón correcto para defender tu casa.",
    "لعبة كلمات على طريقة دفاع الأبراج: اقرأ زمن الجملة الكورية (الماضي · المضارع · المستقبل) أو معنى الكلمة الإنجليزية على رأس كل وحش، ثم أطلق المدفع الصحيح لتحمي بيتك.",
    "モンスターの頭にある韓国語の文の時制（過去・現在・未来）や英単語の意味を読み、3色の大砲で正解を撃って家を守るタワーディフェンス単語ゲームです。",
  ],
};

const P23_TRANSLATIONS = {};
P23_LANG_ORDER.forEach((lang, i) => {
  const wordDefense = {};
  for (const key of Object.keys(UI_ROWS)) wordDefense[key] = UI_ROWS[key][i];
  P23_TRANSLATIONS[lang] = {
    wordDefense,
    game: {
      catalog: {
        word_defense: {
          name: CATALOG_ROWS.name[i],
          desc: CATALOG_ROWS.desc[i],
        },
      },
    },
  };
});

export { P23_TRANSLATIONS, UI_ROWS as P23_WORD_DEFENSE_UI_ROWS, CATALOG_ROWS as P23_WORD_DEFENSE_CATALOG_ROWS };

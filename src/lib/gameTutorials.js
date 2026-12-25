// 2026-12-26 🎮 말문클릭 공통 인터랙티브 튜토리얼 — 15게임 단계·10개 언어 문구·표시 규칙(화면 없는 순수 JS)
//
//  · 이 파일은 JSX 없이 동작하는 순수 모듈이라 qa-gate 테스트에서 그대로 import 한다.
//  · 배틀링고(battlelingo-app) 승인본을 그대로 이식하고, 말문클릭 게임 종류에 맞춰 단계를 다시 썼다.
//  · 처음 1번만 자동 실행: localStorage 키 `kcf.tutorial.v1.{gameKey}` 에 "1" 을 저장한다.
//    끝까지 보거나 [건너뛰기 >] 를 누르면 저장되어 다음부터는 바로 게임이 시작된다.
//  · 안전 가드: 실시간 대결방(liveMatch)에서는 절대 자동으로 띄우지 않는다(수동 [?] 로만).

export const TUTORIAL_LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
export const TUTORIAL_STORAGE_PREFIX = "kcf.tutorial.v1.";

export function tutorialLang(lang) {
  const code = String(lang || "ko").trim().toLowerCase().split(/[-_]/)[0];
  return TUTORIAL_LANGS.includes(code) ? code : "ko";
}

function rowToText(row, lang) {
  const idx = TUTORIAL_LANGS.indexOf(tutorialLang(lang));
  const index = idx < 0 ? 0 : idx;
  return row[index] || row[0] || "";
}

// 공통 버튼·화살표 라벨 (10개 언어: ko, en, my, hi, vi, id, th, es, ar, ja)
export const TUTORIAL_UI = {
  skip: ["건너뛰기", "Skip", "ကျော်ရန်", "छोड़ें", "Bỏ qua", "Lewati", "ข้าม", "Saltar", "تخطي", "スキップ"],
  next: ["다음", "Next", "ရှေ့သို့", "अगला", "Tiếp theo", "Lanjut", "ถัดไป", "Siguiente", "التالي", "次へ"],
  start: ["시작!", "Start!", "စတင်!", "शुरू करें!", "Bắt đầu!", "Mulai!", "เริ่ม!", "¡Empezar!", "ابدأ!", "スタート！"],
  help: ["게임 방법", "How to play", "ကစားနည်း", "कैसे खेलें", "Cách chơi", "Cara bermain", "วิธีเล่น", "Cómo jugar", "طريقة اللعب", "遊び方"],
  click: ["클릭", "Click", "နှိပ်ပါ", "क्लिक करें", "Nhấn", "Klik", "แตะ", "Toca", "اضغط", "クリック"],
  type: ["입력", "Type", "ရိုက်ပါ", "टाइप करें", "Gõ", "Ketik", "พิมพ์", "Escribe", "اكتب", "入力"],
  check: ["확인", "Look", "ကြည့်ပါ", "देखें", "Xem", "Lihat", "ดู", "Observa", "انظر", "確認"],
};

export function tutorialUi(key, lang = "ko") {
  const row = TUTORIAL_UI[key];
  if (!row) return String(key || "");
  return rowToText(row, lang);
}

// 게임별 단계 — target 은 게임 화면 요소의 `data-tutorial="…"` 값과 정확히 같아야 한다.
// arrow 는 TUTORIAL_UI 의 라벨 키(click · type · check) 중 하나.
// text 순서는 TUTORIAL_LANGS: [ko, en, my, hi, vi, id, th, es, ar, ja]
export const GAME_TUTORIALS = {
  // ── 1. 타이핑 게임 ──────────────────────────────────────────────────────
  typing: {
    steps: [
      {
        target: "typing-prompt",
        arrow: "check",
        text: [
          "위에 보이는 문장을 그대로 따라 쳐요. 띄어쓰기만 정확하면 문장부호는 없어도 돼요!",
          "Type the sentence you see above. Just get the spaces right — punctuation isn't needed!",
          "အပေါ်တွင် မြင်ရသော စာကြောင်းကို အတိုင်းရိုက်ထည့်ပါ။ နေရာလွတ်သာ မှန်ရင် ပုဒ်ဖြတ်ပုဒ်ရပ်များ မလိုပါဘူး!",
          "ऊपर दिखाया गया वाक्य वैसा ही टाइप करें। सिर्फ़ खाली जगह (space) सही हो तो विराम चिह्न नहीं भी चलेंगे!",
          "Gõ lại đúng câu hiển thị ở trên. Chỉ cần đúng khoảng trắng, không cần dấu câu!",
          "Ketik kalimat yang terlihat di atas. Cukup spasi yang benar, tanda baca tidak perlu!",
          "พิมพ์ประโยคที่เห็นด้านบนให้ตรง แค่เว้นวรรคถูกต้อง เครื่องหมายวรรคตอนไม่ต้องก็ได้!",
          "Escribe la frase que ves arriba. ¡Solo importan los espacios; no hace falta puntuación!",
          "اكتب الجملة التي تراها في الأعلى كما هي. يكفي أن تكون المسافات صحيحة، ولا تحتاج إلى علامات الترقيم!",
          "上に表示された文をそのまま入力しましょう。空白さえ合っていれば、句読点はなくても大丈夫！",
        ],
      },
      {
        target: "typing-input",
        arrow: "type",
        text: [
          "아래 입력칸에 문장을 그대로 입력해요.",
          "Type the sentence into the box below.",
          "အောက်က ကွက်ထဲမှာ စာကြောင်းကို အတိုင်းရိုက်ထည့်ပါ။",
          "नीचे दिए बॉक्स में वाक्य टाइप करें।",
          "Gõ câu vào ô nhập ở bên dưới.",
          "Ketik kalimatnya di kotak di bawah.",
          "พิมพ์ประโยคลงในช่องด้านล่าง",
          "Escribe la frase en el cuadro de abajo.",
          "اكتب الجملة في الخانة بالأسفل.",
          "下の入力欄に文をそのまま入力しましょう。",
        ],
      },
      {
        target: "typing-submit",
        arrow: "click",
        text: [
          "다 쳤으면 [제출] 버튼을 누르거나 Enter(↵)를 눌러요!",
          "When you finish, tap [Submit] or press Enter (↵)!",
          "ရိုက်ပြီးလျှင် [ပေးပို့] ခလုတ် သို့မဟုတ် Enter (↵) ကို နှိပ်ပါ!",
          "टाइप कर लिया तो [सबमिट] बटन दबाएँ या Enter (↵) दबाएँ!",
          "Gõ xong thì bấm nút [Gửi] hoặc phím Enter (↵)!",
          "Sudah selesai? Tekan [Kirim] atau tombol Enter (↵)!",
          "พิมพ์เสร็จแล้วกดปุ่ม [ส่ง] หรือกด Enter (↵)!",
          "Cuando termines, pulsa [Enviar] o Enter (↵).",
          "عند الانتهاء، اضغط [إرسال] أو مفتاح Enter (↵)!",
          "入力できたら [提出] ボタンか Enter（↵）を押しましょう！",
        ],
      },
    ],
  },

  // ── 2. 동사 타이핑 ──────────────────────────────────────────────────────
  verb_typing: {
    steps: [
      {
        target: "verb-prompt",
        arrow: "check",
        text: [
          "영어 뜻을 보고 알맞은 한국어 동사를 떠올려요. 예: eat → 먹다",
          "Read the English meaning and think of the right Korean verb. e.g. eat → 먹다",
          "အင်္ဂလိပ်အဓိပ္ပာယ်ကို ကြည့်ပြီး သင့်တော်သော ကိုရီးယားကြိယာကို စဉ်းစားပါ။ ဥပမာ: eat → 먹다",
          "अंग्रेज़ी अर्थ देखकर सही कोरियाई क्रिया याद कीजिए। जैसे: eat → 먹다",
          "Xem nghĩa tiếng Anh và nghĩ đến động từ tiếng Hàn phù hợp. Ví dụ: eat → 먹다",
          "Lihat arti bahasa Inggrisnya, lalu pikirkan kata kerja Korea yang tepat. Contoh: eat → 먹다",
          "ดูความหมายภาษาอังกฤษแล้วนึกถึงคำกริยาภาษาเกาหลีที่ถูกต้อง เช่น eat → 먹다",
          "Mira el significado en inglés y piensa en el verbo coreano correcto. Ej.: eat → 먹다",
          "انظر إلى المعنى بالإنجليزية وفكّر في الفعل الكوري المناسب. مثال: eat → 먹다",
          "英語の意味を見て、合う韓国語の動詞を思い浮かべましょう。例：eat → 먹다",
        ],
      },
      {
        target: "verb-input",
        arrow: "type",
        text: [
          "조건에 맞게 바꾼 동사를 입력칸에 쳐요.",
          "Type the verb in the right form into the box.",
          "အခြေအနေနှင့်အညီ ပြောင်းထားသော ကြိယာကို ကွက်ထဲ ရိုက်ထည့်ပါ။",
          "शर्त के अनुसार बदला हुआ क्रिया रूप बॉक्स में टाइप करें।",
          "Gõ dạng động từ đã biến đổi theo điều kiện vào ô nhập.",
          "Ketik kata kerja yang sudah diubah sesuai ketentuan di kotak.",
          "พิมพ์คำกริยาที่เปลี่ยนรูปตามเงื่อนไขลงในช่อง",
          "Escribe en el cuadro el verbo en la forma correcta.",
          "اكتب الفعل بصيغته الصحيحة في الخانة.",
          "条件に合わせて変えた動詞を入力欄に入力しましょう。",
        ],
      },
      {
        target: "verb-submit",
        arrow: "click",
        text: [
          "다 쳤으면 [제출] 버튼을 누르거나 Enter(↵)를 눌러요!",
          "When you finish, tap [Submit] or press Enter (↵)!",
          "ရိုက်ပြီးလျှင် [ပေးပို့] ခလုတ် သို့မဟုတ် Enter (↵) ကို နှိပ်ပါ!",
          "टाइप कर लिया तो [सबमिट] बटन दबाएँ या Enter (↵) दबाएँ!",
          "Gõ xong thì bấm nút [Gửi] hoặc phím Enter (↵)!",
          "Sudah selesai? Tekan [Kirim] atau tombol Enter (↵)!",
          "พิมพ์เสร็จแล้วกดปุ่ม [ส่ง] หรือกด Enter (↵)!",
          "Cuando termines, pulsa [Enviar] o Enter (↵).",
          "عند الانتهاء، اضغط [إرسال] أو مفتاح Enter (↵)!",
          "入力できたら [提出] ボタンか Enter（↵）を押しましょう！",
        ],
      },
    ],
  },

  // ── 3. 빈칸 채우기 ──────────────────────────────────────────────────────
  fill_blank: {
    steps: [
      {
        target: "fb-prompt",
        arrow: "check",
        text: [
          "빈칸( __ )이 있는 문장을 잘 읽어 봐요.",
          "Read the sentence with the blank ( __ ) carefully.",
          "ကွက်လပ် ( __ ) ပါသော စာကြောင်းကို သေချာဖတ်ပါ။",
          "खाली जगह ( __ ) वाला वाक्य ध्यान से पढ़ें।",
          "Đọc kỹ câu có chỗ trống ( __ ).",
          "Baca kalimat dengan bagian kosong ( __ ) dengan teliti.",
          "อ่านประโยคที่มีช่องว่าง ( __ ) ให้ดี",
          "Lee con atención la frase con el hueco ( __ ).",
          "اقرأ الجملة التي بها فراغ ( __ ) بتمعّن.",
          "空欄（ __ ）のある文をよく読みましょう。",
        ],
      },
      {
        target: "fb-choices",
        arrow: "click",
        text: [
          "빈칸에 들어갈 알맞은 말을 골라서 하나만 누르세요!",
          "Choose the word that fits the blank — tap just one!",
          "ကွက်လပ်နှင့် ကိုက်ညီသော စကားလုံးကို တစ်ခုတည်း နှိပ်ပါ!",
          "खाली जगह में फ़िट होने वाला शब्द चुनकर सिर्फ़ एक दबाएँ!",
          "Chọn từ hợp với chỗ trống — chỉ nhấn một đáp án!",
          "Pilih kata yang cocok untuk bagian kosong — ketuk satu saja!",
          "เลือกคำที่เหมาะกับช่องว่าง แล้วแตะเพียงคำเดียว!",
          "Elige la palabra que encaja en el hueco: ¡toca solo una!",
          "اختر الكلمة المناسبة للفراغ — اضغط واحدة فقط!",
          "空欄に入る正しい言葉を1つだけ押しましょう！",
        ],
      },
      {
        target: "fb-card",
        arrow: "check",
        text: [
          "누르면 바로 정답을 확인해요. 맞으면 점수, 틀리면 정답이 보여요!",
          "Tap and you'll see right away if it's correct. Right = points, wrong = the answer is shown!",
          "နှိပ်လိုက်လျှင် မှန်/မှား ချက်ချင်းသိရမည်။ မှန်လျှင် အမှတ်၊ မှားလျှင် အဖြေပြမည်!",
          "दबाते ही सही/ग़लत तुरंत पता चलेगा। सही = अंक, ग़लत = जवाब दिखेगा!",
          "Nhấn là biết ngay đúng hay sai. Đúng được điểm, sai sẽ hiện đáp án!",
          "Begitu diketuk langsung terlihat benar atau salah. Benar = skor, salah = jawaban ditampilkan!",
          "แตะแล้วจะรู้ทันทีว่าถูกหรือผิด ถูกได้คะแนน ผิดจะแสดงคำตอบ!",
          "Al tocar verás al instante si es correcto. ¡Bien = puntos, mal = te muestra la respuesta!",
          "بمجرد الضغط سترى فورًا إن كانت صحيحة. صحيحة = نقاط، خاطئة = تظهر الإجابة!",
          "押すとすぐに正解か確認できます。正解なら得点、不正解なら答えが表示されます！",
        ],
      },
    ],
  },

  // ── 4. 문장 나열 ────────────────────────────────────────────────────────
  sentence_order: {
    steps: [
      {
        target: "so-bank",
        arrow: "click",
        text: [
          "아래 단어 조각을 순서대로 하나씩 눌러요. 위 칸에 차례대로 쌓여요!",
          "Tap the word pieces below one by one in order. They stack up in the box above!",
          "အောက်က စကားလုံးအပိုင်းအစများကို အစဉ်လိုက် တစ်ခုချင်းနှိပ်ပါ။ အပေါ်ကွက်ထဲ စီသွားမည်!",
          "नीचे के शब्द टुकड़े क्रम से एक-एक करके दबाएँ। ऊपर वाले बॉक्स में वे क्रम से जमा होंगे!",
          "Nhấn từng mảnh từ ở dưới theo đúng thứ tự. Chúng sẽ xếp dần vào ô phía trên!",
          "Ketuk potongan kata di bawah satu per satu sesuai urutan. Nanti tersusun di kotak atas!",
          "แตะชิ้นคำด้านล่างทีละชิ้นตามลำดับ จะเรียงเข้าไปในช่องด้านบน!",
          "Toca las piezas de palabras de abajo en orden, una por una. ¡Se van apilando en el recuadro de arriba!",
          "اضغط قطع الكلمات بالأسفل واحدة تلو الأخرى بالترتيب. تتجمع في الصندوق أعلاه!",
          "下の単語チップを正しい順番に1つずつ押しましょう。上の枠に並びます！",
        ],
      },
      {
        target: "so-selected",
        arrow: "check",
        text: [
          "다 넣으면 저절로 확인돼요. 틀린 조각을 누르면 다시 뺄 수 있어요!",
          "When all pieces are in, it checks automatically. Tap a wrong piece to take it back out!",
          "အားလုံးထည့်ပြီးလျှင် အလိုအလျောက် စစ်ဆေးမည်။ မှားသောအပိုင်းကို နှိပ်လျှင် ပြန်ထုတ်နိုင်သည်!",
          "सारे टुकड़े डालते ही अपने आप जाँच होगी। ग़लत टुकड़े पर दबाकर उसे वापस निकाल सकते हैं!",
          "Đủ các mảnh sẽ tự kiểm tra. Nhấn mảnh sai để lấy ra lại!",
          "Kalau semua sudah masuk, otomatis diperiksa. Ketuk potongan yang salah untuk mengeluarkannya lagi!",
          "ใส่ครบแล้วจะตรวจให้อัตโนมัติ แตะชิ้นที่ผิดเพื่อเอาออกได้!",
          "Al poner todas las piezas se corrige solo. ¡Toca una pieza equivocada para quitarla!",
          "عند إدخال جميع القطع يتم التحقق تلقائيًا. اضغط القطعة الخاطئة لإخراجها من جديد!",
          "すべて入れると自動で確認されます。間違えたチップを押せば戻せます！",
        ],
      },
    ],
  },

  // ── 5. 맞는 문장·틀린 문장 찾기 ─────────────────────────────────────────
  wrong_sentence: {
    steps: [
      {
        target: "ws-instruction",
        arrow: "check",
        text: [
          "매 문제마다 '맞는 문장' 또는 '틀린 문장'을 찾아요. 지시문을 잘 봐요!",
          "Each question asks for the 'correct sentence' or the 'wrong sentence'. Read the instruction!",
          "မေးခွန်းတစ်ခုစီမှာ 'မှန်သောစာကြောင်း' သို့မဟုတ် 'မှားသောစာကြောင်း' ကို ရှာရမည်။ ညွှန်ကြားချက်ကို သေချာကြည့်ပါ!",
          "हर सवाल में 'सही वाक्य' या 'ग़लत वाक्य' खोजना होता है। निर्देश ध्यान से पढ़ें!",
          "Mỗi câu hỏi yêu cầu tìm 'câu đúng' hoặc 'câu sai'. Hãy đọc kỹ đề bài!",
          "Setiap soal meminta mencari 'kalimat benar' atau 'kalimat salah'. Baca instruksinya dengan teliti!",
          "แต่ละข้อจะให้หา 'ประโยคที่ถูกต้อง' หรือ 'ประโยคที่ผิด' อ่านคำสั่งให้ดี!",
          "Cada pregunta pide la 'frase correcta' o la 'frase incorrecta'. ¡Lee bien la instrucción!",
          "في كل سؤال تبحث عن 'الجملة الصحيحة' أو 'الجملة الخاطئة'. انتبه إلى التعليمات!",
          "問題ごとに「正しい文」または「間違った文」を探します。指示をよく読みましょう！",
        ],
      },
      {
        target: "ws-options",
        arrow: "click",
        text: [
          "맞는 문장(또는 틀린 문장) 하나를 누르세요!",
          "Tap the one correct sentence (or the wrong sentence)!",
          "မှန်သောစာကြောင်း (သို့) မှားသောစာကြောင်း တစ်ခုကို နှိပ်ပါ!",
          "सही वाक्य (या ग़लत वाक्य) एक दबाएँ!",
          "Nhấn vào câu đúng (hoặc câu sai) duy nhất!",
          "Ketuk satu kalimat yang benar (atau yang salah)!",
          "แตะประโยคที่ถูกต้อง (หรือประโยคที่ผิด) เพียงข้อเดียว!",
          "¡Toca la única frase correcta (o la incorrecta)!",
          "اضغط الجملة الصحيحة (أو الخاطئة) الواحدة!",
          "正しい文（または間違った文）を1つ押しましょう！",
        ],
      },
    ],
  },

  // ── 6. 티키타카 ─────────────────────────────────────────────────────────
  tikitaka: {
    steps: [
      {
        target: "tt-prompt",
        arrow: "check",
        text: [
          "'가: 질문'을 읽고 '나: __'에 들어갈 말을 생각해요.",
          "Read 'A: question' and think of what goes in 'B: __'.",
          "'က: မေးခွန်း' ကို ဖတ်ပြီး 'ခ: __' မှာ ထည့်ရမည့်စကားကို စဉ်းစားပါ။",
          "'अ: सवाल' पढ़िए और सोचिए कि 'ब: __' में क्या आएगा।",
          "Đọc 'A: câu hỏi' và nghĩ xem 'B: __' nên điền gì.",
          "Baca 'A: pertanyaan' lalu pikirkan isi 'B: __'.",
          "อ่าน 'ก: คำถาม' แล้วคิดว่าช่อง 'ข: __' ควรเป็นอะไร",
          "Lee 'A: pregunta' y piensa qué va en 'B: __'.",
          "اقرأ 'أ: سؤال' وفكّر في الكلمة التي تدخل في 'ب: __'.",
          "「가: 질문」을 읽고 「나: __」에 들어갈 말을 생각해 봅시다.",
        ],
      },
      {
        target: "tt-choices",
        arrow: "click",
        text: [
          "대화가 자연스러워지는 답 하나를 누르세요!",
          "Tap the one answer that makes the conversation natural!",
          "စကားဝိုင်း သဘာဝကျစေမည့် အဖြေတစ်ခုကို နှိပ်ပါ!",
          "ऐसा एक जवाब दबाएँ जिससे बातचीत स्वाभाविक लगे!",
          "Nhấn một đáp án khiến cuộc hội thoại trở nên tự nhiên!",
          "Ketuk satu jawaban yang membuat percakapan jadi alami!",
          "แตะคำตอบหนึ่งข้อที่ทำให้บทสนทนาดูเป็นธรรมชาติ!",
          "¡Toca la respuesta que hace natural la conversación!",
          "اضغط الإجابة الواحدة التي تجعل الحوار طبيعيًا!",
          "会話が自然になる答えを1つ押しましょう！",
        ],
      },
    ],
  },

  // ── 7. 듣기 게임 ────────────────────────────────────────────────────────
  listening: {
    steps: [
      {
        target: "ls-play",
        arrow: "click",
        text: [
          "파란 [재생] 버튼을 눌러 문장을 들어요. 최대 3번까지 들을 수 있어요!",
          "Tap the blue [Play] button to listen. You can play it up to 3 times!",
          "အပြာရောင် [ဖွင့်] ခလုတ်ကို နှိပ်ပြီး စာကြောင်းကို နားထောင်ပါ။ အများဆုံး ၃ ကြိမ် နားထောင်နိုင်သည်!",
          "नीले [चलाएँ] बटन को दबाकर वाक्य सुनें। ज़्यादा से ज़्यादा 3 बार सुन सकते हैं!",
          "Bấm nút [Phát] màu xanh để nghe câu. Có thể nghe tối đa 3 lần!",
          "Tekan tombol [Putar] biru untuk mendengarkan. Bisa diputar sampai 3 kali!",
          "แตะปุ่ม [เล่น] สีน้ำเงินเพื่อฟังประโยค ฟังได้สูงสุด 3 ครั้ง!",
          "Pulsa el botón azul [Reproducir] para escuchar. ¡Puedes escucharlo hasta 3 veces!",
          "اضغط زر [تشغيل] الأزرق لتسمع الجملة. يمكنك الاستماع حتى 3 مرات!",
          "青い [再生] ボタンを押して文を聴きましょう。最大3回まで聴けます！",
        ],
      },
      {
        target: "ls-choices",
        arrow: "click",
        text: [
          "들은 문장과 같은 보기 하나를 고르세요!",
          "Pick the one option that matches what you heard!",
          "ကြားခဲ့ရသော စာကြောင်းနှင့် တူသော ရွေးချယ်စရာတစ်ခုကို ရွေးပါ!",
          "जो सुना उससे मेल खाता एक विकल्प चुनें!",
          "Chọn một đáp án giống với câu bạn đã nghe!",
          "Pilih satu pilihan yang sama dengan kalimat yang kamu dengar!",
          "เลือกตัวเลือกหนึ่งข้อที่ตรงกับประโยคที่ได้ยิน!",
          "¡Elige la opción que coincide con lo que escuchaste!",
          "اختر الخيار الواحد المطابق للجملة التي سمعتها!",
          "聴いた文と同じ選択肢を1つ選びましょう！",
        ],
      },
    ],
  },

  // ── 8. 듣기 받아쓰기 ────────────────────────────────────────────────────
  listening_dictation: {
    steps: [
      {
        target: "dc-play",
        arrow: "click",
        text: [
          "파란 [재생] 버튼을 눌러 문장을 들어요. 최대 2번까지 들을 수 있어요!",
          "Tap the blue [Play] button to listen. You can play it up to 2 times!",
          "အပြာရောင် [ဖွင့်] ခလုတ်ကို နှိပ်ပြီး စာကြောင်းကို နားထောင်ပါ။ အများဆုံး ၂ ကြိမ် နားထောင်နိုင်သည်!",
          "नीले [चलाएँ] बटन से वाक्य सुनें। ज़्यादा से ज़्यादा 2 बार सुन सकते हैं!",
          "Bấm nút [Phát] màu xanh để nghe câu. Có thể nghe tối đa 2 lần!",
          "Tekan tombol [Putar] biru untuk mendengarkan. Bisa diputar sampai 2 kali!",
          "แตะปุ่ม [เล่น] สีน้ำเงินเพื่อฟังประโยค ฟังได้สูงสุด 2 ครั้ง!",
          "Pulsa el botón azul [Reproducir] para escuchar. ¡Puedes escucharlo hasta 2 veces!",
          "اضغط زر [تشغيل] الأزرق لتسمع الجملة. يمكنك الاستماع حتى مرتين!",
          "青い [再生] ボタンを押して文を聴きましょう。最大2回まで聴けます！",
        ],
      },
      {
        target: "dc-input",
        arrow: "type",
        text: [
          "들은 문장을 그대로 입력칸에 쳐요.",
          "Type the sentence you heard into the box, exactly as you heard it.",
          "ကြားခဲ့ရသော စာကြောင်းကို ကွက်ထဲမှာ အတိုင်းရိုက်ထည့်ပါ။",
          "जो सुना उसे वैसा ही बॉक्स में टाइप करें।",
          "Gõ lại đúng câu bạn đã nghe vào ô nhập.",
          "Ketik kalimat yang kamu dengar di kotak, persis seperti yang didengar.",
          "พิมพ์ประโยคที่ได้ยินลงในช่องให้ตรงตามที่ได้ยิน",
          "Escribe en el cuadro la frase que escuchaste, tal cual.",
          "اكتب في الخانة الجملة التي سمعتها كما هي.",
          "聴いた文をそのまま入力欄に入力しましょう。",
        ],
      },
      {
        target: "dc-submit",
        arrow: "click",
        text: [
          "다 쳤으면 [제출하기] 버튼이나 Enter(↵)를 눌러요!",
          "When you finish, tap [Submit] or press Enter (↵)!",
          "ရိုက်ပြီးလျှင် [ပေးပို့] ခလုတ် သို့မဟုတ် Enter (↵) ကို နှိပ်ပါ!",
          "टाइप कर लिया तो [सबमिट करें] बटन या Enter (↵) दबाएँ!",
          "Gõ xong thì bấm nút [Gửi đi] hoặc phím Enter (↵)!",
          "Sudah selesai? Tekan [Kirim] atau tombol Enter (↵)!",
          "พิมพ์เสร็จแล้วกดปุ่ม [ส่งคำตอบ] หรือกด Enter (↵)!",
          "Cuando termines, pulsa [Enviar] o Enter (↵).",
          "عند الانتهاء، اضغط [إرسال] أو مفتاح Enter (↵)!",
          "入力できたら [提出] ボタンか Enter（↵）を押しましょう！",
        ],
      },
    ],
  },

  // ── 9. 이미지 단어 찾기 ─────────────────────────────────────────────────
  image_word_typing: {
    steps: [
      {
        target: "iw-image",
        arrow: "check",
        text: [
          "사진을 잘 보고, 사진 속에서 찾을 수 있는 낱말을 떠올려요.",
          "Look closely at the picture and think of words you can find in it.",
          "ဓာတ်ပုံကို သေချာကြည့်ပြီး ဓာတ်ပုံထဲမှာ တွေ့နိုင်သော စကားလုံးများကို စဉ်းစားပါ။",
          "तस्वीर को ध्यान से देखकर उसमें मिलने वाले शब्द सोचिए।",
          "Quan sát kỹ bức ảnh và nghĩ đến những từ có thể tìm thấy trong ảnh.",
          "Perhatikan gambar dengan baik, lalu pikirkan kata yang bisa kamu temukan di dalamnya.",
          "ดูภาพให้ดี แล้วนึกถึงคำศัพท์ที่หาได้ในภาพ",
          "Mira bien la foto y piensa en palabras que puedas encontrar en ella.",
          "انظر إلى الصورة جيدًا وفكّر في الكلمات التي يمكنك إيجادها فيها.",
          "写真をよく見て、写真の中から見つけられる言葉を思い浮かべましょう。",
        ],
      },
      {
        target: "iw-hint",
        arrow: "click",
        text: [
          "막히면 힌트를 펼쳐 초성과 뜻을 봐요!",
          "Stuck? Open the hint to see the first letters and meanings!",
          "မတွေ့ရင် အရိပ်အမြွက်ကို ဖွင့်ပြီး ရှေ့အသံများနှင့် အဓိပ္ပာယ်ကို ကြည့်ပါ!",
          "अटक जाएँ तो हिंट खोलकर पहले अक्षर और अर्थ देखें!",
          "Bí rồi? Mở gợi ý để xem chữ cái đầu và nghĩa!",
          "Bingung? Buka petunjuk untuk melihat huruf awal dan artinya!",
          "ติดแล้ว? เปิดคำใบ้เพื่อดูอักษรต้นคำและความหมาย!",
          "¿Atascado? ¡Abre la pista para ver las letras iniciales y el significado!",
          "هل تحتار؟ افتح التلميح لترى الحروف الأولى والمعنى!",
          "わからなくなったらヒントを開いて、初声と意味を見ましょう！",
        ],
      },
      {
        target: "iw-input",
        arrow: "type",
        text: [
          "찾은 낱말을 입력칸에 치고 [확인]을 눌러요!",
          "Type the word you found into the box and tap [Check]!",
          "တွေ့ရှိသော စကားလုံးကို ကွက်ထဲ ရိုက်ထည့်ပြီး [စစ်ဆေးရန်] ကို နှိပ်ပါ!",
          "मिला हुआ शब्द बॉक्स में टाइप करके [जाँचें] दबाएँ!",
          "Gõ từ bạn tìm được vào ô và bấm [Kiểm tra]!",
          "Ketik kata yang kamu temukan di kotak lalu tekan [Periksa]!",
          "พิมพ์คำที่หาได้ลงในช่อง แล้วกด [ตรวจสอบ]!",
          "¡Escribe la palabra que encontraste en el cuadro y pulsa [Comprobar]!",
          "اكتب الكلمة التي وجدتها في الخانة ثم اضغط [تحقق]!",
          "見つけた言葉を入力欄に入力して [確認] を押しましょう！",
        ],
      },
    ],
  },

  // ── 10. 초성 AI 스무고개 ─────────────────────────────────────────────────
  initial_consonant_ai: {
    steps: [
      {
        target: "ic-consonant",
        arrow: "check",
        text: [
          "초성을 보고 정답 낱말을 추리해요.",
          "Read the initial consonants and guess the word.",
          "ရှေ့အသံများကို ကြည့်ပြီး အဖြေစကားလုံးကို ခန့်မှန်းပါ။",
          "पहले अक्षर देखकर सही शब्द का अनुमान लगाइए।",
          "Nhìn các chữ cái đầu và đoán từ đúng.",
          "Lihat huruf awal lalu tebak kata jawabannya.",
          "ดูอักษรต้นคำแล้วทายคำตอบ",
          "Mira las letras iniciales y adivina la palabra.",
          "انظر إلى الحروف الأولى وخمّن الكلمة الصحيحة.",
          "初声を見て、正解の言葉を推測しましょう。",
        ],
      },
      {
        target: "ic-ask",
        arrow: "type",
        text: [
          "모르겠으면 AI에게 '사람이 쓰는 물건인가요?'처럼 질문해 실마리를 얻어요!",
          "Not sure? Ask the AI questions like 'Is it something people use?' for clues!",
          "မသိရင် AI ကို 'လူတွေသုံးတဲ့ပစ္စည်းလား?' လိုမျိုး မေးပြီး အရိပ်အမြွက်ရယူပါ!",
          "समझ न आए तो AI से 'क्या यह लोगों के इस्तेमाल की चीज़ है?' जैसे सवाल पूछकर सुराग लें!",
          "Chưa biết? Hãy hỏi AI những câu như 'Đây có phải đồ vật con người dùng không?' để lấy gợi ý!",
          "Belum tahu? Tanya AI seperti 'Apakah ini benda yang dipakai orang?' untuk mendapat petunjuk!",
          "ไม่แน่ใจ? ถาม AI แบบว่า 'เป็นสิ่งของที่คนใช้ไหม?' เพื่อหาคำใบ้!",
          "¿No lo sabes? ¡Pregúntale a la IA cosas como '¿Es algo que la gente usa?' para tener pistas!",
          "لست متأكدًا؟ اسأل الذكاء الاصطناعي مثل: 'هل هو شيء يستخدمه الناس؟' للحصول على أدلة!",
          "わからなければ AI に「人が使う物ですか？」のように質問して手がかりを得ましょう！",
        ],
      },
      {
        target: "ic-answer",
        arrow: "click",
        text: [
          "정답이라고 생각하면 낱말을 입력하고 [제출]을 눌러요!",
          "When you think you know, type the word and tap [Submit]!",
          "အဖြေဖြစ်သည်ဟု ထင်လျှင် စကားလုံးကို ရိုက်ထည့်ပြီး [ပေးပို့] ကို နှိပ်ပါ!",
          "जवाब पता चल जाए तो शब्द टाइप करके [सबमिट] दबाएँ!",
          "Nghĩ ra đáp án thì gõ từ và bấm [Gửi]!",
          "Kalau sudah yakin, ketik katanya lalu tekan [Kirim]!",
          "คิดออกแล้วพิมพ์คำตอบแล้วกด [ส่ง]!",
          "¡Cuando creas saberlo, escribe la palabra y pulsa [Enviar]!",
          "إذا ظننت أنك عرفت الإجابة فاكتب الكلمة واضغط [إرسال]!",
          "正解だと思ったら、言葉を入力して [提出] を押しましょう！",
        ],
      },
    ],
  },

  // ── 11. 문장 변신 ───────────────────────────────────────────────────────
  sentence_transform: {
    steps: [
      {
        target: "st-listen",
        arrow: "click",
        text: [
          "재생 버튼을 눌러 원래 문장을 들어요.",
          "Tap the play button to hear the original sentence.",
          "ဖွင့်ခလုတ်ကို နှိပ်ပြီး မူရင်းစာကြောင်းကို နားထောင်ပါ။",
          "चलाएँ बटन दबाकर मूल वाक्य सुनें।",
          "Bấm nút phát để nghe câu gốc.",
          "Tekan tombol putar untuk mendengar kalimat aslinya.",
          "แตะปุ่มเล่นเพื่อฟังประโยคต้นฉบับ",
          "Pulsa el botón de reproducir para oír la frase original.",
          "اضغط زر التشغيل لتسمع الجملة الأصلية.",
          "再生ボタンを押して元の文を聴きましょう。",
        ],
      },
      {
        target: "st-target",
        arrow: "check",
        text: [
          "문제의 '목표'(현재·과거·미래·안·못)에 맞게 문장을 바꿔요.",
          "Change the sentence to match the target (present, past, future, 'not', 'cannot').",
          "မေးခွန်း၏ 'ပန်းတိုင်' (ပစ္စုပ္ပန်·အတိတ်·အနာဂတ်·'မ'·'မရ') နှင့်အညီ စာကြောင်းကို ပြောင်းပါ။",
          "सवाल के 'लक्ष्य' (वर्तमान·भूत·भविष्य·'नहीं'·'नहीं कर सकते') के अनुसार वाक्य बदलें।",
          "Biến đổi câu theo 'mục tiêu' của đề (hiện tại, quá khứ, tương lai, 'không', 'không thể').",
          "Ubah kalimat sesuai 'target' soal (kini, lampau, akan datang, 'tidak', 'tidak bisa').",
          "เปลี่ยนประโยคให้ตรงกับ 'เป้าหมาย' ของโจทย์ (ปัจจุบัน อดีต อนาคต 'ไม่' 'ไม่ได้')",
          "Cambia la frase según el 'objetivo' (presente, pasado, futuro, 'no', 'no poder').",
          "غيّر الجملة حسب 'الهدف' المطلوب (الحاضر، الماضي، المستقبل، 'لا'، 'لا يستطيع').",
          "問題の「目標」（現在・過去・未来・「안」・「못」）に合わせて文を変えましょう。",
        ],
      },
      {
        target: "st-answer",
        arrow: "click",
        text: [
          "초급은 보기에서 고르고, 중·고급은 바꾼 문장을 직접 쳐요!",
          "Beginners pick from the options; intermediate and advanced type the changed sentence!",
          "အစပြုအဆင့်သည် ရွေးချယ်စရာများထဲမှ ရွေးပြီး၊ အလယ်နှင့် အဆင့်မြင့်သည် ပြောင်းထားသောစာကြောင်းကို ကိုယ်တိုင်ရိုက်ပါ!",
          "शुरुआती विकल्पों में से चुनते हैं, मध्यम और उच्च स्तर बदला हुआ वाक्य ख़ुद टाइप करते हैं!",
          "Cấp sơ chọn trong đáp án; trung và cao cấp tự gõ câu đã biến đổi!",
          "Pemula memilih dari pilihan; tingkat menengah dan lanjut mengetik sendiri kalimat yang sudah diubah!",
          "ระดับต้นเลือกจากตัวเลือก ระดับกลางและสูงพิมพ์ประโยคที่เปลี่ยนแล้วเอง!",
          "¡Los principiantes eligen entre las opciones; intermedio y avanzado escriben la frase cambiada!",
          "المبتدئ يختار من الخيارات، والمتوسط والمتقدم يكتبان الجملة المبدّلة بنفسهما!",
          "初級は選択肢から選び、中・上級は変えた文を自分で入力しましょう！",
        ],
      },
    ],
  },

  // ── 12. 단어 매칭 ───────────────────────────────────────────────────────
  word_match: {
    steps: [
      {
        target: "wm-left",
        arrow: "click",
        text: [
          "영어 카드를 먼저 하나 눌러요.",
          "First, tap one English card.",
          "အင်္ဂလိပ်ကတ်တစ်ခုကို အရင်နှိပ်ပါ။",
          "पहले एक अंग्रेज़ी कार्ड दबाएँ।",
          "Trước tiên, nhấn một thẻ tiếng Anh.",
          "Pertama, ketuk satu kartu bahasa Inggris.",
          "เริ่มจากแตะการ์ดภาษาอังกฤษหนึ่งใบ",
          "Primero, toca una tarjeta en inglés.",
          "أولًا اضغط بطاقة إنجليزية واحدة.",
          "まず英語のカードを1つ押しましょう。",
        ],
      },
      {
        target: "wm-right",
        arrow: "click",
        text: [
          "뜻이 맞는 한국어 카드를 눌러 짝을 지어요. 6쌍을 다 맞추면 끝!",
          "Tap the Korean card with the matching meaning to pair them. Match all 6 pairs to finish!",
          "အဓိပ္ပာယ်ကိုက်ညီသော ကိုရီးယားကတ်ကို နှိပ်ပြီး တွဲလိုက်ပါ။ ၆ တွဲ အားလုံးကိုက်လျှင် ပြီးပါပြီ!",
          "अर्थ मिलता कोरियाई कार्ड दबाकर जोड़ी बनाएँ। 6 जोड़ियाँ मिलते ही खेल पूरा!",
          "Nhấn thẻ tiếng Hàn có nghĩa tương ứng để ghép cặp. Ghép đủ 6 cặp là xong!",
          "Ketuk kartu Korea dengan arti yang cocok untuk memasangkannya. Cocokkan semua 6 pasang untuk selesai!",
          "แตะการ์ดภาษาเกาหลีที่มีความหมายตรงกันเพื่อจับคู่ จับคู่ครบ 6 คู่ก็จบ!",
          "Toca la tarjeta en coreano con el significado que coincide para emparejarlas. ¡Completa los 6 pares y terminas!",
          "اضغط بطاقة الكورية التي يطابق معناها لتكوّن زوجًا. أكمل الأزواج الستة كلها لتنتهي!",
          "意味が合う韓国語のカードを押してペアにしましょう。6組そろえば終わり！",
        ],
      },
    ],
  },

  // ── 13. 낱말 퍼즐 ───────────────────────────────────────────────────────
  word_puzzle: {
    steps: [
      {
        target: "wp-clue",
        arrow: "click",
        text: [
          "번호와 방향(가로·세로)을 보고 힌트를 읽어요. 힌트를 누르면 그 낱말을 풀 수 있어요.",
          "Note the number and direction (across/down) and read the clue. Tap a clue to solve that word.",
          "နံပါတ်နှင့် ဦးတည်ချက် (အလျားလိုက်·အထက်အောက်) ကို ကြည့်ပြီး အရိပ်အမြွက်ကို ဖတ်ပါ။ အရိပ်အမြွက်ကို နှိပ်လျှင် ထိုစကားလုံးကို ဖြေနိုင်သည်။",
          "नंबर और दिशा (आड़ा·खड़ा) देखकर संकेत पढ़ें। संकेत पर दबाकर वह शब्द हल कर सकते हैं।",
          "Xem số thứ tự và hướng (ngang·dọc) rồi đọc gợi ý. Nhấn vào gợi ý để giải từ đó.",
          "Perhatikan nomor dan arah (mendatar·menurun) lalu baca petunjuknya. Ketuk petunjuk untuk menjawab kata itu.",
          "ดูหมายเลขและทิศทาง (แนวนอน·แนวตั้ง) แล้วอ่านคำใบ้ แตะคำใบ้เพื่อตอบคำนั้น",
          "Fíjate en el número y la dirección (horizontal·vertical) y lee la pista. Toca una pista para resolver esa palabra.",
          "انتبه إلى الرقم والاتجاه (أفقي·رأسي) واقرأ التلميح. اضغط التلميح لحل تلك الكلمة.",
          "番号と方向（横・縦）を見てヒントを読みましょう。ヒントを押すとその言葉を解けます。",
        ],
      },
      {
        target: "wp-board",
        arrow: "check",
        text: [
          "퍼즐판의 번호와 칸 수를 보고 정답 낱말을 떠올려요.",
          "Check the numbers and square counts on the board to think of the word.",
          "ပဟေဠိဘုတ်ပေါ်က နံပါတ်နှင့် ကွက်အရေအတွက်ကို ကြည့်ပြီး အဖြေစကားလုံးကို စဉ်းစားပါ။",
          "पज़ल बोर्ड के नंबर और खानों की संख्या देखकर सही शब्द सोचिए।",
          "Xem số ô và con số trên bảng để nghĩ ra từ đúng.",
          "Perhatikan nomor dan jumlah kotak di papan untuk memikirkan kata jawabannya.",
          "ดูหมายเลขและจำนวนช่องบนกระดานปริศนาแล้วนึกถึงคำตอบ",
          "Mira los números y la cantidad de casillas del tablero para dar con la palabra.",
          "انظر إلى الأرقام وعدد المربعات على اللوحة لتخمّن الكلمة الصحيحة.",
          "パズル盤の番号とマスの数を見て、正解の言葉を思い浮かべましょう。",
        ],
      },
      {
        target: "wp-input",
        arrow: "type",
        text: [
          "정답 낱말을 입력하거나 글자 조각을 눌러 칸을 채우고 [확인]을 눌러요!",
          "Type the word or tap the letter tiles to fill the squares, then press [Check]!",
          "အဖြေစကားလုံးကို ရိုက်ထည့်ခြင်း သို့မဟုတ် စာလုံးအပိုင်းအစများကို နှိပ်ပြီး ကွက်များကို ဖြည့်ပြီး [စစ်ဆေးရန်] ကို နှိပ်ပါ!",
          "सही शब्द टाइप करें या अक्षर टाइल दबाकर खाने भरें, फिर [जाँचें] दबाएँ!",
          "Gõ từ đáp án hoặc nhấn các mảnh chữ để điền ô, rồi bấm [Kiểm tra]!",
          "Ketik kata jawabannya atau ketuk potongan huruf untuk mengisi kotak, lalu tekan [Periksa]!",
          "พิมพ์คำตอบหรือแตะชิ้นตัวอักษรเพื่อเติมช่อง แล้วกด [ตรวจสอบ]!",
          "¡Escribe la palabra o toca las fichas de letras para llenar las casillas y pulsa [Comprobar]!",
          "اكتب الكلمة الصحيحة أو اضغط قطع الحروف لملء المربعات ثم اضغط [تحقق]!",
          "正解の言葉を入力するか、文字の断片を押してマスを埋め、[確認] を押しましょう！",
        ],
      },
    ],
  },

  // ── 14. TOPIK 실전 게임 ─────────────────────────────────────────────────
  topik_exam: {
    steps: [
      {
        target: "tp-question",
        arrow: "check",
        text: [
          "지문을 잘 읽고 문제가 묻는 것을 찾아요.",
          "Read the passage carefully and find what the question asks.",
          "စာပိုဒ်ကို သေချာဖတ်ပြီး မေးခွန်းက မေးနေသည့်အရာကို ရှာပါ။",
          "गद्यांश ध्यान से पढ़ें और समझें कि सवाल क्या पूछ रहा है।",
          "Đọc kỹ đoạn văn và tìm xem câu hỏi đang hỏi điều gì.",
          "Baca bacaan dengan teliti dan temukan apa yang ditanyakan soal.",
          "อ่านเนื้อเรื่องให้ดีแล้วหาว่าโจทย์ถามอะไร",
          "Lee bien el texto y averigua qué pregunta la pregunta.",
          "اقرأ النص بتمعّن واكتشف ما الذي يسأل عنه السؤال.",
          "本文をよく読んで、問題が何を尋ねているかを見つけましょう。",
        ],
      },
      {
        target: "tp-answer",
        arrow: "click",
        text: [
          "알맞은 답을 하나 누르거나, 순서 배열 문제는 단어 조각을 순서대로 눌러요.",
          "Tap the right answer — for ordering questions, tap the word pieces in order.",
          "သင့်တော်သောအဖြေကို နှိပ်ပါ၊ အစဉ်စီရသောမေးခွန်းများတွင် စကားလုံးအပိုင်းအစများကို အစဉ်လိုက်နှိပ်ပါ။",
          "सही जवाब दबाएँ — क्रम वाले सवालों में शब्द टुकड़े क्रम से दबाएँ।",
          "Nhấn đáp án đúng — với câu xếp thứ tự, hãy nhấn các mảnh từ theo đúng thứ tự.",
          "Ketuk jawaban yang tepat — untuk soal urutan, ketuk potongan kata sesuai urutan.",
          "แตะคำตอบที่ถูกต้อง ข้อที่เป็นการเรียงลำดับให้แตะชิ้นคำตามลำดับ",
          "Toca la respuesta correcta; en las de ordenar, toca las piezas de palabras en orden.",
          "اضغط الإجابة الصحيحة — وفي أسئلة الترتيب اضغط قطع الكلمات بالترتيب.",
          "正しい答えを1つ押しましょう。順序を並べる問題は単語チップを順番に押します。",
        ],
      },
      {
        target: "tp-timer",
        arrow: "check",
        text: [
          "문항마다 제한 시간이 있어요. 시간이 다 되면 자동으로 오답 처리돼요!",
          "Each question has a time limit. When time runs out, it's marked wrong automatically!",
          "မေးခွန်းတစ်ခုစီမှာ အချိန်ကန့်သတ်ရှိသည်။ အချိန်ကုန်လျှင် အလိုအလျောက် မှားဟု မှတ်သည်!",
          "हर सवाल की समय सीमा है। समय ख़त्म होते ही अपने आप ग़लत मान लिया जाता है!",
          "Mỗi câu có giới hạn thời gian. Hết giờ sẽ tự động tính là sai!",
          "Setiap soal punya batas waktu. Kalau waktu habis, otomatis dihitung salah!",
          "แต่ละข้อมีเวลาจำกัด หมดเวลาจะถูกนับว่าผิดอัตโนมัติ!",
          "Cada pregunta tiene tiempo límite. ¡Si se acaba el tiempo, se marca como incorrecta automáticamente!",
          "لكل سؤال وقت محدد. عند انتهاء الوقت يُحتسب خطأً تلقائيًا!",
          "問題ごとに制限時間があります。時間切れになると自動で不正解になります！",
        ],
      },
    ],
  },

  // ── 15. 문장 연결 AI ────────────────────────────────────────────────────
  sentence_chain_ai: {
    steps: [
      {
        target: "sc-dialogue",
        arrow: "check",
        text: [
          "앞사람이 이어 준 문장을 읽고, 자연스럽게 이어질 말을 생각해요.",
          "Read the sentence the other side continued and think of what comes next naturally.",
          "အရင်လူက ဆက်ပေးထားသော စာကြောင်းကို ဖတ်ပြီး သဘာဝကျစွာ ဆက်ရမည့်စကားကို စဉ်းစားပါ။",
          "सामने वाले द्वारा जोड़ा गया वाक्य पढ़िए और सोचिए कि स्वाभाविक रूप से आगे क्या आएगा।",
          "Đọc câu người kia vừa nối tiếp và nghĩ xem nên nối tiếp thế nào cho tự nhiên.",
          "Baca kalimat yang disambung lawan bicara, lalu pikirkan lanjutan yang terdengar alami.",
          "อ่านประโยคที่อีกฝ่ายต่อไว้ แล้วคิดว่าจะต่ออย่างไรให้เป็นธรรมชาติ",
          "Lee la frase que continuó la otra persona y piensa qué sigue de forma natural.",
          "اقرأ الجملة التي أكملها الطرف الآخر وفكّر في ما يليها بشكل طبيعي.",
          "相手がつないだ文を読んで、自然に続く言葉を考えましょう。",
        ],
      },
      {
        target: "sc-input",
        arrow: "type",
        text: [
          "이어질 문장을 입력하고 [보내기]를 눌러요. 턴마다 20초 안에!",
          "Type the next sentence and tap [Send]. You have 20 seconds per turn!",
          "ဆက်ရမည့်စာကြောင်းကို ရိုက်ထည့်ပြီး [ပေးပို့] ကို နှိပ်ပါ။ တစ်ကြိမ်လျှင် စက္ကန့် ၂၀ အတွင်း!",
          "अगला वाक्य टाइप करके [भेजें] दबाएँ। हर बारी में 20 सेकंड!",
          "Gõ câu tiếp theo và bấm [Gửi]. Mỗi lượt có 20 giây!",
          "Ketik kalimat lanjutannya lalu tekan [Kirim]. Tiap giliran 20 detik!",
          "พิมพ์ประโยคที่จะต่อแล้วกด [ส่ง] แต่ละตาให้เวลา 20 วินาที!",
          "Escribe la frase que sigue y pulsa [Enviar]. ¡Tienes 20 segundos por turno!",
          "اكتب الجملة التالية ثم اضغط [إرسال]. لديك 20 ثانية في كل دور!",
          "続く文を入力して [送信] を押しましょう。1ターン20秒！",
        ],
      },
    ],
  },
};

export function getGameTutorial(gameKey) {
  return GAME_TUTORIALS[gameKey] || null;
}

export function hasGameTutorial(gameKey) {
  return Boolean(GAME_TUTORIALS[gameKey]);
}

export function tutorialStepCount(gameKey) {
  return GAME_TUTORIALS[gameKey]?.steps?.length || 0;
}

// 0..count-1 로 안전하게 잘라서 돌려준다(없으면 null).
export function tutorialStep(gameKey, index) {
  const steps = GAME_TUTORIALS[gameKey]?.steps || [];
  if (!steps.length) return null;
  const safe = Math.max(0, Math.min(steps.length - 1, Number(index) || 0));
  return steps[safe];
}

export function tutorialStepText(text, lang = "ko") {
  if (Array.isArray(text)) return rowToText(text, lang);
  return String(text || "");
}

export function tutorialArrowLabel(arrow, lang = "ko") {
  return tutorialUi(arrow, lang);
}

// ── localStorage 저장 규칙 (처음 1번만 자동 실행) ─────────────────────────
export function tutorialStorageKey(gameKey) {
  return `${TUTORIAL_STORAGE_PREFIX}${gameKey}`;
}

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    /* 저장소 접근 불가 */
  }
  return null;
}

export function hasSeenTutorial(gameKey, storage) {
  const store = resolveStorage(storage);
  if (!store || !gameKey) return false;
  try {
    return store.getItem(tutorialStorageKey(gameKey)) === "1";
  } catch {
    return false;
  }
}

export function markTutorialSeen(gameKey, storage) {
  const store = resolveStorage(storage);
  if (!store || !gameKey) return false;
  try {
    store.setItem(tutorialStorageKey(gameKey), "1");
    return true;
  } catch {
    return false;
  }
}

export function resetTutorialSeen(gameKey, storage) {
  const store = resolveStorage(storage);
  if (!store || !gameKey) return false;
  try {
    store.removeItem(tutorialStorageKey(gameKey));
    return true;
  } catch {
    return false;
  }
}

// 자동 실행 규칙 — 실시간 대결방(liveMatch)이나 auto=false 면 무슨 일이 있어도 자동으로 띄우지 않는다.
export function shouldAutoShowTutorial({ gameKey, liveMatch = false, auto = true, storage } = {}) {
  if (!auto || liveMatch) return false;
  if (!hasGameTutorial(gameKey)) return false;
  const store = resolveStorage(storage);
  if (!store) return false; // 서버 렌더·저장소 불가 환경에서는 자동 표시하지 않는다
  return !hasSeenTutorial(gameKey, store);
}

// [다음 >] 한 번 누를 때의 다음 단계 — 마지막이면 finished=true.
export function advanceTutorialStep(index, total) {
  const count = Math.max(1, Number(total) || 1);
  const current = Math.max(0, Math.min(count - 1, Number(index) || 0));
  if (current + 1 >= count) return { index: count - 1, finished: true };
  return { index: current + 1, finished: false };
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

// 스포트라이트·말풍선·화살표 자리 계산(순수 함수 — 화면 없이 테스트).
//  · spot  : 대상 버튼/영역을 감싸는 노란 테두리 구멍
//  · bubble: 대상 아래(공간 없으면 위)에 뜨는 크림색 말풍선
//  · arrow : 대상을 가리키는 노란 화살표 (오른쪽 → 왼쪽 → 위 → 아래 순으로 자리 있는 쪽)
export function resolveTutorialPlacement({
  rect,
  viewport,
  bubble,
  margin = 12,
  gap = 12,
  pad = 8,
  arrowRoom = 112,
} = {}) {
  if (!rect || !viewport) return null;
  const vw = Math.max(1, Number(viewport.width) || 0);
  const vh = Math.max(1, Number(viewport.height) || 0);
  const left = Number(rect.left);
  const top = Number(rect.top);
  const width = Math.max(0, Number(rect.width) || 0);
  const height = Math.max(0, Number(rect.height) || 0);
  if (!Number.isFinite(left) || !Number.isFinite(top)) return null;

  const spotW = Math.min(Math.max(24, vw - 8), Math.max(24, width + pad * 2));
  const spotH = Math.min(Math.max(24, vh - 8), Math.max(24, height + pad * 2));
  const spotLeft = clamp(left - pad, 4, Math.max(4, vw - spotW - 4));
  const spotTop = clamp(top - pad, 4, Math.max(4, vh - spotH - 4));
  const spot = { left: spotLeft, top: spotTop, width: spotW, height: spotH };

  const bubbleW = Math.min(360, Math.max(220, Number(bubble?.width) || 320), Math.max(200, vw - margin * 2));
  const bubbleH = Math.max(90, Number(bubble?.height) || 150);

  const arrowSize = 44;
  const rightRoom = vw - (spotLeft + spotW);
  const leftRoom = spotLeft;
  const topRoom = spotTop;
  const bottomRoom = vh - (spotTop + spotH);
  const belowTop = spotTop + spotH + gap;
  const aboveTop = spotTop - gap - bubbleH;
  const fitsBelow = belowTop + bubbleH <= vh - margin;
  const fitsAbove = aboveTop >= margin;
  const canRight = rightRoom >= arrowRoom;
  const canLeft = leftRoom >= arrowRoom;
  const canTop = topRoom >= arrowSize + 10;
  const canBottom = bottomRoom >= arrowSize + 10;

  let side = "";
  let placement = "";
  if (canRight) side = "right";
  else if (canLeft) side = "left";
  if (side) {
    if (fitsBelow) placement = "below";
    else if (fitsAbove) placement = "above";
    else placement = spotTop + spotH / 2 < vh / 2 ? "below" : "above";
  } else if (canTop && fitsBelow) {
    side = "top";
    placement = "below";
  } else if (canBottom && fitsAbove) {
    side = "bottom";
    placement = "above";
  } else if (canTop) {
    side = "top";
    placement = "above";
  } else if (canBottom) {
    side = "bottom";
    placement = "below";
  } else {
    side = fitsBelow ? "bottom" : "top";
    placement = fitsBelow ? "below" : "above";
  }

  let idealTop = placement === "below" ? belowTop : aboveTop;
  if (placement === "above" && side === "top") idealTop = aboveTop - (arrowSize + gap);
  if (placement === "below" && side === "bottom") idealTop = belowTop + (arrowSize + gap);
  const bubbleTop = clamp(idealTop, margin, Math.max(margin, vh - margin - bubbleH));
  const bubbleLeft = clamp(
    spotLeft + spotW / 2 - bubbleW / 2,
    margin,
    Math.max(margin, vw - margin - bubbleW),
  );
  const bubblePos = { left: bubbleLeft, top: bubbleTop, width: bubbleW, height: bubbleH, placement };

  let arrowLeft = 0;
  let arrowTop = 0;
  if (side === "right") {
    arrowLeft = spotLeft + spotW + 8;
    arrowTop = spotTop + spotH / 2 - arrowSize / 2;
  } else if (side === "left") {
    arrowLeft = spotLeft - 8 - arrowSize;
    arrowTop = spotTop + spotH / 2 - arrowSize / 2;
  } else if (side === "top") {
    arrowLeft = clamp(spotLeft + spotW / 2 - arrowSize / 2, margin, Math.max(margin, vw - margin - arrowSize));
    arrowTop = spotTop - 8 - arrowSize;
  } else {
    arrowLeft = clamp(spotLeft + spotW / 2 - arrowSize / 2, margin, Math.max(margin, vw - margin - arrowSize));
    arrowTop = spotTop + spotH + 8;
  }
  arrowLeft = clamp(arrowLeft, 4, Math.max(4, vw - 4 - arrowSize));
  arrowTop = clamp(arrowTop, 4, Math.max(4, vh - 4 - arrowSize));

  return {
    spot,
    bubble: bubblePos,
    arrow: { side, left: arrowLeft, top: arrowTop, size: arrowSize },
    viewport: { width: vw, height: vh },
  };
}

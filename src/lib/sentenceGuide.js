/**
 * sentenceGuide.js — 🧩 문장 연결 웹진 (초등학생 1학년도 한눈에!)
 *
 *  [누가] + [무엇을 · 어디에] + [동사]
 *   · 노란빛  을/를      — 무엇을  (받침이 있으면 을, 없으면 를 — hasBatchim() 자동 판정)
 *   · 초록빛  에         — 어디에  (장소: 학교에, 집에)
 *   · 하늘빛  한테/에게  — 누구에게 (사람: 친구에게, 친구한테)
 *
 *  모든 문장은 "탭해서 조합" — 버튼 3칸(누가 · 무엇을·어디에 · 동사)을 누르면
 *  완성 문장 + 로마자 + 10개국어 뜻이 나온다.
 *  뜻은 (주어 뜻) + (서술어 뜻)을 이어 붙여 만들며, 모든 언어에서 자연스럽게 읽히도록
 *  서술어(Predicate)는 (무엇을·어디에 + 동사) 짝 단위로 번역해 둔다.
 *
 *  이 파일은 순수 데이터·함수만 둔다(브라우저·node 테스트 공용).
 */

/** 말문 월드 — 🏃 60동사 액션 챌린지 (#/verbs) 실제 경로 (HTTP 200 확인) */
export const MALMUN_WORLD_VERBS_URL =
  "https://henry88587113-tech.github.io/malmun-3d-town/#/verbs";

/** 📺 문장 연결 웹진 사용법·효과 9:16 영어 영상 — YouTube @KoreanClick Shorts (공개 업로드) */
export const SENTENCE_GUIDE_VIDEO_URL = "https://www.youtube.com/shorts/-ahWKwdwrzk";

export const GUIDE_LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

/* ───────────── 받침(묻혀 있는 자음) 자동 판정 ───────────── */

/** 한글 단어의 마지막 글자에 받침이 있는지 */
export function hasBatchim(word) {
  const s = String(word || "").replace(/\s+/g, "");
  if (!s) return false;
  const code = s.charCodeAt(s.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return false; // 한글 완성형 음절이 아니면 받침 없음
  return (code - 0xac00) % 28 !== 0;
}

/** 무엇을 → 을/를 자동으로 붙인다: 사과 → 사과를, 밥 → 밥을 */
export function withObjectParticle(word) {
  const w = String(word || "").trim();
  return `${w}${hasBatchim(w) ? "을" : "를"}`;
}

/** 어디에 → 에 */
export function withPlaceParticle(word) {
  return `${String(word || "").trim()}에`;
}

/** 누구에게 → 에게(정중) / 한테(편한 말) */
export function withPersonParticle(word, casual = false) {
  return `${String(word || "").trim()}${casual ? "한테" : "에게"}`;
}

/* ───────────── 색깔 짝꿍 조사 규칙 — 탭해서 확인하는 단어 칩 ───────────── */

export const OBJECT_WORDS = [
  { word: "사과", emoji: "🍎", roman: "sa-gwa" },
  { word: "밥", emoji: "🍚", roman: "bap" },
  { word: "우유", emoji: "🥛", roman: "u-yu" },
  { word: "빵", emoji: "🍞", roman: "ppang" },
  { word: "책", emoji: "📚", roman: "chaek" },
  { word: "물", emoji: "💧", roman: "mul" },
];

export const PLACE_WORDS = [
  { word: "학교", emoji: "🏫", roman: "hak-gyo" },
  { word: "집", emoji: "🏠", roman: "jip" },
  { word: "카페", emoji: "☕", roman: "ka-pe" },
  { word: "병원", emoji: "🏥", roman: "byeong-won" },
];

export const PERSON_WORDS = [
  { word: "친구", emoji: "🤝", roman: "chin-gu" },
  { word: "선생님", emoji: "👩‍🏫", roman: "seon-saeng-nim" },
];

export const PARTICLE_KINDS = {
  object: { id: "object", color: "amber", emoji: "🟡" },
  place: { id: "place", color: "emerald", emoji: "🟢" },
  person: { id: "person", color: "sky", emoji: "🔵" },
};

/* ───────────── 탭해서 조합하는 미니 연습 — [누가] · [무엇을·어디에] · [동사] ───────────── */

export const SUBJECTS = [
  {
    id: "friend",
    ko: "친구가",
    roman: "chin-gu-ga",
    emoji: "👦",
    gloss: {
      ko: "친구가", en: "A friend", my: "သူငယ်ချင်းတစ်ယောက်", hi: "एक दोस्त",
      vi: "Một người bạn", id: "Seorang teman", th: "เพื่อน", es: "Un amigo",
      ar: "صديق", ja: "友だちが",
    },
  },
  {
    id: "teacher",
    ko: "선생님이",
    roman: "seon-saeng-ni-mi",
    emoji: "👩‍🏫",
    gloss: {
      ko: "선생님이", en: "The teacher", my: "ဆရာမ", hi: "शिक्षक",
      vi: "Thầy giáo", id: "Guru", th: "ครู", es: "El maestro",
      ar: "المعلم", ja: "先生が",
    },
  },
  {
    id: "sibling",
    ko: "동생이",
    roman: "dong-saeng-i",
    emoji: "🧒",
    gloss: {
      ko: "동생이", en: "My younger sibling", my: "ညီလေး", hi: "छोटा भाई",
      vi: "Em trai", id: "Adik laki-laki", th: "น้องชาย", es: "Mi hermano menor",
      ar: "أخي الصغير", ja: "弟が",
    },
  },
];

export const MIDDLES = [
  { id: "apple", ko: "사과를", roman: "sa-gwa-reul", emoji: "🍎", particle: "object", stem: "사과", verbs: ["eat", "buy"] },
  { id: "rice", ko: "밥을", roman: "bab-eul", emoji: "🍚", particle: "object", stem: "밥", verbs: ["eat", "make"] },
  { id: "book", ko: "책을", roman: "chaek-eul", emoji: "📚", particle: "object", stem: "책", verbs: ["read", "buy"] },
  { id: "school", ko: "학교에", roman: "hak-gyo-e", emoji: "🏫", particle: "place", stem: "학교", verbs: ["go"] },
  { id: "home", ko: "집에", roman: "jib-e", emoji: "🏠", particle: "place", stem: "집", verbs: ["go", "stay"] },
  { id: "friend", ko: "친구에게", roman: "chin-gu-e-ge", emoji: "🤝", particle: "person", stem: "친구", verbs: ["greet", "ask"] },
];

export const VERBS = {
  eat: { ko: "먹어요", roman: "meog-eo-yo", emoji: "😋" },
  buy: { ko: "사요", roman: "sa-yo", emoji: "🛒" },
  make: { ko: "만들어요", roman: "man-deul-eo-yo", emoji: "🍳" },
  read: { ko: "읽어요", roman: "ilg-eo-yo", emoji: "📖" },
  go: { ko: "가요", roman: "ga-yo", emoji: "🚶" },
  stay: { ko: "있어요", roman: "iss-eo-yo", emoji: "🏠" },
  greet: { ko: "인사해요", roman: "in-sa-hae-yo", emoji: "👋" },
  ask: { ko: "물어봐요", roman: "mul-eo-bwa-yo", emoji: "🙋" },
};

/**
 * 서술어(Predicate) 뜻 — (무엇을·어디에 + 동사) 짝마다 10개국어.
 * 주어 뜻(SUBJECTS[].gloss) 뒤에 그대로 이어 붙이면 모든 언어에서 자연스러운 문장 뜻이 된다.
 *   en: "A friend" + "eats an apple" → "A friend eats an apple"
 *   ja: "友だちが" + "りんごを食べます" → "友だちが りんごを食べます"
 */
export const PREDICATE_GLOSS = {
  "apple|eat": {
    ko: "사과를 먹어요", en: "eats an apple", my: "ပန်းသီးတစ်လုံး စားတယ်", hi: "सेब खाता है",
    vi: "ăn một quả táo", id: "makan sebuah apel", th: "กินแอปเปิลหนึ่งลูก", es: "come una manzana",
    ar: "يأكل تفاحة", ja: "りんごを食べます",
  },
  "apple|buy": {
    ko: "사과를 사요", en: "buys an apple", my: "ပန်းသီးတစ်လုံး ဝယ်တယ်", hi: "सेब खरीदता है",
    vi: "mua một quả táo", id: "membeli sebuah apel", th: "ซื้อแอปเปิลหนึ่งลูก", es: "compra una manzana",
    ar: "يشتري تفاحة", ja: "りんごを買います",
  },
  "rice|eat": {
    ko: "밥을 먹어요", en: "eats rice", my: "ထမင်း စားတယ်", hi: "चावल खाता है",
    vi: "ăn cơm", id: "makan nasi", th: "กินข้าว", es: "come arroz",
    ar: "يأكل أرزًا", ja: "ごはんを食べます",
  },
  "rice|make": {
    ko: "밥을 만들어요", en: "cooks rice", my: "ထမင်း ချက်တယ်", hi: "चावल बनाता है",
    vi: "nấu cơm", id: "memasak nasi", th: "หุงข้าว", es: "prepara arroz",
    ar: "يطبخ أرزًا", ja: "ごはんを作ります",
  },
  "book|read": {
    ko: "책을 읽어요", en: "reads a book", my: "စာအုပ် ဖတ်တယ်", hi: "किताब पढ़ता है",
    vi: "đọc một quyển sách", id: "membaca buku", th: "อ่านหนังสือ", es: "lee un libro",
    ar: "يقرأ كتابًا", ja: "本を読みます",
  },
  "book|buy": {
    ko: "책을 사요", en: "buys a book", my: "စာအုပ် ဝယ်တယ်", hi: "किताब खरीदता है",
    vi: "mua một quyển sách", id: "membeli buku", th: "ซื้อหนังสือ", es: "compra un libro",
    ar: "يشتري كتابًا", ja: "本を買います",
  },
  "school|go": {
    ko: "학교에 가요", en: "goes to school", my: "ကျောင်းသွားတယ်", hi: "स्कूल जाता है",
    vi: "đi học", id: "pergi ke sekolah", th: "ไปโรงเรียน", es: "va a la escuela",
    ar: "يذهب إلى المدرسة", ja: "学校に行きます",
  },
  "home|go": {
    ko: "집에 가요", en: "goes home", my: "အိမ်ပြန်တယ်", hi: "घर जाता है",
    vi: "về nhà", id: "pulang ke rumah", th: "กลับบ้าน", es: "va a casa",
    ar: "يذهب إلى البيت", ja: "家に帰ります",
  },
  "home|stay": {
    ko: "집에 있어요", en: "stays home", my: "အိမ်မှာ ရှိတယ်", hi: "घर पर रहता है",
    vi: "ở nhà", id: "tinggal di rumah", th: "อยู่ที่บ้าน", es: "está en casa",
    ar: "يبقى في البيت", ja: "家にいます",
  },
  "friend|greet": {
    ko: "친구에게 인사해요", en: "greets a friend", my: "သူငယ်ချင်းကို နှုတ်ဆက်တယ်", hi: "दोस्त को अभिवादन करता है",
    vi: "chào một người bạn", id: "menyapa seorang teman", th: "ทักทายเพื่อน", es: "saluda a un amigo",
    ar: "يسلم على صديق", ja: "友だちにあいさつします",
  },
  "friend|ask": {
    ko: "친구에게 물어봐요", en: "asks a friend", my: "သူငယ်ချင်းကို မေးတယ်", hi: "दोस्त से पूछता है",
    vi: "hỏi một người bạn", id: "bertanya kepada seorang teman", th: "ถามเพื่อน", es: "pregunta a un amigo",
    ar: "يسأل صديقًا", ja: "友だちに聞きます",
  },
};

/* ───────────── 시제 카드 — 어제 ⏪ · 지금 · 내일 ⏩ ───────────── */

export const TENSE_CARDS = [
  {
    id: "past",
    emoji: "⏪",
    sentence: "친구가 사과를 먹었어요",
    roman: "chin-gu-ga sa-gwa-reul meog-eoss-eo-yo",
    gloss: {
      ko: "친구가 사과를 먹었어요", en: "A friend ate an apple", my: "သူငယ်ချင်းတစ်ယောက် ပန်းသီးတစ်လုံး စားခဲ့တယ်",
      hi: "एक दोस्त ने सेब खाया", vi: "Một người bạn đã ăn một quả táo", id: "Seorang teman sudah makan sebuah apel",
      th: "เพื่อนกินแอปเปิลไปแล้ว", es: "Un amigo comió una manzana", ar: "صديق أكل تفاحة", ja: "友だちが りんごを食べました",
    },
  },
  {
    id: "present",
    emoji: "▶️",
    sentence: "친구가 사과를 먹어요",
    roman: "chin-gu-ga sa-gwa-reul meog-eo-yo",
    gloss: {
      ko: "친구가 사과를 먹어요", en: "A friend eats an apple", my: "သူငယ်ချင်းတစ်ယောက် ပန်းသီးတစ်လုံး စားတယ်",
      hi: "एक दोस्त सेब खाता है", vi: "Một người bạn ăn một quả táo", id: "Seorang teman makan sebuah apel",
      th: "เพื่อนกินแอปเปิลหนึ่งลูก", es: "Un amigo come una manzana", ar: "صديق يأكل تفاحة", ja: "友だちが りんごを食べます",
    },
  },
  {
    id: "future",
    emoji: "⏩",
    sentence: "친구가 사과를 먹을 거예요",
    roman: "chin-gu-ga sa-gwa-reul meog-eul geo-ye-yo",
    gloss: {
      ko: "친구가 사과를 먹을 거예요", en: "A friend will eat an apple", my: "သူငယ်ချင်းတစ်ယောက် ပန်းသီးတစ်လုံး စားမယ်",
      hi: "एक दोस्त सेब खाएगा", vi: "Một người bạn sẽ ăn một quả táo", id: "Seorang teman akan makan sebuah apel",
      th: "เพื่อนจะกินแอปเปิลหนึ่งลูก", es: "Un amigo comerá una manzana", ar: "صديق سيأكل تفاحة", ja: "友だちが りんごを食べるつもりです",
    },
  },
];

/* ───────────── 헬퍼 ───────────── */

export function glossFor(glossMap, lang) {
  if (!glossMap) return "";
  return glossMap[lang] || glossMap.en || glossMap.ko || "";
}

export function getSubject(id) {
  return SUBJECTS.find((s) => s.id === id) || SUBJECTS[0];
}

export function getMiddle(id) {
  return MIDDLES.find((m) => m.id === id) || MIDDLES[0];
}

/** 중간 칸(무엇을·어디에)에 어울리는 동사 id 목록 */
export function verbsForMiddle(middleId) {
  const mid = MIDDLES.find((m) => m.id === middleId);
  return mid ? mid.verbs.filter((v) => !!VERBS[v]) : [];
}

/** 세 칸(누가 · 무엇을/어디에 · 동사)을 골라 완성 문장을 만든다 */
export function buildSentence({ subjectId = "friend", middleId = "apple", verbId = "eat", lang = "ko" } = {}) {
  const subject = getSubject(subjectId);
  const middle = getMiddle(middleId);
  const allowed = middle.verbs;
  const verbKey = allowed.includes(verbId) ? verbId : allowed[0];
  const verb = VERBS[verbKey];
  const pairKey = `${middle.id}|${verbKey}`;
  const pairGloss = PREDICATE_GLOSS[pairKey] || {};
  const ko = `${subject.ko} ${middle.ko} ${verb.ko}`;
  const roman = `${subject.roman} ${middle.roman} ${verb.roman}`;
  const meaningByLang = {};
  GUIDE_LANGS.forEach((code) => {
    const s = glossFor(subject.gloss, code);
    const p = glossFor(pairGloss, code);
    meaningByLang[code] = code === "ko" ? ko : `${s} ${p}`.replace(/\s+/g, " ").trim();
  });
  return {
    subject,
    middle,
    verbKey,
    verb,
    ko,
    roman,
    meaningByLang,
    meaning: meaningByLang[lang] || meaningByLang.en || ko,
  };
}

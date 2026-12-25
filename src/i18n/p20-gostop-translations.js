// 🃏 2026-12-26 고스톱식 손맛 + 탭=즉시 시작 — 새 문구 i18n 키 (10개 언어)
//   p20.gostop.*
//   · 첫 화면 [▶ 바로 한 판] · 마지막으로 한 판 설명 · 연속 콤보 팝업 · 중·고급 라벨
//   · 기존 locale JSON 은 건드리지 않고 locales/index.js 에서 p20.* 네임스페이스로 deep-merge 한다.

export const P20_TRANSLATIONS = {
  ko: {
    gostop: {
      quickPlay: "▶ 바로 한 판",
      lastPlay: "마지막으로 한 판 · {label}",
      defaultPlay: "처음엔 초급 타이핑부터 시작해요",
      combo: "연속 {n}콤보!",
      levelMix: "중·고급",
    },
  },
  en: {
    gostop: {
      quickPlay: "▶ Quick Play",
      lastPlay: "Play again · {label}",
      defaultPlay: "Starts with Beginner Typing",
      combo: "Combo x{n}!",
      levelMix: "Mid·Advanced",
    },
  },
  my: {
    gostop: {
      quickPlay: "▶ ချက်ချင်းကစားရန်",
      lastPlay: "နောက်ဆုံးကစားခဲ့သည် · {label}",
      defaultPlay: "အစပိုင်း စာရိုက်ခြင်းမှ စတင်ပါ",
      combo: "ဆက်တိုက် {n} ခု!",
      levelMix: "အလယ်အလတ်·အမြင့်",
    },
  },
  hi: {
    gostop: {
      quickPlay: "▶ तुरंत खेलें",
      lastPlay: "पिछली बार खेला · {label}",
      defaultPlay: "शुरू में बिगिनर टाइपिंग से",
      combo: "लगातार {n} सही!",
      levelMix: "मध्यम·उच्च",
    },
  },
  vi: {
    gostop: {
      quickPlay: "▶ Chơi ngay",
      lastPlay: "Lần chơi trước · {label}",
      defaultPlay: "Bắt đầu với Gõ phím Sơ cấp",
      combo: "Đúng liên tiếp {n}!",
      levelMix: "Trung·Cao cấp",
    },
  },
  id: {
    gostop: {
      quickPlay: "▶ Main Sekarang",
      lastPlay: "Terakhir dimainkan · {label}",
      defaultPlay: "Mulai dari Mengetik Pemula",
      combo: "{n} benar berturut-turut!",
      levelMix: "Menengah·Lanjut",
    },
  },
  th: {
    gostop: {
      quickPlay: "▶ เล่นเลย",
      lastPlay: "เล่นล่าสุด · {label}",
      defaultPlay: "เริ่มที่การพิมพ์ระดับต้น",
      combo: "ถูกติดกัน {n} ข้อ!",
      levelMix: "ปานกลาง·สูง",
    },
  },
  es: {
    gostop: {
      quickPlay: "▶ Jugar ahora",
      lastPlay: "Última partida · {label}",
      defaultPlay: "Empieza con Mecanografía Básica",
      combo: "¡{n} seguidas!",
      levelMix: "Intermedio·Avanzado",
    },
  },
  ar: {
    gostop: {
      quickPlay: "▶ العب الآن",
      lastPlay: "آخر لعبة · {label}",
      defaultPlay: "يبدأ بالكتابة للمبتدئين",
      combo: "{n} متتالية!",
      levelMix: "متوسط·متقدم",
    },
  },
  ja: {
    gostop: {
      quickPlay: "▶ すぐに1回",
      lastPlay: "前回のプレイ · {label}",
      defaultPlay: "まずは初級タイピングから",
      combo: "{n}連続正解！",
      levelMix: "中級・上級",
    },
  },
};

// 🎡 2026-12-28 한글 소리 룰렛 (가나다 휠) 정식 탑재 — 문구 i18n (10개 언어)
//   p27.roulette.* : 게임 화면(래퍼) 문구 · 게임 목록 입구 카드
//   기존 locale JSON 은 건드리지 않고 locales/index.js 에서 deep-merge 한다.
//
//   각 행은 [ko, en, my, hi, vi, id, th, es, ar, ja] 순서 — 10개 언어 모두 빈 값 없이 채운다.
//   음절(가~하) 같은 학습 글자는 번역하지 않는다 — 여기에는 화면 문구만 둔다.

export const P27_LANG_ORDER = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

// prettier-ignore
const UI_ROWS = {
  title: ["한글 소리 룰렛", "Hangul Sound Wheel", "ဟန်ဂူးလ် အသံဘီး", "हंगुल ध्वनि पहिया", "Vòng xoay âm Hangul", "Roda Bunyi Hangul", "วงล้อเสียงฮันกึล", "Ruleta de sonidos Hangul", "عجلة أصوات الهانغول", "ハングル音ルーレット"],
  sub: ["가나다 휠 · 입문자", "Hangul wheel · Beginner", "ဟန်ဂူးလ်ဘီး · အစပြုသူ", "हंगुल व्हील · शुरुआती", "Bánh xe Hangul · Người mới", "Roda Hangul · Pemula", "วงล้อฮันกึล · ผู้เริ่มต้น", "Rueda Hangul · Principiantes", "عجلة الهانغول · للمبتدئين", "カナダ順ホイール・入門"],
  homeAria: ["게임 목록으로", "Back to games", "ဂိမ်းစာရင်းသို့ ပြန်သွားရန်", "गेम सूची पर वापस", "Về danh sách trò chơi", "Kembali ke daftar game", "กลับไปหน้ารวมเกม", "Volver a los juegos", "العودة إلى قائمة الألعاب", "ゲーム一覧へ"],
  rewardsAria: ["학습 보상 보기", "View learning rewards", "သင်ယူမှုဆုများ ကြည့်ရန်", "लर्निंग रिवार्ड देखें", "Xem phần thưởng học tập", "Lihat hadiah belajar", "ดูรางวัลการเรียนรู้", "Ver recompensas de aprendizaje", "عرض مكافآت التعلم", "学習報酬を見る"],
  rewardToast: ["학습 보상 적립! 정확도 {n}%", "Learning reward earned! Accuracy {n}%", "သင်ယူမှုဆု ရရှိပြီ! တိကျမှု {n}%", "लर्निंग रिवार्ड मिला! शुद्धता {n}%", "Đã nhận thưởng học tập! Chính xác {n}%", "Hadiah belajar masuk! Akurasi {n}%", "ได้รับรางวัลการเรียนรู้! ความแม่นยำ {n}%", "¡Recompensa obtenida! Precisión {n}%", "تم الحصول على مكافأة التعلم! الدقة {n}%", "学習報酬を獲得！正解率 {n}%"],
  stampChip: ["⭐ 도장 {n}/140", "⭐ Stamps {n}/140", "⭐ တံဆိပ် {n}/140", "⭐ स्टैम्प {n}/140", "⭐ Dấu {n}/140", "⭐ Cap {n}/140", "⭐ ตรา {n}/140", "⭐ Sellos {n}/140", "⭐ أختام {n}/140", "⭐ スタンプ {n}/140"],
  entryTitle: ["🎡 한글 소리 룰렛 (가나다 휠)", "🎡 Hangul Sound Wheel (Hangul Wheel)", "🎡 ဟန်ဂူးလ် အသံဘီး", "🎡 हंगुल ध्वनि पहिया (हंगुल व्हील)", "🎡 Vòng xoay âm Hangul (Bánh xe Hangul)", "🎡 Roda Bunyi Hangul (Roda Hangul)", "🎡 วงล้อเสียงฮันกึล (วงล้อฮันกึล)", "🎡 Ruleta de sonidos Hangul (Rueda Hangul)", "🎡 عجلة أصوات الهانغول (عجلة الهانغول)", "🎡 ハングル音ルーレット（カナダ順ホイール）"],
  entryBadge: ["입문자 추천", "For beginners", "အစပြုသူများအတွက်", "शुरुआती के लिए", "Dành cho người mới", "Untuk pemula", "สำหรับผู้เริ่มต้น", "Para principiantes", "للمبتدئين", "入門者おすすめ"],
  entryDesc: [
    "14자음 × 10모음 = 140음절을 원어민 MP3 소리로 듣고 따라 하는 입문자용 룰렛이에요. 🔊 자유 돌리기 · 🎯 소리 퀴즈 · 🎤 따라하기(말하면 바로 채점)로 익히고, 익힌 음절마다 ⭐ 도장이 모여 140칸을 채워요!",
    "A beginner wheel to hear and repeat all 140 syllables (14 consonants × 10 vowels) in native MP3 audio. Learn with 🔊 Free Spin, 🎯 Sound Quiz and 🎤 Repeat (instant scoring when you speak), and collect a ⭐ stamp for every syllable you learn to fill all 140!",
    "ဗျည်း ၁၄ × သရ ၁၀ = စာလုံး ၁၄၀ ကို မိခင်ဘာသာစကား MP3 အသံဖြင့် နားထောင်ပြီး လိုက်ပြောသည့် အစပြုသူများအတွက် ဘီးဂိမ်း။ 🔊 လွတ်လပ်စွာ လှည့်ပါ · 🎯 အသံပဟေဠိ · 🎤 လိုက်ပြောပါ (ပြောလျှင် ချက်ချင်း အမှတ်ပေး) ဖြင့် သင်ယူပြီး စာလုံးတစ်လုံးလျှင် ⭐ တံဆိပ် ရ၍ ၁၄၀ ကွက် ပြည့်အောင် စုပါ!",
    "14 व्यंजन × 10 स्वर = 140 अक्षरों को असली MP3 आवाज़ में सुनकर दोहराने वाला शुरुआती पहिया। 🔊 मुक्त घुमाव · 🎯 ध्वनि क्विज़ · 🎤 दोहराएँ (बोलते ही तुरंत अंक) से सीखें और हर सीखे अक्षर पर ⭐ स्टैम्प पाकर 140 खाने भरें!",
    "Bánh xe dành cho người mới: nghe và nhại lại 140 âm tiết (14 phụ âm × 10 nguyên âm) bằng MP3 giọng bản xứ. Học với 🔊 Quay tự do · 🎯 Đố âm · 🎤 Nhại lại (chấm ngay khi bạn nói) và thu ⭐ dấu cho mỗi âm tiết đã học để lấp đầy 140 ô!",
    "Roda untuk pemula: dengarkan dan tirukan 140 suku kata (14 konsonan × 10 vokal) dengan MP3 penutur asli. Belajar lewat 🔊 Putar bebas · 🎯 Kuis suara · 🎤 Tirukan (langsung dinilai saat kamu bicara), dan kumpulkan ⭐ cap untuk tiap suku kata hingga 140 kotak penuh!",
    "วงล้อสำหรับผู้เริ่มต้น: ฟังและพูดตาม 140 พยางค์ (พยัญชนะ 14 × สระ 10) ด้วยเสียง MP3 เจ้าของภาษา เรียนด้วย 🔊 หมุนอิสระ · 🎯 ควิซเสียง · 🎤 พูดตาม (ตรวจทันทีเมื่อพูด) และสะสม ⭐ ตราทุกพยางค์ที่เรียนจนครบ 140 ช่อง!",
    "Una ruleta para principiantes: escucha y repite 140 sílabas (14 consonantes × 10 vocales) con MP3 nativo. Aprende con 🔊 Giro libre · 🎯 Quiz de sonido · 🎤 Repetir (puntuación instantánea al hablar) y consigue un ⭐ sello por cada sílaba aprendida hasta llenar 140 casillas.",
    "عجلة للمبتدئين: استمع وردد 140 مقطعًا (14 حرفًا ساكنًا × 10 حركات) بصوت MP3 أصلي. تعلّم عبر 🔊 الدوران الحر · 🎯 اختبار الصوت · 🎤 الردد (تقييم فوري عند التحدث)، واجمع ⭐ ختمًا لكل مقطع تتعلمه حتى تكمل 140 خانة!",
    "14子音×10母音＝140音節をネイティブMP3音声で聞いて真似する入門者用ルーレット。🔊 自由に回す・🎯 音クイズ・🎤 リピート（話すとすぐ採点）で学び、覚えた音節ごとに⭐スタンプがたまって140マスを埋めます！",
  ],
  entryCta: ["지금 돌리기", "Spin now", "ယခု လှည့်ပါ", "अभी घुमाएँ", "Quay ngay", "Putar sekarang", "หมุนเลย", "Girar ahora", "أدر الآن", "今すぐ回す"],
  entryAria: ["한글 소리 룰렛 시작하기", "Start Hangul Sound Wheel", "ဟန်ဂူးလ် အသံဘီး စတင်ရန်", "हंगुल ध्वनि पहिया शुरू करें", "Bắt đầu Vòng xoay âm Hangul", "Mulai Roda Bunyi Hangul", "เริ่มวงล้อเสียงฮันกึล", "Empezar Ruleta de sonidos Hangul", "ابدأ عجلة أصوات الهانغول", "ハングル音ルーレットを始める"],
};

const P27_TRANSLATIONS = {};
P27_LANG_ORDER.forEach((lang, i) => {
  const roulette = {};
  for (const key of Object.keys(UI_ROWS)) roulette[key] = UI_ROWS[key][i];
  P27_TRANSLATIONS[lang] = { roulette };
});

export { P27_TRANSLATIONS, UI_ROWS as P27_ROULETTE_UI_ROWS };

/**
 * 교재 부제(subtitle)가 영문으로만 등록된 교재의 한국어 부제.
 * · 한국어 화면(KO)에서는 아래 한국어 부제를 보여 주고,
 * · 다른 언어 화면은 교재 데이터의 원래 subtitle(영문)을 그대로 보여 준다.
 * (교재 제목은 언어와 관계없이 관리자가 등록한 한국어 원문 그대로 표시한다.)
 */
const KO_SUBTITLE_BY_SLUG = {
  "beginner-korean-10-everyday-opposites-practice": "일상 반대말 29주제 · 290문장 말하기 훈련",
};

/** 화면 언어에 맞는 교재 부제 — KO 면 한국어 부제(있을 때), 그 밖에는 원래 subtitle. */
export function textbookSubtitleForLang(book, lang) {
  if (!book) return "";
  const key = book.slug || book.id || "";
  if (lang === "ko" && KO_SUBTITLE_BY_SLUG[key]) return KO_SUBTITLE_BY_SLUG[key];
  return book.subtitle || "";
}

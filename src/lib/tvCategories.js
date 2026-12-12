// 말문클릭 TV 고정 카테고리 (화면 표시는 i18n p5.tv.cat* 키 사용, 관리자 UI는 labelKo).
export const TV_CATEGORIES = [
  { key: "student_review", labelKo: "학생 후기", labelKey: "p5.tv.catStudentReview" },
  { key: "game", labelKo: "게임 소개", labelKey: "p5.tv.catGame" },
  { key: "class", labelKo: "한국어 수업", labelKey: "p5.tv.catClass" },
  { key: "textbook", labelKo: "교재 소개", labelKey: "p5.tv.catTextbook" },
  { key: "battlelingo", labelKo: "BattleLingo", labelKey: "p5.tv.catBattleLingo" },
  { key: "news", labelKo: "말문클릭 소식", labelKey: "p5.tv.catNews" },
];

export function getCategoryLabelKey(categoryKey) {
  const found = TV_CATEGORIES.find((c) => c.key === categoryKey);
  return found ? found.labelKey : "p5.tv.catNews";
}

export function getCategoryLabelKo(categoryKey) {
  const found = TV_CATEGORIES.find((c) => c.key === categoryKey);
  return found ? found.labelKo : "말문클릭 소식";
}
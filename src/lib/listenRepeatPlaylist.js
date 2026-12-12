// 🎧 공식 듣고 따라 말하기 — 페이지/SET playlist 유틸 (순수 함수, 브라우저 전용).
// 페이지(step_number) 오름차순과 페이지 내부 문장 순서를 유지한 채
// 여러 페이지를 하나의 playlist로 합친다. 서버 호출/저장 없음.

// SET 번호: 관리자 지정(set_number)이 있을 때만 사용. 미지정은 0(빠른 SET UI 숨김).
// SET 미지정 교재에 1~2=SET 1 식 자동 SET 생성은 금지한다.
export function resolveSetNumber(step) {
  const n = Math.floor(Number(step && step.set_number) || 0);
  return n > 0 ? n : 0;
}

// 연속된 페이지를 SET 단위로 묶는다. 입력은 step_number 오름차순 정렬 전 목록도 허용.
export function groupPagesBySet(steps) {
  const sorted = [...(steps || [])].sort(
    (a, b) => (Number(a.step_number) || 0) - (Number(b.step_number) || 0)
  );
  const groups = [];
  for (const step of sorted) {
    const setNumber = resolveSetNumber(step);
    if (setNumber <= 0) continue; // SET 미지정 페이지는 빠른 SET 그룹을 만들지 않는다.
    const last = groups[groups.length - 1];
    if (last && last.setNumber === setNumber) {
      last.pages.push(step);
    } else {
      groups.push({ setNumber, pages: [step] });
    }
  }
  // SET 제목: 그룹 내 첫 번째 비어 있지 않은 set_title
  for (const group of groups) {
    const titled = group.pages.find((p) => (p.set_title || "").trim());
    group.setTitle = titled ? titled.set_title.trim() : "";
  }
  return groups;
}

// 학생 화면 페이지 표시명 (예: "1페이지")
export function pageLabel(step) {
  return `${Number(step && step.step_number) || 0}페이지`;
}

// 선택된 페이지 번호 목록으로 playlist를 만든다: [{ label, stepNumber, sentences }]
// 정렬은 page_number 오름차순, 문장은 페이지 내부 저장 순서 그대로.
export function buildPlaylistPages(steps, selectedPageNumbers) {
  const wanted = new Set((selectedPageNumbers || []).map((n) => Number(n)));
  return [...(steps || [])]
    .sort((a, b) => (Number(a.step_number) || 0) - (Number(b.step_number) || 0))
    .filter((s) => wanted.has(Number(s.step_number)))
    .map((s) => {
      const rawSentences = Array.isArray(s.sentences) ? s.sentences : [];
      const rawTranslations = Array.isArray(s.sentence_translations) ? s.sentence_translations : [];
      // 빈 문장을 제거해도 번역이 어긋나지 않도록 문장/번역을 쌍으로 필터링한다.
      const pairs = rawSentences
        .map((text, i) => ({ text, translation: rawTranslations[i] || "" }))
        .filter((p) => Boolean(p.text));
      return {
        label: pageLabel(s),
        stepNumber: Number(s.step_number) || 0,
        setNumber: resolveSetNumber(s), // 학습이력 SET 기록용(기존 UI 동작 무변경)
        // TTS 발음 언어: 미지정 기존 교재는 한국어(ko) — 기존 동작 그대로.
        language: s.language === "en" ? "en" : "ko",
        sentences: pairs.map((p) => p.text),
        translations: pairs.map((p) => p.translation),
      };
    });
}

// 학습 범위 표시 (예: 1~4페이지, 1,2,5페이지)
export function rangeLabelFromNumbers(numbers) {
  const sorted = [...(numbers || [])]
    .map(Number)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  if (!sorted.length) return "";
  const parts = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i <= sorted.length; i++) {
    const cur = sorted[i];
    if (cur !== prev + 1) {
      parts.push(start === prev ? `${start}` : `${start}~${prev}`);
      start = cur;
    }
    prev = cur;
  }
  return `${parts.join(", ")}페이지`;
}
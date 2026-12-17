/**
 * fillBlankBuild.js — 빈칸 채우기 문제의 '공개 / 제출 뒤 공개' 경계 (순수 함수)
 *
 * 왜 따로 두나:
 *  · 완성 예문(example)은 정답 단어가 들어 있는 문장이라, 답을 내기 전에 화면에 뜨면 정답이 그대로 보인다.
 *    (뮤즈 자동검수 FAIL: /#/games/fill-blank/beginner Q1 'Example 저는 한국어를 공부해요.')
 *  · 그래서 출제 응답에는 예문을 넣지 않고(toPublicFillBlankQuestion),
 *    답을 낸 뒤 판정 응답에서만 예문을 돌려준다(toFillBlankReveal).
 *  · 이 파일은 JSON·리액트에 기대지 않으므로 배포 전 차단기(qa-gate)가 문항 전체를 검사할 수 있다.
 */

/** 정답 단어를 빈칸으로 가린 문장 — 문장에 정답 단어가 없으면 마지막 어절을 가린다. */
export function maskFillBlankSentence(sentence, key) {
  const text = String(sentence ?? '');
  const answer = String(key ?? '');
  if (!text) return '';
  if (answer && text.includes(answer)) return text.replace(answer, '___');
  return text.replace(/\S+$/, '___');
}

/**
 * 힌트·뜻에 정답 단어가 들어 있으면 가린다.
 *  · 뜻(meaning)은 보통 영어/번역이지만, 교사가 올린 문항 중에는 뜻 칸에 한국어 예문을 넣은 경우가 있어
 *    "힌트 보기"를 누르면 정답이 그대로 보이는 일이 있었다.
 */
export function maskAnswerInHint(text, key) {
  const source = String(text ?? '');
  const answer = String(key ?? '').trim();
  if (!source || !answer) return source;
  if (!source.includes(answer)) return source;
  return source.split(answer).join('___');
}

/**
 * 학생에게 보여 줄 문제(출제 응답) — 정답·예문 제외.
 * @param {{code:string, sentence:string, meaning:string, key:string, wrongs:string[]}} src
 * @param {string[]} options 섞은 선택지 4개
 */
export function toPublicFillBlankQuestion(src, options) {
  const meaning = maskAnswerInHint(src?.meaning, src?.key);
  return {
    question_code: String(src?.code ?? ''),
    revision: 1,
    game_type: 'fill_blank',
    source_batch_code: String(src?.batch ?? ''),
    prompt: maskFillBlankSentence(src?.sentence, src?.key),
    options: Array.isArray(options) ? options : [],
    hint: meaning,
    meaning,
  };
}

/** 제출 뒤 공개할 예문과 그 뜻 */
export function toFillBlankReveal(src) {
  return {
    example: String(src?.sentence ?? ''),
    example_translation: String(src?.meaning ?? ''),
  };
}

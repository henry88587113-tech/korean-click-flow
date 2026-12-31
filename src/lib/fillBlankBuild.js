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

/** 빈칸 뒤에 바로 붙을 수 있는 문장부호 — 조사 자리 판정에 쓴다. */
const BLANK_BOUNDARY_PUNCT = ' .,?!;:"\'()~…‘’“”·';

/**
 * start~end 구간이 '앞 낱말에 붙어 어절 끝에서 끝나는' 자리인지.
 *  · '이번 여행에서는 서울에서 …' 의 '에서' 처럼 같은 글자가 여러 번 나올 때
 *    조사로 쓰인 자리(서울[에서] → 앞 글자에 붙고 뒤는 공백·문장부호)만 골라내기 위한 규칙.
 *  · 단어 안에 박힌 글자(여행[에서]는)나 낱말 첫머리([의]견)는 조사 자리가 아니다.
 */
function isAttachedWordEnd(text, start, end) {
  if (start <= 0) return false;
  const prev = text[start - 1];
  const next = end < text.length ? text[end] : ' ';
  if (/\s/.test(prev)) return false;
  return /\s/.test(next) || BLANK_BOUNDARY_PUNCT.includes(next);
}

/**
 * 정답 단어를 빈칸으로 가린 문장 — 문장에 정답 단어가 없으면 마지막 어절을 가린다.
 * @param {string} sentence 원문 문장
 * @param {string} key 정답(조사·어미·단어)
 * @param {number} [blankIndex] 데이터에 적힌 빈칸 시작 위치(0부터). 있으면 그 자리만 정확히 가린다.
 *
 * 2027-01-01 D1 수리: 예전에는 `text.replace(answer, '___')` 로 무조건 첫 출현을 가려서,
 * '이번 여행에서는 서울에서 …'(정답 '에서')이 '이번 여행___는 서울에서 …' 처럼
 * 낱말 중간이 가려지고 정답이 문장에 그대로 남았다.
 *  → ① blank_index 가 맞으면 그 위치를 최우선으로 쓰고,
 *    ② 없으면 같은 글자가 여러 번일 때 '앞 글자에 붙은 어절 끝'(조사 자리) 출현을 먼저 고른다.
 *    ③ 그런 자리도 없으면 예전처럼 첫 출현을 가린다(기존 문항 결과는 그대로).
 */
export function maskFillBlankSentence(sentence, key, blankIndex) {
  const text = String(sentence ?? '');
  const answer = String(key ?? '');
  if (!text) return '';
  if (answer) {
    const idx = Number.isInteger(blankIndex) ? blankIndex : -1;
    if (idx >= 0 && text.slice(idx, idx + answer.length) === answer) {
      return `${text.slice(0, idx)}___${text.slice(idx + answer.length)}`;
    }
    const first = text.indexOf(answer);
    if (first >= 0) {
      let at = first;
      while (at >= 0) {
        if (isAttachedWordEnd(text, at, at + answer.length)) {
          return `${text.slice(0, at)}___${text.slice(at + answer.length)}`;
        }
        at = text.indexOf(answer, at + 1);
      }
      return `${text.slice(0, first)}___${text.slice(first + answer.length)}`;
    }
  }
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
    prompt: maskFillBlankSentence(src?.sentence, src?.key, src?.blank_index),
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

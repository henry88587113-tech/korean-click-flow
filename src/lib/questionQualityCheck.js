/**
 * questionQualityCheck.js — 교사가 문제를 올리기 전(저장 전) 자동 검사 (말문클릭)
 *
 * 배포 전 차단기(qa-gate)와 같은 규칙을 브라우저에서 먼저 돌려, 저장하기 전에 막는다.
 *  · 빈 보기 · 정답 누락
 *  · 언어 혼용 (한국어 사이트인데 정답이 영어뿐 / 영어 사이트인데 한글)
 *  · 한글 활용 오타 ('어려워여', '쉬웠어여' …)
 *  · 보기끼리 같거나 한 보기가 다른 보기를 품어 정답이 둘처럼 보이는 문항
 *  · 빈칸 문제에 빈칸(___) 없음
 *
 * 반환: { ok, errors: string[], warnings: string[] }
 */

const TYPO_RULES = [
  { re: /(?:어|아)여$/u, why: '한글 활용 오타 의심(…어여 / …아여)' },
  { re: /(?:워|해|와)여$/u, why: '한글 활용 오타 의심(…워여 / …해여)' },
  { re: /(?:하|되|드|보|주)여$/u, why: '한글 활용 오타 의심(…하여 형태 깨짐)' },
];

const n = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

function hasHangul(s) {
  return /[가-힣]/.test(s);
}

/**
 * 한 문항 검사.
 * @param {{question:string, answer:string, options?:string[], wrongs?:string[], language?:'korean'|'english', gameType?:string, allowTypos?:boolean}} item
 */
export function checkQuestionQuality(item = {}) {
  const errors = [];
  const warnings = [];
  const question = n(item.question ?? item.prompt ?? item.sentence);
  const answer = n(item.answer ?? item.key);
  const options = (item.options || item.choices || item.wrongs && [item.answer, ...item.wrongs] || [])
    .map(n)
    .filter(Boolean);
  const language = item.language || 'korean';
  const gameType = item.gameType || '';
  const allowTypos = item.allowTypos === true || /바른 표기|맞춤법|틀린 표기|틀렸/.test(`${question} ${item.why || item.explanation || ''}`);

  if (!question) errors.push('문제 문장이 비어 있습니다.');
  if (!answer) errors.push('정답이 비어 있습니다.');

  if (gameType === 'fill_blank' && question && !question.includes('___')) {
    errors.push("빈칸 문제에 빈칸('___')이 없습니다.");
  }

  // 언어 혼용
  if (language === 'korean') {
    if (answer && !hasHangul(answer) && /[A-Za-z]/.test(answer)) {
      errors.push(`한국어 문제인데 정답이 영어입니다: "${answer}"`);
    }
    options.forEach((o) => {
      if (!hasHangul(o) && /[A-Za-z]/.test(o)) warnings.push(`보기에 영어만 있습니다: "${o}"`);
    });
  } else if (language === 'english') {
    if (answer && hasHangul(answer)) errors.push(`영어 문제인데 정답에 한글이 있습니다: "${answer}"`);
    options.forEach((o) => {
      if (hasHangul(o)) warnings.push(`보기에 한글이 있습니다: "${o}"`);
    });
  }

  // 보기 위생
  if (options.length) {
    const normed = options.map((o) => o.replace(/[\s.!?~,]+$/gu, ''));
    if (new Set(normed).size !== normed.length) errors.push('같은 보기가 두 번 들어 있습니다.');
    for (let i = 0; i < normed.length; i += 1) {
      for (let j = 0; j < normed.length; j += 1) {
        if (i === j) continue;
        // 긴 보기가 짧은 보기를 품되, 그 뒤에 단어 경계(공백·쉼표)가 있어야 '정답이 둘처럼 보이는' 경우다.
        // (학생/학생이, 먹어요/먹어서 같은 정상 활용은 걸러지지 않는다)
        if (
          normed[i].length >= 2
          && normed[j].length > normed[i].length
          && normed[j].includes(normed[i])
          && (() => {
            const at = normed[j].indexOf(normed[i]);
            const before = normed[j].slice(0, at);
            const after = normed[j].slice(at + normed[i].length);
            return /^[\s,]/u.test(after) || /[\s,]$/u.test(before);
          })()
        ) {
          errors.push(`한 보기가 다른 보기를 품고 있어 정답이 둘처럼 보입니다: "${options[i]}" ⊂ "${options[j]}"`);
        }
      }
    }
    if (!allowTypos && language === 'korean') {
      options.forEach((o) => {
        const head = o.split(/\s+/u)[0] || o;
        TYPO_RULES.forEach(({ re, why }) => {
          if (re.test(head)) errors.push(`${why}: "${o}"`);
        });
      });
    }
    if (answer && normed.filter((o) => o === answer.replace(/[\s.!?~,]+$/gu, '')).length !== 1) {
      errors.push(`정답이 보기 안에 정확히 1개가 아닙니다: "${answer}"`);
    }
  }

  return { ok: errors.length === 0, errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

/** 여러 문항 한 번에 — { ok, errors: ["3행: …"], warnings } */
export function checkQuestionBatch(items = [], base = {}) {
  const errors = [];
  const warnings = [];
  items.forEach((item, i) => {
    const res = checkQuestionQuality({ ...base, ...item });
    res.errors.forEach((e) => errors.push(`${i + 1}번째 문항: ${e}`));
    res.warnings.forEach((w) => warnings.push(`${i + 1}번째 문항: ${w}`));
  });
  return { ok: errors.length === 0, errors, warnings };
}

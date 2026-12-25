// 🃏 2026-12-26 티키타카 오답 보기 큐레이션 규칙 (뮤즈 P0-2)
//   "무관한 상황 선택지가 섞여 주제만 보고 찍힘" → 오답 보기도 질문·정답과 같은 상황/주제의 자연스러운 문장으로만 남긴다.
//   · 이 파일은 순수 JS — scripts/curate-tikitaka-distractors.mjs(문제은행 큐레이션)와
//     qa-gate/gostop-1226-tests.mjs(회귀 테스트)가 같은 규칙을 쓴다.
//   · 유료 AI 호출 0 — 말문클릭 문제은행 안의 문장(정답·보기 풀)만 재료로 쓴다.

const STOP_WORDS = new Set(
  `오늘 내일 어제 지금 조금 많이 아주 너무 정말 그냥 같이 다시 빨리 천천히 여기 거기 저기 우리 제 내
사람 것 수 때 거 중 등 좀 잘 안 못 더 덜 참 바로 먼저 나중 그리고 그래서 하지만 그런데 진짜
무슨 어떤 어느 이거 그거 저거 그런 이런 저런 모든 다른 같은 때는 이럴 그럴 저럴
하다 되다 이다 아니다 있다 없다 같다 싶다 보다 주다 오다 가다 알다 모르다 좋다 싫다 많다 적다 크다 작다 다르다
어떻다 그렇다 이렇다 저렇다 하세요 해요 해서 하고 하지 합니다 입니다 이에요 예요 이야 어요 아요
있는 없어 있는데 있어요 없어요 있는지 없습니다 있습니다 합니다 하십시오
시간 장소 경우 상황 문제 방법 내용 부분 이유 정도 기준 정보 느낌 기분 생각 마음 말 질문 대답 대화
약속 계획 비용 금액 가격 날짜 주소 번호 이름 전화 메시지 문자 이메일 앱 사이트 화면 버튼 기기
물건 제품 상품 서비스 업체 회사 기관 직원 담당자 사람들 일정 확인 요청 안내 사용 준비 정리 기록 선택 비교 설명`
    .split(/\s+/)
    .filter(Boolean)
);

const GENERIC_STEMS = new Set(
  `확인 문의 정하 알려 물어 찾 말하 생각하 기억하 주 받 사용 이용 준비 정리 선택 비교 기록 설명 요청 시도 피하 주의하 기다리 참고하`
    .split(/\s+/)
    .filter(Boolean)
);

const PARTICLES = `에서는 에서도 에게서 한테서 으로는 으로도 에게 한테 까지 부터 보다 처럼 같이 이랑 하고 으로
에서 에 도 만 로 의 랑 와 과 을 를 은 는 이 가 께 나 마저 조차 밖에`
  .split(/\s+/)
  .filter(Boolean)
  .sort((a, b) => b.length - a.length);

const VERB_SUFFIX =
  /(습니다|습니까|세요|어요|아요|여요|해요|예요|이에요|였어요|았어요|었어요|겠어요|할게요|할까요|으러|러|려고|는데|지만|어서|아서|여서|니까|으면|면|고|게|지|네|죠|요)$/;

const WH_RULES = [
  ["where", /어디/],
  ["when", /몇\s*시|언제|무슨\s*요일|몇\s*월|며칠|몇\s*년|무슨\s*날/],
  ["who", /누구|누가|누굴|누군/],
  ["why", /왜|이유가|까닭/],
  ["howmuch", /얼마|몇\s*(개|명|잔|장|권|살|분|시간|번)/],
  ["how", /어떻게|어때|괜찮|어땠/],
  ["what", /뭐|무엇|무슨\s*(것|색|음식|메뉴|일|과목|노래|영화|책)/],
];

const ADVICE_RX = /(어떻게|가장\s*먼저|좋을까요|해야\s*하나요|해야\s*할까요|뭐가\s*좋|무엇을\s*해야|어떤\s*게\s*좋|어떻)/;

const TIME_RX =
  /(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두|한두|몇|반|정각)\s*(시|분|시간|개월|달|날|년)|(아침|점심|저녁|밤|새벽|오전|오후|내일|어제|오늘|모레|주말|월요일|화요일|수요일|목요일|금요일|토요일|일요일|다음\s*주|이번\s*주|지난주|이번\s*달|다음\s*달|지난달|올해|내년|작년|평일|휴일|공휴일|방학|생일|크리스마스|새해|매일|매주|항상|자주|가끔|전에|후에|쯤)/;
const PLACE_RX =
  /(에서|에|앞|뒤|옆|안|위|아래|밖|근처|맞은편|건너편|쪽|층|호|역|병원|학교|집|방|공원|식당|카페|도서관|시장|가게|매장|공항|정류장|은행|우체국|편의점|서점|약국|회사|교실|부엌|화장실|거실|침실|베란다|마당|정원|산|바다|강|길|다리|광장|극장|영화관|미용실|세탁소|역무실|매표소|계산대|탑승구|카운터|데스크|프런트|현관|출구|입구|지하|계단|엘리베이터|주차장|운동장|경기장|체육관|수영장|호텔|푸드코트|서랍|가방|책상|의자|냉장고|신발장|옷장|소파|침대|창문|문|벽|바닥)/;
const PERSON_RX =
  /(친구|가족|부모님|동료|선생님|교수님|언니|오빠|형|누나|동생|아이|아기|아버지|어머니|아빠|엄마|할머니|할아버지|남자|여자|직원|기사|의사|약사|사장|학생|손님|주인|친척|삼촌|이모|사촌|남편|아내|딸|아들|팀장|담당자|선배|후배)(와|과|하고|랑|이랑|을|를|께|에게|한테|이|가)?(\s|$)|(혼자|함께)/;
const WHY_RX = /(으러\s*(가|와|왔|가요|와요)|(으러|러)\s|어서요|아서요|여서요|때문|거든요)/;
const AMOUNT_RX = /\d|(원|달러|잔|개|명|권|장|번|살|켤레|벌|병|봉지|그릇|접시|쪽|글자)/;
const QUESTION_FORM_RX = /(까요|나요|을까요|할까요|인가요|은가요|군요)\s*\??$|\?/;
const YESNO_REPLY_RX = /^(네|예|아니요|아니오|응|물론이죠)(\s|,|$)/;

const memo = new Map();
function cached(key, fn) {
  if (memo.has(key)) return memo.get(key);
  const v = fn();
  memo.set(key, v);
  return v;
}

export function normText(s) {
  return String(s ?? "").replace(/\s+/g, " ").trim();
}

export function questionLine(prompt) {
  return String(prompt ?? "").split("나:")[0];
}

// 앞의 군더더기('그럴 때는 ', '네, ', '좋아요, ')를 떼고 비교용 핵심 문장만
export function coreText(s) {
  let t = normText(s);
  t = t.replace(/^(그럴 때는|그럴 때|이럴 때는|이럴 때)\s*/, "");
  t = t.replace(/^(네|예|아니요|아니오|응|좋아요|그래요|맞아요|물론이죠|싫어요|괜찮아요)\s*[,，]?\s*/, "");
  return t.replace(/^[\s.,!?]+|[\s.,!?]+$/g, "");
}

function squash(s) {
  return String(s ?? "").replace(/[\s.,?!~]/g, "");
}

function stripParticle(tok) {
  for (const p of PARTICLES) {
    if (tok.length - p.length >= 1 && tok.endsWith(p)) return tok.slice(0, -p.length);
  }
  return tok;
}

export function topicStems(text) {
  return cached(`S:${text}`, () => {
    const cleaned = String(text ?? "").replace(/^[가나]\s*:\s*/, "").replace(/___/g, " ");
    const out = new Set();
    for (const tok of cleaned.match(/[가-힣A-Za-z0-9]+/g) || []) {
      const b = stripParticle(tok);
      if (b.length >= 2 && !STOP_WORDS.has(b)) out.add(b);
      const v = b.replace(VERB_SUFFIX, "");
      if (v !== b && v.length >= 2 && !STOP_WORDS.has(v) && !GENERIC_STEMS.has(v)) out.add(`V:${v}`);
    }
    return out;
  });
}

export function questionIntent(prompt) {
  const q = questionLine(prompt).trim();
  if (ADVICE_RX.test(q)) return "advice";
  if (!q.endsWith("?") && !/(어요|까요|나요|세요|는지|인지|을까요)\s*$/.test(q)) return "advice";
  for (const [name, rx] of WH_RULES) if (rx.test(q)) return name;
  return "yesno";
}

export function slotFilter(text) {
  return cached(`F:${text}`, () => {
    const keep = new Set();
    for (const tok of String(text ?? "").match(/[가-힣A-Za-z0-9]+/g) || []) {
      const b = stripParticle(tok);
      const isSlot = [TIME_RX, PLACE_RX, PERSON_RX, AMOUNT_RX].some((rx) => rx.test(tok)) && !VERB_SUFFIX.test(tok);
      if (isSlot) continue;
      keep.add(tok);
      keep.add(b);
    }
    return keep;
  });
}

export function optionEvidence(opt) {
  return cached(`E:${opt}`, () => {
    const o = normText(opt);
    const e = new Set();
    if (PLACE_RX.test(o)) e.add("where");
    if (TIME_RX.test(o)) e.add("when");
    if (PERSON_RX.test(o)) e.add("who");
    if (WHY_RX.test(o)) e.add("why");
    if (AMOUNT_RX.test(o)) e.add("howmuch");
    return e;
  });
}

function isQuestion(o) {
  return QUESTION_FORM_RX.test(normText(o));
}

function isYesNoReply(o) {
  return YESNO_REPLY_RX.test(normText(o));
}

/** 질문·정답과 '같은 상황/주제'인 오답 보기인가 — 무관한 보기(주제만 보고 찍히는 보기)는 false */
export function isSameTopicDistractor(prompt, answer, option) {
  if (!option || option === answer) return false;
  const intent = questionIntent(prompt);
  const q = questionLine(prompt);
  const co = coreText(option);
  if (co === "" || co === coreText(answer)) return false;
  if (isQuestion(option)) return false;
  const sqO = squash(co);
  const sqA = squash(coreText(answer));
  if (sqO.includes(sqA) || sqA.includes(sqO)) return false;
  if (intent !== "yesno" && intent !== "advice" && isYesNoReply(option)) return false;
  const topic = new Set([...topicStems(q), ...topicStems(answer)]);
  const allowed = new Set([
    ...slotFilter(q),
    ...slotFilter(answer),
    ...[...topic].filter((s) => s.startsWith("V:")),
  ]);
  let shared = 0;
  for (const s of topicStems(option)) if (topic.has(s) && allowed.has(s)) shared += 1;
  return shared > 0;
}

/** 큐레이션된 보기 4개가 규칙을 지키는지 — 정답 포함·중복 없음·오답 3개 모두 같은 상황 */
export function validateCuratedItem(item) {
  const problems = [];
  const opts = Array.isArray(item.options) ? item.options : [];
  if (opts.length !== 4) problems.push(`보기 ${opts.length}개`);
  if (!opts.includes(item.answer)) problems.push("정답이 보기에 없음");
  if (new Set(opts.map((o) => squash(o))).size !== opts.length) problems.push("중복 보기");
  for (const o of opts) {
    if (o === item.answer) continue;
    if (!isSameTopicDistractor(item.prompt, item.answer, o)) problems.push(`무관 보기: ${o}`);
  }
  return problems;
}

export function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h >>> 0;
}

/**
 * 한 레벨의 문제 목록을 큐레이션한다.
 *  1) 이미 같은 상황인 오답 보기는 그대로 둔다.
 *  2) 무관한 오답 보기는 같은 레벨 문제은행의 문장(정답·보기 풀)에서 같은 주제 후보로 채운다.
 *  3) 후보가 모자라면 문제를 뺀다(무관 보기를 남기지 않는다).
 */
export function curateLevel(rows, options = {}) {
  const pool = [];
  for (const r of rows) {
    pool.push(r.answer);
    for (const o of r.options || []) pool.push(o);
  }
  const uniquePool = [...new Set(pool.filter(Boolean))];
  const report = { kept: 0, repaired: 0, dropped: 0, droppedCodes: [] };
  const out = [];

  for (const r of rows) {
    const q = questionLine(r.prompt);
    const a = r.answer;
    const intent = questionIntent(r.prompt);
    const wrongs = (r.options || []).filter((o) => o !== a);
    const good = [];
    for (const o of wrongs) {
      if (!isSameTopicDistractor(r.prompt, a, o)) continue;
      if (good.some((g) => coreText(g) === coreText(o))) continue;
      good.push(o);
    }
    if (good.length >= 3) {
      report.kept += 1;
      out.push({ ...r, options: [a, ...good.slice(0, 3)] });
      continue;
    }
    const topic = new Set([...topicStems(q), ...topicStems(a)]);
    const allowed = new Set([
      ...slotFilter(q),
      ...slotFilter(a),
      ...[...topic].filter((s) => s.startsWith("V:")),
    ]);
    const ansNouns = [...topicStems(a)].filter((s) => !s.startsWith("V:"));
    const candidates = uniquePool.filter(
      (c) => c !== a && !good.includes(c) && isSameTopicDistractor(r.prompt, a, c)
    );
    const rank = (c) => {
      const ev = optionEvidence(c);
      const typeMatch = ["where", "when", "who", "why", "howmuch"].includes(intent) && ev.has(intent) ? 1 : 0;
      const shared = [...topicStems(c)].filter((s) => topic.has(s) && allowed.has(s));
      const ov = shared.length;
      const nounOv = shared.filter((s) => !s.startsWith("V:")).length;
      const restate = intent === "advice" && ov >= Math.max(2, ansNouns.length - 1) ? 1 : 0;
      const polar =
        intent === "yesno" && isYesNoReply(c) && isYesNoReply(a) && normText(c)[0] !== normText(a)[0] ? 1 : 0;
      const ync = intent === "yesno" && isYesNoReply(c) ? 1 : 0;
      return [restate, -typeMatch, -polar, -ync, -nounOv, ov, Math.abs(c.length - a.length), hashString(c)];
    };
    candidates.sort((x, y) => {
      const rx = rank(x);
      const ry = rank(y);
      for (let i = 0; i < rx.length; i += 1) if (rx[i] !== ry[i]) return rx[i] - ry[i];
      return 0;
    });
    const nextGood = [...good];
    for (const c of candidates) {
      if (coreText(c) === coreText(a)) continue;
      if (nextGood.some((g) => coreText(g) === coreText(c))) continue;
      nextGood.push(c);
      if (nextGood.length === 3) break;
    }
    if (nextGood.length < 3) {
      report.dropped += 1;
      report.droppedCodes.push(r.code);
      continue;
    }
    report.repaired += 1;
    out.push({ ...r, options: [a, ...nextGood] });
  }
  return { rows: out, report };
}

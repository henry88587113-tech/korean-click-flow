#!/usr/bin/env node
/**
 * run-pure-checks.mjs — 예약 전화 엔진·에코 가드 순수 로직 검증.
 *
 * vitest 는 이 작업 환경(사설망 DNS 차단)에서 기동되지 않아(node ENOTFOUND localhost),
 * 같은 검증을 node 로 바로 돌린다. 브라우저 없이 순수 함수만 확인한다.
 *
 *   node tests/run-pure-checks.mjs
 */
import assert from 'node:assert/strict';

/* ── localStorage/window 스텁 ── */
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};
globalThis.window = { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} };
globalThis.CustomEvent = class CustomEvent {
  constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
};

const echo = await import('../src/lib/echoGuard.js');
const sched = await import('../src/lib/scheduledCall.js');

let pass = 0;
const ok = (name, fn) => {
  fn();
  pass += 1;
  console.log(`  ✓ ${name}`);
};
const at = (y, m, d, h, mi) => new Date(y, m - 1, d, h, mi, 0, 0);

console.log('echoGuard — 자문자답(에코) 차단');
ok('스피커로 되돌아온 같은 문장은 에코', () => {
  assert.equal(echo.isLikelyEcho('오늘 기분이 어때요 주말에 뭐 했어요', ['오늘 기분이 어때요? 주말에 뭐 했어요?']), true);
});
ok('AI 말을 그대로 따라 말한 발화도 에코', () => {
  assert.equal(echo.isLikelyEcho('주말에 친구를 만나서 영화를 봤어요', ['주말에 친구를 만나서 영화를 봤어요.']), true);
});
ok('짧은 정상 대답(네/좋아요)은 통과', () => {
  assert.equal(echo.isLikelyEcho('네 좋아요', ['오늘 날씨가 좋네요. 산책할래요?']), false);
  assert.equal(echo.isLikelyEcho('응', ['오늘 날씨가 좋네요. 산책할래요?']), false);
});
ok('질문 단어 일부를 쓴 자연스러운 대답은 통과', () => {
  assert.equal(echo.isLikelyEcho('주말에 친구랑 떡볶이를 먹었어요', ['주말에 뭐 했어요?']), false);
});
ok('영어 문장도 같은 규칙', () => {
  assert.equal(echo.isLikelyEcho('do you like playing soccer with your friends', ['Do you like playing soccer with your friends?']), true);
  assert.equal(echo.isLikelyEcho('I like playing soccer', ['Do you like playing soccer with your friends?']), false);
});
ok('긴 문장의 일부가 그대로 돌아오면 substring', () => {
  const r = echo.compareWithAiSpeech('말문클릭 한국어 선생님 민준입니다', '안녕하세요 저는 말문클릭 한국어 선생님 민준입니다 만나서 반가워요');
  assert.equal(r.echo, true);
  assert.equal(r.reason, 'substring');
});
ok('정규화(구두점 제거)', () => {
  assert.equal(echo.normalizeSpeechText('안녕하세요!  반가워요.'), '안녕하세요 반가워요');
});
ok('최장 연속 일치', () => {
  assert.equal(echo.longestCommonRun(['a', 'b', 'c'], ['b', 'c', 'd']), 2);
  assert.equal(echo.longestCommonRun([], ['a']), 0);
});
ok('기억은 최신 우선·중복 없음', () => {
  let h = [];
  h = echo.rememberAiSpeech(h, 'one');
  h = echo.rememberAiSpeech(h, 'two');
  h = echo.rememberAiSpeech(h, 'one');
  assert.equal(h[0], 'one');
  assert.equal(h.length, 2);
});

console.log('scheduledCall — 예약 전화 엔진');
const base = { enabled: true, hour: 20, minute: 0, repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], scenario: 'intro' };
ok('예약 시각 2분 안에만 울린다', () => {
  assert.equal(sched.dueNow(base, at(2026, 12, 14, 20, 0).getTime()), true);
  assert.equal(sched.dueNow(base, at(2026, 12, 14, 20, 1).getTime()), true);
  assert.equal(sched.dueNow(base, at(2026, 12, 14, 20, 3).getTime()), false);
  assert.equal(sched.dueNow(base, at(2026, 12, 14, 19, 59).getTime()), false);
  assert.equal(sched.dueNow({ ...base, enabled: false }, at(2026, 12, 14, 20, 0).getTime()), false);
});
ok('주 3회(월·수·금) 요일 제한', () => {
  const s = { ...base, repeat: 'custom', days: [1, 3, 5] };
  assert.equal(sched.dayAllowed(s, at(2026, 12, 14, 9, 0)), true); // 월
  assert.equal(sched.dayAllowed(s, at(2026, 12, 15, 9, 0)), false); // 화
});
ok('한 번 울린 뒤 같은 날 다시 울리지 않는다', () => {
  const s = { ...base, hour: 8, minute: 30 };
  const now = at(2026, 12, 14, 8, 30);
  assert.equal(sched.hasFired(s, now), false);
  sched.markFired(s, now);
  assert.equal(sched.hasFired(s, now), true);
  assert.equal(sched.dueNow(s, now.getTime()), false);
});
ok('다음 전화 시각(오늘/내일)', () => {
  const next = sched.nextOccurrence(base, at(2026, 12, 14, 18, 0).getTime());
  assert.equal(next.getDate(), 14);
  assert.equal(next.getHours(), 20);
  const after = sched.nextOccurrence(base, at(2026, 12, 14, 21, 0).getTime());
  assert.equal(after.getDate(), 15);
  const mwf = { ...base, hour: 9, repeat: 'custom', days: [1, 3, 5] };
  const mon = sched.nextOccurrence(mwf, at(2026, 12, 18, 21, 0).getTime());
  assert.equal(mon.getDay(), 1);
  assert.equal(sched.nextOccurrence({ ...base, enabled: false }), null);
});
ok('10초 테스트 전화 저장 → 확인 → 소비', () => {
  sched.consumeTestCall();
  assert.equal(sched.peekTestCall(), null);
  const when = sched.requestTestCall(10000, { scenario: 'cafe' });
  assert.ok(when - Date.now() > 9000);
  assert.equal(sched.peekTestCall().scenario, 'cafe');
  sched.consumeTestCall();
  assert.equal(sched.peekTestCall(), null);
});
ok('통화 인사 조사(으로/로)가 자연스럽다', () => {
  assert.match(sched.buildPhoneGreeting('자기소개', '어서 오세요'), /자기소개로 이야기해요/);
  assert.match(sched.buildPhoneGreeting('카페 주문', '어서 오세요'), /카페 주문으로 이야기해요/);
});
ok('통화 인사는 인사 1회 + 주제 + 첫 문장', () => {
  const line = sched.buildPhoneGreeting('카페 주문', '어서 오세요! 뭐 드릴까요?');
  assert.match(line, /민준 선생님/);
  assert.match(line, /카페 주문/);
  assert.match(line, /어서 오세요/);
  assert.equal(line.split('민준 선생님').length - 1, 1);
});
ok('예약 저장은 범위를 벗어난 값을 기본값으로 되돌린다', () => {
  const saved = sched.saveSchedule({ enabled: true, hour: 99, minute: -3, repeat: 'custom', days: [1, 3, 3], scenario: 'nope' });
  assert.equal(saved.hour, 20);
  assert.equal(saved.minute, 0);
  assert.deepEqual(saved.days, [1, 3]);
  assert.equal(saved.scenario, 'intro');
  assert.equal(sched.loadSchedule().enabled, true);
});
ok('시나리오 id 는 말문클릭 한국어 6종', () => {
  assert.deepEqual(sched.SCENARIO_IDS, ['intro', 'cafe', 'direction', 'topik', 'daily', 'free']);
});

console.log(`\n${pass} / ${pass} 통과`);

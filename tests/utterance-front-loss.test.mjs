#!/usr/bin/env node
/**
 * tests/utterance-front-loss.test.mjs — 아바타 통화 '앞말 유실' 회귀 시험.
 *
 * vitest 는 이 작업 환경에서 기동되지 않아(node ENOTFOUND localhost),
 * 같은 검증을 node 로 바로 돌린다. src/lib/koreanSpeech.js 는 확장자 없는 import('./voiceTts')를
 * 쓰므로 vite-node 로 실행한다.
 *
 *   node_modules/.bin/vite-node tests/utterance-front-loss.test.mjs
 *
 * 재현하는 것(2026-12-16 성헌님 폰 제보 — "말할 때 중간에 끊어져서 앞말을 아바타가 못 알아들어")
 *  1) 문장1 말함 → 안드로이드 크롬이 onend 로 세션을 끊음 → 새 세션에서 문장2 → 둘 다 전송
 *  2) 같은 세션에서 event.results 가 비워지고 새 조각만 들어옴(resultIndex 0) → 앞말 유지
 *  3) 숨 고르기(1초)로는 절대 잘리지 않는다 — 자동 전송은 1.6초 이상 침묵에서만
 *  4) [누르고 말하기] 는 누르고 있는 동안 자동 전송 0, 손을 떼면 즉시 전송
 */
import assert from 'node:assert/strict';

globalThis.window = globalThis;

class FakeRecognition {
  static instances = [];

  constructor() {
    this.lang = '';
    this.continuous = false;
    this.interimResults = false;
    this.started = false;
    FakeRecognition.instances.push(this);
  }

  start() { this.started = true; }

  abort() { this.aborted = true; }

  emit(parts, resultIndex = 0) {
    const results = parts.map(([text, isFinal]) => {
      const alt = [{ transcript: text, confidence: 0.9 }];
      alt.isFinal = !!isFinal;
      return alt;
    });
    this.onresult?.({ resultIndex, results });
  }

  end() { this.onend?.(); }

  fail(code) { this.onerror?.({ error: code }); }
}

window.SpeechRecognition = FakeRecognition;
window.webkitSpeechRecognition = FakeRecognition;

const lastRec = () => FakeRecognition.instances[FakeRecognition.instances.length - 1];

/* ── 미니 클록 — 테스트가 직접 시간을 밀어 준다 ── */
const clock = { now: 0, seq: 0, timers: new Map() };
globalThis.setTimeout = (fn, ms = 0) => {
  const id = ++clock.seq;
  clock.timers.set(id, { fn, due: clock.now + Math.max(0, Number(ms) || 0) });
  return id;
};
globalThis.clearTimeout = (id) => { clock.timers.delete(Number(id)); };

function advance(ms) {
  const target = clock.now + ms;
  for (;;) {
    let next = null;
    for (const [id, t] of clock.timers) {
      if (t.due <= target && (!next || t.due < next[1].due || (t.due === next[1].due && id < next[0]))) next = [id, t];
    }
    if (!next) break;
    clock.timers.delete(next[0]);
    clock.now = next[1].due;
    next[1].fn();
  }
  clock.now = target;
}

const {
  UTTERANCE_SILENCE_MS,
  UTTERANCE_SILENCE_FINAL_MS,
  UTTERANCE_SILENCE_CONTINUE_MS,
  createUtteranceListener,
  mergeHeardText,
} = await import('../src/lib/koreanSpeech.js');

const cases = [];
const test = (name, fn) => {
  try {
    fn();
    cases.push(true);
    console.log(`  ✓ ${name}`);
  } catch (err) {
    cases.push(false);
    console.log(`  ✗ ${name}\n      → ${err.message}`);
  } finally {
    clock.timers.clear();
    clock.now = 0;
    FakeRecognition.instances = [];
  }
};

function makeListener(opts = {}) {
  const commits = [];
  const partials = [];
  const listener = createUtteranceListener({
    onCommit: (text) => commits.push(text),
    onPartial: (text) => partials.push(text),
    ...opts,
  });
  listener.start();
  return { listener, commits, partials };
}

console.log('\n[말 끝 감지]');
test('자동 전송 침묵은 최소 1.6초', () => {
  assert.ok(UTTERANCE_SILENCE_MS >= 1600 && UTTERANCE_SILENCE_MS <= 1800, `기본 ${UTTERANCE_SILENCE_MS}ms`);
  assert.ok(UTTERANCE_SILENCE_FINAL_MS >= 1600);
  assert.ok(UTTERANCE_SILENCE_CONTINUE_MS >= 1600);
});

console.log('\n[앞말 병합]');
test('결과 배열이 비워져도 앞말이 남는다', () => {
  assert.equal(mergeHeardText('안녕하세요 저는', '학생이에요'), '안녕하세요 저는 학생이에요');
  assert.equal(mergeHeardText('안녕하세요 저는 학생이에요', '학생이에요'), '안녕하세요 저는 학생이에요');
});

console.log('\n[실전 시나리오]');
test('문장1 → onend 재시작 → 문장2 → 둘 다 한 문장으로 전송', () => {
  const { listener, commits } = makeListener();
  const first = lastRec();
  first.emit([['안녕하세요 저는', true]]);
  advance(800); // 숨 고르기
  assert.equal(commits.length, 0, '0.8초 침묵에 잘렸다');

  first.end();
  advance(200);
  const second = lastRec();
  assert.notEqual(second, first);
  second.emit([['학생이에요 잘 부탁드립니다', true]]);
  advance(1000);
  assert.equal(commits.length, 0, '1초 침묵에 잘렸다');

  advance(UTTERANCE_SILENCE_MS);
  assert.deepEqual(commits, ['안녕하세요 저는 학생이에요 잘 부탁드립니다']);
  listener.stop();
});

test('같은 세션에서 결과 배열이 비워져도 앞말을 잃지 않는다', () => {
  const { listener, commits } = makeListener();
  const rec = lastRec();
  rec.emit([['오늘 아침에', true]]);
  rec.emit([['운동을 했어요', false]], 0);
  advance(UTTERANCE_SILENCE_MS);
  assert.deepEqual(commits, ['오늘 아침에 운동을 했어요']);
  listener.stop();
});

test('세 번 끊겨도 한 문장으로 이어진다', () => {
  const { listener, commits } = makeListener();
  lastRec().emit([['어제 친구랑', true]]);
  lastRec().end();
  advance(200);
  lastRec().emit([['영화를 봤는데', true]]);
  lastRec().end();
  advance(400);
  lastRec().emit([['정말 재미있었어요', true]]);
  advance(UTTERANCE_SILENCE_MS);
  assert.deepEqual(commits, ['어제 친구랑 영화를 봤는데 정말 재미있었어요']);
  listener.stop();
});

test('[누르고 말하기] 는 누르고 있는 동안 전송 0, 손 떼면 즉시 전송', () => {
  const { listener, commits } = makeListener();
  listener.holdStart();
  const rec = lastRec();
  rec.emit([['오늘은 날씨가 좋아서', true]]);
  advance(UTTERANCE_SILENCE_CONTINUE_MS * 3);
  assert.equal(commits.length, 0, '누르고 있는 동안 전송되면 안 된다');
  rec.emit([['오늘은 날씨가 좋아서', true], ['산책을 했어요', true]]);
  listener.holdEnd();
  assert.deepEqual(commits, ['오늘은 날씨가 좋아서 산책을 했어요']);
});

test('stop 이후에는 아무것도 보내지 않는다', () => {
  const { listener, commits } = makeListener();
  lastRec().emit([['보내면 안 되는 말', true]]);
  listener.stop();
  advance(UTTERANCE_SILENCE_MS * 3);
  assert.equal(commits.length, 0);
});

const failed = cases.filter((ok) => !ok).length;
console.log(`\n${cases.length - failed}/${cases.length} 통과, 실패 ${failed}`);
if (failed) process.exitCode = 1;

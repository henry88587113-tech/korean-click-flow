#!/usr/bin/env node
/**
 * battle-questions-check.mjs — ⚔️ 실시간 대결방 문제 빌더 검증 (#37941)
 *
 * vitest 는 이 작업 환경(사설망 DNS 차단)에서 기동되지 않아(node ENOTFOUND localhost),
 * 같은 검증을 node 로 바로 돌린다.
 *
 *   node tests/battle-questions-check.mjs
 *
 *  · 난이도 4종(초급·중급·고급·TOPIK) 모두 5·10·15·20문항을 채운다.
 *  · 모든 문항은 보기 4개·정답 1개, 보기 중복 0, 해설 있음.
 *  · 한 판 안에 같은 문제가 두 번 나오지 않고, 반말 종결이 섞이지 않는다.
 */
import assert from 'node:assert/strict';
import {
  BATTLE_DIFFICULTIES, BATTLE_QUESTION_COUNTS, buildBattleQuestions, cleanBattleOptions, collectBattleCandidates,
} from '../src/lib/battleQuestions.js';
import { BATTLE_FLAGS, flagForLang, normalizeBattleFlag, withFlag } from '../src/lib/battleFlags.js';

let pass = 0;
const ok = async (name, fn) => {
  await fn();
  pass += 1;
  console.log(`  ✓ ${name}`);
};

console.log('battleQuestions — 난이도별 후보·보기 위생');
for (const diff of BATTLE_DIFFICULTIES) {
  await ok(`${diff.id} 후보 20개 이상 · 보기 4개·정답 1개`, async () => {
    const candidates = collectBattleCandidates(diff.id);
    const valid = candidates.filter((q) => cleanBattleOptions(q.options, q.answer).options.length === 4);
    assert.ok(valid.length >= 20, `${diff.id} 유효 후보 ${valid.length}`);
    for (const q of valid) {
      const cleaned = cleanBattleOptions(q.options, q.answer);
      assert.equal(cleaned.options.length, 4);
      assert.equal(cleaned.options.filter((o) => o === cleaned.answer).length, 1);
      assert.equal(new Set(cleaned.options.map((o) => o.trim().toLowerCase())).size, 4);
    }
  });

  for (const count of BATTLE_QUESTION_COUNTS) {
    await ok(`${diff.id} ${count}문항 생성 · 중복 0 · 정답 1개 · 해설 있음`, async () => {
      const list = await buildBattleQuestions({ difficultyId: diff.id, count });
      assert.equal(list.length, count);
      assert.equal(new Set(list.map((q) => q.q)).size, count);
      for (const q of list) {
        assert.match(q.id, /^bq\d+$/);
        assert.equal(q.options.length, 4);
        assert.equal(new Set(q.options.map((o) => o.trim().toLowerCase())).size, 4);
        assert.equal(q.options.filter((o) => o === q.answer).length, 1);
        assert.ok(q.why.trim().length > 0);
        // 반말 종결(…어? / …해? / …니? / …냐?) 금지 — 해요체·시험체·명사형만 쓴다
        assert.equal(/(?:어|아|해|가|와|봐|있어|없어|좋아|싫어|이야|야)\?$/.test(q.q.trim()), false, q.q);
      }
    });
  }
}

await ok('TOPIK 난이도는 지문(passage)이 있는 문항도 함께 출제한다', async () => {
  let sawPassage = false;
  for (let i = 0; i < 8; i += 1) {
    const list = await buildBattleQuestions({ difficultyId: 'topik', count: 20 });
    if (list.some((q) => q.passage)) sawPassage = true;
    assert.equal(list.length, 20);
  }
  assert.equal(sawPassage, true);
});

await ok('보기 정리 — 공백·대소문자 중복을 합치고 정답이 두 번이면 출제하지 않는다', async () => {
  assert.deepEqual(cleanBattleOptions([' 사과 ', '사과', '배', '감', '포도'], '배').options, ['사과', '배', '감', '포도']);
  assert.deepEqual(cleanBattleOptions(['A', 'a', 'b', 'c'], 'A').options, []);
  assert.deepEqual(cleanBattleOptions(['하나', '둘', '셋'], '하나').options, []);
  assert.deepEqual(cleanBattleOptions(['하나', '둘', '셋', '넷'], '다섯').options, []);
});

console.log('battleFlags — 국적 국기 (#38135)');
await ok('사이트 언어에 맞는 기본 국기 — ko🇰🇷 en🇺🇸 ja🇯🇵 vi🇻🇳 id🇮🇩 es🇪🇸 th🇹🇭 hi🇮🇳 my🇲🇲 ar🇸🇦', async () => {
  assert.equal(flagForLang('ko'), '🇰🇷');
  assert.equal(flagForLang('en'), '🇺🇸');
  assert.equal(flagForLang('ja'), '🇯🇵');
  assert.equal(flagForLang('vi'), '🇻🇳');
  assert.equal(flagForLang('id'), '🇮🇩');
  assert.equal(flagForLang('zh'), '🇨🇳');
  assert.equal(flagForLang('es'), '🇪🇸');
  assert.equal(flagForLang('th'), '🇹🇭');
  assert.equal(flagForLang('hi'), '🇮🇳');
  assert.equal(flagForLang('my'), '🇲🇲');
  assert.equal(flagForLang('ar'), '🇸🇦');
  assert.equal(flagForLang('unknown'), '🇰🇷');
});
await ok('국기 정규화 — 아는 국기만 통과 · 이름 앞 국기 · 국기 없으면 이름만(fallback)', async () => {
  assert.equal(normalizeBattleFlag('🇻🇳'), '🇻🇳');
  assert.equal(normalizeBattleFlag('<script>'), '');
  assert.equal(normalizeBattleFlag(''), '');
  assert.equal(withFlag('🇰🇷', '김민서'), '🇰🇷 김민서');
  assert.equal(withFlag('', '홍길동'), '홍길동');
  assert.equal(withFlag(undefined, 'Trang'), 'Trang');
  for (const f of BATTLE_FLAGS) assert.equal(normalizeBattleFlag(f.emoji), f.emoji);
});

console.log(`\n✅ 전부 통과 (${pass}건)`);

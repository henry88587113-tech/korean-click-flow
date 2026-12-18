#!/usr/bin/env node
/**
 * escape-ranking-check.mjs — 🔑 방탈랭킹 순수 로직·i18n 키 검증 (node 로 바로 실행)
 *
 *   node tests/escape-ranking-check.mjs
 *
 * · 방탈출 완주 기록 집계: 사용자별 최단 탈출 시간 · 최고 점수 · 탈출 횟수
 * · 코스 필터(입문/초급/중급/TOPIK/all), 정렬(빠른 순 → 점수 → 횟수), 미완주 제외
 * · 일반 랭킹 격리: GameSession 안의 방탈출 타입(escape_room 등)은 일반 랭킹에서 제외
 * · 10개 언어 p2.ranking 에 방탈랭킹 키가 빠짐없이 있는지
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ESCAPE_RANKING_COURSES,
  isEscapeGameSession,
  escapeRankingEntries,
  escapeCourseCounts,
} from '../src/lib/escapeRanking.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0;
const ok = (name, fn) => { fn(); pass += 1; console.log(`  ✓ ${name}`); };

const logs = [
  { owner_user_id: 'u1', course: '입문', escaped: true, score: 300, duration_ms: 42000, played_at: '2026-12-18T01:00:00Z' },
  { owner_user_id: 'u1', course: '초급', escaped: true, score: 500, duration_ms: 38000, played_at: '2026-12-18T02:00:00Z' },
  { owner_user_id: 'u1', course: '입문', escaped: true, score: 200, duration_ms: 55000, played_at: '2026-12-18T03:00:00Z' },
  { owner_user_id: 'u2', course: '입문', escaped: true, score: 400, duration_ms: 38000, played_at: '2026-12-18T04:00:00Z' },
  { owner_user_id: 'u2', course: 'TOPIK', escaped: true, score: 800, duration_ms: 95000, played_at: '2026-12-18T05:00:00Z' },
  { owner_user_id: 'u3', course: '입문', escaped: false, score: 100, duration_ms: 5000, played_at: '2026-12-18T06:00:00Z' },
  { owner_user_id: 'u3', course: '중급', escaped: true, score: 100, duration_ms: 0, played_at: '2026-12-18T07:00:00Z' },
];

console.log('escapeRanking — 방탈출 완주 기록 집계');
ok('완주 기록만 집계(미완주 제외) · 최단 시간·최고 점수·횟수', () => {
  const rows = escapeRankingEntries(logs);
  assert.equal(rows.length, 3);
  const u1 = rows.find((r) => r.user_id === 'u1');
  assert.equal(u1.fastestMs, 38000);
  assert.equal(u1.fastestCourse, '초급');
  assert.equal(u1.bestScore, 500);
  assert.equal(u1.escapeCount, 3);
  assert.equal(rows.find((r) => r.user_id === 'u3').escapeCount, 1);
});

ok('정렬 — 최단 탈출 시간 빠른 순, 동률이면 점수 높은 순', () => {
  const rows = escapeRankingEntries(logs);
  assert.deepEqual(rows.map((r) => r.user_id), ['u2', 'u1', 'u3']);
  // u1·u2 모두 최단 38초 동률 → 최고 점수가 높은 u2(800)가 u1(500)보다 앞서야 한다
  assert.equal(rows[0].bestScore, 800);
});

ok('최단 시간 동률·같은 점수면 탈출 횟수 많은 순', () => {
  const list = [
    { owner_user_id: 'a', course: '입문', escaped: true, score: 300, duration_ms: 50000, played_at: '2026-12-18T01:00:00Z' },
    { owner_user_id: 'b', course: '입문', escaped: true, score: 300, duration_ms: 50000, played_at: '2026-12-18T02:00:00Z' },
    { owner_user_id: 'b', course: '초급', escaped: true, score: 100, duration_ms: 60000, played_at: '2026-12-18T03:00:00Z' },
  ];
  const rows = escapeRankingEntries(list);
  assert.deepEqual(rows.map((r) => r.user_id), ['b', 'a']);
});

ok('코스 필터 — 입문만 / 초급만 / TOPIK 만', () => {
  const intro = escapeRankingEntries(logs, { course: '입문' });
  assert.deepEqual(intro.map((r) => r.user_id), ['u2', 'u1']);
  assert.equal(intro.find((r) => r.user_id === 'u1').escapeCount, 2);
  assert.equal(intro.find((r) => r.user_id === 'u1').fastestMs, 42000);
  const basic = escapeRankingEntries(logs, { course: '초급' });
  assert.deepEqual(basic.map((r) => r.user_id), ['u1']);
  assert.equal(basic[0].fastestCourse, '초급');
  const topik = escapeRankingEntries(logs, { course: 'TOPIK' });
  assert.deepEqual(topik.map((r) => r.user_id), ['u2']);
  const mid = escapeRankingEntries(logs, { course: '중급' });
  assert.equal(mid.length, 1); // u3 은 완주했지만 duration_ms 0 → 기록은 세되 최단 시간 없음
  assert.equal(mid[0].fastestMs, 0);
});

ok('모르는 코스 값은 전체(all)로 취급', () => {
  assert.equal(escapeRankingEntries(logs, { course: 'bogus' }).length, 3);
});

ok('외부(배틀링고) 기록 — player_name 을 집계 결과에 함께 넘긴다', () => {
  const external = [
    { owner_user_id: 'bl1', player_name: 'Minaah', course: '', escaped: true, score: 410, duration_ms: 732140, played_at: '2026-12-18T14:00:00Z' },
    { owner_user_id: 'bl2', player_name: 'Brenda', course: '', escaped: true, score: 410, duration_ms: 1340829, played_at: '2026-12-18T14:10:00Z' },
    { owner_user_id: 'bl3', player_name: 'Maria Super', course: '', escaped: false, score: 0, duration_ms: 0, played_at: '2026-12-18T14:20:00Z' },
  ];
  const rows = escapeRankingEntries(external);
  assert.deepEqual(rows.map((r) => r.user_id), ['bl1', 'bl2']);
  assert.equal(rows[0].playerName, 'Minaah');
  assert.equal(rows[1].playerName, 'Brenda');
  // 완주자 2명만 코스별 전체 카운트에 들어간다
  assert.equal(escapeCourseCounts(external).all, 2);
});

ok('코스별 기록 수 — 칩 카운트', () => {
  assert.deepEqual(escapeCourseCounts(logs), { all: 6, 입문: 3, 초급: 1, 중급: 1, TOPIK: 1 });
});

console.log('일반 랭킹 격리 — 방탈출은 GameSession 랭킹에 섞이지 않는다');
ok('isEscapeGameSession — escape_room/escape 등 방탈출 타입 식별', () => {
  assert.equal(isEscapeGameSession({ game_type: 'escape_room' }), true);
  assert.equal(isEscapeGameSession({ game_types: ['typing', 'escape'] }), true);
  assert.equal(isEscapeGameSession({ game_type: 'escape_maze' }), true);
  assert.equal(isEscapeGameSession({ game_type: 'typing' }), false);
  assert.equal(isEscapeGameSession({ game_types: ['fill_blank'] }), false);
  assert.equal(isEscapeGameSession(null), false);
});

ok('getPublicRanking — completedRankingSessions 가 방탈출 세션 제외', () => {
  const src = fs.readFileSync(path.join(root, 'src/api/functions.js'), 'utf8');
  const start = src.indexOf('function completedRankingSessions');
  assert.ok(start > 0);
  const body = src.slice(start, start + 900);
  assert.match(body, /isEscapeGameSession\(s\)\)\s*continue/);
  assert.match(src, /if \(tab === 'escape'\) return getEscapeRanking/);
  assert.match(src, /fetchEntityRows\('EscapePlayLog'\)/);
  // 방탈출 기록 저장은 escape_play_logs(EscapePlayLog) 로만 — GameSession 에 쓰지 않는다
  const rec = src.indexOf('async function recordEscapePlay');
  const recBody = src.slice(rec, rec + 600);
  assert.match(recBody, /createEntityApi\('EscapePlayLog'\)\.create/);
  assert.ok(!/GameSession/.test(recBody));
  // 닉네임은 프로필 → 로그의 player_name → '학습자' 순으로 떨어진다(배틀링고 기록 표시용)
  const esc = src.indexOf('async function getEscapeRanking');
  const escBody = src.slice(esc, esc + 4000);
  assert.match(escBody, /r\.playerName \|\| '학습자'/);
});

console.log('i18n — 10개 언어 p2.ranking 방탈랭킹 키');
const LANGS = ['ko', 'en', 'my', 'hi', 'vi', 'id', 'th', 'es', 'ar', 'ja'];
const REQUIRED = [
  'tabEscape', 'escapeTabNotice', 'escapeCourseFilterAria', 'escapeCourseAll', 'escapeCourseIntro',
  'escapeCourseBasic', 'escapeCourseIntermediate', 'escapeCourseTopik', 'escapeFastestHeader',
  'escapeScoreHeader', 'escapeCountHeader', 'escapeMyFastest', 'escapeNextDiff', 'escapeNoRankRecord',
  'escapePlayCount', 'escapeEmptyTitle', 'escapeEmptySub', 'escapeStartCta',
];
for (const lang of LANGS) {
  ok(`${lang}.json — 방탈랭킹 키 ${REQUIRED.length}개 존재`, () => {
    const dict = JSON.parse(fs.readFileSync(path.join(root, `src/i18n/locales/${lang}.json`), 'utf8'));
    const r = dict?.p2?.ranking || {};
    for (const k of REQUIRED) {
      assert.equal(typeof r[k], 'string', `${lang} 누락: ${k}`);
      assert.ok(r[k].trim().length > 0, `${lang} 빈 값: ${k}`);
    }
    if (lang === 'ko') assert.equal(r.tabEscape, '🔑 방탈랭킹');
    assert.ok(ESCAPE_RANKING_COURSES.length === 4);
  });
}

console.log(`\n결과: ${pass}개 검사 PASS`);

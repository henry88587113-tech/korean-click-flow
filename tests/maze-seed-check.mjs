/**
 * maze-seed-check.mjs — 미로 도달성 100% 검증 (시드 400개 × 전 코스)
 *
 *   node tests/maze-seed-check.mjs
 *
 * 시작점 → 모든 문 → 탈출구까지 BFS 로 갈 수 있는지 확인한다.
 * '사방이 벽이라 문에 닿을 수 없는 판'(2026-12-14 뮤즈 검수 FAIL) 회귀 방지.
 */
import assert from 'node:assert/strict';
import { buildEscapeLevel, verifyEscapeReachability, escapeCourse, ESCAPE_COURSES } from '../src/lib/escapeMaze.js';

const SEEDS = Number(process.env.SEEDS || 400);
let checked = 0;
let repaired = 0;
const broken = [];

for (const course of ESCAPE_COURSES) {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const lvl = buildEscapeLevel(course.id, seed * 7919 + 13);
    const reach = verifyEscapeReachability(lvl);
    assert.equal(reach.ok, true, `${course.id} seed ${seed}: 도달 불가 ${reach.unreachable.slice(0, 3).join(' / ')}`);
    assert.equal(reach.doorReachable.every(Boolean), true, `${course.id} seed ${seed}: 문 도달 불가`);
    assert.equal(reach.exitReachable, true, `${course.id} seed ${seed}: 출구 도달 불가`);
    assert.equal(lvl.doors.length, escapeCourse(course.id).doors, `${course.id}: 문 개수`);
    if (lvl.repaired) { repaired += 1; broken.push(`${course.id}#${seed}`); }
    checked += 1;
  }
}

console.log(`✅ ${checked}판(코스 ${ESCAPE_COURSES.length} × 시드 ${SEEDS}) 모두 시작점→모든 문→출구 도달 가능`);
console.log(`   생성 직후 막힌 칸이 있어 길을 뚫은 판: ${repaired}판 ${broken.length ? `(예: ${broken.slice(0, 5).join(', ')})` : ''}`);

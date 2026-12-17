import { describe, it, expect } from 'vitest';
import { ESCAPE_COURSES, buildEscapeLevel, doorSpreadStats, verifyEscapeReachability } from '@/lib/escapeMaze';

/**
 * 잠긴 문 분포 검수 (#37547)
 *  · 성헌님 제보: 초급 미로에서 노란 문 5개가 왼쪽 중간 한 골목에 뭉쳐 있었다.
 *  · 문은 출발→탈출 최단 경로 안쪽 칸에서 **2D 좌표 거리 기준으로 고르게** 뽑아야 한다.
 *  · 문 개수·도달성은 배포 검사(qa-gate)와 같은 기준으로 확인한다.
 */

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 13);

describe('방탈출 잠긴 문 — 미로 전체에 고르게 분산', () => {
  for (const course of ESCAPE_COURSES) {
    it(`${course.id}: 문 ${course.doors}개가 경로 위에, 서로 3칸 이상 떨어져 있다`, () => {
      for (const seed of SEEDS) {
        const level = buildEscapeLevel(course.id, seed);
        const where = `${course.id}#${seed}`;

        expect(level.doors.length, where).toBe(course.doors);

        const stats = doorSpreadStats(level);
        expect(stats.minGap, `${where} 두 문이 붙어 있음`).toBeGreaterThanOrEqual(3);
        expect(stats.quadrantCount, `${where} 문이 한쪽에만 몰림`).toBeGreaterThanOrEqual(2);

        // 모든 문은 출발→탈출 최단 경로 위(플레이 동선)에 있다 → 반드시 지나가게 된다
        const onPath = new Set(level.path.map((c) => `${c.x},${c.y}`));
        for (const door of level.doors) {
          expect(onPath.has(`${door.x},${door.y}`), `${where} 문이 경로 밖`).toBe(true);
          expect(door.x === level.start.x && door.y === level.start.y).toBe(false);
          expect(door.x === level.exit.x && door.y === level.exit.y).toBe(false);
        }

        expect(verifyEscapeReachability(level).ok, `${where} 도달 불가`).toBe(true);
      }
    });
  }

  it('같은 시드는 같은 문 위치(대회 공정성)', () => {
    const a = buildEscapeLevel('초급', 12345).doors.map((d) => `${d.x},${d.y}`).join(';');
    const b = buildEscapeLevel('초급', 12345).doors.map((d) => `${d.x},${d.y}`).join(';');
    expect(a).toBe(b);
  });

  it('초급 5문은 위·가운데·오른쪽·아래로 퍼진다 (한 골목 몰림 재발 방지)', () => {
    // 성헌님이 사진으로 지적한 판(초급)에서 최소 3개 분면에 걸쳐 있어야 한다
    const spreadOk = SEEDS.filter((seed) => doorSpreadStats(buildEscapeLevel('초급', seed)).quadrantCount >= 3);
    expect(spreadOk.length / SEEDS.length).toBeGreaterThan(0.8);
  });
});

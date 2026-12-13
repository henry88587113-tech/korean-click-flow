import { beforeAll, describe, expect, it } from 'vitest';

/* localStorage/window 스텁 — 브라우저 없이 예약 엔진만 시험한다 */
function installStubs() {
  const store = new Map();
  const listeners = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.window = {
    dispatchEvent: (e) => {
      const list = listeners.get(e.type) || [];
      list.forEach((fn) => fn(e));
      return true;
    },
    addEventListener: (type, fn) => {
      const list = listeners.get(type) || [];
      list.push(fn);
      listeners.set(type, list);
    },
    removeEventListener: () => {},
  };
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  };
}

let mod;

beforeAll(async () => {
  installStubs();
  mod = await import('../src/lib/scheduledCall');
});

const at = (y, m, d, h, mi) => new Date(y, m - 1, d, h, mi, 0, 0);

describe('scheduledCall — 예약 전화 엔진', () => {
  it('예약 시각 2분 안이면 울리고, 지나면 울리지 않는다', () => {
    const s = { enabled: true, hour: 20, minute: 0, repeat: 'daily', jours: [], days: [1, 2, 3, 4, 5], scenario: 'intro' };
    expect(mod.dueNow(s, at(2026, 12, 14, 20, 0).getTime())).toBe(true);
    expect(mod.dueNow(s, at(2026, 12, 14, 20, 1).getTime())).toBe(true);
    expect(mod.dueNow(s, at(2026, 12, 14, 20, 3).getTime())).toBe(false);
    expect(mod.dueNow(s, at(2026, 12, 14, 19, 59).getTime())).toBe(false);
    expect(mod.dueNow({ ...s, enabled: false }, at(2026, 12, 14, 20, 0).getTime())).toBe(false);
  });

  it('주 3회(월·수·금)는 그 요일에만 울린다', () => {
    const s = { enabled: true, hour: 9, minute: 0, repeat: 'custom', days: [1, 3, 5], scenario: 'intro' };
    // 2026-12-14 = 월
    expect(mod.dayAllowed(s, at(2026, 12, 14, 9, 0))).toBe(true);
    // 2026-12-15 = 화
    expect(mod.dayAllowed(s, at(2026, 12, 15, 9, 0))).toBe(false);
  });

  it('한 번 울린 뒤에는 같은 날 다시 울리지 않는다', () => {
    const s = { enabled: true, hour: 8, minute: 30, repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], scenario: 'intro' };
    const now = at(2026, 12, 14, 8, 30);
    expect(mod.hasFired(s, now)).toBe(false);
    mod.markFired(s, now);
    expect(mod.hasFired(s, now)).toBe(true);
    expect(mod.dueNow(s, now.getTime())).toBe(false);
  });

  it('다음 전화 시각은 오늘/내일 중 가장 가까운 허용 요일', () => {
    const daily = { enabled: true, hour: 20, minute: 0, repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], scenario: 'intro' };
    const next = mod.nextOccurrence(daily, at(2026, 12, 14, 18, 0).getTime());
    expect(next.getDate()).toBe(14);
    expect(next.getHours()).toBe(20);

    const after = mod.nextOccurrence(daily, at(2026, 12, 14, 21, 0).getTime());
    expect(after.getDate()).toBe(15);

    const mwf = { enabled: true, hour: 9, minute: 0, repeat: 'custom', days: [1, 3, 5], scenario: 'intro' };
    // 금요일 21시 → 다음은 월요일
    const mon = mod.nextOccurrence(mwf, at(2026, 12, 18, 21, 0).getTime());
    expect(mon.getDay()).toBe(1);
    expect(mod.nextOccurrence({ ...daily, enabled: false })).toBe(null);
  });

  it('10초 테스트 전화는 저장 → 확인 → 소비 순서로 동작한다', () => {
    mod.consumeTestCall();
    expect(mod.peekTestCall()).toBe(null);
    const when = mod.requestTestCall(10000, { scenario: 'cafe' });
    expect(when - Date.now()).toBeGreaterThan(9000);
    expect(mod.peekTestCall().scenario).toBe('cafe');
    mod.consumeTestCall();
    expect(mod.peekTestCall()).toBe(null);
  });

  it('통화 인사는 주제와 첫 문장을 한 번의 발화로 합친다', () => {
    const line = mod.buildPhoneGreeting('카페 주문', '어서 오세요! 뭐 드릴까요?');
    expect(line).toContain('하늘 선생님');
    expect(line).toContain('카페 주문');
    expect(line).toContain('어서 오세요');
    expect(line.split('하늘 선생님').length - 1).toBe(1); // 인사는 한 번만
  });

  it('예약 저장은 localStorage 에 남고 기본값이 안전하다', () => {
    const saved = mod.saveSchedule({ enabled: true, hour: 99, minute: -3, repeat: 'custom', days: [1, 3, 3], scenario: 'nope' });
    expect(saved.hour).toBe(20); // 범위 밖 → 기본
    expect(saved.minute).toBe(0);
    expect(saved.days).toEqual([1, 3]);
    expect(saved.scenario).toBe('intro');
    expect(mod.loadSchedule().enabled).toBe(true);
  });
});

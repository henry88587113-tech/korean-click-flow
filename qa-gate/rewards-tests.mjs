// 2026-12-28 🏆 말문클릭 학습 보상(스트릭·학습 별·꾸미기·주간 리그·30일 완주) 회귀 테스트
//   node qa-gate/rewards-tests.mjs
//
//  ① 연속 출석 불꽃(스트릭): 하루 1번 +10 XP · +5★, 같은 날 두 번은 이미 완료
//  ② 연속 3·7·14·30일 마일스톤 배지(+별 보너스, 한 번만) · 하루 비면 리셋
//  ③ 게임·퀴즈 완료: +15 XP(정확도 80%↑ +5) · +3★ · 하루 상한 · 30초 중복 방지
//  ④ 오답노트 복습: +8 XP · +2★ · 하루 상한
//  ⑤ 주간 XP(월~일 KST) 합산 · 티어 경계(0/100/300/600/1000) · 다음 티어까지 진행률 · 주간 목표 300 XP
//  ⑥ 30일 완주 진행률
//  ⑦ 꾸미기 상점: 별 부족 실패 · 해제(별 차감·바로 적용) · 적용/잠금 · 깨진 저장값 정규화 · 새로고침(JSON 왕복) 유지
//  ⑧ 법적 안전: 환전·양도·현금/기프티콘/상품권·랜덤 뽑기 아이템 없음 · 유료 API/네트워크 호출 0 · 순수 모듈
//  ⑨ i18n 10개 언어 키 일치 · 비한국어 한글 누출 0 · 정직 안내 문구
// ⑩ 배선: #/rewards 라우트 · 헤더/홈 입구 · 게임완료/즉시퀴즈/복습 자동 적립 · 3단계 안내 저장키 · SW v1.1.52

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  REWARDS_STORAGE_KEY,
  REWARDS_TUTORIAL_KEY,
  REWARDS_RULES,
  MILESTONES,
  LEAGUE_TIERS,
  SHOP_ITEMS,
  SHOP_SLOTS,
  DEFAULT_EQUIPPED,
  emptyRewards,
  normalizeRewards,
  applyAttendance,
  applyGameComplete,
  applyReviewComplete,
  applyBuyItem,
  applyEquipItem,
  getWeeklyXp,
  getTier,
  getTierProgress,
  getWeeklyGoal,
  getChallengeProgress,
  getWeekStamps,
  getMilestones,
  getShopView,
  kstDayKey,
  addDaysKey,
  weekStartKey,
  weekDayKeys,
} from "../src/lib/rewards.js";
import { P22_TRANSLATIONS } from "../src/i18n/p22-rewards-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (rel) => readFileSync(path.join(ROOT, "src", rel), "utf8");
const rootFile = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

const passed = [];
const ok = (name, fn) => {
  try {
    fn();
    passed.push(name);
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}\n    ${e.message}`);
    process.exitCode = 1;
  }
};

// KST 시각 헬퍼 (예: kst("2026-12-28") → 2026-12-28 10:00 KST)
const kst = (dateStr, hh = 10) => Date.parse(`${dateStr}T${String(hh).padStart(2, "0")}:00:00+09:00`);

console.log("== ① 연속 출석 불꽃(스트릭) — 하루 1번 도장");
ok("도장 1회: +10 XP · +5★ · 연속 1일 · 오늘 도장됨", () => {
  const r = applyAttendance(emptyRewards(), kst("2026-12-28"));
  assert.equal(r.ok, true);
  assert.equal(r.event.xp, REWARDS_RULES.attendanceXp);
  assert.equal(r.event.stars, REWARDS_RULES.attendanceStars);
  assert.equal(r.state.streak, 1);
  assert.equal(r.state.stars, 5);
  assert.equal(r.state.xp, 10);
  assert.equal(r.state.daily["2026-12-28"].attendance, 1);
});
ok("같은 날 두 번째 도장은 already — XP·별 그대로", () => {
  const r1 = applyAttendance(emptyRewards(), kst("2026-12-28", 9));
  const r2 = applyAttendance(r1.state, kst("2026-12-28", 23));
  assert.equal(r2.ok, false);
  assert.equal(r2.already, true);
  assert.equal(r2.state.stars, 5);
  assert.equal(r2.state.xp, 10);
  assert.equal(r2.state.streak, 1);
});
ok("어제 출석했으면 오늘 +1일(연속 2일)", () => {
  const d1 = applyAttendance(emptyRewards(), kst("2026-12-27"));
  const d2 = applyAttendance(d1.state, kst("2026-12-28"));
  assert.equal(d2.state.streak, 2);
  assert.equal(d2.state.bestStreak, 2);
});
ok("하루 건너뛰면 연속이 1로 다시 시작", () => {
  let st = emptyRewards();
  st = applyAttendance(st, kst("2026-12-25")).state;
  st = applyAttendance(st, kst("2026-12-26")).state;
  assert.equal(st.streak, 2);
  st = applyAttendance(st, kst("2026-12-28")).state; // 27일 빠짐
  assert.equal(st.streak, 1);
  assert.equal(st.bestStreak, 2);
});

console.log("== ② 마일스톤 배지 (3·7·14·30일)");
ok("3일 도달: m3 배지 + 별 보너스 10★", () => {
  let st = emptyRewards();
  for (const d of ["2026-12-26", "2026-12-27", "2026-12-28"]) st = applyAttendance(st, kst(d)).state;
  assert.equal(st.streak, 3);
  assert.ok(st.milestones.includes("m3"));
  assert.equal(st.stars, 3 * 5 + 10);
});
ok("14일 연속: m3·m7·m14 한 번씩 (+10 +20 +30★)", () => {
  let st = emptyRewards();
  let day = "2026-12-01";
  for (let i = 0; i < 14; i += 1) {
    st = applyAttendance(st, kst(day)).state;
    day = addDaysKey(day, 1);
  }
  assert.equal(st.streak, 14);
  assert.deepEqual(st.milestones, ["m3", "m7", "m14"]);
  assert.equal(st.stars, 14 * 5 + 10 + 20 + 30);
  assert.ok(!st.milestones.includes("m30"));
});
ok("30일 연속: m30 까지 · 배지는 다시 주지 않는다", () => {
  let st = emptyRewards();
  let day = "2026-11-01";
  for (let i = 0; i < 30; i += 1) {
    st = applyAttendance(st, kst(day)).state;
    day = addDaysKey(day, 1);
  }
  assert.equal(st.streak, 30);
  assert.equal(st.milestones.length, 4);
  const starsAt30 = st.stars;
  // 하루 빠지고 다시 3일 → m3 는 이미 있으므로 보너스 없음
  st = applyAttendance(st, kst(addDaysKey(day, 2))).state;
  st = applyAttendance(st, kst(addDaysKey(day, 3))).state;
  st = applyAttendance(st, kst(addDaysKey(day, 4))).state;
  assert.equal(st.streak, 3);
  assert.equal(st.stars, starsAt30 + REWARDS_RULES.attendanceStars * 3);
  const ms = getMilestones(st);
  assert.equal(ms.filter((m) => m.earned).length, 4);
});

console.log("== ③ 게임·퀴즈 완료 적립");
ok("정확도 50%: +15 XP · +3★ · 도장 안 찍어도 연속 1일", () => {
  const r = applyGameComplete(emptyRewards(), { gameType: "fill_blank", accuracy: 50 }, kst("2026-12-28"));
  assert.equal(r.ok, true);
  assert.equal(r.event.xp, 15);
  assert.equal(r.event.stars, 3);
  assert.equal(r.state.streak, 1);
  assert.equal(r.state.daily["2026-12-28"].attendance, 0); // 자동 도장은 아님(별도 버튼)
});
ok("정확도 80%↑: 보너스 +5 XP", () => {
  const r = applyGameComplete(emptyRewards(), { gameType: "word_match", accuracy: 80 }, kst("2026-12-28"));
  assert.equal(r.event.xp, 20);
  assert.equal(r.state.stars, 3);
});
ok("같은 게임 30초 안 두 번째 완료는 한 번만", () => {
  const t = kst("2026-12-28", 10);
  const r1 = applyGameComplete(emptyRewards(), { gameType: "typing", accuracy: 100 }, t);
  const r2 = applyGameComplete(r1.state, { gameType: "typing", accuracy: 100 }, t + 5000);
  assert.equal(r2.ok, false);
  assert.equal(r2.duplicate, true);
  assert.equal(r2.state.xp, 20);
  const r3 = applyGameComplete(r1.state, { gameType: "typing", accuracy: 100 }, t + 31000);
  assert.equal(r3.ok, true);
});
ok("하루 게임 XP 상한 60 · 별 상한 15 (그래도 연속 불꽃은 유지)", () => {
  let st = emptyRewards();
  const games = ["a", "b", "c", "d", "e", "f"];
  games.forEach((g, i) => {
    const r = applyGameComplete(st, { gameType: g, accuracy: 100 }, kst("2026-12-28", 10 + i));
    st = r.state;
  });
  assert.equal(st.daily["2026-12-28"].gameXp, 60);
  assert.equal(st.daily["2026-12-28"].gameStars, 15);
  assert.equal(st.xp, 60);
  assert.equal(st.stars, 15);
  assert.equal(st.streak, 1);
});
ok("게임만 해도 그날 처음이면 불꽃 +1 · 두 번째 게임은 연속 증가 없음", () => {
  const t = kst("2026-12-28", 10);
  const r1 = applyGameComplete(emptyRewards(), { gameType: "g1", accuracy: 0 }, t);
  assert.equal(r1.state.streak, 1);
  const r2 = applyGameComplete(r1.state, { gameType: "g2", accuracy: 0 }, t + 60000);
  assert.equal(r2.event.streakIncreased, false);
  assert.equal(r2.state.streak, 1);
});

console.log("== ④ 오답노트 복습 적립");
ok("복습 3회까지 +8 XP · +2★ · 4회째는 0", () => {
  let st = emptyRewards();
  for (let i = 0; i < 4; i += 1) {
    const r = applyReviewComplete(st, kst("2026-12-28", 10 + i));
    st = r.state;
    if (i < 3) {
      assert.equal(r.event.xp, 8);
      assert.equal(r.event.stars, 2);
    } else {
      assert.equal(r.event.xp, 0);
      assert.equal(r.event.stars, 0);
      assert.equal(r.event.capped, true);
    }
  }
  assert.equal(st.xp, 24);
  assert.equal(st.stars, 6);
  assert.equal(st.streak, 1);
});

console.log("== ⑤ 주간 리그 (월~일 KST) · 티어 · 목표");
ok("KST 날짜 키 · 월요일 시작 주(週) 계산", () => {
  assert.equal(kstDayKey(kst("2026-12-28", 0)), "2026-12-28"); // 월요일 00:30 KST
  assert.equal(kstDayKey(Date.parse("2026-12-27T15:30:00Z")), "2026-12-28"); // UTC 15:30 → KST 00:30 다음날
  assert.equal(weekStartKey(kst("2026-12-28")), "2026-12-28"); // 월
  assert.equal(weekStartKey(kst("2027-01-03")), "2026-12-28"); // 일요일도 같은 주
  assert.equal(weekStartKey(kst("2026-12-27")), "2026-12-21"); // 일요일은 그 주의 끝
  assert.deepEqual(weekDayKeys(kst("2026-12-28")), [
    "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
  ]);
});
ok("주간 XP: 지난 주(일요일) 기록은 이번 주에 들어가지 않는다", () => {
  let st = emptyRewards();
  st = applyAttendance(st, kst("2026-12-27")).state; // 지난 주 일요일 +10
  st = applyAttendance(st, kst("2026-12-28")).state; // 이번 주 월요일 +10
  st = applyGameComplete(st, { gameType: "g", accuracy: 100 }, kst("2026-12-29")).state; // +20
  assert.equal(getWeeklyXp(st, kst("2026-12-28")), 30);
  assert.equal(getWeeklyXp(st, kst("2026-12-27")), 10);
  assert.equal(getWeeklyXp(st, kst("2027-01-03", 23)), 30); // 이번 주 일요일 밤까지
  assert.equal(getWeeklyXp(st, kst("2027-01-04")), 0); // 다음 주 월요일
});
ok("티어 경계: 0/100/300/600/1000 → 브론즈·실버·골드·플래티넘·마스터", () => {
  assert.equal(getTier(0).id, "bronze");
  assert.equal(getTier(99).id, "bronze");
  assert.equal(getTier(100).id, "silver");
  assert.equal(getTier(299).id, "silver");
  assert.equal(getTier(300).id, "gold");
  assert.equal(getTier(599).id, "gold");
  assert.equal(getTier(600).id, "platinum");
  assert.equal(getTier(999).id, "platinum");
  assert.equal(getTier(1000).id, "master");
  assert.equal(getTier(99999).id, "master");
  assert.equal(LEAGUE_TIERS.length, 5);
});
ok("티어 진행률: 150 XP = 실버, 골드까지 150 XP · 25% / 마스터는 100%", () => {
  const p = getTierProgress(150);
  assert.equal(p.tier.id, "silver");
  assert.equal(p.next.id, "gold");
  assert.equal(p.xpNeed, 150);
  assert.equal(p.percent, 25);
  const m = getTierProgress(1200);
  assert.equal(m.tier.id, "master");
  assert.equal(m.next, null);
  assert.equal(m.percent, 100);
  assert.equal(m.xpNeed, 0);
});
ok("이번 주 개인 목표 300 XP 게이지", () => {
  const g1 = getWeeklyGoal(150);
  assert.equal(g1.percent, 50);
  assert.equal(g1.done, false);
  assert.equal(g1.remaining, 150);
  const g2 = getWeeklyGoal(300);
  assert.equal(g2.percent, 100);
  assert.equal(g2.done, true);
  assert.equal(REWARDS_RULES.weeklyGoalXp, 300);
});

console.log("== ⑥ 30일 완주 목표");
ok("연속 일수에 따라 0~30일 진행률 (30 이상은 30으로 고정)", () => {
  let st = emptyRewards();
  let day = "2026-11-01";
  for (let i = 0; i < 10; i += 1) {
    st = applyAttendance(st, kst(day)).state;
    day = addDaysKey(day, 1);
  }
  let c = getChallengeProgress(st);
  assert.equal(c.days, 10);
  assert.equal(c.total, 30);
  assert.equal(c.percent, 33);
  assert.equal(c.done, false);
  for (let i = 0; i < 25; i += 1) {
    st = applyAttendance(st, kst(day)).state;
    day = addDaysKey(day, 1);
  }
  c = getChallengeProgress(st);
  assert.equal(st.streak, 35);
  assert.equal(c.days, 30);
  assert.equal(c.percent, 100);
  assert.equal(c.done, true);
});

console.log("== ⑦ 꾸미기 상점 (비환전)");
ok("처음부터 cost 0 아이템은 보유 · 기본 장착 상태", () => {
  const st = emptyRewards();
  const free = SHOP_ITEMS.filter((i) => i.cost === 0).map((i) => i.id);
  for (const id of free) assert.ok(st.unlocked.includes(id), `${id} 누락`);
  for (const slot of SHOP_SLOTS) assert.equal(st.equipped[slot], DEFAULT_EQUIPPED[slot]);
  assert.equal(SHOP_ITEMS.some((i) => i.cost > 0 && st.unlocked.includes(i.id)), false);
});
ok("별이 모자라면 실패(reason=stars · need 표시)", () => {
  const st = emptyRewards();
  const item = SHOP_ITEMS.find((i) => i.id === "title_fire");
  const r = applyBuyItem(st, item.id);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "stars");
  assert.equal(r.need, item.cost);
  assert.equal(r.state.stars, 0);
});
ok("별이 있으면 해제 → 별 차감 · 바로 적용 · 다시 해제 불가(owned)", () => {
  let st = emptyRewards();
  st.stars = 100;
  const r = applyBuyItem(st, "title_fire");
  assert.equal(r.ok, true);
  assert.equal(r.state.stars, 100 - 30);
  assert.equal(r.state.equipped.title, "title_fire");
  const again = applyBuyItem(r.state, "title_fire");
  assert.equal(again.ok, false);
  assert.equal(again.reason, "owned");
});
ok("가지고 있는 아이템은 적용(equip) · 잠긴 아이템은 적용 불가(locked)", () => {
  const st = emptyRewards();
  const equip = applyEquipItem(st, "title_seed");
  assert.equal(equip.ok, true);
  const locked = applyEquipItem(st, "frame_gold");
  assert.equal(locked.ok, false);
  assert.equal(locked.reason, "locked");
});
ok("새로고침 대비 JSON 왕복 — 별·해제·장착 그대로 유지", () => {
  let st = emptyRewards();
  st.stars = 90;
  st = applyBuyItem(st, "frame_gold").state; // -40 → 50
  st = applyBuyItem(st, "theme_ocean").state; // -30 → 20
  const saved = JSON.stringify(st);
  const restored = normalizeRewards(JSON.parse(saved));
  assert.equal(restored.stars, 20);
  assert.equal(restored.equipped.frame, "frame_gold");
  assert.equal(restored.equipped.theme, "theme_ocean");
  assert.ok(restored.unlocked.includes("frame_gold"));
  assert.ok(restored.unlocked.includes("theme_ocean"));
});
ok("깨진 저장값 복구 — 음수 별 0 · 모르는 아이템 제거 · 잠긴 장착은 기본값으로", () => {
  const broken = {
    stars: -50,
    xp: "NaN",
    streak: -3,
    unlocked: ["title_fire", "hack_item", 123],
    equipped: { title: "title_ace", frame: "frame_rainbow", theme: "nope" },
    daily: { "not-a-date": { xp: 999 }, "2026-12-28": { xp: -5, attendance: "yes" } },
    milestones: ["m3", "m999"],
    history: "oops",
  };
  const st = normalizeRewards(broken);
  assert.equal(st.stars, 0);
  assert.equal(st.xp, 0);
  assert.equal(st.streak, 0);
  assert.deepEqual(st.unlocked.sort(), ["title_fire", "title_seed", "badge_sprout", "frame_basic", "theme_default"].sort());
  assert.equal(st.equipped.title, "title_seed"); // title_ace 는 잠겨 있음 → 기본값
  assert.equal(st.equipped.frame, "frame_basic");
  assert.equal(st.equipped.theme, "theme_default");
  assert.deepEqual(st.milestones, ["m3"]);
  assert.equal(st.daily["not-a-date"], undefined);
  assert.equal(st.daily["2026-12-28"].xp, 0);
  assert.equal(st.daily["2026-12-28"].attendance, 1);
  assert.ok(Array.isArray(st.history));
  assert.equal(normalizeRewards(null).stars, 0);
  assert.equal(normalizeRewards("garbage").streak, 0);
});
ok("getShopView — 슬롯별 아이템 · 보유/적용/부족 별 수", () => {
  const st = emptyRewards();
  const view = getShopView(st);
  assert.equal(view.bySlot.title.length, SHOP_ITEMS.filter((i) => i.slot === "title").length);
  const fire = view.bySlot.title.find((i) => i.id === "title_fire");
  assert.equal(fire.owned, false);
  assert.equal(fire.affordable, false);
  assert.equal(fire.need, 30);
  const seed = view.bySlot.title.find((i) => i.id === "title_seed");
  assert.equal(seed.owned, true);
  assert.equal(seed.equipped, true);
  assert.equal(view.unlockedCount + (view.totalCount - view.unlockedCount), view.totalCount);
});
ok("이번 주 도장 현황 — 월~일 7칸 · 오늘 표시", () => {
  let st = emptyRewards();
  st = applyAttendance(st, kst("2026-12-28")).state; // 월
  st = applyAttendance(st, kst("2026-12-30")).state; // 수
  const wk = getWeekStamps(st, kst("2026-12-31")); // 목요일 기준
  assert.equal(wk.length, 7);
  assert.deepEqual(wk.map((d) => d.stamped), [true, false, true, false, false, false, false]);
  assert.equal(wk[3].isToday, true);
  assert.equal(wk[5].isFuture, true);
});

console.log("== ⑧ 법적 안전 (환전·양도·현금·랜덤 없음 · 유료 API 0)");
ok("상점 아이템은 칭호·배지·테두리·테마 꾸미기뿐 — 현금/기프티콘/상품권/가챠 없음", () => {
  for (const item of SHOP_ITEMS) {
    assert.ok(SHOP_SLOTS.includes(item.slot), `알 수 없는 슬롯: ${item.id}`);
    assert.ok(Number.isInteger(item.cost) && item.cost >= 0, `비용 이상: ${item.id}`);
    assert.ok(!/cash|coupon|voucher|gift|gacha|lottery|exchange|money|prize|reward_cash/i.test(item.id + " " + item.nameKey), `환전성 아이템 의심: ${item.id}`);
  }
  const allKeys = Object.keys(P22_TRANSLATIONS.ko.rewards).filter((k) => /^item/.test(k)).join(" ");
  assert.ok(!/기프티콘|상품권|현금|랜덤/i.test(allKeys));
});
ok("rewards.js 는 순수 로직 — import 0 · fetch/네트워크 0 · Math.random(랜덤 뽑기) 0", () => {
  const code = src("lib/rewards.js");
  assert.ok(!/^\s*import\s/m.test(code), "rewards.js 에 import 가 있으면 순수 로직 위반");
  assert.ok(!/\bfetch\s*\(/.test(code), "fetch 호출이 있으면 유료 API/네트워크 위험");
  assert.ok(!/https?:\/\//.test(code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")), "URL 이 코드에 있음");
  assert.ok(!/InvokeLLM|callGemini|GenerateContent/i.test(code), "유료 AI 호출이 있음");
  assert.ok(!/Math\.random/.test(code), "랜덤 뽑기(Math.random)가 있음");
});
ok("법적 안내 문구 — 환전·양도·현금 교환 불가 명시(ko/en)", () => {
  const ko = P22_TRANSLATIONS.ko.rewards;
  assert.ok(/환전/.test(ko.legalChip) && /양도/.test(ko.legalChip));
  assert.ok(/현금/.test(ko.legalNote) && /기프티콘/.test(ko.legalNote) && /상품권/.test(ko.legalNote));
  assert.ok(/랜덤 뽑기 없음/.test(ko.legalNote));
  const en = P22_TRANSLATIONS.en.rewards;
  assert.ok(/cash/i.test(en.legalNote) && /gift cards/i.test(en.legalNote) && /vouchers/i.test(en.legalNote));
  assert.ok(/No cash-out/i.test(en.legalNote));
});
ok("정직 안내 문구 — 가짜 다른 사람 순위 없음 · 장학/기부는 준비 중·예정만", () => {
  const ko = P22_TRANSLATIONS.ko.rewards;
  assert.ok(/다른 사람 순위는 만들지 않고/.test(ko.leagueDesc));
  assert.ok(/준비 중/.test(ko.badgeSoon) && /예정/.test(ko.badgePlanned));
  assert.ok(/아직 없어요/.test(ko.challengeHonest));
  assert.ok(/지급·결제·기부금 모금은 아직/.test(ko.challengeHonest));
  // 다른 회원의 점수/이름을 지어내는 데이터나 문구가 없다
  const page = src("pages/RewardsPage.jsx");
  assert.ok(!/fake|dummy|mock|sample.*rank|더미|가짜 회원/i.test(page), "가짜 순위 데이터 의심");
});
ok("30일 완주 안내판은 실제 결제·현금 지급 코드가 없다 (안내 전용)", () => {
  const page = src("pages/RewardsPage.jsx");
  assert.ok(!/checkout|stripe|결제하기|송금|입금/i.test(page), "결제/현금 코드가 있음");
  assert.ok(page.includes("rewards-challenge-honest"));
});

console.log("== ⑨ i18n 10개 언어");
ok("10개 언어 키 일치 · 비한국어 한글 누출 0", () => {
  const langs = ["ko", "en", "vi", "id", "hi", "my", "ja", "es", "th", "ar"];
  const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
  const koKeys = flat(P22_TRANSLATIONS.ko.rewards).sort();
  assert.ok(koKeys.length >= 90, `키가 너무 적음: ${koKeys.length}`);
  for (const l of langs) {
    assert.ok(P22_TRANSLATIONS[l]?.rewards, `${l} 누락`);
    assert.deepEqual(flat(P22_TRANSLATIONS[l].rewards).sort(), koKeys, `${l} 키 불일치`);
    if (l !== "ko") {
      const leaks = flat(P22_TRANSLATIONS[l].rewards).filter((k) => /[가-힣]/.test(String(k.split(".").reduce((o, p) => o[p], P22_TRANSLATIONS[l].rewards))));
      assert.equal(leaks.length, 0, `${l} 한글 누출: ${leaks.slice(0, 3).join(",")}`);
    }
    // 빈 문자열 없음 · 보간 변수( {n} 등 ) 가 ko 와 같은 키에 같은 변수를 쓴다
    const koObj = P22_TRANSLATIONS.ko.rewards;
    const lObj = P22_TRANSLATIONS[l].rewards;
    for (const k of koKeys) {
      const a = String(k.split(".").reduce((o, p) => o[p], koObj));
      const b = String(k.split(".").reduce((o, p) => o[p], lObj));
      assert.ok(b.trim().length > 0, `${l}.${k} 빈 문자열`);
      const vars = (s) => (s.match(/\{(\w+)\}/g) || []).sort().join(",");
      assert.equal(vars(b), vars(a), `${l}.${k} 보간 변수 불일치: ${b} ≠ ${a}`);
    }
  }
});
ok("예시 문구 — ko/en 핵심 문구", () => {
  const ko = P22_TRANSLATIONS.ko.rewards;
  assert.equal(ko.title, "학습 보상");
  assert.equal(ko.stampBtn, "오늘 도장 찍기");
  assert.ok(ko.tutorialStep1.includes("불꽃") && ko.tutorialStep2.includes("별") && ko.tutorialStep3.includes("리그"));
  assert.ok(ko.leagueTitle.includes("주간 학습 리그"));
  assert.ok(ko.challengeTitle.includes("30일"));
  assert.ok(P22_TRANSLATIONS.en.rewards.title === "Learning Rewards");
});

console.log("== ⑩ 배선 (라우트 · 입구 · 자동 적립 · 안내 저장키 · SW)");
ok("저장 키 · 안내 키 상수", () => {
  assert.equal(REWARDS_STORAGE_KEY, "kcf.rewards.v1");
  assert.equal(REWARDS_TUTORIAL_KEY, "kcf.rewards.tutorial.v1");
});
ok("App.jsx: #/rewards 라우트 + RewardsPage lazy import", () => {
  const app = src("App.jsx");
  assert.ok(/import\(['"]@\/pages\/RewardsPage['"]\)/.test(app));
  assert.ok(/<Route path="\/rewards" element=\{<RewardsPage \/>\}/.test(app));
});
ok("SiteHeader: 학습 보상 메뉴 · 헤더 🏆 링크 · 모바일 입구", () => {
  const h = src("components/SiteHeader.jsx");
  assert.ok(h.includes('to: "/rewards"'));
  assert.ok(h.includes('header-rewards-link'));
  assert.ok(h.includes('mobile-rewards-cta'));
  assert.ok(h.includes('"/rewards"'));
});
ok("Home: 홈 배너(Hero 아래) 로 /rewards 입구", () => {
  const home = src("pages/Home.jsx");
  assert.ok(home.includes("HomeRewardsBanner"));
  assert.ok(home.indexOf("<HomeRewardsBanner />") > home.indexOf("<LandingHero />"));
});
ok("게임 완료(useGameResultSave) · 즉시 퀴즈(InstantQuizHero) · 오답노트 복습(fsrsReview) 자동 적립", () => {
  assert.ok(src("hooks/useGameResultSave.js").includes("recordGameComplete"));
  assert.ok(src("components/home/InstantQuizHero.jsx").includes("recordGameComplete"));
  assert.ok(src("lib/fsrsReview.js").includes("recordReviewComplete"));
  assert.ok(src("lib/rewards.js").includes("export function recordGameComplete"));
  assert.ok(src("lib/rewards.js").includes("export function recordReviewComplete"));
});
ok("RewardsPage: 3단계 안내 · 도장 버튼 · 상점 · 리그 · 30일 완주 · 법적 안내 testid", () => {
  const page = src("pages/RewardsPage.jsx");
  for (const id of [
    'data-testid="rewards-page"',
    'data-testid="rewards-tutorial"',
    'data-testid="rewards-tutorial-confirm"',
    'data-testid="rewards-stamp-btn"',
    'data-testid="rewards-week-stamps"',
    'data-testid="rewards-milestones"',
    'data-testid="rewards-preview"',
    'data-testid="rewards-shop-items"',
    'data-testid="rewards-league-card"',
    'data-testid="rewards-tier"',
    'data-testid="rewards-goal-bar"',
    'data-testid="rewards-challenge-card"',
    'data-testid="rewards-legal-note"',
  ]) {
    assert.ok(page.includes(id), `${id} 없음`);
  }
  assert.ok(page.includes("p22.rewards."));
  assert.ok(page.includes("loadMyLearningLog"));
});
ok("서비스워커 캐시 버전 = malmunclick-v1.1.60+ (AI 회화 교정 + 방탈출 게임 집중 모드)", () => {
  const m = rootFile("public/sw.js").match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)';/);
  assert.ok(m && (Number(m[1]) > 1 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 60)))));
});

console.log(`\n🏆 학습 보상 회귀 테스트: ${passed.length}건 통과${process.exitCode ? " (실패 있음)" : " · 실패 0"}`);

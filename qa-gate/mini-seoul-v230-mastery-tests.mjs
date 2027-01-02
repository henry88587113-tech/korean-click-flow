// 2027-01-02 🧠 미니 서울 v2.3.0 회귀 테스트 — 오답 맞춤 학습(간격 반복) · 보상 차감 없음 · 🎲 Lv.2 랜덤 변형
//   node qa-gate/mini-seoul-v230-mastery-tests.mjs
//
//  ① 시도별 보상 알약 — 1번째 +10🍚 → 2번째 +6🍚 → 3번째부터 +3🍚 → 오늘 이미 성공했으면 연습 0🍚 ("연습 완료! 다음 새 문제 도전!")
//     · Lv.2 랜덤 변형 성공은 ×1.5 (15 / 9 / 5🍚) · 맞혀도 틀려도 기존 쌀알은 절대 빼지 않는다 (0 아래로 안 내려감 · 차감 0)
//  ② 기록(townMastery) — wrongCount·streak·needsReview·nextReviewAt·attempts·mastered·level·lastAt
//     · 틀리면 streak=0 · needsReview=true · nextReviewAt=now → 다시 맨 앞(⭐)
//     · 첫 시도 정답 2번 연속(streak>=2) → 🎓 마스터! (level 2 · +2일 뒤 첫 복습)
//     · 마스터 뒤 복습 통과 → +7일 (졸업 당일 Lv.2 도전은 +2일 일정을 그대로 둔다)
//     · 졸업 뒤 Lv.2 랜덤 변형 성공은 ×1.5 (15🍚)
//  ③ 맞춤 정렬(sortScenariosForUser) — ① ⭐ 복습(틀림·마스터 전 / needsReview) ② ✨ 새 문제 ③ 🔄 다시 볼 시간(마스터+복습일) ④ 🎓/🎲 마스터·학습 중
//     · unseen 이 mastered 보다 앞 · 원본 배열은 그대로(순수 함수)
//  ④ 스티커(badgeFor) — ✨ 새 문제 · ⭐ 복습 필요 · 🎓 마스터 · 🎲 Lv.2 랜덤 도전 · 🔄 다시 볼 시간 · getMasterySummary/getMasterySummary 한 줄 요약
//  ⑤ localStorage(kcf_town_mastery_v1) — 저장/복원 왕복 · 깨진 JSON·null·배열·이상한 값·__proto__·던지는 storage 모두 안전하게 복구(throw 0)
//     · 서버 0 · 개인정보 0 · 공식 랭킹(kcf_miniroom_v1)과 분리 — 새 키는 kcf_town_mastery_v1 하나뿐
//  ⑥ 🎲 townVariation — 34개 상황 × 씨앗 1..200: 바뀐 model·altModels 는 judgeReply 통과, ok 보기 통과, 오답 보기 실패(정답으로 새지 않음)
//     · 씨앗이 같으면 같은 변형(재현) · 씨앗이 다르면 여러 변형 · 물건·개수(한 잔/두 잔/세 잔)·온도(아이스/따뜻한)·가격(4,000원/5,500원/7,000원)이 실제로 바뀐다
//     · 받침 조사(은/는·을/를·으로/로) 자연스러움 · 기존 문제 id·제목·힌트·보기 개수 무손상 · 변형 없는 문제는 원본 그대로
//  ⑦ TownRoleplay/TownPage 배선 — 질문 탭 스티커 하나 · 한 줄 요약 · 보상 미리보기 알약 · Lv.2 배지 · 🎓 마스터! 축하 카드
//     · 틀렸을 때 빨간 -N🍚 없음(0🍚 · 앰버/복숭아 톤 · "쌀알은 그대로예요") · handleFail 은 차감 0 · handleSuccess 는 시도별 보상(3번째 인자)
//     · 건물이 바뀌면 key 로 새로 마운트(key={fullInside.id}) → 다시 정렬
//  ⑧ 보존 — v2.2.0 듣기(TTS) 수리 · v2.2.1 마이크 수리 파일 · v2.2.2 bl_vid/liveActivityTracker · 기존 문제 26곳·전부 judgeReply 통과 · SW malmunclick-v2.3.0

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as M from "../src/lib/townMastery.js";
import * as V from "../src/lib/townVariation.js";
import * as T from "../src/lib/town.js";
import {
  TOWN_BUILDINGS,
  TOWN_DISTRICTS,
  HONGDAE_BUILDINGS,
  NAMSAN_BUILDINGS,
  GYEONGBOK_BUILDINGS,
} from "../src/data/townData.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

const ALL_BUILDINGS = { ...TOWN_BUILDINGS, ...HONGDAE_BUILDINGS, ...NAMSAN_BUILDINGS, ...GYEONGBOK_BUILDINGS };
const ALL_SCENARIOS = [];
for (const b of Object.values(ALL_BUILDINGS)) {
  for (const s of (b.scenarios || [])) ALL_SCENARIOS.push({ ...s, shopId: b.id });
}
const SCENARIO_MAP = Object.fromEntries(ALL_SCENARIOS.map((s) => [s.id, s]));
const mockStorage = (initial = {}) => {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _map: m,
  };
};

const T0 = new Date(2027, 0, 2, 10, 0, 0).getTime();
const D0 = M.masteryDayKey(new Date(T0));
const D1 = M.masteryDayKey(new Date(T0 + M.DAY_MS));
const step = (records, id, opts = {}) => M.applyAttempt(records, { id, shopId: opts.shopId || "cafe", dayKey: opts.dayKey || D0, now: opts.now ?? T0, ok: opts.ok, isLv2: opts.isLv2 === true });

/* ① 시도별 보상 — 10 → 6 → 3 → 연습 0 · 차감 없음 */
{
  ok("① 저장 키 — kcf_town_mastery_v1 · 버전 1 · 서버 0", M.MASTERY_STORAGE_KEY === "kcf_town_mastery_v1" && M.MASTERY_VERSION === 1);
  ok("① 보상 단계 상수 — [10, 6, 3] · 연습 0 · Lv.2 ×1.5 · 졸업 streak 2", M.REWARD_TIERS.join(",") === "10,6,3" && M.REWARD_FIRST === 10 && M.REWARD_SECOND === 6 && M.REWARD_THIRD === 3 && M.REWARD_PRACTICE === 0 && M.LV2_REWARD_MULTIPLIER === 1.5 && M.GRADUATE_STREAK === 2);

  const q0 = M.rewardPreview(null, { dayKey: D0 });
  ok("① 첫 미리보기 — '이번 성공 +10🍚' · tryNo 1 · tier first", q0.amount === 10 && q0.tryNo === 1 && q0.tier === "first" && q0.practice === false && q0.label === "이번 성공 +10🍚");

  const a1 = step(M.emptyRecords(), "cafe-order", { ok: false, now: T0 });
  ok("① 1번째 시도 오답 — 보상 0🍚 (차감 없음) · attempts 1 · wrongCount 1 · streak 0 · needsReview true · nextReviewAt=now", a1.reward.amount === 0 && a1.reward.tier === "retry" && a1.item.attempts === 1 && a1.item.wrongCount === 1 && a1.item.streak === 0 && a1.item.needsReview === true && a1.item.nextReviewAt === T0 && a1.item.mastered === false && a1.item.level === 1);

  const q1 = M.rewardPreview(a1.item, { dayKey: D0 });
  ok("① 한 번 틀린 뒤 미리보기 — '이번 성공 +6🍚' · tryNo 2 · tier second (무서운 - 없음)", q1.amount === 6 && q1.tryNo === 2 && q1.tier === "second" && q1.label === "이번 성공 +6🍚" && !/-/.test(q1.label));

  const a2 = step(a1.records, "cafe-order", { ok: true, now: T0 + 1000 });
  ok("① 2번째 시도 정답 — +6🍚 · needsReview false · passDay=D0 · wrongCount 그대로 1 · 아직 마스터 전", a2.reward.amount === 6 && a2.reward.tier === "second" && a2.reward.practice === false && a2.item.needsReview === false && a2.item.passDay === D0 && a2.item.wrongCount === 1 && a2.item.mastered === false && a2.graduated === false);

  const q2 = M.rewardPreview(a2.item, { dayKey: D0 });
  ok("① 오늘 이미 성공한 문제 미리보기 — 연습 0🍚 · '연습 성공 +0🍚' · note '연습 완료! 다음 새 문제 도전!'", q2.amount === 0 && q2.practice === true && q2.tier === "practice" && q2.label === "연습 성공 +0🍚" && q2.note === M.PRACTICE_LINE && M.PRACTICE_LINE === "연습 완료! 다음 새 문제 도전!");

  const a3 = step(a2.records, "cafe-order", { ok: true, now: T0 + 2000 });
  ok("① 연습 성공 — 보상 0🍚 · practice true · attempts 3 · passCount 2", a3.reward.amount === 0 && a3.reward.practice === true && a3.item.attempts === 3 && a3.item.passCount === 2);

  // 3번째부터 +3🍚 — 두 번 틀린 뒤 세 번째 시도 정답
  let w = M.emptyRecords();
  w = step(w, "cafe-size", { ok: false, now: T0 }).records;
  w = step(w, "cafe-size", { ok: false, now: T0 + 1000 }).records;
  const q3 = M.rewardPreview(M.getItem(w, "cafe-size"), { dayKey: D0 });
  const a4 = step(w, "cafe-size", { ok: true, now: T0 + 2000 });
  ok("① 두 번 틀린 뒤 미리보기·정답 — +3🍚 · tryNo 3 · tier third", q3.amount === 3 && q3.tryNo === 3 && q3.tier === "third" && a4.reward.amount === 3 && a4.reward.tier === "third" && a4.item.wrongCount === 2);
  let w3 = M.emptyRecords();
  for (let i = 0; i < 3; i += 1) w3 = step(w3, "cafe-size", { ok: false, now: T0 + i * 1000 }).records;
  const q4 = M.rewardPreview(M.getItem(w3, "cafe-size"), { dayKey: D0 });
  ok("① 세 번 틀린 뒤 네 번째 시도도 계속 +3🍚 (더 내려가지 않음)", q4.amount === 3 && q4.tryNo === 4);

  // Lv.2 ×1.5 — 15 / 9 / 5
  const lv2 = (tries) => {
    let r = M.emptyRecords();
    for (let i = 0; i < tries; i += 1) r = step(r, "conv-kimbap", { ok: false, now: T0 + i * 100, shopId: "conv" }).records;
    return M.rewardPreview(M.getItem(r, "conv-kimbap"), { dayKey: D0, isLv2: true });
  };
  ok("① Lv.2 랜덤 변형 보상 ×1.5 — 첫 성공 15🍚 · 두 번째 9🍚 · 세 번째부터 5🍚", lv2(0).amount === 15 && lv2(1).amount === 9 && lv2(2).amount === 5 && lv2(3).amount === 5);

  // 어느 순서로 틀려도 차감은 0 — 보상 금액은 언제나 0 이상
  const negs = [step(M.emptyRecords(), "conv-ramen", { ok: false }).reward.amount, step(M.emptyRecords(), "conv-ramen", { ok: true }).reward.amount, M.rewardPreview(null, { dayKey: D0 }).amount];
  ok("① 보상 금액은 언제나 0 이상 — 음수 차감 없음(오답 0 · 미리보기 0 이상)", negs.every((n) => n >= 0) && negs[0] === 0 && negs[1] === 10 && negs[2] === 10);

  // 다음 날 — 새 시도(1번째)로 다시 10🍚
  const nextDay = step(a3.records, "cafe-order", { ok: true, dayKey: D1, now: T0 + M.DAY_MS });
  ok("① 다음 날 다시 1번째 시도 — 10🍚 부터 (연습 0 아님) · 그날 두 번째 첫 시도 정답이라 🎓 졸업", nextDay.reward.amount === 10 && nextDay.reward.tier === "first" && nextDay.item.day === D1 && nextDay.graduated === true && nextDay.item.mastered === true);
  ok("① 저장 필드 — id · shopId · attempts · wrongCount · streak · mastered · level · lastAt · nextReviewAt", ["id", "shopId", "attempts", "wrongCount", "streak", "mastered", "level", "lastAt", "nextReviewAt"].every((k) => Object.prototype.hasOwnProperty.call(nextDay.item, k)) && nextDay.item.id === "cafe-order" && nextDay.item.shopId === "cafe" && nextDay.item.lastAt === T0 + M.DAY_MS);
}

/* ② 기록 — 틀리면 앞으로 · 2번 연속 첫 시도 정답 → 마스터 · +2일/+7일 */
{
  // 틀리면 — streak 0 · needsReview · nextReviewAt=now
  let r = M.emptyRecords();
  const p1 = step(r, "conv-kimbap", { ok: true, now: T0, shopId: "conv" });
  ok("② 첫 시도 정답 — streak 1 · 아직 마스터 전 · 내일(+1일) 다시", p1.item.streak === 1 && p1.item.mastered === false && p1.item.nextReviewAt === T0 + M.DAY_MS && p1.graduated === false);
  const f1 = step(p1.records, "conv-kimbap", { ok: false, now: T0 + 5000, shopId: "conv" });
  ok("② 정답 뒤 틀리면 — streak 0 · wrongCount 1 · needsReview true · nextReviewAt=now · 마스터 아님", f1.item.streak === 0 && f1.item.wrongCount === 1 && f1.item.needsReview === true && f1.item.nextReviewAt === T0 + 5000 && f1.item.mastered === false);
  ok("② 틀린 문제 우선순위 1(⭐) — locked·mastered 보다 먼저", M.masteryPriority(f1.item, T0 + 5000) === 1);
  const afterWrongPass = step(f1.records, "conv-kimbap", { ok: true, now: T0 + 9000, shopId: "conv" });
  ok("② 틀린 뒤 2번째 시도 정답은 '첫 시도 정답'이 아니다 — streak 0 유지 · needsReview 풀림", afterWrongPass.item.streak === 0 && afterWrongPass.item.needsReview === false && afterWrongPass.item.passCount === 2 && afterWrongPass.item.mastered === false);

  // 두 번 연속 첫 시도 정답 → 졸업
  let g = M.emptyRecords();
  const g1 = step(g, "cafe-wifi", { ok: true, now: T0 });
  const g2 = step(g1.records, "cafe-wifi", { ok: true, now: T0 + 60000 });
  ok("② 첫 시도 정답 2번 연속 → 🎓 마스터! — mastered true · graduated true · level 2 · streak 2", g2.item.mastered === true && g2.graduated === true && g2.item.level === 2 && g2.item.streak === 2 && g2.leveledUp === true);
  ok("② 졸업 — nextReviewAt = +2일 (REVIEW_FIRST_DAYS 2) · masteredAt 기록", g2.item.nextReviewAt === T0 + 60000 + 2 * M.DAY_MS && g2.item.masteredAt === T0 + 60000 && M.REVIEW_FIRST_DAYS === 2);
  ok("② 졸업한 날 바로 이어 하는 Lv.2 랜덤 도전 — 첫 성공 +15🍚 (×1.5) · +2일 복습 일정은 그대로", (() => {
    const lv = step(g2.records, "cafe-wifi", { ok: true, isLv2: true, now: T0 + 120000 });
    return lv.reward.amount === 15 && lv.reward.tier === "first" && lv.item.reviewPasses === 0 && lv.item.nextReviewAt === T0 + 60000 + 2 * M.DAY_MS && lv.item.mastered === true;
  })());
  ok("② 졸업한 날 같은 Lv.2 를 또 하면 연습 0🍚", (() => {
    const lv1 = step(g2.records, "cafe-wifi", { ok: true, isLv2: true, now: T0 + 120000 });
    const lv2 = step(lv1.records, "cafe-wifi", { ok: true, isLv2: true, now: T0 + 180000 });
    return lv2.reward.amount === 0 && lv2.reward.practice === true;
  })());

  // 마스터 뒤 복습 통과 → +7일 → 또 +7일
  const t2d = T0 + 2 * M.DAY_MS + 3 * 3600 * 1000;
  const rv1 = step(g2.records, "cafe-wifi", { ok: true, dayKey: M.masteryDayKey(new Date(t2d)), now: t2d });
  ok("② 마스터 복습 첫 통과(+2일 뒤) — 10🍚 · reviewPasses 1 · nextReviewAt = +7일", rv1.reward.amount === 10 && rv1.reward.tier === "first" && rv1.item.reviewPasses === 1 && rv1.item.nextReviewAt === t2d + M.REVIEW_NEXT_DAYS * M.DAY_MS && M.REVIEW_NEXT_DAYS === 7);
  const t9d = t2d + 7 * M.DAY_MS;
  const rv2 = step(rv1.records, "cafe-wifi", { ok: true, dayKey: M.masteryDayKey(new Date(t9d)), now: t9d });
  ok("② 다음 복습 통과(+7일 뒤) — 또 +7일 · reviewPasses 2", rv2.item.reviewPasses === 2 && rv2.item.nextReviewAt === t9d + 7 * M.DAY_MS);

  // 마스터한 문제를 틀리면 — needsReview · nextReviewAt=now · 맨 앞 ⭐
  const bad = step(rv2.records, "cafe-wifi", { ok: false, dayKey: M.masteryDayKey(new Date(t9d + 1000)), now: t9d + 1000 });
  ok("② 마스터한 문제를 틀리면 — streak 0 · needsReview true · nextReviewAt=now · 우선순위 1 · ⭐ 복습", bad.item.streak === 0 && bad.item.needsReview === true && bad.item.nextReviewAt === t9d + 1000 && M.masteryPriority(bad.item, t9d + 1000) === 1 && M.badgeFor(bad.item, { now: t9d + 1000, hasVariation: true }).emoji === "⭐");

  // 잘못된 입력 방어
  const badId = M.applyAttempt(M.emptyRecords(), { id: "bad id!!", ok: true, dayKey: D0, now: T0 });
  ok("② 이상한 문제 id 는 기록하지 않는다 — item null · 보상 0 · 원본 그대로", badId.item === null && badId.reward.amount === 0 && Object.keys(badId.records.items).length === 0);
  ok("② applyAttempt 는 원본 records 를 건드리지 않는다(순수 함수)", (() => {
    const before = M.emptyRecords();
    const out = step(before, "cafe-order", { ok: true });
    return Object.keys(before.items).length === 0 && Object.keys(out.records.items).length === 1 && out.records !== before;
  })());
}

/* ③ 맞춤 정렬 — ⭐ 복습 → ✨ 새 문제 → 🔄 다시 볼 시간 → 🎓 마스터 */
{
  const now = T0 + 10 * M.DAY_MS;
  let r = M.emptyRecords();
  // review: 틀리고 아직 마스터 전
  r = step(r, "s-review", { ok: false, now: now - 1000 }).records;
  // unseen: 기록 없음 (s-new)
  // due: 마스터 + nextReviewAt 지남
  const dueItem = { id: "s-due", shopId: "cafe", attempts: 2, wrongCount: 0, streak: 2, mastered: true, level: 2, lastAt: now - 3 * M.DAY_MS, nextReviewAt: now - M.DAY_MS, needsReview: false, passCount: 2, passDay: null, day: null, triesToday: 0, roundTries: 0, reviewPasses: 0, masteredAt: now - 3 * M.DAY_MS, lastReward: 10 };
  const masteredItem = { ...dueItem, id: "s-mastered", nextReviewAt: now + 2 * M.DAY_MS };
  const learningItem = { ...dueItem, id: "s-learning", mastered: false, level: 1, streak: 1, attempts: 1, passCount: 1, nextReviewAt: now + M.DAY_MS };
  r = { v: 1, items: { ...r.items, "s-due": dueItem, "s-mastered": masteredItem, "s-learning": learningItem } };
  const list = [{ id: "s-mastered" }, { id: "s-learning" }, { id: "s-due" }, { id: "s-new" }, { id: "s-review" }];
  const sorted = M.sortScenariosForUser(list, r, now);
  ok("③ 정렬 순서 — ⭐ s-review → ✨ s-new → 🔄 s-due → 나머지(원래 순서 s-mastered·s-learning)", sorted.map((s) => s.id).join(",") === "s-review,s-new,s-due,s-mastered,s-learning", sorted.map((s) => s.id).join(","));
  ok("③ 정렬은 원본 배열을 바꾸지 않는다(새 배열)", list.map((s) => s.id).join(",") === "s-mastered,s-learning,s-due,s-new,s-review" && sorted !== list);
  ok("③ 우선순위 값 — 복습 1 · 새 문제 2 · 복습일된 마스터 3 · 마스터/학습 4", M.masteryPriority(r.items["s-review"], now) === 1 && M.masteryPriority(null, now) === 2 && M.masteryPriority(dueItem, now) === 3 && M.masteryPriority(masteredItem, now) === 4 && M.masteryPriority(learningItem, now) === 4);
  ok("③ 새 문제(unseen)가 마스터한 문제보다 앞 — mastered 만 있는 목록에서도 새 문제가 1번", (() => {
    const only = [{ id: "s-mastered" }, { id: "s-new" }];
    return M.sortScenariosForUser(only, r, now)[0].id === "s-new";
  })());
  ok("③ 틀린 문제가 생기면 그 문제가 맨 앞으로 — 실제 가게 문제 배열(서울 카페 8개)로 확인", (() => {
    const cafe = ALL_BUILDINGS.cafe.scenarios;
    const rr = step(M.emptyRecords(), cafe[5].id, { ok: false, now, shopId: "cafe" }).records;
    const out = M.sortScenariosForUser(cafe, rr, now);
    return out.length === cafe.length && out[0].id === cafe[5].id && out.map((s) => s.id).join(",") !== cafe.map((s) => s.id).join(",");
  })());
  ok("③ sortScenariosForUser 는 items 맵과 {v,items} 둘 다 받는다", M.sortScenariosForUser(list, r.items, now).map((s) => s.id).join(",") === sorted.map((s) => s.id).join(","));
  ok("③ 정렬 — 빈 목록·이상한 입력에도 throw 0", Array.isArray(M.sortScenariosForUser(null, null, now)) && M.sortScenariosForUser(undefined, undefined).length === 0);
}

/* ④ 스티커·요약 */
{
  const now = T0;
  const fresh = M.badgeFor(null, { now });
  ok("④ 새 문제 스티커 — ✨ (attempts 0)", fresh.emoji === "✨" && fresh.key === "fresh" && fresh.label === "새 문제" && M.badgeFor({ attempts: 0, mastered: false, wrongCount: 0 }, { now }).emoji === "✨");
  const wrong = step(M.emptyRecords(), "cafe-order", { ok: false, now });
  ok("④ 틀린 문제 스티커 — ⭐ 복습 필요", M.badgeFor(wrong.item, { now }).emoji === "⭐" && M.badgeFor(wrong.item, { now }).label === "복습 필요");
  let g = step(M.emptyRecords(), "cafe-wifi", { ok: true, now });
  g = step(g.records, "cafe-wifi", { ok: true, now: now + 1000 });
  ok("④ 마스터(변형 없는 문제) 스티커 — 🎓 마스터", M.badgeFor(g.item, { now: now + 2000, hasVariation: false }).emoji === "🎓" && M.badgeFor(g.item, { now: now + 2000, hasVariation: false }).label === "마스터");
  ok("④ 마스터(변형 있는 문제) 스티커 — 🎲 Lv.2 랜덤 도전", M.badgeFor(g.item, { now: now + 2000, hasVariation: true }).emoji === "🎲" && M.badgeFor(g.item, { now: now + 2000, hasVariation: true }).label === "Lv.2 랜덤 도전");
  ok("④ 복습 시간이 되면 — 🔄 다시 볼 시간", M.badgeFor(g.item, { now: now + 1000 + 2 * M.DAY_MS + 1, hasVariation: true }).emoji === "🔄");
  ok("④ 스티커는 언제나 딱 하나 — 5종 모두 emoji·key·label 보유", Object.values(M.BADGE).length === 5 && Object.values(M.BADGE).every((b) => b.emoji && b.key && b.label));

  const cafe = ALL_BUILDINGS.cafe.scenarios;
  let s = M.emptyRecords();
  s = step(s, cafe[0].id, { ok: false, now, shopId: "cafe" }).records; // ⭐ 복습
  s = step(s, cafe[1].id, { ok: true, now, shopId: "cafe" }).records;
  s = step(s, cafe[1].id, { ok: true, now: now + 1000, shopId: "cafe" }).records; // 🎓/🎲 마스터
  const sum = M.getMasterySummary(s, { scenarios: cafe, now: now + 2000 });
  ok("④ getMasterySummary — 새 6 · 복습 1 · 마스터 1 · 총 8 (서울 카페)", sum.newCount === 6 && sum.reviewCount === 1 && sum.masteredCount === 1 && sum.totalCount === 8 && sum.learningCount === 0, JSON.stringify(sum));
  ok("④ summaryLine — '✨ 새 6 · ⭐ 복습 1 · 🎓 마스터 1'", M.summaryLine(sum) === "✨ 새 6 · ⭐ 복습 1 · 🎓 마스터 1", M.summaryLine(sum));
  ok("④ getMasterySummary shopId 필터 — 다른 가게 기록은 안 섞인다", (() => {
    let two = step(M.emptyRecords(), "cafe-order", { ok: false, now, shopId: "cafe" }).records;
    two = step(two, "conv-kimbap", { ok: false, now, shopId: "conv" }).records;
    const onlyCafe = M.getMasterySummary(two, { shopId: "cafe", now });
    return onlyCafe.reviewCount === 1 && onlyCafe.totalCount === 1;
  })());
  ok("④ getMasterySummary — 기록만 줘도(시나리오 없이) 동작 · 이상한 입력에도 throw 0", M.getMasterySummary(s, { now }).totalCount === 2 && M.getMasterySummary(null).totalCount === 0);
}

/* ⑤ localStorage — 저장/복원·깨짐 복구·분리 */
{
  const st = mockStorage();
  let r = step(M.emptyRecords(), "cafe-order", { ok: true, now: T0 });
  ok("⑤ saveMastery — kcf_town_mastery_v1 키 하나에만 저장(다른 키 0)", M.saveMastery(r.records, st) === true && st._map.has("kcf_town_mastery_v1") && st._map.size === 1);
  const back = M.loadMastery(st);
  ok("⑤ loadMastery 왕복 — 기록 그대로 (attempts·streak·passDay·nextReviewAt)", back.items["cafe-order"].attempts === 1 && back.items["cafe-order"].streak === 1 && back.items["cafe-order"].passDay === D0 && back.items["cafe-order"].nextReviewAt === T0 + M.DAY_MS);
  ok("⑤ 저장된 JSON 한 줄 요약 — 버전 v 1 · items 객체 · 개인정보(이메일·전화·IP) 0", (() => {
    const raw = st.getItem("kcf_town_mastery_v1");
    const parsed = JSON.parse(raw);
    return parsed.v === 1 && typeof parsed.items === "object" && !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(raw) && !/\d{2,3}-\d{3,4}-\d{4}/.test(raw) && !/ip|email|name/i.test(Object.keys(parsed.items["cafe-order"]).join(","));
  })());

  ok("⑤ 깨진 JSON — 빈 기록으로 복구(throw 0)", M.loadMastery(mockStorage({ kcf_town_mastery_v1: "{not json" })).items && Object.keys(M.loadMastery(mockStorage({ kcf_town_mastery_v1: "{not json" })).items).length === 0);
  ok("⑤ null·빈 문자열·배열·숫자 — 빈 기록", [null, "", "null", "[]", "123", "\"x\""].every((raw) => Object.keys(M.loadMastery(mockStorage(raw === null ? {} : { kcf_town_mastery_v1: raw })).items).length === 0));
  ok("⑤ items 가 배열·객체 아님 — 빈 기록", Object.keys(M.normalizeRecords({ v: 1, items: [] }).items).length === 0 && Object.keys(M.normalizeRecords({ v: 1, items: "x" }).items).length === 0 && Object.keys(M.normalizeRecords("junk").items).length === 0);
  ok("⑤ 이상한 값 정리 — NaN·음수·문자열·옷긴 레벨 → 안전한 값 · mastered 아니면 level 1", (() => {
    const bad = M.normalizeRecords({ v: 1, items: { "cafe-order": { shopId: 42, attempts: "NaN", wrongCount: -5, streak: "x", mastered: "yes", level: 99, lastAt: "bad", nextReviewAt: null, needsReview: "true", passCount: -2, passDay: 123, day: {}, triesToday: -3, reviewPasses: "-", lastReward: 99999999999999999999 } } });
    const it = bad.items["cafe-order"];
    return it && it.attempts === 0 && it.wrongCount === 0 && it.streak === 0 && it.mastered === false && it.level === 1 && it.lastAt === 0 && it.nextReviewAt === 0 && it.needsReview === false && it.passCount === 0 && it.passDay === null && it.day === null && it.triesToday === 0 && it.reviewPasses === 0 && it.shopId === "" && typeof it.lastReward === "number";
  })());
  ok("⑤ 기록 없는 문제·틀린 id(__proto__·공백·빈 문자열)는 버린다 — 프로토타입 오염 0", (() => {
    const raw = M.normalizeRecords({ v: 1, items: { "__proto__": { attempts: 1 }, "constructor": { attempts: 1 }, "bad id!!": { attempts: 1 }, "": { attempts: 2 }, "cafe-order": { attempts: 3, passCount: 3, streak: 3, mastered: true, level: 2 } } });
    return Object.keys(raw.items).length === 1 && raw.items["cafe-order"].attempts === 3 && Object.getPrototypeOf(raw.items) === Object.prototype && ({}).attempts === undefined && !Object.prototype.hasOwnProperty.call(raw.items, "__proto__");
  })());
  ok("⑤ 잘못된 범위 보정 — wrongCount > attempts 면 attempts 로 · streak > passCount 면 passCount 로", (() => {
    const it = M.cleanItem("cafe-order", { attempts: 1, wrongCount: 5, passCount: 9, streak: 4 });
    return it.attempts === 1 && it.wrongCount === 1 && it.passCount === 1 && it.streak === 1;
  })());
  ok("⑤ storage 가 던져도(권한 거부·용량 초과) 안전 — load 는 빈 기록 · save 는 false", (() => {
    const throwGet = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("quota"); } };
    const throwSet = { getItem() { return null; }, setItem() { throw new Error("quota"); } };
    return Object.keys(M.loadMastery(throwGet).items).length === 0 && M.saveMastery(M.emptyRecords(), throwSet) === false && M.loadMastery(null).items && M.saveMastery(M.emptyRecords(), null) === false;
  })());
  ok("⑤ 저장 전 정리 — saveMastery 는 normalizeRecords 로 깨진 값을 정리해 저장", (() => {
    const st2 = mockStorage();
    M.saveMastery({ items: { "cafe-order": { attempts: 2, passCount: 2, streak: 2, mastered: true, level: 2 }, "bad id!!": { attempts: 1 } } }, st2);
    const got = JSON.parse(st2.getItem("kcf_town_mastery_v1"));
    return got.v === 1 && Object.keys(got.items).length === 1 && got.items["cafe-order"].mastered === true;
  })());
  const TM = src("lib/townMastery.js");
  ok("⑤ townMastery — 서버 호출·유료 API·파이어베이스 0 (fetch·XMLHttpRequest·firebase·gemini 없음)", !/fetch\(|XMLHttpRequest|firebase|firestore|generativelanguage|openai|gemini|googleapis/i.test(TM));
  ok("⑤ townMastery — 공식 랭킹과 분리(scripts 로컬 저장만) · 새 저장 키는 kcf_town_mastery_v1 하나", TM.includes("MASTERY_STORAGE_KEY = 'kcf_town_mastery_v1'") && !TM.includes("setItem('kcf_miniroom_v1'") && !TM.includes("localStorage.setItem('kcf_miniroom_v1'"));
}

/* ⑥ 🎲 Lv.2 랜덤 변형 — 34개 상황 × 씨앗 1..200 */
{
  ok("⑥ 변형 틀 33개 — 11개 가게(카페·편의점·강아지샵·소품가게·떡볶이·K-팝 굿즈·남산 돈가스·남산 기념품·경복궁 한복·찻집·한과방)를 덮는다", V.VARIATION_IDS.length === 33 && ["cafe-order", "cafe-dessert", "conv-kimbap", "conv-card", "petshop-snack", "propstore-price", "tteok-order", "kpop-photocard", "dongas-order", "gift-price", "hanbok-color", "tea-jujube", "hangwa-yakgwa"].every((id) => V.VARIATION_IDS.includes(id)));
  const shopOf = {};
  for (const [bid, b] of Object.entries(ALL_BUILDINGS)) for (const s of (b.scenarios || [])) shopOf[s.id] = bid;
  const requiredShops = ["cafe", "conv", "petshop", "propstore", "hdtteok", "hdkpop", "namsan_dongas", "namsan_gift", "gyeongbok_hanbok", "gyeongbok_teahouse", "gyeongbok_hangwa"];
  ok("⑥ 요청된 11개 가게 모두 변형 틀 보유 — " + requiredShops.join("·"), requiredShops.every((sh) => V.VARIATION_IDS.some((id) => shopOf[id] === sh)));
  ok("⑥ 변형 틀의 모든 id 가 실제 문제(townData·townSeoulV22)에 존재 · hasVariation 정확", V.VARIATION_IDS.every((id) => Boolean(SCENARIO_MAP[id])) && V.hasVariation("cafe-order") === true && V.hasVariation({ id: "cafe-order" }) === true && V.hasVariation("cafe-wifi") === false && V.hasVariation(null) === false);

  let bad = 0;
  const problems = [];
  const totalChecks = { model: 0, choices: 0 };
  for (const id of V.VARIATION_IDS) {
    const base = SCENARIO_MAP[id];
    const seenModels = new Set();
    const seenReplies = new Set();
    for (let seed = 1; seed <= 200; seed += 1) {
      const v = V.buildVariation(base, seed);
      if (v !== base && (v.id !== base.id || v.title !== base.title || v.lv2 !== true || v.baseId !== base.id || v.hint !== base.hint)) { bad += 1; problems.push(`${id}#${seed} 기본 필드 유지 실패`); }
      if (/undefined|null|NaN/.test(v.model + "|" + v.reply + "|" + (v.altModels || []).join("|"))) { bad += 1; problems.push(`${id}#${seed} 깨진 문자열`); }
      if (!Array.isArray(v.choices) || v.choices.filter((c) => c.ok).length !== 1 || v.choices.find((c) => c.ok).text !== v.model) { bad += 1; problems.push(`${id}#${seed} 보기 정답 불일치`); }
      if ((base.choices || []).filter((c) => c.ok === false).length !== v.choices.filter((c) => c.ok === false).length) { bad += 1; problems.push(`${id}#${seed} 오답 보기 개수 달라짐`); }
      const jm = T.judgeReply(v, v.model);
      totalChecks.model += 1;
      if (!jm.ok || !jm.rulesOk) { bad += 1; problems.push(`${id}#${seed} model 실패 ${v.model}`); }
      for (const alt of (v.altModels || [])) {
        const ja = T.judgeReply(v, alt);
        totalChecks.model += 1;
        if (!ja.ok) { bad += 1; problems.push(`${id}#${seed} alt 실패 ${alt}`); }
      }
      for (const c of v.choices) {
        const jc = T.judgeReply(v, c.text);
        totalChecks.choices += 1;
        if (c.ok && !jc.ok) { bad += 1; problems.push(`${id}#${seed} ok 보기 실패 ${c.text}`); }
        if (!c.ok && jc.ok) { bad += 1; problems.push(`${id}#${seed} 오답 보기가 통과 ${c.text}`); }
      }
      // 받침 조사 자연스러움 — 과거 문제(예: '색과 하늘색', '마그넷는') 없음
      const all = `${v.model} ${v.reply} ${(v.choices || []).map((c) => c.text).join(" ")}`;
      if (/(마그넷는|엽서은|열쇠고리은|머그컵는|키링는|모자은|스노우볼는|현금로|카드으로|분홍색는|하늘색는)/.test(all)) { bad += 1; problems.push(`${id}#${seed} 조사 오류 ${all}`); }
      seenModels.add(v.model);
      seenReplies.add(v.reply);
    }
    if (seenModels.size + seenReplies.size < 2) { bad += 1; problems.push(`${id} 변형이 1가지뿐`); }
  }
  ok(`⑥ 33개 상황 × 200씨앗 = 6600 변형 전수 — model/alt ${totalChecks.model}건 · 보기 ${totalChecks.choices}건 전부 일관`, bad === 0, problems.slice(0, 6).join(" / "));

  // 씨앗 재현 — 같은 씨앗은 항상 같은 변형 · 다른 씨앗은 다른 변형
  const c1 = V.buildVariation(SCENARIO_MAP["cafe-order"], 42);
  const c2 = V.buildVariation(SCENARIO_MAP["cafe-order"], 42);
  ok("⑥ 같은 씨앗(42) → 완전히 같은 변형(재현 가능)", c1.model === c2.model && c1.reply === c2.reply && JSON.stringify(c1.rules) === JSON.stringify(c2.rules) && c1.variationSeed === "42");
  ok("⑥ 씨앗이 다르면 다른 변형이 나온다 — 카페 주문 30씨앗에서 2가지 이상", new Set(Array.from({ length: 30 }, (_, i) => V.buildVariation(SCENARIO_MAP["cafe-order"], i + 1).model)).size >= 2);
  ok("⑥ 씨앗 없이 부르면 글자 씨앗으로 재현 — 가게·문제·날짜 씨앗(variationSeedFor)", (() => {
    const s = V.variationSeedFor("cafe", "cafe-order", "2027-01-02");
    const a = V.buildVariation(SCENARIO_MAP["cafe-order"], s);
    const b = V.buildVariation(SCENARIO_MAP["cafe-order"], s);
    return s === "cafe|cafe-order|2027-01-02" && a.model === b.model && a.lv2 === true;
  })());
  ok("⑥ 변형 없는 문제(cafe-wifi)는 buildVariation 이 원본 그대로 돌려준다", V.buildVariation(SCENARIO_MAP["cafe-wifi"], 7) === SCENARIO_MAP["cafe-wifi"]);

  // 실제로 바뀌는 축 — 물건 이름 · 개수(한 잔/두 잔/세 잔) · 온도(아이스/따뜻한) · 가격(4,000원/5,500원/7,000원)
  const pool = (id, fn) => new Set(Array.from({ length: 300 }, (_, i) => fn(V.buildVariation(SCENARIO_MAP[id], i + 1))));
  const cafeOrderModels = [...pool("cafe-order", (v) => v.model)].join(" ");
  ok("⑥ 카페 주문 — 개수(한 잔·두 잔·세 잔)와 온도(아이스·따뜻한)가 실제로 바뀐다", ["한 잔", "두 잔", "세 잔", "아이스", "따뜻한"].every((k) => cafeOrderModels.includes(k)));
  const convModels = [...pool("conv-kimbap", (v) => v.model)].join(" ");
  ok("⑥ 편의점 — 물건(삼각김밥·김밥·도시락·샌드위치·주먹밥)과 개수(한 개·두 개·세 개)가 바뀐다", ["삼각김밥", "도시락", "샌드위치", "한 개", "두 개", "세 개"].every((k) => convModels.includes(k)));
  const giftPriceReplies = [...pool("gift-price", (v) => v.reply)].join(" ");
  ok("⑥ 기념품 가격 — 4,000원 · 5,500원 · 7,000원 + 은/는 조사가 자연스럽다(마그넷은·엽서는·열쇠고리는)", ["4,000원", "5,500원", "7,000원", "마그넷은", "엽서는", "열쇠고리는"].every((k) => giftPriceReplies.includes(k)));
  const convCardReply = [...pool("conv-card", (v) => v.model + " / " + v.reply)].join(" ");
  ok("⑥ 편의점 카드/현금 — '카드로 할게요' · '현금으로 할게요' 조사가 자연스럽다", convCardReply.includes("카드로 할게요") && convCardReply.includes("현금으로 할게요") && convCardReply.includes("현금으로 결제해 드릴게요"));
  ok("⑥ 받침 조사 도우미 — 은/는 · 을/를 · 과/와 · 이/가 · 으로/로(+ㄹ 받침 예외)", V.hasBatchim("마그넷") === true && V.hasBatchim("엽서") === false && V.withTopic("마그넷") === "마그넷은" && V.withTopic("엽서") === "엽서는" && V.withObject("엽서") === "엽서를" && V.withObject("마그넷") === "마그넷을" && V.withAnd("분홍색") === "분홍색과" && V.withAnd("모자") === "모자와" && V.withSubject("엽서") === "엽서가" && V.withSubject("마그넷") === "마그넷이" && V.withDirection("현금") === "현금으로" && V.withDirection("카드") === "카드로" && V.withDirection("서울") === "서울로");

  // 데이터 무손상 — 원본 문제 id·모델 그대로 (v2.2.0 데이터 손대지 않음)
  ok("⑥ 원본 데이터 무손상 — 기존 26곳 문제 수 그대로 (은행 7 · 카페 8 · 편의점 8 · 병원 8 · 학교 7 · 강아지샵 8 · 소품가게 8 · 홍대 6×6 · 남산 6×6 · 경복궁 6×6)", TOWN_BUILDINGS.bank.scenarios.length === 7 && TOWN_BUILDINGS.cafe.scenarios.length === 8 && TOWN_BUILDINGS.conv.scenarios.length === 8 && TOWN_BUILDINGS.hospital.scenarios.length === 8 && TOWN_BUILDINGS.school.scenarios.length === 7 && TOWN_BUILDINGS.petshop.scenarios.length === 8 && TOWN_BUILDINGS.propstore.scenarios.length === 8 && Object.keys(HONGDAE_BUILDINGS).length === 6 && Object.keys(NAMSAN_BUILDINGS).length === 6 && Object.keys(GYEONGBOK_BUILDINGS).length === 6 && TOWN_DISTRICTS.length === 4);
  ok("⑥ 원본 문제 전부 그대로 — 모든 원본 model 이 judgeReply 통과 · 변형 틀이 원본 객체를 바꾸지 않는다", (() => {
    for (const s of ALL_SCENARIOS) if (!T.judgeReply(s, s.model).ok) return false;
    const before = SCENARIO_MAP["cafe-order"].model;
    V.buildVariation(SCENARIO_MAP["cafe-order"], 3);
    return SCENARIO_MAP["cafe-order"].model === before && SCENARIO_MAP["cafe-order"].choices[1].text === before;
  })());
  const TV = src("lib/townVariation.js");
  ok("⑥ townVariation — 서버 호출·유료 API·파이어베이스 0 · ₩0", !/fetch\(|XMLHttpRequest|firebase|firestore|generativelanguage|openai|gemini/i.test(TV) && TV.includes("서버 0 · ₩0 · 유료 API 0"));
}

/* ⑦ UI 배선 — TownRoleplay · TownPage · 보상 차감 없음 */
{
  const RP = src("components/town/TownRoleplay.jsx");
  const TOWN = src("pages/TownPage.jsx");
  ok("⑦ TownRoleplay — townMastery·townVariation 불러오기", RP.includes('from "@/lib/townMastery"') && RP.includes('from "@/lib/townVariation"') && RP.includes("sortScenariosForUser(baseScenarios, loadMastery(), Date.now())") && RP.includes("applyAttempt(masteryRef.current, { id: baseSc.id, shopId: building.id,") && RP.includes("saveMastery(out.records)"));
  ok("⑦ 질문 탭 스티커 하나 — town-scenario-badge-${i} (⭐·✨·🎓·🎲·🔄) · badgeFor(getItem(mastery, s.id))", RP.includes("data-testid={`town-scenario-badge-${i}`}") && RP.includes("data-badge={badge.key}") && RP.includes("badgeFor(getItem(mastery, s.id), { hasVariation: hasVariation(s), now: Date.now() })") && RP.includes("{badge.emoji}"));
  ok("⑦ 한 줄 요약 — town-mastery-summary · summaryLine(getMasterySummary(...))", RP.includes('data-testid="town-mastery-summary"') && RP.includes("{summaryText}") && RP.includes("getMasterySummary(mastery, { scenarios: baseScenarios, now: Date.now() })"));
  ok("⑦ 보상 미리보기 알약 하나 — town-reward-pill · data-amount·data-try·data-tier·data-practice · '이번 성공 +N🍚' / '연습 성공 +0🍚 · 오늘 이미 성공!'", RP.includes('data-testid="town-reward-pill"') && RP.includes("data-amount={quote.amount}") && RP.includes("data-try={quote.tryNo}") && RP.includes("data-tier={quote.tier}") && RP.includes("rewardPreview(baseRec, { dayKey: today, isLv2: lv2On })") && RP.includes("`${quote.label}") && RP.includes("연습 성공 +0🍚 · 오늘 이미 성공!"));
  ok("⑦ Lv.2 랜덤 도전 — lv2On(마스터·level 2·변형 있는 문제) → variationSeedFor 로 buildVariation · town-lv2-badge", RP.includes("const lv2On = Boolean(baseRec && baseRec.mastered && baseRec.level >= 2 && hasVariation(baseSc));") && RP.includes("buildVariation(baseSc, variationSeedFor(building.id, baseSc.id, today))") && RP.includes('data-testid="town-lv2-badge"') && RP.includes("🎲 Lv.2 랜덤 도전"));
  ok("⑦ 🎓 마스터! 축하 카드 — town-mastered-celebration · '🎓 마스터!' · Lv.2 도전 열림 안내", RP.includes('data-testid="town-mastered-celebration"') && RP.includes("🎓 마스터!") && RP.includes("Lv.2 랜덤 도전이 열렸어요!") && RP.includes("result.graduated"));
  ok("⑦ 연습 모드 안내 — town-practice-badge · '연습 완료! 다음 새 문제 도전!'", RP.includes('data-testid="town-practice-badge"') && RP.includes("연습 완료! 다음 새 문제 도전!"));
  ok("⑦ 틀려도 무섭지 않다 — 빨간 -N🍚 없음 · 0🍚 · 앰버/복숭아 톤 · '쌀알은 그대로예요' · 다음 성공 +N🍚 안내", !RP.includes("`-${result.amount}🍚`") && !RP.includes("TOWN_PENALTY_RICE") && !RP.includes("TOWN_REWARD_RICE") && RP.includes('"border-amber-200 bg-amber-50/95"') && RP.includes("쌀알은 그대로예요") && RP.includes("다음 성공은 +${result.nextAmount ?? quote.amount}🍚!") && RP.includes('data-testid="town-rule-line"') && RP.includes("틀려도 쌀알은 줄지 않아요"));
  ok("⑦ 오답 결과도 data-amount 0 · reason wrong · onFail 호출 그대로(결과 amount=r.amount=0)", RP.includes('data-ok={result.ok ? "1" : "0"}') && RP.includes("data-amount={result.amount}") && RP.includes("onFail?.(building, `${sc.title} 다시 도전`)") && RP.includes('reason: "wrong"'));
  ok("⑦ TownPage — handleSuccess 가 시도별 보상(3번째 인자 reward)을 rewardTownRoleplay 에 넣는다", TOWN.includes("const handleSuccess = (building, label, reward) => {") && TOWN.includes("rewardTownRoleplay(stateRef.current, building.emoji, building.name, label, amount)"));
  ok("⑦ TownPage — handleFail 은 차감 0 (쌀알 그대로) · penalizeTownRoleplay 호출 0", TOWN.includes("const handleFail = (building, label) => {") && !TOWN.includes("penalizeTownRoleplay") && (() => {
    const i = TOWN.indexOf("const handleFail = (building, label) => {");
    const k = TOWN.indexOf("};", i);
    const body = TOWN.slice(i, k);
    return body.includes("amount: 0") && body.includes("rice: stateRef.current.rice") && !body.includes("stateRef.current.rice -") && !body.includes("penalize");
  })());
  ok("⑦ TownPage — 건물이 바뀌면 key 로 새로 마운트(다음에 열 때 그 가게 기록으로 다시 정렬) — key={fullInside.id} 3곳 + key={inside.id}", (TOWN.match(/key=\{fullInside\.id\}/g) || []).length >= 3 && TOWN.includes("key={inside.id}"));
  ok("⑦ TownRoleplay — 건물 prop 이 바뀌면 다시 불러와 재정렬(같은 컴포넌트 재사용 대비)", RP.includes("if (buildingIdRef.current === building.id) return;") && RP.includes("setOrderIds(sortScenariosForUser(baseScenarios, fresh, Date.now()).map((s) => s.id));"));
  ok("⑦ 보존 — v2.2.0 듣기(TTS) speakKorean 3곳 그대로 · 마이크 ko-KR 그대로", RP.includes("speakKorean(npcLine, 1)") && RP.includes("speakKorean(sc.model, 1)") && RP.includes("speakKorean(sc.model, 0.7)") && RP.includes('rec.lang = "ko-KR"') && RP.includes("if (done) return;"));
  ok("⑦ TownRoleplay — 새 라이브러리에 서버·결제·파이어베이스 없음 · localStorage 키 1개(kcf_town_mastery_v1)", !/firebase|firestore|stripe|fetch\(/i.test(RP) && RP.includes("loadMastery()") && !RP.includes("kcf_miniroom_v1"));
}

/* ⑧ 보존 · SW v2.3.0 */
{
  const SW = read("public/sw.js");
  // v2.3.1 에서 캐시 이름만 malmunclick-v2.3.1 로 올라간다(v2.3.0 기능은 그대로) — v2.3.x 를 허용한다
  ok("⑧ SW 캐시 malmunclick-v2.3.x (v2.3.0 기능 포함 · 현재 v2.3.1)", /const CACHE = 'malmunclick-v2\.3\.\d+';/.test(SW));
  ok("⑧ SW v2.3.0 변경 주석 — kcf_town_mastery_v1 · +10🍚 · +6🍚 · +3🍚 · 연습 0🍚 · 🎓 · 🎲 Lv.2 랜덤 변형 · malmunclick-v2.3.0", SW.includes("(v2.3.0)") && SW.includes("kcf_town_mastery_v1") && SW.includes("+10🍚") && SW.includes("+6🍚") && SW.includes("+3🍚") && SW.includes("연습 0🍚") && SW.includes("Lv.2 랜덤") && SW.includes("malmunclick-v2.3.0"));
  ok("⑧ SW 이전 버전 주석 보존 — (v2.2.2)(v2.2.1)(v2.2.0)(v2.1.0)(v2.0.0)", ["(v2.2.2)", "(v2.2.1)", "(v2.2.0)", "(v2.1.0)", "(v2.0.0)"].every((v) => SW.includes(v)));
  ok("⑧ v2.2.0 듣기(TTS) 수리 그대로 — town.js TOWN_TTS_DELAY_MS 70 · __townLastUtterance · resume", src("lib/town.js").includes("const TOWN_TTS_DELAY_MS = 70;") && src("lib/town.js").includes("window.__townLastUtterance = u;") && src("lib/town.js").includes("synth.resume()"));
  ok("⑧ v2.2.1 마이크 수리 파일 그대로 — word-rain.html · lingo-match.html 존재(수정 안 함)", exists("public/games/word-rain.html") && exists("public/games/lingo-match.html") && read("public/games/word-rain.html").includes("Heard:"));
  ok("⑧ v2.2.2 bl_vid 추적 그대로 — liveActivityTracker.js 존재 · sw.js 에 bl_vid", exists("src/lib/liveActivityTracker.js") && SW.includes("bl_vid"));
  ok("⑧ townMastery·townVariation — 쌀알을 직접 더하거나 빼지 않는다(쌀알 저장은 기존 miniroom 경로만)", !/grantRice|state\.rice\s*[-+]|rice\s*-\s*/.test(src("lib/townMastery.js") + src("lib/townVariation.js")));
  ok("⑧ 미니 서울 다른 부품 손대지 않음 — TownExploreOverlay·TownShopPanel·town.js·townVoiceNav.js 에 v2.3.0 학습 코드 없음", !src("components/town/TownExploreOverlay.jsx").includes("townMastery") && !src("components/town/TownShopPanel.jsx").includes("townMastery") && !src("lib/town.js").includes("townMastery") && !src("lib/townVoiceNav.js").includes("townMastery"));
}

if (fails.length) {
  console.log(`\n🧠 미니 서울 v2.3.0 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🧠 미니 서울 v2.3.0(오답 맞춤 학습 · 보상 차감 없음 · Lv.2 랜덤 변형) 회귀 테스트: ${pass}/${pass} PASS`);

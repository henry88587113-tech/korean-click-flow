// 2027-01-01 🍚 싸이월드 레트로 픽셀 미니룸 (v1.1.95 → v1.1.96) 회귀 테스트
//   node qa-gate/miniroom-tests.mjs
//
//  ① 픽셀 아트 에셋 — public/miniroom/ 정적 PNG 11장(빈 방·미니미 2종·소품 8종) 가볍게(총 1.5MB 미만)
//  ② 소품 상점 카탈로그 — 8종 · 가격 0~50🍚 · 기본 위치 · 이미지 파일 존재
//  ③ 익명 친구 방 23곳 — 개인정보(이메일·전화·생년월일) 0 · 앞글자+국기만 · id 중복 0 · 아이템/캐릭터 유효
//  ④ ⚡ 미니 퀴즈 10문항 — 기존 검증 문제은행과 100% 같은 문항·보기·정답·해설 · 정답 보기 1개
//  ⑤ 한국어 지식 레벨 5단계 (Lv.1 새싹 ~ Lv.5 한국어 도사) + 게이지 %
//  ⑥ 쌀알 🍚 순수 로직 — 출석(+20·연속 3일 +30) · 퀴즈(+10·하루 5번) · 소품 구매/배치 · 이동 clamp · 말풍선 20자 · 방명록 · 응원 · 저장/복원
//  ⑦ 비현금 안전 원칙 — 쌀알 🍚 전용 문구 · 도토리/🌰/acorn 잔존 0 · 현금 결제 UI 0 · 서버/유료 API 0
//  ⑧ 손맛 연출 — canvas-confetti(ISC) 쌀알 팡 · 숨쉬기/점프/벚꽃잎/뿅! CSS 모션 · Web Audio 무료 효과음 + 🔊/🔇
//  ⑨ 배선 — 라우트 2개 · 홈/마이페이지 진입 카드 · 바이럴 CTA · fabVisibility · p30 10개 언어 · SW malmunclick-v1.1.95+
//  ⑩ v1.1.96 산책·터치 이동 — 이소메트릭 바닥 좌표(clamp) · 아장아장 걷기 · 도착 흔들흔들+발먼지 · 5~8초 자동 산책
//     소품 디테일 모션 — 라면 김 3줄 · 시바 Zzz/숨쉬기 · 조명 glow · 화분 살랑 · 태극기 팔랑 · 벚꽃잎 9장 · reduced-motion

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MINIROOM_PROPS,
  MINIROOM_PROP_MAP,
  MINIROOM_FRIENDS,
  MINIROOM_FRIEND_MAP,
  MINIROOM_PRESETS,
  MINIROOM_CHEER_CHIPS,
  MINIROOM_EARN_METHODS,
  MINIROOM_WELCOME_OWNED,
} from "../src/data/miniroomData.js";
import { MINIROOM_QUIZZES } from "../src/data/miniroomQuiz.js";
import * as MR from "../src/lib/miniroom.js";
import * as EscapeBank from "../src/data/koreanEscapeQuestions.js";
import * as EscapeExtra from "../src/data/koreanEscapeQuestionsExtra.js";
import { P30_TRANSLATIONS, P30_LANG_ORDER } from "../src/i18n/p30-visitor-catch-translations.js";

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

/* ① 픽셀 아트 에셋 */
{
  const dir = "public/miniroom";
  const files = fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)) : [];
  const want = ["room-empty.png", "char-hanbok.png", "char-hoodie.png", ...MINIROOM_PROPS.map((p) => p.img)];
  ok("① 에셋 11장(빈 방·미니미 2종·소품 8종) 모두 존재", want.every((f) => files.includes(f)), want.filter((f) => !files.includes(f)).join(","));
  let total = 0;
  for (const f of want) {
    if (!files.includes(f)) continue;
    const buf = fs.readFileSync(path.join(ROOT, dir, f));
    total += buf.length;
    ok(`① ${f} PNG 시그니처`, buf.length > 2000 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47, `${buf.length}B`);
  }
  ok("① public/miniroom 총 용량 1.5MB 미만(정적 에셋 · 학생 1,000명도 추가 비용 ₩0)", total < 1.5 * 1024 * 1024, `${Math.round(total / 1024)}KB`);
}

/* ② 소품 상점 카탈로그 */
{
  ok("② 소품 8종", MINIROOM_PROPS.length === 8, String(MINIROOM_PROPS.length));
  ok("② 소품 id 중복 0", new Set(MINIROOM_PROPS.map((p) => p.id)).size === 8);
  ok("② 가격 0~50🍚 범위", MINIROOM_PROPS.every((p) => Number.isFinite(p.price) && p.price >= 0 && p.price <= 50));
  ok("② 무료 소품 1종 이상(화분 0🍚)", MINIROOM_PROPS.some((p) => p.price === 0));
  ok("② 모든 소품 이름·영문명·이미지·기본 위치", MINIROOM_PROPS.every((p) => p.name && p.nameEn && p.img && p.def && Number.isFinite(p.def.x) && Number.isFinite(p.def.y)));
  ok("② 말풍선 프리셋 6종 · 응원 칩 3종", MINIROOM_PRESETS.length === 6 && MINIROOM_CHEER_CHIPS.length === 3 && MINIROOM_CHEER_CHIPS.every(Boolean));
  ok("② 웰컴 키트 소품은 모두 카탈로그에 있다", MINIROOM_WELCOME_OWNED.every((id) => Boolean(MINIROOM_PROP_MAP[id])));
  ok("② 적립 방법 6가지 — 게임·출석·읽기·입트임·연속3일·1문제 (+10/+20/+15/+20/+30/+10)",
    MINIROOM_EARN_METHODS.length === 6 &&
      ["game", "attend", "read", "drill", "streak3", "quiz"].every((id) => MINIROOM_EARN_METHODS.some((m) => m.id === id)) &&
      MINIROOM_EARN_METHODS.find((m) => m.id === "game").amount === 10 &&
      MINIROOM_EARN_METHODS.find((m) => m.id === "attend").amount === 20 &&
      MINIROOM_EARN_METHODS.find((m) => m.id === "read").amount === 15 &&
      MINIROOM_EARN_METHODS.find((m) => m.id === "drill").amount === 20 &&
      MINIROOM_EARN_METHODS.find((m) => m.id === "streak3").amount === 30 &&
      MINIROOM_EARN_METHODS.find((m) => m.id === "quiz").amount === 10);
}

/* ③ 익명 친구 방 23곳 — 개인정보 0 */
{
  ok("③ 친구 방 23곳", MINIROOM_FRIENDS.length === 23, String(MINIROOM_FRIENDS.length));
  ok("③ id 중복 0", new Set(MINIROOM_FRIENDS.map((f) => f.id)).size === 23);
  const JSONALL = JSON.stringify(MINIROOM_FRIENDS);
  ok("③ 이메일 0", !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(JSONALL));
  ok("③ 전화번호 0", !/(\+?\d[\d\s-]{8,})/.test(JSONALL));
  ok("③ 생년월일(19xx/20xx-xx-xx) 0", !/\b(19|20)\d{2}[-./]\d{1,2}[-./]\d{1,2}\b/.test(JSONALL));
  ok("③ 이름은 익명 표기(앞글자+성 이니셜 또는 이름만 · 2단어 이하·짧음)", MINIROOM_FRIENDS.every((f) => f.name.split(/\s+/).length <= 2 && f.name.length <= 14));
  ok("③ 국기 이모지 전부 있음", MINIROOM_FRIENDS.every((f) => /\p{Regional_Indicator}{2}/u.test(f.flag)));
  ok("③ 캐릭터·대표 소품·배치 소품 전부 유효", MINIROOM_FRIENDS.every((f) => ["char-hanbok", "char-hoodie"].includes(f.char) && MINIROOM_PROP_MAP[f.mainProp] && f.placed.length >= 2 && f.placed.every((p) => MINIROOM_PROP_MAP[p.id])));
  ok("③ 쌀알·판수·TODAY·TOTAL·박수 숫자 유효", MINIROOM_FRIENDS.every((f) => f.rice >= 0 && f.games >= 0 && f.today >= 0 && f.total >= f.today && f.cheers >= 0));
  ok("③ 방명록 씨앗도 익명 표기(이메일·전화 없음)", MINIROOM_FRIENDS.every((f) => f.guestSeeds.every((g) => g.name && g.text && !/@/.test(g.name + g.text))));
  ok("③ friend map 조회", MINIROOM_FRIEND_MAP.george && MINIROOM_FRIEND_MAP.george.name === "George S.");
}

/* ④ 미니 퀴즈 10문항 — 원본 문제은행과 대조 */
{
  const collect = (mod) => {
    const out = [];
    for (const v of Object.values(mod)) {
      if (Array.isArray(v) && v.length && v[0] && typeof v[0] === "object" && "q" in v[0]) out.push(...v);
    }
    return out;
  };
  const bank = new Map([...collect(EscapeBank), ...collect(EscapeExtra)].map((q) => [q.id, q]));
  ok("④ 미니 퀴즈 10문항", MINIROOM_QUIZZES.length === 10, String(MINIROOM_QUIZZES.length));
  ok("④ id 중복 0", new Set(MINIROOM_QUIZZES.map((q) => q.id)).size === 10);
  for (const q of MINIROOM_QUIZZES) {
    const o = bank.get(q.id);
    ok(`④ ${q.id} 원본 문제은행에 존재`, Boolean(o));
    if (!o) continue;
    ok(`④ ${q.id} 문항 일치`, q.q === o.q, `${q.q} ≠ ${o.q}`);
    ok(`④ ${q.id} 보기 4개 일치`, Array.isArray(q.options) && q.options.length === 4 && q.options.join("|") === o.options.join("|"));
    ok(`④ ${q.id} 정답 일치·보기 안에 정확히 1개`, q.answer === o.answer && q.options.filter((x) => x === q.answer).length === 1);
    ok(`④ ${q.id} 해설 일치`, q.why === o.why && q.why.length > 0);
    ok(`④ ${q.id} 레벨 일치`, q.level === o.level);
  }
}

/* ⑤ 레벨 5단계 + 게이지 */
{
  const L = MR.MINIROOM_LEVELS;
  ok("⑤ 레벨 5단계 이름 — 새싹·도전자·대화러·유창러·한국어 도사", L.map((l) => l.name).join(",") === "새싹,도전자,대화러,유창러,한국어 도사", L.map((l) => l.name).join(","));
  const l1 = MR.levelFor(0);
  ok("⑤ 0🍚 → Lv.1 새싹 0% 남은 100", l1.level === 1 && l1.label === "Lv.1 새싹" && l1.pct === 0 && l1.remain === 100 && !l1.isMax);
  const l1b = MR.levelFor(30);
  ok("⑤ 30🍚 → Lv.1 새싹 30% 남은 70", l1b.level === 1 && l1b.pct === 30 && l1b.remain === 70);
  const l2 = MR.levelFor(100);
  ok("⑤ 100🍚 → Lv.2 도전자 0% 남은 150", l2.level === 2 && l2.label === "Lv.2 도전자" && l2.pct === 0 && l2.remain === 150);
  ok("⑤ 250🍚 → Lv.3 대화러", MR.levelFor(250).level === 3 && MR.levelFor(250).label === "Lv.3 대화러");
  ok("⑤ 500🍚 → Lv.4 유창러", MR.levelFor(500).level === 4 && MR.levelFor(500).label === "Lv.4 유창러");
  const l5 = MR.levelFor(900);
  ok("⑤ 900🍚 → Lv.5 한국어 도사 MAX 100%", l5.level === 5 && l5.label === "Lv.5 한국어 도사" && l5.isMax && l5.pct === 100 && l5.remain === 0);
  ok("⑤ 2000🍚 도 MAX 유지", MR.levelFor(2000).isMax && MR.levelFor(2000).pct === 100);
  ok("⑤ 음수/NaN 방어", MR.levelFor(-5).level === 1 && MR.levelFor("abc").level === 1);
}

/* ⑥ 쌀알 순수 로직 */
{
  const s0 = MR.defaultState();
  ok("⑥ 기본 상태 — 쌀알 30 · 누적 30 · 웰컴 소품 3개", s0.rice === 30 && s0.lifetime === 30 && s0.owned.length === 3 && s0.placed.length === 3);
  ok("⑥ 기본 말풍선 프리셋 0", s0.message === MINIROOM_PRESETS[0]);

  // 출석
  const a1 = MR.claimAttendance(s0, "2027-01-01");
  ok("⑥ 출석 1일차 +20🍚 · 연속 1", a1.ok && a1.bonus === 20 && a1.streak === 1 && a1.state.rice === 50 && a1.state.lifetime === 50);
  const a1b = MR.claimAttendance(a1.state, "2027-01-01");
  ok("⑥ 같은 날 두 번째 출석 거부", a1b.ok === false && a1b.reason === "done" && a1b.state.rice === 50);
  const a2 = MR.claimAttendance(a1.state, "2027-01-02");
  ok("⑥ 다음 날 연속 2일 +20🍚", a2.ok && a2.streak === 2 && a2.bonus === 20 && a2.state.rice === 70);
  const a3 = MR.claimAttendance(a2.state, "2027-01-03");
  ok("⑥ 연속 3일 +20 + 보너스 +30 = +50🍚", a3.ok && a3.streak === 3 && a3.streakBonus === 30 && a3.bonus === 50 && a3.state.rice === 120);
  const a4 = MR.claimAttendance(a3.state, "2027-01-05");
  ok("⑥ 하루 건너뛰면 연속 1로 초기화", a4.ok && a4.streak === 1 && a4.bonus === 20);
  ok("⑥ prevDayKey 월 경계", MR.prevDayKey("2027-01-01") === "2026-12-31" && MR.prevDayKey("2027-03-01") === "2027-02-28");

  // 퀴즈
  let qs = s0;
  for (let i = 0; i < 5; i += 1) {
    const r = MR.answerQuiz(qs, "2027-01-01");
    ok(`⑥ 퀴즈 ${i + 1}번째 정답 +10🍚`, r.ok && r.reward === 10);
    qs = r.state;
  }
  ok("⑥ 퀴즈 5번 정답 후 쌀알 30+50=80", qs.rice === 80 && qs.lifetime === 80);
  const q6 = MR.answerQuiz(qs, "2027-01-01");
  ok("⑥ 하루 5번 초과 거부(limit)", q6.ok === false && q6.reason === "limit" && q6.state.rice === 80);
  ok("⑥ quizStatus — 오늘 5/5 남은 0", MR.quizStatus(qs, "2027-01-01").left === 0);
  ok("⑥ 다음 날 다시 5번 가능", MR.quizStatus(qs, "2027-01-02").left === 5 && MR.answerQuiz(qs, "2027-01-02").ok === true);

  // 소품 구매
  const b1 = MR.buyProp(s0, "flag");
  ok("⑥ 태국기(15🍚) 구매 — 잔액 15 · owned/placed 추가 · 누적 점수 그대로", b1.ok && b1.state.rice === 15 && b1.state.lifetime === 30 && b1.state.owned.includes("flag") && b1.state.placed.filter((p) => p.id === "flag").length === 1);
  const bCoffee = MR.buyProp(s0, "coffee");
  ok("⑥ 커피(15🍚) 구매 — 잔액 15 · 방에 배치됨", bCoffee.ok && bCoffee.state.rice === 15 && bCoffee.state.placed.some((p) => p.id === "coffee"));
  const bPoor = MR.buyProp(s0, "bookshelf");
  ok("⑥ 책장(50🍚) 쌀알 부족 거부", bPoor.ok === false && bPoor.reason === "poor" && bPoor.state.rice === 30);
  ok("⑥ 이미 보유한 소품 재구매 거부", MR.buyProp(s0, "ramen").reason === "owned");
  ok("⑥ 없는 소품 거부", MR.buyProp(s0, "nope").reason === "unknown");
  ok("⑥ 구매는 원본 상태를 바꾸지 않는다(불변)", s0.rice === 30 && s0.owned.length === 3);

  // 배치/이동/맨 앞
  const t1 = MR.togglePlacement(s0, "ramen");
  ok("⑥ 보유 소품 빼기", t1.ok && t1.placed === false && !t1.state.placed.some((p) => p.id === "ramen"));
  const t2 = MR.togglePlacement(t1.state, "ramen");
  ok("⑥ 다시 놓기(기본 위치)", t2.ok && t2.placed === true && t2.state.placed.some((p) => p.id === "ramen" && p.x === 33 && p.y === 77));
  ok("⑥ 미보유 소품 놓기 거부", MR.togglePlacement(s0, "shiba").ok === false);
  const mv = MR.moveProp(s0, "ramen", 999, -50);
  // v2.0.0 — 직사각형 clamp → 등각 마름모 바닥 안쪽 clamp (화분 위·벽 위로 붕 뜨지 않는다)
  const mvClamp = MR.clampPropToFloor(999, -50);
  ok("⑥ moveProp 무대 밖으로 못 나감(바닥 마름모 안쪽 clamp)", mv.placed.find((p) => p.id === "ramen").x === mvClamp.x && mv.placed.find((p) => p.id === "ramen").y === mvClamp.y && MR.miniroomFloorCoord(mvClamp.x, mvClamp.y).s <= 1.021 && MR.miniroomFloorCoord(mvClamp.x, mvClamp.y).t <= 1.021);
  const mv2 = MR.moveProp(s0, "ramen", "abc", undefined);
  ok("⑥ moveProp 잘못된 값 방어", Number.isFinite(mv2.placed.find((p) => p.id === "ramen").x));
  const front = MR.bringPropToFront(s0, "plant");
  ok("⑥ 맨 앞으로 → placed 맨 뒤", front.placed[front.placed.length - 1].id === "plant");

  // 말풍선 · 미니미
  const longMsg = "가나다라마바사아자차카타파하가나다라마바사아자차";
  const m1 = MR.setMiniroomMessage(s0, longMsg);
  ok("⑥ 말풍선 20자 제한", Array.from(m1.message).length === 20 && longMsg.startsWith(m1.message));
  ok("⑥ 미니미 한복↔후드티", MR.setMiniroomChar(s0, "char-hoodie").char === "char-hoodie" && MR.setMiniroomChar(s0, "bad").char === "char-hanbok");

  // 방명록 · 응원
  ok("⑥ 빈 방명록 거부", MR.addGuestbookEntry(s0, "me", "   ").ok === false);
  const g1 = MR.addGuestbookEntry(s0, "me", "화이팅!");
  ok("⑥ 방명록 1줄 작성", g1.ok && g1.state.guestbooks.me.length === 1 && g1.state.guestbooks.me[0].name === "나" && g1.state.guestbooks.me[0].text === "화이팅!");
  let gs = g1.state;
  for (let i = 0; i < 35; i += 1) gs = MR.addGuestbookEntry(gs, "me", `응원 ${i}`).state;
  ok("⑥ 방명록 방별 30개 제한", gs.guestbooks.me.length === 30);
  ok("⑥ 방명록 40자 제한", Array.from(MR.addGuestbookEntry(s0, "me", "가".repeat(80)).entry.text).length === 40);
  const ch1 = MR.addCheer(s0, "george");
  const ch2 = MR.addCheer(ch1.state, "george");
  ok("⑥ 응원 박수 카운트 누적", MR.cheerCountFor(ch2.state, "george", 18) === 20 && MR.cheerCountFor(s0, "george", 18) === 18);
  ok("⑥ 방별로 분리된 방명록", MR.addGuestbookEntry(s0, "george", "안녕").state.guestbooks.me === undefined);
  ok("⑥ guestbookEntriesFor — 내 글 + 씨앗 순서", MR.guestbookEntriesFor(g1.state, "me", [{ name: "Hera 🇲🇲", text: "방 예뻐요!", min: 25 }]).length === 2);

  // normalize · storage
  const broken = MR.normalizeState({ rice: -5, owned: ["ramen", "ramen", "bad"], placed: [{ id: "nope" }, { id: "ramen", x: 999, y: -3 }], message: "가".repeat(40), char: "bad", guestbooks: null });
  ok("⑥ 깨진 저장값 방어 — 음수 쌀알 0 · 소품 정리 · 위치 clamp · 메시지 20자 · 캐릭터 기본", broken.rice === 0 && broken.owned.join(",") === "ramen" && broken.placed.length === 1 && Math.abs(broken.placed[0].x - MR.clampPropToFloor(999, -3).x) < 0.01 && Math.abs(broken.placed[0].y - MR.clampPropToFloor(999, -3).y) < 0.01 && Math.abs(broken.placed[0].x - 95) > 1 && Array.from(broken.message).length === 20 && broken.char === "char-hanbok");
  ok("⑥ normalizeState(null/문자) 기본 상태", MR.normalizeState(null).rice === 30 && MR.normalizeState("x").rice === 30);
  const mem = new Map();
  const fakeStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  const saved = MR.saveMiniroomState(g1.state, fakeStorage);
  const loaded = MR.loadMiniroomState(fakeStorage);
  ok("⑥ 저장 → 복원 라운드트립", saved && loaded.rice === g1.state.rice && loaded.message === g1.state.message && loaded.guestbooks.me.length === 1 && loaded.owned.join(",") === g1.state.owned.join(","));
  ok("⑥ 저장소 없음/깨진 JSON 방어", MR.loadMiniroomState({ getItem: () => "{broken" }).rice === 30 && MR.loadMiniroomState({ getItem: () => null }).rice === 30);
  ok("⑥ 미루기 방문 기록 중복 0", MR.markVisited(MR.markVisited(s0, "george"), "george").visited.length === 1);
}

/* ⑦ 비현금 안전 원칙 · 개인정보 · 서버 0 */
{
  ok("⑦ 쌀알 안전 문구 정확히", MR.RICE_SAFETY_LINE === "쌀알 🍚은 방 꾸미기·뱃지 전용 무료 포인트이며 현금·상품권으로 전환되지 않습니다.");
  ok("⑦ 쌀알 안전 문구 EN 정확히", MR.RICE_SAFETY_LINE_EN === "Rice points are free in-app points for room items only and have no cash value.");
  const files = {
    "pages/MiniRoomPage.jsx": src("pages/MiniRoomPage.jsx"),
    "data/miniroomData.js": src("data/miniroomData.js"),
    "data/miniroomQuiz.js": src("data/miniroomQuiz.js"),
    "lib/miniroom.js": src("lib/miniroom.js"),
    "lib/miniroomSfx.js": src("lib/miniroomSfx.js"),
    "components/miniroom/MiniRoomStage.jsx": src("components/miniroom/MiniRoomStage.jsx"),
    "components/miniroom/MiniRoomSheet.jsx": src("components/miniroom/MiniRoomSheet.jsx"),
    "components/miniroom/MiniRoomShopSheet.jsx": src("components/miniroom/MiniRoomShopSheet.jsx"),
    "components/miniroom/MiniRoomEarnSheet.jsx": src("components/miniroom/MiniRoomEarnSheet.jsx"),
    "components/miniroom/MiniRoomQuizSheet.jsx": src("components/miniroom/MiniRoomQuizSheet.jsx"),
    "components/miniroom/MiniRoomGuestbookSheet.jsx": src("components/miniroom/MiniRoomGuestbookSheet.jsx"),
    "components/miniroom/MiniRoomFriendsSheet.jsx": src("components/miniroom/MiniRoomFriendsSheet.jsx"),
    "components/miniroom/MiniRoomMessageSheet.jsx": src("components/miniroom/MiniRoomMessageSheet.jsx"),
    "components/student/MiniRoomEntryCard.jsx": src("components/student/MiniRoomEntryCard.jsx"),
  };
  const staleWord = Object.entries(files).filter(([, v]) => /도토리|🌰|acorn/i.test(v)).map(([k]) => k);
  ok("⑦ 도토리/🌰/acorn 잔존 0 (미니룸 코드 전체)", staleWord.length === 0, staleWord.join(","));
  const joined = Object.values(files).join("\n");
  ok("⑦ 현금 결제·구독·환전 UI 0 (stripe·checkout·결제·구독·환전·상품권 구매 없음)", !/stripe|checkout|결제하기|구독하기|충전하기|환전하기/i.test(joined) && !/priceKRW|원 결제/.test(joined));
  ok("⑦ 서버 호출 0 — Firestore·유료 API·fetch 없음(체험 모드 localStorage)", !/firebase|firestore|setDoc\(|addDoc\(|getDocs\(|collection\(|generativelanguage|openai|gemini|fetch\(/i.test(joined));
  ok("⑦ 상점 하단 안전 문구 배선", files["components/miniroom/MiniRoomShopSheet.jsx"].includes("RICE_SAFETY_LINE") && files["components/miniroom/MiniRoomShopSheet.jsx"].includes("data-testid=\"rice-safety-line\""));
  ok("⑦ 적립 시트 안전 문구 배선", files["components/miniroom/MiniRoomEarnSheet.jsx"].includes("RICE_SAFETY_LINE") && files["components/miniroom/MiniRoomEarnSheet.jsx"].includes("data-testid=\"rice-safety-line-earn\""));
  ok("⑦ 하단 고지 한 줄 (무료 체험 모드 · 현금·상품권 전환 불가)", files["pages/MiniRoomPage.jsx"].includes("현금·상품권으로 전환되지 않아요"));
  // 흔적 검사: 미니룸 경로에 이메일·전화가 하드코딩되지 않았다
  ok("⑦ 미니룸 코드에 이메일·전화번호 하드코딩 0", !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(joined.replace(/[\w.+-]+@[\w-]+\.\w+/g, (m) => (/malmunclick|example/.test(m) ? "" : m))) && !/010-\d{4}-\d{4}/.test(joined));
}

/* ⑧ 손맛 연출 · 모션 · 효과음 */
{
  const PAGE = src("pages/MiniRoomPage.jsx");
  const STAGE = src("components/miniroom/MiniRoomStage.jsx");
  const SFX = src("lib/miniroomSfx.js");
  const CF = src("lib/confetti.js");
  ok("⑧ confetti(ISC) 미니룸 축하 함수 4종 export", ["celebrateMiniroomQuiz", "celebrateMiniroomBuy", "celebrateMiniroomCheer", "celebrateMiniroomLevelUp"].every((fn) => CF.includes(`export function ${fn}`)));
  ok("⑧ 쌀알 🍚 모양 파티클(shapeFromText)", CF.includes("shapeFromText({ text: \"🍚\""));
  ok("⑧ 페이지가 정답·구매·응원·레벨업에 폭죽 호출", ["celebrateMiniroomQuiz()", "celebrateMiniroomBuy()", "celebrateMiniroomCheer()", "celebrateMiniroomLevelUp()"].every((c) => PAGE.includes(c)));
  ok("⑧ 미니룸 축하 캔버스가 시트 위로(boostLayer)", CF.includes("function boostLayer") && CF.includes("2147483300"));
  ok("⑧ CSS 모션 키프레임 — 숨쉬기·점프·뿅·벚꽃잎·하트·팝", ["kcfMrBreathe", "kcfMrJump", "kcfMrPopIn", "kcfMrPetal", "kcfMrHeart", "kcfMrPop"].every((k) => PAGE.includes(k)));
  ok("⑧ 동작 줄이기(prefers-reduced-motion) 존중", PAGE.includes("prefers-reduced-motion: reduce") && CF.includes("disableForReducedMotion: true"));
  ok("⑧ 미니미 터치 → 점프 + 하트/음표", STAGE.includes("onCharTap") && STAGE.includes("kcf-mr-jump") && STAGE.includes("kcf-mr-heart") && STAGE.includes("data-testid=\"miniroom-character\""));
  ok("⑧ 창밖 벚꽃잎 CSS 파티클 6개", STAGE.includes("const PETALS") && STAGE.includes("kcf-mr-petal"));
  ok("⑧ 소품 배치 뿅! (freshId → kcf-mr-popin)", STAGE.includes("kcf-mr-popin") && PAGE.includes("setFreshId(propId)"));
  ok("⑧ 소품 드래그 터치 대응(pointer 이벤트 · touch-action none)", STAGE.includes("onPointerDown") && STAGE.includes("onPointerMove") && STAGE.includes("touchAction: \"none\""));
  ok("⑧ Web Audio 무료 효과음 — 외부 음원 파일 0", SFX.includes("AudioContext") && SFX.includes("createOscillator") && SFX.includes("createBuffer") && !/\.mp3|\.wav|\.ogg/.test(SFX));
  ok("⑧ 효과음 종류 — tap/coin/pop/clap/levelup/heart/wrong", ["\"coin\"", "\"pop\"", "\"clap\"", "\"levelup\"", "\"heart\"", "\"wrong\""].every((k) => SFX.includes(k)));
  ok("⑧ 🔊/🔇 음소거 토글 + localStorage 기억", PAGE.includes("data-testid=\"miniroom-sound-toggle\"") && PAGE.includes("toggleSound") && SFX.includes("kcf_miniroom_sound_v1") && SFX.includes("isMiniroomSoundOn"));
  ok("⑧ 사용자 첫 터치 안에서만 AudioContext 생성(자동재생 없음 — 클릭 핸들러에서 playSfx 호출)", PAGE.includes("const sfx = (kind, force = false) => playSfx(kind, force);") && !/useEffect\([^)]*playSfx/.test(PAGE));
}

/* ⑨ 배선 — 라우트 · 진입 카드 · i18n · SW */
{
  const APP = src("App.jsx");
  ok("⑨ 라우트 2개 — /miniroom · /miniroom/:roomId", APP.includes('path="/miniroom"') && APP.includes('path="/miniroom/:roomId"') && APP.includes("const MiniRoomPage = lazy(() => import('@/pages/MiniRoomPage'));"));
  const HERO = src("components/home/VisitorCatchHero.jsx");
  ok("⑨ 홈 [전체 게임·메뉴 보기] 안 🍚 내 픽셀 미니룸 카드 1개", HERO.includes('data-testid="catch-miniroom-card"') && HERO.includes('to="/miniroom"') && HERO.includes('t("p30.catch.miniroomCard")'));
  const heroTop = HERO.slice(HERO.indexOf('data-testid="visitor-catch-hero"'), HERO.indexOf('data-testid="home-more"'));
  ok("⑨ 첫 화면(hero) 초심플 유지 — 미니룸 카드는 접힘 패널 안에만", !heroTop.includes("miniroom"));
  const panel = HERO.slice(HERO.indexOf('data-testid="home-more-panel"'));
  ok("⑨ 미니룸 카드는 접힘 패널 안 · 기존 카드 4개·자격증 띠·children 그대로", panel.includes('catch-miniroom-card') && panel.includes('catch-card-grid') && panel.includes('home-career-strip') && panel.includes("{children}"));
  const DASH = src("pages/StudentDashboard.jsx");
  ok("⑨ 2027 학생 화면 진입 카드 1개", DASH.includes("import MiniRoomEntryCard") && DASH.includes("<MiniRoomEntryCard />"));
  ok("⑨ 학생 진입 카드 → /miniroom", src("components/student/MiniRoomEntryCard.jsx").includes('to="/miniroom"') && src("components/student/MiniRoomEntryCard.jsx").includes('data-testid="student-miniroom-entry"'));
  const P30keys = ["miniroomCard", "miniroomCardSub"];
  ok("⑨ p30 미니룸 카드 문구 10개 언어 채움", P30_LANG_ORDER.every((l) => P30keys.every((k) => String(P30_TRANSLATIONS[l]?.catch?.[k] || "").trim().length > 0)));
  ok("⑨ p30 비한국어 miniroomCard 한글 누출 0", P30_LANG_ORDER.filter((l) => l !== "ko").every((l) => !/[가-힣]/.test(String(P30_TRANSLATIONS[l]?.catch?.miniroomCard || ""))));
  const F = await import("../src/lib/fabVisibility.js");
  ok("⑨ 미니룸에서 떠다니는 상담봇·버그신고 버튼 숨김(하단 버튼 안 가림)", F.shouldHideFabs("/miniroom") === true && F.shouldHideFabs("/miniroom/george") === true && F.shouldHideFabs("/") === false);
  const PAGE = src("pages/MiniRoomPage.jsx");
  ok("⑨ 바이럴 루프 배너 [🎮 나도 내 방 만들기 · 무료] → /games/hangul-roulette (친구 방에서만)", PAGE.includes('data-testid="miniroom-viral-cta"') && PAGE.includes('to="/games/hangul-roulette"') && PAGE.includes("🎮 나도 내 방 만들기 · 무료") && PAGE.includes("!isOwn ?"));
  ok("⑨ 상단 바 — TODAY|TOTAL 카운터 · 쌀알 · 공유 · 레벨 게이지 testid", ["miniroom-counter", "miniroom-rice", "miniroom-share", "miniroom-level-badge", "miniroom-level-gauge"].every((id) => PAGE.includes(`data-testid="${id}"`)));
  ok("⑨ 하단 3큰버튼(상점·방명록·친구방) + ⚡ 1문제 풀고 +10🍚 + 📖 적립 방법", ["miniroom-btn-shop", "miniroom-btn-guestbook", "miniroom-btn-friends", "miniroom-quiz-open", "miniroom-earn-open"].every((id) => PAGE.includes(`data-testid="${id}"`)));
  ok("⑨ 공유 — navigator.share + 링크 복사(shareLink) 재사용", PAGE.includes("shareLink(") && src("components/SiteShareButton.jsx").includes("navigator.share"));
  const SW = read("public/sw.js");
  const m = SW.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑨ SW malmunclick-v1.1.95+ (v2.0.0 포함)", !!m && (Number(m[1]) >= 2 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 95)))), m && m[0]);
  ok("⑨ SW 변경 주석 — 싸이월드 레트로 픽셀 미니룸 · 쌀알 🍚", SW.includes("싸이월드 레트로 픽셀 미니룸") && SW.includes("쌀알"));
  ok("⑨ 기존 라우트 그대로 — /games/hangul-roulette · /login · /my-learning · /recruit-2027 · /support · /reviews", ["/games/hangul-roulette", "/login", "/my-learning", "/recruit-2027", "/support", "/reviews"].every((p) => APP.includes(`path="${p}"`)));
}

/* ⑩ v1.1.96 산책·터치 이동 ─ 소품 디테일 모션 */
{
  const PAGE = src("pages/MiniRoomPage.jsx");
  const STAGE = src("components/miniroom/MiniRoomStage.jsx");
  const SW = read("public/sw.js");
  // 바닥 좌표계 — 시작 위치·산책 목적지·clamp 모두 마름모 안쪽
  const home = MR.MINIROOM_CHAR_HOME;
  ok("⑩ 시작 위치 (47,79) 가 바닥 안쪽", home.x === 47 && home.y === 79 && MR.clampToFloor(home.x, home.y).inside === true);
  const samples = [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88], [0.5, 0.5], [0.2, 0.8]];
  ok("⑩ 바닥 (s,t) ↔ 좌표 왕복 오차 0.2% 미만", samples.every(([s, t]) => {
    const p = MR.miniroomFloorPoint(s, t);
    const c = MR.miniroomFloorCoord(p.x, p.y);
    return Math.abs(c.s - s) < 0.002 && Math.abs(c.t - t) < 0.002;
  }));
  const edge = MR.clampToFloor(2, 99, 0.12);
  ok("⑩ clampToFloor 바닥 밖(2,99) → 안쪽 좌표(t 0.88) · inside=false", edge.t === 0.88 && edge.inside === false, JSON.stringify(edge));
  const inQuad = (p) => {
    const c = MR.miniroomFloorCoord(p.x, p.y);
    return c.s >= 0.115 && c.s <= 0.885 && c.t >= 0.115 && c.t <= 0.885;
  };
  ok("⑩ clamp 결과는 항상 바닥 안전 구역 안", [[47, 79], [50, 50], [95, 80], [5, 60], [49, 95], [60, 70], [20, 80]].every(([x, y]) => inQuad(MR.clampToFloor(x, y))));
  ok("⑩ 벽·창문(30,30)은 바닥 밖 → inside=false (엉뚱하게 안 걸어감)", MR.clampToFloor(30, 30).inside === false);
  ok("⑩ 바닥 한가운데(50,72) 터치는 inside=true", MR.clampToFloor(50, 72).inside === true);
  const wt = [0, 0.25, 0.5, 0.75, 0.999].map((v) => MR.miniroomWalkTarget(() => v));
  ok("⑩ 자동 산책 목적지 5개 모두 바닥 안전 구역", wt.every(inQuad) && new Set(wt.map((p) => `${p.x},${p.y}`)).size === 5);
  ok("⑩ 산책 주기 5~8초", MR.MINIROOM_WALK_EVERY_MIN === 5000 && MR.MINIROOM_WALK_EVERY_MAX === 8000);
  ok("⑩ 없는 값도 바닥 안쪽 좌표로 방어", inQuad(MR.clampToFloor("abc", undefined)) && inQuad(MR.clampToFloor(NaN, NaN)));
  // Stage 배선
  ok("⑩ 바닥 터치 → clampToFloor → walkTo (rAF 보간)", STAGE.includes("clampToFloor(p.x, p.y)") && STAGE.includes("walkTo(spot)") && STAGE.includes("requestAnimationFrame(step)"));
  ok("⑩ v1.1.98 걷기 스프라이트 — 방향 판정 + 걷기 4프레임 + 발밑 접지 그림자", STAGE.includes("kcf-mr-walk") && STAGE.includes("applySpriteFrame") && STAGE.includes("dirFromVector") && STAGE.includes("walkColAt") && STAGE.includes("data-testid=\"miniroom-shadow\"") && STAGE.includes("kcf-mr-sprite"));
  ok("⑩ 도착 흔들흔들 + 발먼지 3개", STAGE.includes("kcf-mr-wiggle") && STAGE.includes('data-testid="miniroom-puff"') && PAGE.includes("kcfMrPuff"));
  ok("⑩ 5~8초 자동 산책 타이머", STAGE.includes("MINIROOM_WALK_EVERY_MIN + Math.random() * (MINIROOM_WALK_EVERY_MAX - MINIROOM_WALK_EVERY_MIN)") && STAGE.includes("miniroomWalkTarget()"));
  ok("⑩ 자동 산책 목적지는 지금 자리에서 10% 이상 떨어진 곳(제자리 셀 스텝 방지)", STAGE.includes("Math.hypot(target.x - posRef.current.x, target.y - posRef.current.y) < 10"));
  ok("⑩ 소품 드래그 중에는 걷기 트리거 분리", STAGE.includes("if (dragRef.current) return;") && STAGE.includes('e.target?.dataset?.roombg === "1"'));
  ok("⑩ 미니미 터치 → 점프 + 하트/음표 + 「반가워요!」 미니 팝", STAGE.includes("kcf-mr-jump") && STAGE.includes("kcf-mr-heart") && STAGE.includes("반가워요!") && STAGE.includes('data-testid="miniroom-greet"'));
  ok("⑩ 말풍선이 미니미를 따라다님 + 화면 밖 잘림 방지 clamp", STAGE.includes("bubbleRef") && STAGE.includes("BUBBLE_MIN_X") && STAGE.includes("BUBBLE_MAX_X") && STAGE.includes("paintChar"));
  ok("⑩ 동작 줄이기에서 걷기·자동 산책 멈춤", STAGE.includes("prefers-reduced-motion: reduce") && STAGE.includes("reducedRef.current"));
  // 소품별 살아있는 디테일
  ok("⑩ 라면 김 파티클 3줄", STAGE.includes('data-testid="miniroom-steam"') && STAGE.includes("kcf-mr-steam") && PAGE.includes("kcfMrSteam") && STAGE.includes("[0, 1, 2].map"));
  ok("⑩ 자는 시바 Zzz + 숨쉬기", STAGE.includes('data-testid="miniroom-zzz"') && STAGE.includes("kcf-mr-zzz") && STAGE.includes("kcf-mr-shiba") && PAGE.includes("kcfMrZzz") && PAGE.includes("kcfMrShiba"));
  ok("⑩ 스탠드 조명 glow pulse", STAGE.includes('data-testid="miniroom-lamp-glow"') && STAGE.includes("kcf-mr-glow") && PAGE.includes("kcfMrGlow"));
  ok("⑩ 화분 살랑 + 태극기 팔랑", STAGE.includes("kcf-mr-sway") && STAGE.includes("kcf-mr-wave") && PAGE.includes("kcfMrSway") && PAGE.includes("kcfMrWave"));
  ok("⑩ 창밖 벚꽃잎 9장(살짝 풍성하게)", (STAGE.match(/left: \d+, size: \d+, dur:/g) || []).length >= 9);
  ok("⑩ 새 모션 키프레임 전부 prefers-reduced-motion 에 포함", ["kcf-mr-walk", "kcf-mr-wiggle", "kcf-mr-puff", "kcf-mr-greet", "kcf-mr-steam", "kcf-mr-zzz", "kcf-mr-glow", "kcf-mr-sway", "kcf-mr-wave", "kcf-mr-shiba"].every((c) => PAGE.slice(PAGE.indexOf("@media (prefers-reduced-motion: reduce)")).includes(c)));
  ok("⑩ 기존 미니미 숨쉬기·점프·하트 유지", PAGE.includes("kcfMrBreathe") && PAGE.includes("kcfMrJump") && PAGE.includes("kcfMrHeart") && STAGE.includes('data-testid="miniroom-character"'));
  ok("⑩ 하단 힌트 문구 — 바닥을 톡 치면 미니미가 걸어가요! · 소품은 끌어다 놓기 👣", PAGE.includes("바닥을 톡 치면 미니미가 걸어가요! · 소품은 끌어다 놓기 👣"));
  const m96 = SW.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑩ SW malmunclick-v1.1.96+ (v2.0.0 포함)", !!m96 && (Number(m96[1]) >= 2 || (Number(m96[1]) === 1 && (Number(m96[2]) > 1 || (Number(m96[2]) === 1 && Number(m96[3]) >= 96)))), m96 && m96[0]);
  ok("⑩ SW 변경 주석 — v1.1.96 미니미 산책·모션 업그레이드", SW.includes("(v1.1.96)") && SW.includes("미니미 산책"));
}

if (fails.length) {
  console.log(`\n🍚 싸이월드 레트로 픽셀 미니룸 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🍚 싸이월드 레트로 픽셀 미니룸 회귀 테스트: ${pass}/${pass} PASS`);

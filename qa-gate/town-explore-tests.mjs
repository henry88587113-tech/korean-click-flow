// 2027-01-02 🏪 미니 서울 v1.3.2 회귀 테스트 — 실내 7곳 자유 탐험(물건·시설 터치 학습) + 질문 탭 좌우 스크롤 + 상단 바 잘림 수리
//   node qa-gate/town-explore-tests.mjs
//
//  ① 질문 탭 확장 — 편의점·카페·병원·강아지샵·소품가게 3→8 · 은행·학교 0→7 · 모든 문항 제목·힌트·NPC 대사·모범 문장·응답·보기 3개(정답 1개)
//  ② v1.2.1 깐깐 채점 그대로 — 모범 문장·대체 표현(alts)은 통과(일치율 75%+) · 오답 보기는 실패 · 신뢰도 0.55 미만은 unclear(차감 0)
//  ③ 자유 탐험 핫스팟 — 7곳 모두 6개 이상 · 좌표 0~100% · 서로 겹치지 않음 · 핫스팟 문장도 75% 채점 통과
//  ④ cover 상자 계산 — 390×844·390×680·360×640 어느 화면에서도 그림 좌표가 물건 위치에 그대로 얹힌다
//  ⑤ 🍚 보상 — 물건마다 하루 1번 +5(연습 무제한) · 날짜가 바뀌면 다시 · 0 아래로 안 내려감 · 저장 하위 호환
//  ⑥ 배선 — TownRoleplay/TownShopPanel/TownPage 가 공통 TownExploreOverlay 를 쓰고, 상단 바는 흐름(relative) 배치 + 문서 스크롤 잠금
//  ⑦ 학교 교실 그림(full-school.jpg · 9:16 · 코드 드로잉 ₩0) + SW 캐시 malmunclick-v1.3.2

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TOWN_BUILDINGS } from "../src/data/townData.js";
import * as T from "../src/lib/town.js";
import * as MR from "../src/lib/miniroom.js";
import * as X from "../src/lib/townExplore.js";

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

const SPACES = ["conv", "cafe", "bank", "hospital", "school", "petshop", "propstore"];
const HOTSPOT_MIN = { conv: 6, cafe: 6, bank: 6, hospital: 6, school: 6, petshop: 6, propstore: 6 };

const jpgSize = (file) => {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i < b.length - 9) {
    if (b[i] !== 0xff) break;
    const m = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (m === 0xc0 || m === 0xc1 || m === 0xc2) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), bytes: b.length };
    i += 2 + len;
  }
  return null;
};

/* ① 질문 탭 확장 — 실내 7곳 6~8개 실전 한국어 시나리오 */
{
  for (const id of SPACES) {
    const b = TOWN_BUILDINGS[id];
    const n = Array.isArray(b.scenarios) ? b.scenarios.length : 0;
    ok(`① ${id} — 질문(시나리오) 6~8개`, n >= 6 && n <= 8, String(n));
    ok(`① ${id} — 상황 id 중복 0`, new Set(b.scenarios.map((s) => s.id)).size === n);
    ok(`① ${id} — NPC 이름·이모지·첫 인사`, Boolean(b.npcName && b.npcEmoji && b.greet));
    for (const sc of b.scenarios) {
      ok(`① ${id}/${sc.id} — 제목·힌트·NPC 대사·모범 문장·응답 채움`, Boolean(sc.title && sc.hint && sc.npc && sc.model && sc.reply));
      ok(`① ${id}/${sc.id} — 채점 규칙(핵심 표현) 있음`, Array.isArray(sc.rules) && sc.rules.length >= 1 && sc.rules.every((r) => Array.isArray(r) && r.length >= 1 && r.every((g) => Array.isArray(g) && g.length >= 1)));
      ok(`① ${id}/${sc.id} — 보기 3개 · 정답 보기 정확히 1개`, Array.isArray(sc.choices) && sc.choices.length === 3 && sc.choices.filter((c) => c.ok).length === 1);
    }
  }
  // v1.3.2 신규 문항이 실제로 들어갔는지 (브리프 지정 표현)
  const has = (id, text) => TOWN_BUILDINGS[id].scenarios.some((s) => s.model.includes(text));
  ok("① 편의점 — 봉투·젓가락 / 전자레인지 / 매운 정도 / 포인트·영수증 / 1+1 행사", has("conv", "봉투 하나랑 젓가락") && has("conv", "전자레인지에 데워") && has("conv", "많이 매워요") && has("conv", "포인트 적립") && has("conv", "원플러스원"));
  ok("① 카페 — 온도 / 얼음 양 / 디저트 / 와이파이 / 냅킨·리필", has("cafe", "따뜻하게 주세요") && has("cafe", "얼음은 조금만") && has("cafe", "케이크 하나") && has("cafe", "와이파이 비밀번호") && has("cafe", "냅킨 좀"));
  ok("① 병원 — 접수 / 약 먹는 법 / 알레르기 / 진단서 / 다음 예약", has("hospital", "진료 받으러") && has("hospital", "하루에 세 번") && has("hospital", "알레르기가 있어요") && has("hospital", "진단서") && has("hospital", "예약하고 싶어요"));
  ok("① 은행 — 통장 / 환전 / 송금 / 카드 / 비밀번호 / 번호표 / 수수료", has("bank", "통장을 만들고") && has("bank", "환전하고 싶어요") && has("bank", "보내 주세요") && has("bank", "체크카드") && has("bank", "비밀번호를 잊어버렸어요") && has("bank", "번호표는 어디서") && has("bank", "수수료가 얼마예요"));
  ok("① 학교 — 자기소개 / 화장실 / 교실 / 숙제 / 발음 / 쉬는 시간 / 짝꿍", has("school", "저는 민수예요") && has("school", "화장실이 어디예요") && has("school", "2반 교실이 어디예요") && has("school", "숙제가 뭐예요") && has("school", "발음이 맞아요") && has("school", "쉬는 시간은 언제예요") && has("school", "점심 먹을래"));
  ok("① 강아지샵 — 사료 / 알레르기 / 장난감 / 목욕·미용 / 이름", has("petshop", "어떤 사료가 좋아요") && has("petshop", "알레르기 성분") && has("petshop", "장난감 하나 추천") && has("petshop", "목욕은 얼마예요") && has("petshop", "이름이 뭐예요"));
  ok("① 소품가게 — 색상 / 선물 포장 / 교환·환불 / 재고 / 기념품 추천", has("propstore", "다른 색도 있어요") && has("propstore", "선물 포장해 주실") && has("propstore", "교환하고 싶어요") && has("propstore", "재고 있어요") && has("propstore", "기념품으로 뭐가 좋아요"));
  ok("① 기존 3개 문항은 그대로 보존(편의점 삼각김밥·라면 위치·아아 카드 / 카페 주문·사이즈·포장 / 병원 배·머리·열)", TOWN_BUILDINGS.conv.scenarios.slice(0, 3).map((s) => s.id).join(",") === "conv-kimbap,conv-ramen,conv-card" && TOWN_BUILDINGS.cafe.scenarios.slice(0, 3).map((s) => s.id).join(",") === "cafe-order,cafe-size,cafe-here" && TOWN_BUILDINGS.hospital.scenarios.slice(0, 3).map((s) => s.id).join(",") === "hospital-stomach,hospital-head,hospital-fever");
}

/* ② v1.2.1 75% 채점 그대로 — 확장한 모든 문항 검증 */
{
  ok("② 기준 상수 그대로 — 일치율 75% · 신뢰도 0.55", T.TOWN_PASS_SCORE === 75 && T.TOWN_MIN_CONFIDENCE === 0.55);
  let models = 0;
  let alts = 0;
  let wrongs = 0;
  for (const id of SPACES) {
    for (const sc of TOWN_BUILDINGS[id].scenarios) {
      const jm = T.judgeReply(sc, sc.model);
      ok(`② ${id}/${sc.id} — 모범 문장 통과`, jm.ok === true && jm.score >= 75, `${jm.score}%`);
      models += 1;
      for (const a of sc.altModels || []) {
        const ja = T.judgeReply(sc, a);
        ok(`② ${id}/${sc.id} — 대체 표현 통과 “${a}”`, ja.ok === true, `${ja.score}%`);
        alts += 1;
      }
      for (const c of sc.choices) {
        const j = T.judgeReply(sc, c.text);
        ok(`② ${id}/${sc.id} — 보기 판정 일치 “${c.text}”`, j.ok === Boolean(c.ok), `score=${j.score}`);
        if (!c.ok) wrongs += 1;
      }
      const good = sc.choices.find((c) => c.ok);
      const low = T.judgeReply(sc, good.text, { confidence: 0.2 });
      ok(`② ${id}/${sc.id} — 신뢰도 0.2는 unclear(차감 0) 처리`, low.ok === false && low.reason === "unclear", JSON.stringify({ reason: low.reason }));
    }
  }
  ok("② 검증 규모 — 모범 문장 54+ · 대체 표현 80+ · 오답 보기 100+", models >= 54 && alts >= 80 && wrongs >= 100, `${models}/${alts}/${wrongs}`);
}

/* ③ 자유 탐험 핫스팟 — 7곳 6개 이상 · 좌표 · 겹침 · 채점 */
{
  for (const id of SPACES) {
    const b = TOWN_BUILDINGS[id];
    const spots = Array.isArray(b.hotspots) ? b.hotspots : [];
    ok(`③ ${id} — 자유 탐험 핫스팟 ${HOTSPOT_MIN[id]}개 이상`, spots.length >= HOTSPOT_MIN[id], String(spots.length));
    ok(`③ ${id} — 핫스팟 id 중복 0`, new Set(spots.map((s) => s.id)).size === spots.length);
    ok(`③ ${id} — 자유 탐험 안내 한 줄`, Boolean(b.exploreHint && b.exploreHint.length >= 6));
    for (const s of spots) {
      ok(`③ ${id}/${s.id} — 이름·이모지·가격·역할·물어보기·문장·팁 채움`, Boolean(s.name && s.emoji && s.label && s.ask && s.line && s.tip));
      ok(`③ ${id}/${s.id} — 좌표 0~100% 안`, s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100);
      const j = T.judgeReply(X.spotScenario(s), s.line);
      ok(`③ ${id}/${s.id} — 핫스팟 문장 75% 채점 통과 “${s.line}”`, j.ok === true, `${j.score}%`);
      for (const a of s.alts || []) {
        const ja = T.judgeReply(X.spotScenario(s), a);
        ok(`③ ${id}/${s.id} — 대체 표현 통과 “${a}”`, ja.ok === true, `${ja.score}%`);
      }
      ok(`③ ${id}/${s.id} — 핵심 표현(keywords) 있음`, Array.isArray(s.keywords) && s.keywords.length >= 1 && s.keywords.every((g) => Array.isArray(g) && g.length >= 1));
    }
    // 손가락으로 구분 가능 — 두 핫스팟이 5% 이상 떨어져 있다
    let closest = 999;
    for (let i = 0; i < spots.length; i += 1) {
      for (let k = i + 1; k < spots.length; k += 1) {
        const d = Math.hypot(spots[i].x - spots[k].x, spots[i].y - spots[k].y);
        closest = Math.min(closest, d);
      }
    }
    ok(`③ ${id} — 핫스팟끼리 5% 이상 떨어짐(겹침 0)`, closest >= 5, `가장 가까운 거리 ${closest.toFixed(1)}%`);
  }
  ok("③ 편의점 물건 — 컵라면 1,500원 · 호빵 1,800원 · 과자 1,700원 · 음료수 1,600원 · 과일 3,500원", ["1,500원", "1,800원", "1,700원", "1,600원", "3,500원"].every((p) => TOWN_BUILDINGS.conv.hotspots.some((s) => s.label === p)));
  ok("③ 편의점 핫스팟 — 전자레인지(데우기) · 계산대(카드 계산) 포함", TOWN_BUILDINGS.conv.hotspots.some((s) => s.id === "microwave") && TOWN_BUILDINGS.conv.hotspots.some((s) => s.id === "counter"));
  ok("③ 은행·병원·학교는 가격 대신 역할(label)로 안내", ["bank", "hospital", "school"].every((id) => TOWN_BUILDINGS[id].hotspots.every((s) => !/원$/.test(s.label) || /원/.test(s.line))));
}

/* ④ cover 상자 계산 — 화면 비율이 달라도 그림 좌표가 물건 위치에 그대로 */
{
  const cases = [
    [390, 844],
    [390, 680],
    [360, 640],
    [720, 1280],
  ];
  for (const [w, h] of cases) {
    const b = X.coverBox(w, h);
    ok(`④ coverBox ${w}×${h} — 그림이 화면을 꽉 덮는다`, b.width >= w - 0.5 && b.height >= h - 0.5 && Math.abs(b.width / b.height - 720 / 1280) < 1e-6, JSON.stringify(b));
    ok(`④ coverBox ${w}×${h} — 가운데 정렬(좌우·상하 잘림 대칭)`, Math.abs(b.left + b.width / 2 - w / 2) < 0.001 && Math.abs(b.top + b.height / 2 - h / 2) < 0.001);
  }
  const box = X.coverBox(390, 844);
  const center = X.spotScreenPos({ x: 50, y: 50 }, box);
  ok("④ 그림 가운데(50%,50%) = 화면 가운데", Math.abs(center.x - 195) < 0.5 && Math.abs(center.y - 422) < 0.5);
  const left = X.spotScreenPos({ x: 8.93, y: 50 }, box);
  ok("④ 390×844 에서 그림 8.93% 지점이 화면 왼쪽 끝(0px) — 좌우가 잘리는 비율까지 반영", Math.abs(left.x) < 1.5, String(left.x.toFixed(2)));
  ok("④ coverBox(0,0) — 안전한 0 상자(크래시 0)", X.coverBox(0, 0).width === 0 && X.coverBox(null, undefined).height === 0);
}

/* ⑤ 🍚 자유 탐험 보상 — 하루 1번 · 0 아래 없음 · 저장 하위 호환 */
{
  const s0 = MR.defaultState();
  ok("⑤ defaultState — explore { day:null, got:[] } 기본값", s0.explore && s0.explore.day === null && Array.isArray(s0.explore.got) && s0.explore.got.length === 0);
  const key = MR.exploreSpotKey("conv", "ramen-cup");
  ok("⑤ exploreSpotKey — 건물:물건", key === "conv:ramen-cup" && MR.exploreSpotKey("cafe", "cake") === "cafe:cake");
  const today = "2027-01-02";
  const r1 = MR.rewardExploreSpot(s0, today, key, "🏪", "편의점", "컵라면 1,500원");
  ok("⑤ 첫 따라 말하기 — +5🍚 · 잔액·누적 점수 함께 증가", r1.ok === true && r1.amount === 5 && r1.state.rice === s0.rice + 5 && r1.state.lifetime === s0.lifetime + 5);
  ok("⑤ 기록 한 줄 남김(townLog)", Array.isArray(r1.state.townLog) && r1.state.townLog[0].amount === 5 && r1.state.townLog[0].place === "편의점");
  const r2 = MR.rewardExploreSpot(r1.state, today, key, "🏪", "편의점", "컵라면 1,500원");
  ok("⑤ 같은 물건 두 번째 — 보상 없음(done) · 잔액 그대로(중복 적립 0)", r2.ok === false && r2.reason === "done" && r2.state.rice === r1.state.rice);
  const other = MR.rewardExploreSpot(r1.state, today, MR.exploreSpotKey("conv", "bun"), "🏪", "편의점", "호빵 1,800원");
  ok("⑤ 다른 물건은 같은 날에도 +5🍚", other.ok === true && other.state.rice === r1.state.rice + 5);
  const tomorrow = MR.rewardExploreSpot(other.state, "2027-01-03", key, "🏪", "편의점", "컵라면 1,500원");
  ok("⑤ 날짜가 바뀌면 같은 물건도 다시 +5🍚", tomorrow.ok === true && tomorrow.state.rice === other.state.rice + 5 && tomorrow.state.explore.day === "2027-01-03");
  ok("⑤ 오늘 이미 받은 물건 조회 — exploreRewarded", MR.exploreRewarded(tomorrow.state, "2027-01-03", key) === true && MR.exploreRewarded(tomorrow.state, "2027-01-04", key) === false);
  ok("⑤ 쌀알은 0 아래로 내려가지 않는다(차감 함수 그대로)", MR.penalizeTownRoleplay({ ...s0, rice: 3 }, "🏪", "편의점", "x").state.rice === 0);
  const mig = MR.normalizeState({ rice: 40, explore: { day: "2027-01-02", got: ["conv:ramen-cup", "conv:ramen-cup", 42, "x".repeat(99)] } });
  ok("⑤ normalizeState — explore 정리(중복·깨진 값 제거)", mig.explore.day === "2027-01-02" && mig.explore.got.length === 1 && mig.explore.got[0] === "conv:ramen-cup");
  ok("⑤ 옛 세이브(explore 없음) → 기본값 · 크래시 0", MR.normalizeState({ rice: 10, lifetime: 10 }).explore.got.length === 0);
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  MR.saveMiniroomState(r1.state, storage);
  ok("⑤ 저장·불러오기 라운드트립에 explore 포함", MR.loadMiniroomState(storage).explore.got.includes("conv:ramen-cup"));
}

/* ⑥ 배선 — 공통 컴포넌트 · 상단 바 흐름 배치 · 스크롤 잠금 · 탭 */
{
  const RP = src("components/town/TownRoleplay.jsx");
  const SHOP = src("components/town/TownShopPanel.jsx");
  const EXP = src("components/town/TownExploreOverlay.jsx");
  const TOWN = src("pages/TownPage.jsx");
  const LIBX = src("lib/townExplore.js");

  ok("⑥ TownExploreOverlay — 접기 상태 자유 탐험 공통 컴포넌트(핫스팟·학습 카드·마이크)", ["town-explore", "town-explore-stage", "town-explore-card", "town-explore-name", "town-explore-label", "town-explore-line", "town-explore-listen", "town-explore-slow", "town-explore-mic", "town-explore-close", "town-explore-avatar", "town-explore-hint"].every((id) => EXP.includes(`data-testid="${id}"`)) && EXP.includes("TownExploreOverlay"));
  ok("⑥ TownExploreOverlay — 핫스팟 버튼(town-hotspot-<id>) + 반짝임 CSS + 그림 좌표 % 배치", EXP.includes("data-testid={`town-hotspot-${spot.id}`}") && EXP.includes("kcf-spot-halo") && EXP.includes("left: `${spot.x}%`"));
  ok("⑥ TownExploreOverlay — cover 상자 계산으로 그림 위 좌표 정확히(townExplore lib 사용)", EXP.includes('from "@/lib/townExplore"') && EXP.includes("coverBox(r.width, r.height)") && EXP.includes("ResizeObserver"));
  ok("⑥ TownExploreOverlay — 따라 말하기 성공 시 onReward(하루 1번) · 이미 받았으면 연습만", EXP.includes("onReward(spot)") && EXP.includes("오늘 보상은 이미 받았어요") && EXP.includes("🎤 따라 말하기 (+${EXPLORE_REWARD_RICE}🍚)"));
  ok("⑥ TownExploreOverlay — 듣기·0.7배속은 무료 브라우저 음성(speakKorean)만", EXP.includes("speakKorean(active.line, 1)") && EXP.includes("speakKorean(active.line, 0.7)") && !/fetch\(|firebase|openai|gemini/i.test(EXP));
  ok("⑥ lib/townExplore — coverBox·spotScreenPos·spotScenario·spotTooClose 순수 함수", ["coverBox", "spotScreenPos", "spotScenario", "spotTooClose"].every((fn) => LIBX.includes(`export function ${fn}(`)));

  // ① 질문 탭 좌우 가로 스크롤
  ok("⑥ TownRoleplay — 질문 탭 한 줄 가로 스크롤(overflow-x-auto · snap · nowrap)", RP.includes('data-testid="town-scenario-scroll"') && RP.includes("overflow-x-auto") && RP.includes("snap-x") && RP.includes("snap-mandatory") && RP.includes("flex") && RP.includes("shrink-0"));
  ok("⑥ TownRoleplay — 좌우 화살표 힌트(town-scenario-prev/next) + 스크롤 상태 계산", RP.includes('data-testid="town-scenario-prev"') && RP.includes('data-testid="town-scenario-next"') && RP.includes("syncChipNav") && RP.includes("scrollBy({ left: dir"));
  ok("⑥ TownRoleplay — 고른 칩이 화면 밖이면 자동으로 보이게 이동(useLayoutEffect)", RP.includes("useLayoutEffect") && RP.includes("scrollTo({ left:"));
  ok("⑥ TownRoleplay — 접기면 공통 자유 탐험 오버레이(건물 hotspots) 표시", RP.includes("collapsed && Array.isArray(building.hotspots)") && RP.includes("<TownExploreOverlay"));
  ok("⑥ TownShopPanel — 접기면 같은 자유 탐험 오버레이(강아지샵·소품가게)", SHOP.includes("collapsed && Array.isArray(building.hotspots)") && SHOP.includes("<TownExploreOverlay"));
  ok("⑥ TownPage — 공통 자유 탐험(은행·학교 접기) + 보상 핸들러 + 오늘 받은 목록", TOWN.includes("<TownExploreOverlay") && TOWN.includes("handleExploreReward") && TOWN.includes("rewardExploreSpot(stateRef.current, today, key") && TOWN.includes("exploreStatus(safeState, today).got"));
  ok("⑥ TownPage — 은행 [🎤 말하기 미션 | 🏦 내 통장] · 학교 [🎤 말하기 미션 | 🏫 학습 게임] 탭", TOWN.includes('"town-bank-tabs" : "town-school-tabs"') && TOWN.includes('"town-bank-tab-info" : "town-school-tab-games"') && TOWN.includes("🏦 내 통장") && TOWN.includes("🏫 학습 게임"));

  // 🔧 상단 바 잘림 수리 — 흐름(relative) 배치 + 무대 분리 + 스크롤 잠금
  ok("⑥ TownPage — 상단 바가 fixed 가 아니라 흐름(relative) 안전 영역 (flex 세로 배치)", TOWN.includes('className="kcf-full-top relative z-[70] flex shrink-0 items-center gap-2 px-3 pb-2"') && TOWN.includes("flex h-[100dvh] w-full flex-col overflow-hidden"));
  ok("⑥ TownPage — 그림·말풍선은 상단 바 아래 무대(stage) 안에서만 배치", TOWN.includes('data-testid="town-inside-stage" className="relative min-h-0 flex-1"'));
  ok("⑥ TownPage — 실내에 있는 동안 문서 스크롤 잠금 + 맨 위로(주소창 접힘 순간 잘림 방지)", TOWN.includes('html.style.overflow = "hidden"') && TOWN.includes('document.body.style.overflow = "hidden"') && TOWN.includes("window.scrollTo(0, 0)"));
  ok("⑥ TownPage — safe-area 는 상단 바가 한 번만 먹는다(safeTop=false 로 중복 패딩 0)", TOWN.includes("safeTop={false}") && RP.includes("data-safe-top={safeTop ? \"1\" : \"0\"}") && SHOP.includes("data-safe-top={safeTop ? \"1\" : \"0\"}"));
  ok("⑥ TownPage — 가로 스크롤 탭이 상단 바 아래(absolute top-0)에 붙는다", TOWN.includes('data-testid="town-shop-tabs"') && TOWN.includes("absolute inset-x-0 top-0 z-[65] flex justify-center gap-1.5 px-3"));
}

/* ⑦ 학교 교실 그림 + SW v1.3.2 */
{
  const f = "public/miniroom/full-school.jpg";
  ok("⑦ full-school.jpg 존재", exists(f));
  const sz = exists(f) ? jpgSize(path.join(ROOT, f)) : null;
  ok("⑦ full-school.jpg 9:16(720×1280) JPEG", Boolean(sz) && sz.w === 720 && sz.h === 1280, sz ? `${sz.w}×${sz.h}` : "없음");
  ok("⑦ full-school.jpg 가볍다(40~350KB · 모바일 로딩)", Boolean(sz) && sz.bytes >= 40 * 1024 && sz.bytes <= 350 * 1024, sz ? `${Math.round(sz.bytes / 1024)}KB` : "없음");
  ok("⑦ 학교 = 풀블리드 교실(full-school.jpg) + interior 는 그대로", TOWN_BUILDINGS.school.full === "full-school.jpg" && TOWN_BUILDINGS.school.interior === null);
  ok("⑦ 교실 그림은 코드 드로잉(₩0) — 생성 스크립트 보관", exists("scripts/gen_full_school.py") && exists("scripts/render_full_school.py") && read("scripts/gen_full_school.py").includes("full-school") && read("scripts/render_full_school.py").includes("full-school.jpg"));
  ok("⑦ 학교 학습 게임 링크 4개 보존", Array.isArray(TOWN_BUILDINGS.school.links) && TOWN_BUILDINGS.school.links.length === 4 && TOWN_BUILDINGS.school.links[0].to === "/games/hangul-roulette");

  const SW = read("public/sw.js");
  ok("⑦ SW 캐시 malmunclick-v2.x (v2.0.0+ · 현재 v2.1.0)", /const CACHE = 'malmunclick-v2\.\d+\.\d+';/.test(SW));
  ok("⑦ SW v1.3.2 변경 주석 — 자유 탐험·질문 탭 스크롤·상단 바 잘림·+5🍚", SW.includes("(v1.3.2)") && SW.includes("자유 탐험") && SW.includes("질문 탭 좌우 가로 스크롤") && SW.includes("상단 바 잘림") && SW.includes("malmunclick-v1.3.2"));
  ok("⑦ SW 이전 버전 주석 보존(v1.3.1 · v1.3.0 · v1.2.1)", SW.includes("(v1.3.1)") && SW.includes("(v1.3.0)") && SW.includes("(v1.2.1)"));

  // 비용·안전 원칙 (₩0 · 서버 0 · 공식 랭킹 분리)
  const joined = src("components/town/TownExploreOverlay.jsx") + src("lib/townExplore.js") + src("data/townData.js");
  ok("⑦ 자유 탐험 — 결제·구독·환전 UI 0", !/stripe|checkout|결제하기|구독하기|충전하기/i.test(joined));
  ok("⑦ 자유 탐험 — 서버·Firestore·유료 API 호출 0", !/firebase|firestore|setDoc\(|collection\(|generativelanguage|openai|gemini|fetch\(/i.test(joined));
  ok("⑦ 쌀알은 미니 서울 생활 재화로만(localStorage) · 현금 전환 안내 유지", src("data/townData.js").includes("현금·상품권으로 전환되지 않아요"));
}

if (fails.length) {
  console.log(`\n🏪 미니 서울 v1.3.2 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🏪 미니 서울 v1.3.2(실내 7곳 자유 탐험 · 질문 탭 확장 · 상단 바 수리) 회귀 테스트: ${pass}/${pass} PASS`);

// 2027-01-02 🎤 미니 서울 v2.1.0 말로 이동하기(Voice Navigation) 회귀 테스트
//   node qa-gate/town-voice-nav-tests.mjs
//
//  ① 음성 명령 파서 — 익선동 8곳 + 홍대 6곳 + 구역 전환 + 자연어 문장 흡수 + 엉뚱한 문장 null
//  ② BFS 경로 — 스폰·출구 → 14곳 문 앞(front) 전부 도달 · 실제 걷기 규칙(resolveTownMove + stepToward) 시뮬레이션
//  ③ 🍚 말로 이동 보너스 — 장소별 하루 1회 +5 · localStorage(kcf_miniroom_v1) voiceNav 격리 · Firestore 무변경
//  ④ 배선 — TownPage 🎤 가자! 버튼(조이스틱 옆) · 듣는 중 말풍선+취소 · 폴백 패널 · 도착 자동 입장 · v2.0.0 보존
//  ⑤ SW malmunclick-v2.1.0 · 안전 원칙(서버 0 · 결제 0 · 유료 API 0)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TOWN_PORTALS,
  HONGDAE_PORTALS,
  NAMSAN_PORTALS,
  GYEONGBOK_PORTALS,
  TOWN_PORTAL_MAP,
  HONGDAE_PORTAL_MAP,
  NAMSAN_PORTAL_MAP,
  GYEONGBOK_PORTAL_MAP,
  TOWN_SPAWN,
  HONGDAE_SPAWN,
  TOWN_BOUNDS,
  TOWN_DISTRICT_MAP,
  TOWN_BUILDINGS,
  HONGDAE_BUILDINGS,
  NAMSAN_BUILDINGS,
  GYEONGBOK_BUILDINGS,
} from "../src/data/townData.js";
import * as T from "../src/lib/town.js";
import * as MR from "../src/lib/miniroom.js";
import * as V from "../src/lib/townVoiceNav.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

/* ① 음성 명령 파서 */
{
  ok("① v2.2.0 말로 이동 대상 26곳 — 익선동 8 + 홍대 6 + 남산 6 + 경복궁 6", V.VOICE_PLACES.length === 26 && V.VOICE_PLACES.map((p) => p.id).join(",") === "home,cafe,conv,bank,hospital,school,petshop,propstore,hdclothes,hdtteok,hdkpop,hdbusking,hdsalon,hdsubway,namsan_tower,namsan_cablecar,namsan_lock,namsan_dongas,namsan_pavilion,namsan_gift,gyeongbok_photo,gyeongbok_geunjeongjeon,gyeongbok_guard,gyeongbok_hanbok,gyeongbok_teahouse,gyeongbok_hangwa");
  ok("① 26곳 모두 실제 포털과 이름·이모지·구역 일치", V.VOICE_PLACES.every((p) => { const portal = (p.district === "hongdae" ? HONGDAE_PORTAL_MAP : p.district === "namsan" ? NAMSAN_PORTAL_MAP : p.district === "gyeongbok" ? GYEONGBOK_PORTAL_MAP : TOWN_PORTAL_MAP)[p.id]; return portal && portal.name === p.name && portal.emoji === p.emoji; }));
  ok("① 익선동 8곳 · 홍대 6곳 구역 분배", V.VOICE_PLACES.filter((p) => p.district === "iksun").length === 8 && V.VOICE_PLACES.filter((p) => p.district === "hongdae").length === 6 && V.VOICE_PLACES.filter((p) => p.district === "namsan").length === 6 && V.VOICE_PLACES.filter((p) => p.district === "gyeongbok").length === 6);

  const ALIASES = {
    home: ["내 방", "집", "미니룸"],
    cafe: ["서울 카페", "카페", "커피"],
    conv: ["편의점", "마트"],
    bank: ["쌀알 은행", "은행"],
    hospital: ["병원", "의사"],
    school: ["학교", "교실"],
    petshop: ["강아지샵", "강아지", "펫샵", "멍멍이"],
    propstore: ["소품가게", "소품", "상점"],
    hdclothes: ["홍대 옷가게", "옷가게", "옷"],
    hdtteok: ["떡볶이 식당", "떡볶이", "분식"],
    hdkpop: ["K-팝 굿즈샵", "케이팝", "굿즈"],
    hdbusking: ["버스킹 광장", "버스킹", "공연"],
    hdsalon: ["미용실", "머리"],
    hdsubway: ["홍대입구역", "지하철역", "역"],
  };
  for (const [id, list] of Object.entries(ALIASES)) {
    const district = V.VOICE_PLACES.find((p) => p.id === id).district;
    for (const alias of list) {
      const r = V.parseTownVoiceCommand(alias);
      ok(`① 별칭 "${alias}" → ${id}`, Boolean(r) && r.kind === "place" && r.placeId === id && r.district === district, JSON.stringify(r));
      const rGo = V.parseTownVoiceCommand(`${alias} 가자!`);
      ok(`① 별칭+가자 "${alias} 가자!" → ${id}`, Boolean(rGo) && rGo.kind === "place" && rGo.placeId === id, JSON.stringify(rGo));
    }
  }

  const SENTENCES = [
    ["서울 카페 가자", "cafe"],
    ["커피 마시러 갈래", "cafe"],
    ["카페 어디야?", "cafe"],
    ["서울 카페 들어가", "cafe"],
    ["떡볶이 먹자", "hdtteok"],
    ["떡볶이 식당 데려가 줘", "hdtteok"],
    ["분식 먹으러 가자", "hdtteok"],
    ["강아지샵 데려가줘", "petshop"],
    ["멍멍이 보러 갈래", "petshop"],
    ["편의점 들어가", "conv"],
    ["마트 가자", "conv"],
    ["은행 들러", "bank"],
    ["쌀알 은행 가자", "bank"],
    ["병원 가고 싶어", "hospital"],
    ["의사 선생님 만나러 가자", "hospital"],
    ["학교 어디야", "school"],
    ["교실로 가자", "school"],
    ["소품가게 구경 가자", "propstore"],
    ["상점 가자", "propstore"],
    ["내 방 가자", "home"],
    ["집에 가자", "home"],
    ["미니룸으로 데려가 줘", "home"],
    ["홍대 옷가게 가자", "hdclothes"],
    ["옷 사러 가자", "hdclothes"],
    ["옷가게 어디야", "hdclothes"],
    ["K-팝 굿즈샵 갈래", "hdkpop"],
    ["케이팝 굿즈 사자", "hdkpop"],
    ["k-pop 굿즈샵 가자", "hdkpop"],
    ["버스킹 광장 가자", "hdbusking"],
    ["버스킹 보러 가자", "hdbusking"],
    ["공연 보자", "hdbusking"],
    ["미용실 가자", "hdsalon"],
    ["머리 자르러 갈래", "hdsalon"],
    ["홍대입구역 가자", "hdsubway"],
    ["지하철역으로 가자", "hdsubway"],
    ["역 가자", "hdsubway"],
    ["익선동 카페 가자", "cafe"],
  ];
  for (const [text, id] of SENTENCES) {
    const r = V.parseTownVoiceCommand(text);
    ok(`① 자연어 "${text}" → ${id}`, Boolean(r) && r.kind === "place" && r.placeId === id, JSON.stringify(r));
  }

  // 구역 전환
  for (const text of ["홍대", "홍대 가자", "홍대 가자!", "홍대로 데려가 줘", "홍대 어디야"]) {
    const r = V.parseTownVoiceCommand(text);
    ok(`① 구역 "${text}" → 홍대(hongdae)`, Boolean(r) && r.kind === "district" && r.district === "hongdae", JSON.stringify(r));
  }
  for (const text of ["익선동", "익선동 가자", "익선동으로 가자"]) {
    const r = V.parseTownVoiceCommand(text);
    ok(`① 구역 "${text}" → 익선동(iksun)`, Boolean(r) && r.kind === "district" && r.district === "iksun", JSON.stringify(r));
  }
  // 건물 이름이 있으면 구역보다 건물 우선
  ok("① \"홍대 옷가게 가자\" → 구역이 아니라 옷가게(hdclothes)", (V.parseTownVoiceCommand("홍대 옷가게 가자") || {}).placeId === "hdclothes");
  ok("① \"홍대 떡볶이\" → 떡볶이 식당(hdtteok · 홍대)", (() => { const r = V.parseTownVoiceCommand("홍대 떡볶이"); return r && r.kind === "place" && r.placeId === "hdtteok" && r.district === "hongdae"; })());
  ok("① 다른 동네 건물 호출 — \"떡볶이 가자\" 결과는 hongdae 소속(익선동에서 부르면 자동 전환 대상)", (() => { const r = V.parseTownVoiceCommand("떡볶이 가자"); return r && r.district === "hongdae" && r.placeId === "hdtteok"; })());

  // 엉뚱한 문장 → null
  for (const bad of ["바나나", "", "   ", null, undefined, "안녕하세요", "지역", "오늘 날씨 좋다", "!!!", "12345"]) {
    ok(`① 못 알아듣는 문장 ${JSON.stringify(bad)} → null`, V.parseTownVoiceCommand(bad) === null, JSON.stringify(V.parseTownVoiceCommand(bad)));
  }
  ok("① 안내 문구 — \"잘 못 들었어요! 예: '서울 카페 가자'\"", V.VOICE_UNKNOWN_MESSAGE === "잘 못 들었어요! 예: '서울 카페 가자'");
  ok("① 듣는 중 예시 — \"서울 카페 가자!\"", V.VOICE_LISTEN_EXAMPLE === "서울 카페 가자!");
  ok("① 모든 26곳 포털이 말로 이동 목록에 포함", V.VOICE_PLACE_IDS.length === 26 && [...TOWN_PORTALS, ...HONGDAE_PORTALS, ...NAMSAN_PORTALS, ...GYEONGBOK_PORTALS].every((p) => V.VOICE_PLACES.some((v) => v.id === p.id)));
}

/* ② BFS 경로 + 실제 걷기 규칙 시뮬레이션 */
{
  const simulate = (start, front, blocks) => {
    let queue = V.findTownPath(start, front, { blocks, margin: T.TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS });
    if (!queue || !queue.length) return { ok: false, reason: "nopath" };
    let pos = { ...start };
    let guard = 0;
    let retries = 0;
    while (queue.length && guard < 20000) {
      guard += 1;
      const target = queue[0];
      const r = T.stepToward(pos, target, T.TOWN_SPEED / 60);
      const arrived = r.arrived;
      if (arrived) queue.shift();
      const mv = T.resolveTownMove(pos, { x: r.x, y: r.y }, { blocks });
      const moved = Math.hypot(mv.x - pos.x, mv.y - pos.y);
      if (moved < 0.004) {
        if (mv.blocked) {
          retries += 1;
          const retry = V.findTownPath(pos, front, { blocks, margin: T.TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS });
          if (!retry || retries > 2) return { ok: false, reason: `blocked@${pos.x},${pos.y}` };
          queue = retry; // eslint-disable-line no-param-reassign
          continue;
        }
        if (arrived) continue;
        return { ok: false, reason: `stuck@${pos.x},${pos.y}` };
      }
      pos = { x: mv.x, y: mv.y };
    }
    const d = Math.hypot(pos.x - front.x, pos.y - front.y);
    return { ok: queue.length === 0 && d <= 0.35, steps: guard, retries, pos, reason: queue.length ? "notfinished" : d > 0.35 ? "notfront" : "" };
  };

  for (const p of TOWN_PORTALS) {
    const path = V.findTownPath(TOWN_SPAWN, p.front, { blocks: T.TOWN_BLOCKS, margin: T.TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS });
    ok(`② 익선동 스폰 → ${p.emoji} ${p.name} 문 앞 — BFS 경로(4방향 꺾은선)`, Array.isArray(path) && path.length >= 1 && path.every((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y) && pt.x >= TOWN_BOUNDS.minX && pt.x <= TOWN_BOUNDS.maxX && pt.y >= TOWN_BOUNDS.minY && pt.y <= TOWN_BOUNDS.maxY && !T.pointBlocked(pt.x, pt.y, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN)), path && JSON.stringify(path));
    const last = path && path[path.length - 1];
    ok(`② 익선동 ${p.name} — 경로 끝 = 문 앞(front) · nearestPortal === ${p.id}`, Boolean(last) && Math.hypot(last.x - p.front.x, last.y - p.front.y) <= 0.01 && (T.nearestPortal(p.front.x, p.front.y, TOWN_PORTALS) || {}).id === p.id);
    const sim = simulate(TOWN_SPAWN, p.front, T.TOWN_BLOCKS);
    ok(`② 익선동 스폰 → ${p.name} — 실제 걷기 규칙(resolveTownMove+stepToward)으로 문 앞 도착(순간이동 0)`, sim.ok, JSON.stringify(sim));
    ok(`② 익선동 ${p.name} — 걷기 경로가 여러 걸음(스폰과 문 앞이 다르면 1걸음 이상)`, !sim.ok || (p.id === "home" ? sim.steps >= 1 : sim.steps >= 5), String(sim.steps));
  }
  for (const p of HONGDAE_PORTALS) {
    const path = V.findTownPath(HONGDAE_SPAWN, p.front, { blocks: T.HONGDAE_BLOCKS, margin: T.TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS });
    ok(`② 홍대 스폰 → ${p.emoji} ${p.name} 문 앞 — BFS 경로`, Array.isArray(path) && path.length >= 1 && path.every((pt) => !T.pointBlocked(pt.x, pt.y, T.HONGDAE_BLOCKS, T.TOWN_CHAR_MARGIN)), path && JSON.stringify(path));
    const sim = simulate(HONGDAE_SPAWN, p.front, T.HONGDAE_BLOCKS);
    ok(`② 홍대 스폰 → ${p.name} — 실제 걷기 규칙으로 문 앞 도착`, sim.ok, JSON.stringify(sim));
  }
  // 출구에서 다른 건물로 이어 걷기 — 14×14 전수(출구 → 문 앞)
  for (const [name, portals, blocks] of [["익선동", TOWN_PORTALS, T.TOWN_BLOCKS], ["홍대", HONGDAE_PORTALS, T.HONGDAE_BLOCKS]]) {
    let allOk = true;
    let detail = "";
    for (const fromPort of portals) {
      for (const p of portals) {
        const sim = simulate(fromPort.exit, p.front, blocks);
        if (!sim.ok) {
          allOk = false;
          detail = `${fromPort.id} 출구 → ${p.id}: ${JSON.stringify(sim)}`;
          break;
        }
      }
      if (!allOk) break;
    }
    ok(`② ${name} — 문 출구에서 다른 건물 문 앞까지 전부 걸어서 도착`, allOk, detail);
  }
  ok("② 못 가는 곳(건물 안쪽)은 경로 null — 목표가 막힌 좌표", V.findTownPath(TOWN_SPAWN, { x: 50, y: 75 }, { blocks: T.TOWN_BLOCKS }) === null);
  ok("② 잘못된 좌표는 null (NaN 방어)", V.findTownPath({ x: "a", y: 1 }, { x: 10, y: 10 }, { blocks: T.TOWN_BLOCKS }) === null && V.findTownPath(TOWN_SPAWN, null, { blocks: T.TOWN_BLOCKS }) === null);
}

/* ③ 🍚 말로 이동 보너스 — 장소별 하루 1회 · localStorage 격리 */
{
  const DAY = "2027-01-02";
  const s0 = MR.defaultState();
  ok("③ defaultState 에 voiceNav { day, got[] } 기본값", s0.voiceNav && s0.voiceNav.day === null && Array.isArray(s0.voiceNav.got) && s0.voiceNav.got.length === 0);
  ok("③ 옛 세이브(voiceNav 없음) → normalizeState 가 기본값으로 채움", (() => { const s = MR.normalizeState({ rice: 10, lifetime: 10 }); return s.voiceNav && s.voiceNav.day === null && Array.isArray(s.voiceNav.got); })());
  ok("③ 깨진 voiceNav 정리 — 중복 제거 · 문자열만", (() => { const s = MR.normalizeState({ voiceNav: { day: DAY, got: ["cafe", "cafe", 3, null, "", "bank"] } }); return s.voiceNav.day === DAY && s.voiceNav.got.join(",") === "cafe,bank"; })());
  ok("③ 깨진 voiceNav 타입 방어", (() => { const s = MR.normalizeState({ voiceNav: "x" }); return s.voiceNav && s.voiceNav.day === null && s.voiceNav.got.length === 0; })());

  const r1 = V.rewardVoiceNav(s0, DAY, "cafe", "☕", "서울 카페", "🎤 말로 이동");
  ok("③ 첫 도착 +5🍚 — rice·lifetime 모두 +5 · voiceNav.day · got", r1.ok && r1.amount === 5 && r1.state.rice === s0.rice + 5 && r1.state.lifetime === s0.lifetime + 5 && r1.state.voiceNav.day === DAY && r1.state.voiceNav.got.includes("cafe"));
  ok("③ 기록 한 줄 — place 서울 카페 · label 🎤 말로 이동", r1.state.townLog[0] && r1.state.townLog[0].kind === "gain" && r1.state.townLog[0].amount === 5 && r1.state.townLog[0].place === "서울 카페");
  ok("③ 원본 상태 불변(불변성)", s0.rice === MR.MINIROOM_INITIAL_RICE && s0.voiceNav.got.length === 0);
  const r2 = V.rewardVoiceNav(r1.state, DAY, "cafe", "☕", "서울 카페", "🎤 말로 이동");
  ok("③ 같은 날 같은 장소 두 번째 → ok:false · reason done · +0🍚", r2.ok === false && r2.reason === "done" && r2.amount === 0 && r2.state.rice === r1.state.rice && r2.state === r1.state);
  ok("③ voiceRewarded — 오늘 받은 장소 true · 안 받은 장소 false", V.voiceRewarded(r1.state, DAY, "cafe") === true && V.voiceRewarded(r1.state, DAY, "bank") === false);
  const r3 = V.rewardVoiceNav(r1.state, DAY, "bank", "🏦", "쌀알 은행", "🎤 말로 이동");
  ok("③ 같은 날 다른 장소 → +5🍚 가능", r3.ok && r3.state.rice === s0.rice + 10 && r3.state.voiceNav.got.join(",") === "cafe,bank");
  const DAY2 = "2027-01-03";
  ok("③ 날짜가 바뀌면 어제 보상 기록은 빈 목록(voiceStatus)", V.voiceStatus(r3.state, DAY2).got.length === 0 && V.voiceStatus(r3.state, DAY).got.length === 2);
  const r4 = V.rewardVoiceNav(r3.state, DAY2, "cafe", "☕", "서울 카페", "🎤 말로 이동");
  ok("③ 다음 날 같은 장소 다시 +5🍚 (got 은 새 날짜로 리셋)", r4.ok && r4.state.rice === s0.rice + 15 && r4.state.voiceNav.day === DAY2 && r4.state.voiceNav.got.join(",") === "cafe");
  ok("③ 장소마다 하루 1회 — 26곳 전부 각각 +5🍚", (() => { let st = MR.defaultState(); let cnt = 0; for (const p of V.VOICE_PLACES) { const r = V.rewardVoiceNav(st, DAY, p.id, p.emoji, p.name, "🎤 말로 이동"); if (r.ok) { cnt += 1; st = r.state; } } const again = V.rewardVoiceNav(st, DAY, "cafe", "☕", "서울 카페", "🎤 말로 이동"); return cnt === 26 && again.ok === false && st.rice === MR.MINIROOM_INITIAL_RICE + 130; })());
  ok("③ 빈 장소 id 는 보상 거부", V.rewardVoiceNav(s0, DAY, "", "🎤", "?", "x").ok === false);

  // localStorage 격리 — 기존 kcf_miniroom_v1 키 하나에만 저장 · 딴 키 0
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  MR.saveMiniroomState(r1.state, storage);
  ok("③ localStorage 키는 kcf_miniroom_v1 하나뿐", mem.size === 1 && mem.has("kcf_miniroom_v1"));
  const raw = JSON.parse(mem.get("kcf_miniroom_v1"));
  ok("③ 저장된 JSON 안에 voiceNav { day, got } 가 들어 있다", raw.voiceNav && raw.voiceNav.day === DAY && raw.voiceNav.got.join(",") === "cafe");
  const back = MR.loadMiniroomState(storage);
  ok("③ 저장 → 복원 라운드트립에 voiceNav 유지 · 같은 날 재보상 차단", back.voiceNav.got.includes("cafe") && V.rewardVoiceNav(back, DAY, "cafe", "☕", "서울 카페", "x").ok === false);
  ok("③ storage 예외에도 기본 상태로 안전 복구", MR.loadMiniroomState({ getItem: () => "{broken" }).voiceNav && MR.loadMiniroomState(null).voiceNav.got.length === 0);

  // 소스 안전 — 서버 호출·유료 API·Firestore 0
  const NAV = src("lib/townVoiceNav.js");
  ok("③ townVoiceNav.js — 서버 호출·유료 API·Firestore 0 (100% 로컬)", !/firebase|firestore|setDoc\(|addDoc\(|getDocs\(|collection\(|generativelanguage|openai|gemini|fetch\(|XMLHttpRequest/i.test(NAV));
  ok("③ townVoiceNav.js — 현금·결제·환전 표현 0", !/stripe|checkout|결제하기|구독하기|충전하기|환전하기|priceKRW/i.test(NAV));
  ok("③ 공식 랭킹 분리 — 쌀알은 기존 kcf_miniroom_v1 에만", MR.MINIROOM_STORAGE_KEY === "kcf_miniroom_v1" && NAV.includes("voiceNav") && !/localStorage\.setItem\((?!.*kcf_miniroom)/.test(NAV));
}

/* ④ 배선 — TownPage v2.1.0 말로 이동하기 UI·동작 */
{
  const TOWN = src("pages/TownPage.jsx");
  ok("④ 🎤 가자! 버튼 — data-testid town-voice-btn · 조이스틱 바로 옆(bottom-2 right-[104px]) · 큰 동그란 84px", TOWN.includes('data-testid="town-voice-btn"') && TOWN.includes("bottom-2 right-[104px]") && TOWN.includes("h-[84px] w-[84px]") && TOWN.includes("rounded-full") && TOWN.includes("가자!"));
  ok("④ 조이스틱 기존 배치 그대로 + 겹침 0 (조이스틱 right-2 88px · 가자 버튼 right-[104px] 84px)", TOWN.includes('<WalkJoystick onChange={onJoystick} className="absolute bottom-2 right-2 z-[6000]" />') && !TOWN.includes("bottom-2 left-2"));
  ok("④ 듣는 중 말풍선 — town-voice-listening · 듣고 있어요… + \"서울 카페 가자!\" · 취소 버튼", TOWN.includes('data-testid="town-voice-listening"') && TOWN.includes("듣고 있어요…") && TOWN.includes('data-testid="town-voice-cancel"') && TOWN.includes("취소") && TOWN.includes("{VOICE_LISTEN_EXAMPLE}"));
  ok("④ 탭하면 즉시 무료 한국어 음성 인식(ko-KR) 시작 — 추가 비용 ₩0", TOWN.includes('rec.lang = "ko-KR"') && TOWN.includes("window.SpeechRecognition || window.webkitSpeechRecognition") && TOWN.includes("micSupported()") && TOWN.includes("startVoiceListen"));
  ok("④ 마이크 미지원·권한 거부·무음 → 직접 입력/칩 선택 폴백 패널", TOWN.includes("openVoicePanel(") && TOWN.includes('data-testid="town-voice-panel"') && TOWN.includes('data-testid="town-voice-input"') && TOWN.includes('placeholder="예: 서울 카페 가자"') && TOWN.includes('data-testid="town-voice-submit"') && TOWN.includes("town-voice-chip-"));
  ok("④ 폴백 칩 — 14곳 전부 + 구역 칩(익선동·홍대)", TOWN.includes("VOICE_PLACES.map((p) => (") && TOWN.includes("town-voice-chip-${p.id}") && TOWN.includes("town-voice-chip-district-") && TOWN.includes("{p.emoji} {p.name}"));
  ok("④ 파서 배선 — parseTownVoiceCommand · runVoiceCommand", TOWN.includes("parseTownVoiceCommand(raw)") && TOWN.includes("const runVoiceCommand = (raw) => {") && TOWN.includes("beginVoiceWalk(portal, cmd.district, posRef.current)"));
  ok("④ 못 알아들었을 때 — VOICE_UNKNOWN_MESSAGE 안내 말풍선(town-voice-notice)", TOWN.includes("VOICE_UNKNOWN_MESSAGE") && TOWN.includes('data-testid="town-voice-notice"') && TOWN.includes("showVoiceNotice"));
  ok("④ 다른 동네 건물 호출 — switchDistrict 뒤 afterDistrictSwitchRef 로 이어서 자동 보행", TOWN.includes("afterDistrictSwitchRef.current = (spawn, distId) => {") && TOWN.includes("beginVoiceWalk(portal, distId, spawn)") && TOWN.includes("if (afterSwitch) afterSwitch(nextSpawn, d.id)"));
  ok("④ 구역 전환 명령 배선 — \"홍대 가자\"·\"익선동 가자\" → switchDistrict(d)", TOWN.includes('if (cmd.kind === "district")') && TOWN.includes("switchDistrict(d)"));
  ok("④ 이동 연출 — 기존 걷기 루프에서 BFS 경유지(voicePathRef)를 stepToward 로 걷는다(순간이동 0)", TOWN.includes("findTownPath(") && TOWN.includes("voicePathRef.current") && TOWN.includes("stepToward(posRef.current, wp, TOWN_SPEED * dt)") && TOWN.includes("if (r.arrived) {") && TOWN.includes("voicePathRef.current.shift()"));
  ok("④ 도착 — \"○○ 도착! 🎉\" 안내 + 장소별 +5🍚 + 0.35초 문 전환 자동 입장(enterPortal)", TOWN.includes("${portal.name} 도착! 🎉") && TOWN.includes("rewardVoiceNav(stateRef.current, today, portal.id, portal.emoji, portal.name") && TOWN.includes("setTimeout(() => {") && TOWN.includes("enterPortal(portal);"));
  ok("④ 걷는 동안 — 기존 4방향 걷기 스프라이트·그림자·강아지 루프 그대로(showFrame·paintChar·sampleTrail 유지)", TOWN.includes("showFrame(dir, walkColAt(now - walkStartRef.current))") && TOWN.includes("paintChar(mv.x, mv.y, now)") && TOWN.includes("sampleTrail(petTrailRef.current, now, PET_FOLLOW_DELAY_MS)"));
  ok("④ 손으로 조이스틱을 밀거나 바닥을 터치하면 말로 이동 중지", TOWN.includes("if (voicePathRef.current) {\n          // 🎤 손으로 조이스틱을 밀면 말로 이동은 멈춘다") && TOWN.includes("if (voicePathRef.current) clearVoiceWalk();"));
  ok("④ v2.0.0 무손상 — 익선동 8곳 · 홍대 6곳 · 지하철 4탭 · 내 방 3개(roomPlaced) · 아바타 1.41배", TOWN.includes("TOWN_DISTRICTS.map((d) => {") && TOWN.includes("const activePortals = dd.portals;") && TOWN.includes("districtData(district).buildings[insideId]") && TOWN.includes("activeMap.img") && TOWN.includes("data-testid={`town-district-${d.id}`}") && src("lib/miniroom.js").includes("clampPropToFloor") && T.townCharHeightPct(92) === 7.7);
  ok("④ 기존 배지·문 z-index·발광 힌트·입장 버튼 그대로", TOWN.includes("z-[3000]") && TOWN.includes("zIndex: TOWN_PORTAL_Z") && TOWN.includes("zIndex: TOWN_DOOR_LEAK_Z") && TOWN.includes('data-testid="town-enter-btn"') && TOWN.includes("kcf-town-pulse"));
  ok("④ 말로 이동 중엔 [입장] 버튼이 조이스틱·가자 버튼 위(bottom-[100px]) — 겹침 0", TOWN.includes("kcf-town-pulse absolute bottom-[100px] left-1/2 z-[5000]"));
  ok("④ TownPage — 금지어 0 (e스포츠·국가공인·취업 보장·누구나 무료·과금 0원·도토리)", !/e스포츠|국가공인|취업\s*보장|누구나\s*무료|과금\s*0원|도토리|🌰|acorn/i.test(TOWN));
  const joined = TOWN + src("lib/townVoiceNav.js") + src("lib/miniroom.js") + src("data/townData.js");
  ok("④ 서버 호출·유료 API 0 (firebase·fetch·gemini 없음)", !/firebase|firestore|setDoc\(|addDoc\(|getDocs\(|collection\(|generativelanguage|openai|gemini|fetch\(/i.test(joined));
}

/* ⑤ SW malmunclick-v2.1.0 · 안전 원칙 */
{
  const SW = read("public/sw.js");
  ok("⑤ SW 캐시 malmunclick-v2.2.x (v2.2.0 기능은 이후 버전 포함 · 현재 v2.3.0)", /const CACHE = 'malmunclick-v(2\.2|2\.3)\.\d+';/.test(SW));
  ok("⑤ SW v2.1.0 변경 주석 — 말로 이동 · 🎤 가자! · townVoiceNav · voiceNav · BFS · malmunclick-v2.1.0", SW.includes("(v2.1.0)") && SW.includes("말로 이동") && SW.includes("가자!") && SW.includes("townVoiceNav") && SW.includes("voiceNav") && SW.includes("BFS") && SW.includes("malmunclick-v2.1.0"));
  ok("⑤ SW 이전 버전 주석 보존 — (v2.0.0)(v1.3.2)(v1.3.1)(v1.3.0)", ["(v2.0.0)", "(v1.3.2)", "(v1.3.1)", "(v1.3.0)"].every((v) => SW.includes(v)));
  ok("⑤ SW CORE 그대로 — mini-seoul/ · manifest · 아이콘", SW.includes("'./mini-seoul/'") && SW.includes("'./mini-seoul/manifest.json'"));
  ok("⑤ v2.2.0 — 구역 4곳(익선동·홍대·남산·경복궁) 모두 open · '남산 가자' → 남산 구역", TOWN_DISTRICT_MAP.iksun.status === "open" && TOWN_DISTRICT_MAP.hongdae.status === "open" && TOWN_DISTRICT_MAP.namsan.status === "open" && TOWN_DISTRICT_MAP.gyeongbok.status === "open" && (V.parseTownVoiceCommand("남산 가자") || {}).district === "namsan");
  ok("⑤ 음성 명령으로 갈 수 있는 26곳 모두 건물 데이터 존재", TOWN_PORTALS.every((p) => TOWN_BUILDINGS[p.id]) && HONGDAE_PORTALS.every((p) => HONGDAE_BUILDINGS[p.id]) && NAMSAN_PORTALS.every((p) => NAMSAN_BUILDINGS[p.id]) && GYEONGBOK_PORTALS.every((p) => GYEONGBOK_BUILDINGS[p.id]));
}

if (fails.length) {
  console.log(`\n🎤 미니 서울 v2.1.0 말로 이동하기 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🎤 미니 서울 v2.1.0 말로 이동하기(음성 명령 파서 14곳 · BFS 보행 · +5🍚 하루 1회 · 폴백 패널) 회귀 테스트: ${pass}/${pass} PASS`);

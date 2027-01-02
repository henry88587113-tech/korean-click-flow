// 2027-01-02 🚇 미니 서울 v2.0.0 1단계 회귀 테스트 — 홍대 동네 + 지하철 이동 틀 + 내 방 3개 확장
//   node qa-gate/mini-seoul-v200-tests.mjs
//
//  ① 지하철 구역 이동 틀 — 1. 익선동(기존 8곳 그대로) · 2. 홍대(신규 6곳) · 3. 남산(곧 오픈) · 4. 경복궁(곧 오픈) · TownPage 스위처 배선
//  ② 홍대 지도·포털 6곳 — town-map-hongdae.png(768×1024 · 3:4) · 문 zIndex 2500 · 문 박스 겹침 0 · 문 앞(front)/출구(exit) 안전 · BFS 도달 40칸 이상
//  ③ 홍대 실내 6곳 — 9:16 풀블리드(720×1280 · 120~380KB) · 미션 6개×6곳 judgeReply 75%+ (모델·대체·보기) · 핫스팟 6개×6곳 + object-cover 좌표 검증
//  ④ 내 방 3개 — 1층 거실 · 2층 침실 · 옥상 테라스 · 배경 2장(960×1031) · 방 탭 배선 · 방마다 소품 배치(roomPlaced)
//  ⑤ 소품 바닥 고정 수리 — 분홍 쿠션이 화분 위에 붕 뜨던 위치 오류(clampPropToFloor · 옛 저장값 스냅 · 기본 배치 바닥 안쪽)
//  ⑥ SW v2.0.0 · 안전 원칙(서버 0 · 결제 0 · PNG 3MB 미만 · 공식 랭킹 분리)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TOWN_PORTALS,
  TOWN_BUILDINGS,
  TOWN_DISTRICTS,
  TOWN_DISTRICT_MAP,
  TOWN_DISTRICT_KEY,
  HONGDAE_MAP,
  HONGDAE_SPAWN,
  HONGDAE_PORTALS,
  HONGDAE_PORTAL_MAP,
  HONGDAE_BUILDINGS,
  TOWN_PORTAL_Z,
  TOWN_DOOR_LEAK_Z,
} from "../src/data/townData.js";
import {
  MINIROOM_ROOMS,
  MINIROOM_ROOM_MAP,
  MINIROOM_ROOM_DEFAULTS,
  MINIROOM_PROP_MAP,
  MINIROOM_WELCOME_PLACED,
  MINIROOM_ROOMTAB_KEY,
} from "../src/data/miniroomData.js";
import * as T from "../src/lib/town.js";
import * as MR from "../src/lib/miniroom.js";
import * as X from "../src/lib/townExplore.js";
import * as S from "../src/lib/walkSprite.js";
import * as P from "../src/lib/pet.js";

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

const pngSize = (file) => {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length };
};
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

/* ① 지하철 구역 이동 틀 */
{
  ok("① 구역 4곳 — 익선동 · 홍대 · 남산 · 경복궁", TOWN_DISTRICTS.length === 4 && TOWN_DISTRICTS.map((d) => d.id).join(",") === "iksun,hongdae,namsan,gyeongbok");
  ok("① 번호 1~4 · 이름 순서", TOWN_DISTRICTS.every((d, i) => d.no === i + 1) && TOWN_DISTRICTS.map((d) => d.name).join(",") === "익선동,홍대,남산,경복궁");
  ok("① 익선동·홍대 = open · 남산·경복궁 = soon(곧 오픈)", TOWN_DISTRICT_MAP.iksun.status === "open" && TOWN_DISTRICT_MAP.hongdae.status === "open" && TOWN_DISTRICT_MAP.namsan.status === "soon" && TOWN_DISTRICT_MAP.gyeongbok.status === "soon");
  ok("① open 구역 지도 파일 존재(익선동 town-map.png · 홍대 town-map-hongdae.png)", TOWN_DISTRICTS.filter((d) => d.status === "open").every((d) => d.mapImg && exists(`public/miniroom/${d.mapImg}`)));
  ok("① soon 구역은 지도 없음(자리만 준비)", TOWN_DISTRICTS.filter((d) => d.status === "soon").every((d) => d.mapImg === null));
  ok("① 기존 익선동 8곳 그대로 — TOWN_PORTALS 8 · TOWN_BUILDINGS 8 키 보존", TOWN_PORTALS.length === 8 && ["home", "bank", "cafe", "conv", "hospital", "school", "petshop", "propstore"].every((id) => TOWN_BUILDINGS[id]));
  ok("① 구역 저장 키 kcf_town_district_v1", TOWN_DISTRICT_KEY === "kcf_town_district_v1");

  const TOWN = src("pages/TownPage.jsx");
  ok("① TownPage — 지하철 이동 스위처(🚇 지하철 이동 · town-subway-switcher · town-district-<id>)", TOWN.includes('data-testid="town-subway-switcher"') && TOWN.includes("🚇 지하철 이동") && TOWN.includes("data-testid={`town-district-${d.id}`}") && TOWN.includes("TOWN_DISTRICTS.map"));
  ok("① TownPage — 곧 오픈 안내 배지(town-district-badge-<id> · 곧 오픈) + 누르면 안내(town-district-notice)", TOWN.includes("data-testid={`town-district-badge-${d.id}`}") && TOWN.includes("곧 오픈") && TOWN.includes('data-testid="town-district-notice"'));
  ok("① TownPage — switchDistrict 로 구역 전환 · 고른 구역을 localStorage 에 기억", TOWN.includes("const switchDistrict = (d) => {") && TOWN.includes("window.localStorage.setItem(TOWN_DISTRICT_KEY, d.id)"));
  ok("① TownPage — 지금 구역의 지도·포털·충돌·스폰을 골라 쓴다(activePortals · activeMap · activeBlocks)", TOWN.includes("const activePortals = isHongdae ? HONGDAE_PORTALS : TOWN_PORTALS") && TOWN.includes("const activeMap = isHongdae ? HONGDAE_MAP : TOWN_MAP") && TOWN.includes("const activeBlocks = isHongdae ? HONGDAE_BLOCKS : TOWN_BLOCKS"));
  ok("① TownPage — 걷기 루프가 구역 포털·충돌을 그대로 쓴다(portalsRef · blocksRef)", TOWN.includes("nearestPortal(posRef.current.x, posRef.current.y, portalsRef.current)") && TOWN.includes("resolveTownMove(posRef.current, { x: nx, y: ny }, { blocks: blocksRef.current })"));
  ok("① TownPage — 지도 그림 src 는 activeMap.img · data-district 표시", TOWN.includes("src={`${TOWN_ASSET_BASE}${activeMap.img}`}") && TOWN.includes("data-district={district}"));
  ok("① TownPage — 익선동 미니 건물(TOWN_SHOPS)·오클루더(TOWN_OCCLUDERS)는 익선동 지도에서만(!isHongdae)", TOWN.includes("!isHongdae && TOWN_SHOPS.map") && TOWN.includes("!isHongdae && TOWN_OCCLUDERS.map"));
  ok("① TownPage — 홍대 건물 입장/퇴장도 기존 공통 경로(HONGDAE_PORTAL_MAP · HONGDAE_BUILDINGS 폴백)", TOWN.includes("TOWN_PORTAL_MAP[insideId] || HONGDAE_PORTAL_MAP[insideId]") && TOWN.includes("TOWN_BUILDINGS[insideId] || HONGDAE_BUILDINGS[insideId]"));
}

/* ② 홍대 지도·포털 6곳 */
{
  const map = exists("public/miniroom/town-map-hongdae.png") ? pngSize(path.join(ROOT, "public/miniroom/town-map-hongdae.png")) : null;
  ok("② town-map-hongdae.png PNG 768×1024(3:4 · 익선동 지도와 같은 비율)", Boolean(map) && map.w === 768 && map.h === 1024 && HONGDAE_MAP.img === "town-map-hongdae.png" && HONGDAE_MAP.w === 768 && HONGDAE_MAP.h === 1024, map && `${map.w}×${map.h}`);
  ok("② town-map-hongdae.png 가볍다(350KB 미만)", Boolean(map) && map.bytes < 350 * 1024, map && `${Math.round(map.bytes / 1024)}KB`);
  ok("② 홍대 포털 6곳 — hdclothes · hdkpop · hdtteok · hdsalon · hdbusking · hdsubway", HONGDAE_PORTALS.length === 6 && HONGDAE_PORTALS.map((p) => p.id).join(",") === "hdclothes,hdkpop,hdtteok,hdsalon,hdbusking,hdsubway");
  ok("② 홍대 포털 이름 — 홍대 옷가게 · 떡볶이 식당 · K-팝 굿즈샵 · 버스킹 광장 · 미용실 · 홍대입구역", HONGDAE_PORTALS.map((p) => p.name).join(",") === "홍대 옷가게,K-팝 굿즈샵,떡볶이 식당,미용실,버스킹 광장,홍대입구역");
  ok("② 포털마다 이모지·설명·배지·문·발광·출구·문앞", HONGDAE_PORTALS.every((p) => p.emoji && p.name && p.sub && p.badge && p.door && p.leak && p.front && p.exit && p.r > 0));
  const inB = (x, y) => x >= 0 && x <= 100 && y >= 0 && y <= 100;
  ok("② 좌표·배지·문·출구 모두 지도 0~100% 안", HONGDAE_PORTALS.every((p) => inB(p.x, p.y) && inB(p.badge.x, p.badge.y) && inB(p.door.x, p.door.y) && inB(p.exit.x, p.exit.y)));
  ok("② 문 터치 박스 최소 14×12 · 지도 안 · zIndex 2500(TOWN_PORTAL_Z) · 발광 2490", TOWN_PORTAL_Z === 2500 && TOWN_DOOR_LEAK_Z === 2490 && HONGDAE_PORTALS.every((p) => p.door.w >= 14 && p.door.h >= 12 && p.door.x - p.door.w / 2 >= 0 && p.door.x + p.door.w / 2 <= 100 && p.door.y - p.door.h / 2 >= 0 && p.door.y + p.door.h / 2 <= 100 && TOWN_PORTAL_Z > T.townZFor(p.door.y + p.door.h / 2)));
  ok("② 문 박스 6곳 서로 겹침 0", (() => {
    for (let i = 0; i < HONGDAE_PORTALS.length; i += 1) {
      for (let j = i + 1; j < HONGDAE_PORTALS.length; j += 1) {
        const a = HONGDAE_PORTALS[i].door;
        const b = HONGDAE_PORTALS[j].door;
        const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
        const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
        if (ox > 0 && oy > 0) return false;
      }
    }
    return true;
  })());
  ok("② 발광 힌트(leak)가 문 박스 안 · 실제 문 위치", HONGDAE_PORTALS.every((p) => Math.abs(p.leak.x - p.door.x) <= p.door.w / 2 && Math.abs(p.leak.y - p.door.y) <= p.door.h / 2 && p.leak.w > 0 && p.leak.w < 10));
  ok("② 스폰(44, 52)은 충돌 밖 · 어느 포털 반경 밖", !T.pointBlocked(HONGDAE_SPAWN.x, HONGDAE_SPAWN.y, T.HONGDAE_BLOCKS, T.TOWN_CHAR_MARGIN) && T.nearestPortal(HONGDAE_SPAWN.x, HONGDAE_SPAWN.y, HONGDAE_PORTALS) === null);
  ok("② 홍대 충돌 블록 — 건물 5곳 + 버스킹 무대(둥근 단상)", ["hdclothes", "hdkpop", "hdtteok", "hdsalon", "hdsubway", "hdbusking-stage"].every((id) => T.HONGDAE_BLOCKS.some((b) => b.id === id)) && T.HONGDAE_BLOCKS.find((b) => b.id === "hdbusking-stage").kind === "ellipse");
  for (const p of HONGDAE_PORTALS) {
    ok(`② ${p.emoji} ${p.name} — 문 앞(front ${p.front.x}, ${p.front.y})이 블록 밖 · 반경 안 · nearestPortal === ${p.id}`, !T.pointBlocked(p.front.x, p.front.y, T.HONGDAE_BLOCKS, T.TOWN_CHAR_MARGIN) && T.portalDistance(p, p.front.x, p.front.y) <= p.r && (T.nearestPortal(p.front.x, p.front.y, HONGDAE_PORTALS) || {}).id === p.id, `d=${T.portalDistance(p, p.front.x, p.front.y).toFixed(2)} r=${p.r}`);
    ok(`② ${p.emoji} ${p.name} — 출구(exit ${p.exit.x}, ${p.exit.y})가 블록 밖 · 어느 포털 반경 밖`, !T.pointBlocked(p.exit.x, p.exit.y, T.HONGDAE_BLOCKS, T.TOWN_CHAR_MARGIN) && T.nearestPortal(p.exit.x, p.exit.y, HONGDAE_PORTALS) === null);
  }
  // BFS — 스폰에서 실제 보행(캐릭터 반폭 margin 0.6 포함)으로 6곳 모두 문 앞 반경 안에 도달
  const step = 0.25;
  const key = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`;
  const q = [{ x: HONGDAE_SPAWN.x, y: HONGDAE_SPAWN.y }];
  const seen = new Set([key(HONGDAE_SPAWN.x, HONGDAE_SPAWN.y)]);
  while (q.length) {
    const c = q.shift();
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = Math.round((c.x + dx) * 100) / 100;
      const ny = Math.round((c.y + dy) * 100) / 100;
      if (nx < 5 || nx > 95 || ny < 6 || ny > 96) continue;
      if (T.pointBlocked(nx, ny, T.HONGDAE_BLOCKS, T.TOWN_CHAR_MARGIN)) continue;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      q.push({ x: nx, y: ny });
    }
  }
  const reach = Array.from(seen).map((k) => k.split(",").map(Number));
  ok("② BFS — 홍대에서 걸어 다닐 수 있는 칸 2만 칸 이상", reach.length >= 20000, String(reach.length));
  for (const p of HONGDAE_PORTALS) {
    const own = reach.filter(([x, y]) => T.portalDistance(p, x, y) <= p.r && (T.nearestPortal(x, y, HONGDAE_PORTALS) || {}).id === p.id);
    ok(`② BFS ${p.emoji} ${p.name} — 걸어서 반경 안에 들어 [입장]이 켜지는 칸 40개 이상`, own.length >= 40, `${own.length}칸`);
    ok(`② BFS ${p.emoji} ${p.name} — 출구가 스폰에서 걸어 닿는 곳`, seen.has(key(p.exit.x, p.exit.y)));
  }
}

/* ③ 홍대 실내 6곳 — 그림·미션·핫스팟 */
{
  const FULLS = { hdclothes: "full-hongdae-clothes.jpg", hdtteok: "full-hongdae-tteokbokki.jpg", hdkpop: "full-hongdae-kpop.jpg", hdbusking: "full-hongdae-busking.jpg", hdsalon: "full-hongdae-salon.jpg", hdsubway: "full-hongdae-subway.jpg" };
  ok("③ 홍대 건물 6곳 — HONGDAE_BUILDINGS 키 6개", Object.keys(HONGDAE_BUILDINGS).join(",") === "hdclothes,hdtteok,hdkpop,hdbusking,hdsalon,hdsubway");
  for (const [id, b] of Object.entries(HONGDAE_BUILDINGS)) {
    ok(`③ ${id} — full = ${FULLS[id]} · 9:16(720×1280) JPEG · 120~380KB`, b.full === FULLS[id] && (() => { const f = `public/miniroom/${FULLS[id]}`; const s = exists(f) ? jpgSize(path.join(ROOT, f)) : null; return Boolean(s) && s.w === 720 && s.h === 1280 && s.bytes >= 120 * 1024 && s.bytes <= 380 * 1024; })(), (() => { const f = `public/miniroom/${FULLS[id]}`; const s = exists(f) ? jpgSize(path.join(ROOT, f)) : null; return s ? `${s.w}×${s.h} ${Math.round(s.bytes / 1024)}KB` : "없음"; })());
    ok(`③ ${id} — NPC 이름·이모지·첫 인사·안내·자유 탐험 안내`, Boolean(b.npcName && b.npcEmoji && b.greet && b.desc && b.exploreHint));
    ok(`③ ${id} — 질문(시나리오) 정확히 6개 · id 중복 0`, Array.isArray(b.scenarios) && b.scenarios.length === 6 && new Set(b.scenarios.map((s) => s.id)).size === 6);
    for (const sc of b.scenarios) {
      ok(`③ ${id}/${sc.id} — 제목·힌트·NPC 대사·모범 문장·응답·규칙`, Boolean(sc.title && sc.hint && sc.npc && sc.model && sc.reply) && Array.isArray(sc.rules) && sc.rules.length >= 1);
      ok(`③ ${id}/${sc.id} — 보기 3개 · 정답 정확히 1개`, Array.isArray(sc.choices) && sc.choices.length === 3 && sc.choices.filter((c) => c.ok).length === 1);
      const jm = T.judgeReply(sc, sc.model);
      ok(`③ ${id}/${sc.id} — 모범 문장 judgeReply 75%+ 통과`, jm.ok === true && jm.score >= 75, `${jm.score}%`);
      for (const a of sc.altModels || []) {
        const ja = T.judgeReply(sc, a);
        ok(`③ ${id}/${sc.id} — 대체 정상 표현 통과 “${a}”`, ja.ok === true, `${ja.score}%`);
      }
      for (const c of sc.choices) {
        const j = T.judgeReply(sc, c.text);
        ok(`③ ${id}/${sc.id} — 보기 판정 일치 “${c.text}”`, j.ok === Boolean(c.ok), `score=${j.score}`);
      }
      const good = sc.choices.find((c) => c.ok);
      ok(`③ ${id}/${sc.id} — 신뢰도 0.2는 unclear(차감 0)`, T.judgeReply(sc, good.text, { confidence: 0.2 }).reason === "unclear");
    }
    ok(`③ ${id} — 핫스팟 정확히 6개 · id 중복 0`, Array.isArray(b.hotspots) && b.hotspots.length === 6 && new Set(b.hotspots.map((s) => s.id)).size === 6);
    for (const s of b.hotspots) {
      ok(`③ ${id}/${s.id} — 이름·이모지·가격/역할·물어보기·문장·팁·키워드`, Boolean(s.name && s.emoji && s.label && s.ask && s.line && s.tip) && Array.isArray(s.keywords) && s.keywords.length >= 1);
      ok(`③ ${id}/${s.id} — 좌표 0~100% 안`, s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100);
      const j = T.judgeReply(X.spotScenario(s), s.line);
      ok(`③ ${id}/${s.id} — 핫스팟 문장 75% 채점 통과 “${s.line}”`, j.ok === true, `${j.score}%`);
      for (const a of s.alts || []) {
        const ja = T.judgeReply(X.spotScenario(s), a);
        ok(`③ ${id}/${s.id} — 핫스팟 대체 표현 통과 “${a}”`, ja.ok === true, `${ja.score}%`);
      }
    }
    let closest = 999;
    for (let i = 0; i < b.hotspots.length; i += 1) {
      for (let k = i + 1; k < b.hotspots.length; k += 1) closest = Math.min(closest, Math.hypot(b.hotspots[i].x - b.hotspots[k].x, b.hotspots[i].y - b.hotspots[k].y));
    }
    ok(`③ ${id} — 핫스팟끼리 5% 이상 떨어짐(겹침 0)`, closest >= 5, `가장 가까운 거리 ${closest.toFixed(1)}%`);
    // object-cover 좌표 검증 — 390×844 · 390×680 화면에서도 모든 핫스팟이 화면 안에 보인다
    for (const [w, h] of [[390, 844], [390, 680], [360, 640], [720, 1280]]) {
      const box = X.coverBox(w, h);
      const visible = b.hotspots.every((s) => {
        const sp = X.spotScreenPos(s, box);
        return sp.x >= 0 && sp.x <= w && sp.y >= 0 && sp.y <= h;
      });
      ok(`③ ${id} — object-cover ${w}×${h} 에서 핫스팟 6개 모두 화면 안 좌표`, visible && box.width >= w - 0.5 && box.height >= h - 0.5);
    }
  }
  // 브리프 지정 주제가 실제로 들어갔는지
  const hg = (id, text) => HONGDAE_BUILDINGS[id].scenarios.some((s) => s.model.includes(text));
  ok("③ 옷가게 — 입어보기 · 사이즈 · 색상 · 할인 · 환불 · 포장", hg("hdclothes", "입어 봐도") && hg("hdclothes", "사이즈") && hg("hdclothes", "색") && hg("hdclothes", "할인") && hg("hdclothes", "환불") && hg("hdclothes", "포장"));
  ok("③ 떡볶이 식당 — 주문 · 매운맛 · 어묵 · 사리 추가 · 계산 · 물/단무지", hg("hdtteok", "떡볶이") && hg("hdtteok", "맵게") && hg("hdtteok", "어묵") && hg("hdtteok", "사리") && hg("hdtteok", "계산") && hg("hdtteok", "단무지"));
  ok("③ K-팝 굿즈샵 — 앨범 · 포토카드 · 응원봉 · 선물 · 재고 · 계산", hg("hdkpop", "앨범") && hg("hdkpop", "포토카드") && hg("hdkpop", "응원봉") && hg("hdkpop", "선물") && hg("hdkpop", "재고") && hg("hdkpop", "계산"));
  ok("③ 버스킹 광장 — 칭찬 · 사진 · 곡명 · 신청 · 응원 · 길 묻기", hg("hdbusking", "잘하세요") && hg("hdbusking", "사진") && hg("hdbusking", "제목") && hg("hdbusking", "불러") && hg("hdbusking", "응원") && hg("hdbusking", "어디로"));
  ok("③ 미용실 — 커트 · 펌 · 염색 · 앞머리 · 샴푸 · 가격", hg("hdsalon", "잘라") && hg("hdsalon", "펌") && hg("hdsalon", "염색") && hg("hdsalon", "앞머리") && hg("hdsalon", "샴푸") && hg("hdsalon", "가격"));
  ok("③ 홍대입구역 — 노선 · 교통카드 충전 · 출구 · 환승 · 막차 · 익선동", hg("hdsubway", "노선") && hg("hdsubway", "충전") && hg("hdsubway", "출구") && hg("hdsubway", "환승") && hg("hdsubway", "막차") && hg("hdsubway", "익선동"));

  // TownPage 가 홍대 6곳도 기존 공통 컴포넌트(TownRoleplay)로 렌더
  const TOWN = src("pages/TownPage.jsx");
  ok("③ TownPage — 홍대 실내도 공통 풀블리드 + TownRoleplay (전용 하드코딩 0)", TOWN.includes("fullInside.id === \"bank\" || fullInside.id === \"school\"") && TOWN.includes("fullInside.shop ?") && TOWN.includes("<TownRoleplay") && !TOWN.includes("full-hongdae-"));
}

/* ④ 내 방 3개 + ⑤ 소품 바닥 고정 */
{
  ok("④ 방 3개 — living · bedroom · rooftop", MINIROOM_ROOMS.length === 3 && MINIROOM_ROOMS.map((r) => r.id).join(",") === "living,bedroom,rooftop");
  ok("④ 탭 이름 — 1층 거실 · 2층 침실 · 옥상 테라스", MINIROOM_ROOMS.map((r) => r.name).join(",") === "1층 거실,2층 침실,옥상 테라스");
  ok("④ 배경 그림 — room-empty.png(기존) · miniroom-bedroom.png · miniroom-rooftop.png", MINIROOM_ROOM_MAP.living.img === "room-empty.png" && MINIROOM_ROOM_MAP.bedroom.img === "miniroom-bedroom.png" && MINIROOM_ROOM_MAP.rooftop.img === "miniroom-rooftop.png");
  for (const r of MINIROOM_ROOMS) {
    const f = `public/miniroom/${r.img}`;
    const sz = exists(f) ? pngSize(path.join(ROOT, f)) : null;
    ok(`④ ${r.img} PNG 960×1031(방 무대 비율) · 300KB 미만`, Boolean(sz) && sz.w === 960 && sz.h === 1031 && sz.bytes < 300 * 1024, sz ? `${sz.w}×${sz.h} ${Math.round(sz.bytes / 1024)}KB` : "없음");
  }
  ok("④ 방 저장 키 kcf_miniroom_roomtab_v1 · 방마다 소품 배치 기본값(roomPlaced)", MINIROOM_ROOMTAB_KEY === "kcf_miniroom_roomtab_v1" && MINIROOM_ROOM_DEFAULTS.bedroom.length >= 1 && MINIROOM_ROOM_DEFAULTS.rooftop.length >= 1);
  ok("④ 새 방 기본 배치도 모두 바닥 마름모 안쪽", ["bedroom", "rooftop"].every((room) => MINIROOM_ROOM_DEFAULTS[room].every((p) => { const c = MR.miniroomFloorCoord(p.x, p.y); return c.s >= MR.MINIROOM_PROP_BOUNDS.sMin && c.s <= MR.MINIROOM_PROP_BOUNDS.sMax && c.t >= MR.MINIROOM_PROP_BOUNDS.tMin && c.t <= MR.MINIROOM_PROP_BOUNDS.tMax; })));

  // ⑤ 분홍 쿠션 화분 위 붕 뜨는 위치 오류 수리
  ok("⑤ 기본 배치 — 화분·방석·라면 모두 바닥 마름모 안쪽 (방석이 화분 위에 붕 뜨지 않는다)", MINIROOM_WELCOME_PLACED.every((p) => { const c = MR.clampPropToFloor(p.x, p.y); return c.x === p.x && c.y === p.y; }));
  const s0 = MR.defaultState();
  ok("⑤ defaultState — placed 3개 그대로 · 방석은 바닥 안쪽(예전 27,85 는 마름모 밖이었다)", s0.placed.length === 3 && s0.placed.find((p) => p.id === "cushion").y <= 84 && MR.miniroomFloorCoord(s0.placed.find((p) => p.id === "cushion").x, s0.placed.find((p) => p.id === "cushion").y).t <= 1.03);
  const wall = MR.clampPropToFloor(14, 63);
  const wallC = MR.miniroomFloorCoord(wall.x, wall.y);
  ok("⑤ 화분 위·벽 쪽(14, 63)으로 끌어도 바닥 마름모 안쪽으로 스냅(clampPropToFloor)", wallC.s >= MR.MINIROOM_PROP_BOUNDS.sMin - 1e-6 && wallC.s <= MR.MINIROOM_PROP_BOUNDS.sMax + 1e-6 && wallC.t >= MR.MINIROOM_PROP_BOUNDS.tMin - 1e-6 && wallC.t <= MR.MINIROOM_PROP_BOUNDS.tMax + 1e-6, JSON.stringify(wall));
  const legacy = MR.normalizeState({ rice: 30, lifetime: 30, placed: [{ id: "cushion", x: 14, y: 63 }, { id: "plant", x: 20, y: 64 }] });
  ok("⑤ 옛 세이브의 붕 뜬 방석(14, 63) → 불러올 때 바닥으로 스냅", legacy.placed.every((p) => { const c = MR.miniroomFloorCoord(p.x, p.y); return c.s >= 0.019 && c.t >= 0.059 && c.s <= 1.021 && c.t <= 1.021; }), JSON.stringify(legacy.placed));
  const mvWall = MR.moveProp(s0, "cushion", 14, 63);
  ok("⑤ moveProp — 화분 위로 끌어도 바닥 안쪽(clampPropToFloor 와 같은 값)", (() => { const p = mvWall.placed.find((x) => x.id === "cushion"); const c = MR.clampPropToFloor(14, 63); return p.x === c.x && p.y === c.y; })());

  // 방마다 따로 배치
  const st = MR.defaultState();
  ok("④ placedForRoom — living 은 기존 state.placed 그대로", MR.placedForRoom(st, "living") === st.placed);
  ok("④ placedForRoom — bedroom · rooftop 은 roomPlaced 기본 배치", MR.placedForRoom(st, "bedroom").length === MINIROOM_ROOM_DEFAULTS.bedroom.length && MR.placedForRoom(st, "rooftop").length === MINIROOM_ROOM_DEFAULTS.rooftop.length);
  const moved = MR.moveProp(st, "cushion", 60, 76, "bedroom");
  ok("④ moveProp(room='bedroom') — 침실 방석만 옮기고 1층 거실 방석은 그대로", moved.roomPlaced.bedroom.find((p) => p.id === "cushion").x !== st.roomPlaced.bedroom.find((p) => p.id === "cushion").x && moved.placed.find((p) => p.id === "cushion").x === st.placed.find((p) => p.id === "cushion").x);
  ok("④ moveProp 반환 불변 — 원본 상태 안 바뀜", st.roomPlaced.bedroom.find((p) => p.id === "cushion").x === 34);
  const toggled = MR.togglePlacement(st, "ramen", "rooftop");
  ok("④ togglePlacement(room='rooftop') — 옥상에서만 빼고 1층 거실은 그대로", toggled.ok && toggled.placed === false && MR.placedForRoom(toggled.state, "rooftop").every((p) => p.id !== "ramen") && toggled.state.placed.some((p) => p.id === "ramen"));
  const toggledBack = MR.togglePlacement(toggled.state, "ramen", "rooftop");
  ok("④ togglePlacement 다시 놓기 — 바닥 안쪽 기본 위치", toggledBack.ok && toggledBack.placed === true && (() => { const p = MR.placedForRoom(toggledBack.state, "rooftop").find((x) => x.id === "ramen"); const c = MR.clampPropToFloor(p.x, p.y); return p.x === c.x && p.y === c.y; })());
  const front = MR.bringPropToFront(st, "cushion", "bedroom");
  ok("④ bringPropToFront(room='bedroom') — 침실 배치 맨 뒤로", MR.placedForRoom(front, "bedroom")[MR.placedForRoom(front, "bedroom").length - 1].id === "cushion");
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  MR.saveMiniroomState(moved, storage);
  const back = MR.loadMiniroomState(storage);
  ok("④ 저장 → 복원 라운드트립에 roomPlaced(침실 방석 위치) 유지", back.roomPlaced.bedroom.find((p) => p.id === "cushion").x === moved.roomPlaced.bedroom.find((p) => p.id === "cushion").x);
  ok("④ 옛 세이브(roomPlaced 없음) → 기본 배치로 채움 · 크래시 0", MR.normalizeState({ rice: 10, lifetime: 10 }).roomPlaced.bedroom.length === MINIROOM_ROOM_DEFAULTS.bedroom.length);
  ok("④ 깨진 roomPlaced 정리 — 없는 소품·중복 제거 · 좌표 clamp", (() => { const r = MR.normalizeState({ roomPlaced: { bedroom: [{ id: "ramen", x: 999, y: -50 }, { id: "ramen", x: 30, y: 70 }, { id: "bogus", x: 30, y: 70 }] } }); return r.roomPlaced.bedroom.length === 1 && r.roomPlaced.bedroom[0].id === "ramen" && r.roomPlaced.bedroom[0].x === MR.clampPropToFloor(999, -50).x; })());

  // 배선 — Stage · Page
  const STAGE = src("components/miniroom/MiniRoomStage.jsx");
  const PAGE = src("pages/MiniRoomPage.jsx");
  ok("④ MiniRoomStage — room prop 배경 그림 교체 · 옥상은 벚꽃잎 끔 · data-room-img", STAGE.includes("room = null") && STAGE.includes("const roomImg = (room && room.img) || \"room-empty.png\"") && STAGE.includes("const roomPetals = !room || room.petals !== false") && STAGE.includes("data-room-img={roomImg}") && STAGE.includes("{roomPetals ? ("));
  ok("④ MiniRoomPage — 방 탭 3개(miniroom-room-tabs · miniroom-room-tab-<id>) · switchRoom · 고른 방 기억", PAGE.includes('data-testid="miniroom-room-tabs"') && PAGE.includes("data-testid={`miniroom-room-tab-${r.id}`}") && PAGE.includes("const switchRoom = (id) => {") && PAGE.includes("window.localStorage.setItem(MINIROOM_ROOMTAB_KEY, roomTab)"));
  ok("④ MiniRoomPage — 방마다 placedForRoom(state, roomTab) · moveProp/togglePlacement/bringPropToFront 에 roomTab 전달 · Stage room={roomDef}", PAGE.includes("placedForRoom(state, roomTab)") && PAGE.includes("moveProp(s, id, x, y, roomTab)") && PAGE.includes("bringPropToFront(s, selectedId, roomTab)") && PAGE.includes("togglePlacement(state, selectedId, roomTab)") && PAGE.includes("togglePlacement(state, propId, roomTab)") && PAGE.includes("room={roomDef}"));
  ok("④ 기존 미니룸 기능 100% 보존 — 걷기·강아지·소품 드래그·현관문 포털·상점", PAGE.includes("walkControls={isOwn}") && PAGE.includes("portal={townDoor}") && PAGE.includes("pet={activePetDef}") && PAGE.includes("onMoveProp={onMoveProp}") && STAGE.includes("onPointerMove={interactive ? handleMove : undefined}"));
}

/* ⑤-b 마을 아바타 확대 (성헌님 실폰 피드백 · 약 1.4배 · 강아지 비례 확대 · 그림자 연동) */
{
  ok("⑤-b 마을 아바타 높이 — 5.8%~7.7% (기존 4.1~5.45% → 약 1.41배)", T.TOWN_CHAR_H_TOP === 5.8 && T.TOWN_CHAR_H_BOTTOM === 7.7 && T.townCharHeightPct(-100) === 5.8 && T.townCharHeightPct(500) === 7.7 && Math.abs(T.townCharHeightPct(500) / 5.45 - 1.41) < 0.02);
  ok("⑤-b y 원근 스케일 그대로 — 위 작게(0.75배) · 아래 크게(1.0배) · 너비도 y 에 비례", T.townPerspectiveScale(15) > 0.74 && T.townPerspectiveScale(15) < 0.78 && T.townPerspectiveScale(92) === 1 && T.townCharWidthPct(15) > 5.2 && T.townCharWidthPct(15) < 5.6 && T.townCharWidthPct(92) > 6.9 && T.townCharWidthPct(92) < 7.4);
  ok("⑤-b 발밑 타원 그림자 scaleX 연동 그대로(걷기 4프레임 0.86~1.06배) · 그림자는 캐릭터 너비의 64%", (() => { const sh = { style: {}, dataset: {} }; S.applyShadowScale(sh, 2); return /scaleX\(0\.86\)/.test(sh.style.transform) && /scaleX\(1\.06\)/.test((() => { const s2 = { style: {}, dataset: {} }; S.applyShadowScale(s2, 1); return s2.style.transform; })()) && src("pages/TownPage.jsx").includes("width: \"64%\"") && src("pages/TownPage.jsx").includes("applyShadowScale(shadowRef.current, col)"); })());
  ok("⑤-b 따라오는 강아지 — 주인 너비의 0.92배(기존 0.86 → 살짝 확대) · 주인 확대와 함께 절대 크기도 커진다", P.PET_FRAME_SCALE === 0.92 && P.petWidthPct(T.townCharWidthPct(92)) > 6.4 && P.petWidthPct(T.townCharWidthPct(15)) > 4.8 && src("pages/TownPage.jsx").includes("petWidthPct(townCharWidthPct(s.y))"));
  ok("⑤-b 내 방(미니룸) 아바타 크기는 그대로(요청: 마을 Town 아바타만)", MINIROOM_PROP_MAP.plant && true && src("data/miniroomData.js").includes("w: 15 }") && !src("data/miniroomData.js").includes("w: 21 }"));
}

/* ⑥ SW v2.0.0 · 안전 원칙 */
{
  const SW = read("public/sw.js");
  ok("⑥ SW 캐시 malmunclick-v2.0.0+ (v2.1.0 포함)", /const CACHE = 'malmunclick-v2\.\d+\.\d+';/.test(SW), (SW.match(/const CACHE = '[^']+';/) || [])[0]);
  ok("⑥ SW v2.0.0 변경 주석 — 홍대·지하철 이동·내 방 3개·분홍 쿠션·clampPropToFloor·malmunclick-v2.0.0", SW.includes("(v2.0.0)") && SW.includes("홍대") && SW.includes("지하철 구역 이동") && SW.includes("내 방 3개") && SW.includes("clampPropToFloor") && SW.includes("malmunclick-v2.0.0"));
  ok("⑥ SW 이전 버전 주석(v1.3.2 · v1.3.1 · v1.3.0 · v1.2.1 · v1.1.98) 보존", ["(v1.3.2)", "(v1.3.1)", "(v1.3.0)", "(v1.2.1)", "(v1.1.98)"].every((v) => SW.includes(v)));
  ok("⑥ public/miniroom PNG 총 용량 3MB 미만", (() => {
    const dir = path.join(ROOT, "public/miniroom");
    const total = fs.readdirSync(dir).filter((f) => f.endsWith(".png")).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0);
    return total < 3 * 1024 * 1024;
  })());
  const files = {
    "pages/TownPage.jsx": src("pages/TownPage.jsx"),
    "pages/MiniRoomPage.jsx": src("pages/MiniRoomPage.jsx"),
    "components/miniroom/MiniRoomStage.jsx": src("components/miniroom/MiniRoomStage.jsx"),
    "data/townData.js": src("data/townData.js"),
    "data/miniroomData.js": src("data/miniroomData.js"),
    "lib/town.js": src("lib/town.js"),
    "lib/miniroom.js": src("lib/miniroom.js"),
  };
  const joined = Object.values(files).join("\n");
  ok("⑥ 서버 호출·유료 API 0 (firebase·fetch·gemini 없음)", !/firebase|firestore|setDoc\(|addDoc\(|getDocs\(|collection\(|generativelanguage|openai|gemini|fetch\(/i.test(joined));
  ok("⑥ 현금 결제·구독·환전·충전하기 UI 0", !/stripe|checkout|결제하기|구독하기|충전하기|환전하기|priceKRW/i.test(joined));
  ok("⑥ 금지어 0 (e스포츠·국가공인·취업 보장·누구나 무료·과금 0원) · 도토리 0", !/e스포츠|국가공인|취업\s*보장|누구나\s*무료|과금\s*0원|도토리|🌰|acorn/i.test(joined));
  ok("⑥ 이메일·전화번호 하드코딩 0", !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(joined) && !/010-\d{4}-\d{4}/.test(joined));
  ok("⑥ 쌀알은 기존 localStorage(kcf_miniroom_v1)에만 · 공식 랭킹(Firestore) 분리 유지", MR.MINIROOM_STORAGE_KEY === "kcf_miniroom_v1" && files["lib/miniroom.js"].includes("MINIROOM_STORAGE_KEY = 'kcf_miniroom_v1'"));
}

if (fails.length) {
  console.log(`\n🚇 미니 서울 v2.0.0 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🚇 미니 서울 v2.0.0(홍대 6곳 · 지하철 이동 · 내 방 3개 · 소품 바닥 고정) 회귀 테스트: ${pass}/${pass} PASS`);

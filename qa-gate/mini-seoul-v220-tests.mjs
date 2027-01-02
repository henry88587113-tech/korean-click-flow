// 2027-01-02 🗼🏯 미니 서울 v2.2.0 회귀 테스트 — 남산·경복궁 오픈 + 홍대 랜드마크 + 🔊 듣기(TTS) 수리
//   node qa-gate/mini-seoul-v220-tests.mjs
//
//  ① 지하철 4개 탭 전부 활성화(곧 오픈 0) · 남산·경복궁 지도 PNG 768×1024 · TownPage 4구역 공통 표(DISTRICT_DATA)
//  ② 남산 6곳 — 문 zIndex 2500 · 문 박스 겹침 0 · 문 앞/출구 안전 · BFS 걸어서 반경 안 40칸 이상 · 출구 도달
//  ③ 경복궁 6곳 — 궁궐 콘셉트 이름 · 문 zIndex 2500 · 문 박스 겹침 0 · BFS 40칸 이상 · 출구 도달
//  ④ 신규 실내 12곳 — 9:16 풀블리드(720×1280 · 120~380KB) · 질문 6개×12=72 judgeReply 75%+ · 핫스팟 6개×12=72 coverBox 화면 안
//  ⑤ 홍대 랜드마크 보강 — 9번출구 아치 충돌 블록(hongdae-arch) · 기존 6곳 좌표·문 박스·BFS 100% 무손상
//  ⑥ 🎤 말로 이동하기 — 26곳(익선동 8·홍대 6·남산 6·경복궁 6) + 구역 4곳 파싱 · 신규 12곳 실제 걷기 규칙 도착 시뮬레이션
//  ⑦ 🔊 듣기(TTS) 수리 — speakKorean cancel 뒤 70ms 지연 · paused resume · ko-KR 음성 우선 선택 · voiceschanged 1회 대기 ·
//     __townLastUtterance 참조 유지 · 음성 0개/오류 안내 토스트(TOWN_TTS_NOTICE) · 3개 컴포넌트 + TownPage 듣기 버튼 배선
//  ⑧ 말하기(SpeechRecognition) 3곳(🎤 가자! · 말해 보기 · 따라 말하기) ko-KR·1회성·타임아웃·정리 점검
//  ⑨ SW malmunclick-v2.2.0 · 안전 원칙(서버 0 · 결제 0 · 유료 API 0 · PNG 총 3MB 미만)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TOWN_PORTALS,
  TOWN_BUILDINGS,
  TOWN_SPAWN,
  TOWN_DISTRICTS,
  TOWN_DISTRICT_MAP,
  HONGDAE_PORTALS,
  HONGDAE_BUILDINGS,
  HONGDAE_SPAWN,
  NAMSAN_MAP,
  NAMSAN_SPAWN,
  NAMSAN_PORTALS,
  NAMSAN_BUILDINGS,
  GYEONGBOK_MAP,
  GYEONGBOK_SPAWN,
  GYEONGBOK_PORTALS,
  GYEONGBOK_BUILDINGS,
  TOWN_PORTAL_Z,
  TOWN_DOOR_LEAK_Z,
  TOWN_BOUNDS,
} from "../src/data/townData.js";
import * as T from "../src/lib/town.js";
import * as X from "../src/lib/townExplore.js";
import * as V from "../src/lib/townVoiceNav.js";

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

const insideB = (x, y) => x >= 0 && x <= 100 && y >= 0 && y <= 100;
const portalBfs = (spawn, portals, blocks) => {
  const step = 0.25;
  const key = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`;
  const q = [{ x: spawn.x, y: spawn.y }];
  const seen = new Set([key(spawn.x, spawn.y)]);
  while (q.length) {
    const c = q.shift();
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = Math.round((c.x + dx) * 100) / 100;
      const ny = Math.round((c.y + dy) * 100) / 100;
      if (nx < 5 || nx > 95 || ny < 6 || ny > 96) continue;
      if (T.pointBlocked(nx, ny, blocks, T.TOWN_CHAR_MARGIN)) continue;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      q.push({ x: nx, y: ny });
    }
  }
  return { seen, key, reach: Array.from(seen).map((k) => k.split(",").map(Number)) };
};

/* ① 지하철 4개 탭 전부 활성화 + 지도 */
{
  ok("① 구역 4곳 — 익선동 · 홍대 · 남산 · 경복궁", TOWN_DISTRICTS.length === 4 && TOWN_DISTRICTS.map((d) => d.id).join(",") === "iksun,hongdae,namsan,gyeongbok");
  ok("① 4개 구역 모두 open — 곧 오픈(soon) 0", TOWN_DISTRICTS.every((d) => d.status === "open") && TOWN_DISTRICTS.every((d) => d.mapImg && exists(`public/miniroom/${d.mapImg}`)));
  ok("① 남산·경복궁 이름·번호 — 3. 남산(🗼) · 4. 경복궁(🏯)", TOWN_DISTRICT_MAP.namsan.no === 3 && TOWN_DISTRICT_MAP.namsan.name === "남산" && TOWN_DISTRICT_MAP.namsan.emoji === "🗼" && TOWN_DISTRICT_MAP.gyeongbok.no === 4 && TOWN_DISTRICT_MAP.gyeongbok.name === "경복궁" && TOWN_DISTRICT_MAP.gyeongbok.emoji === "🏯");
  ok("① 구역 sub — 남산 'N서울타워·산책길 · 6곳' · 경복궁 '궁궐·한복·찻집 · 6곳'", TOWN_DISTRICT_MAP.namsan.sub.includes("N서울타워") && TOWN_DISTRICT_MAP.namsan.sub.includes("6곳") && TOWN_DISTRICT_MAP.gyeongbok.sub.includes("궁궐") && TOWN_DISTRICT_MAP.gyeongbok.sub.includes("6곳"));
  for (const [name, file, meta] of [["남산", "town-map-namsan.png", NAMSAN_MAP], ["경복궁", "town-map-gyeongbok.png", GYEONGBOK_MAP]]) {
    const f = `public/miniroom/${file}`;
    const sz = exists(f) ? pngSize(path.join(ROOT, f)) : null;
    ok(`① ${name} 지도 ${file} — PNG 768×1024(3:4) · 400KB 미만`, Boolean(sz) && sz.w === 768 && sz.h === 1024 && sz.bytes < 400 * 1024 && meta.img === file && meta.w === 768 && meta.h === 1024, sz ? `${sz.w}×${sz.h} ${Math.round(sz.bytes / 1024)}KB` : "없음");
  }
  const TOWN = src("pages/TownPage.jsx");
  ok("① TownPage — 4개 구역 공통 표 DISTRICT_DATA(익선동·홍대·남산·경복궁) · districtData()", ["iksun:", "hongdae:", "namsan:", "gyeongbok:"].every((k) => TOWN.includes(k)) && TOWN.includes("const DISTRICT_DATA = {") && TOWN.includes("const districtData = (id) => DISTRICT_DATA[id] || DISTRICT_DATA.iksun;"));
  ok("① TownPage — activeMap/Portals/Blocks/Spawn 를 dd 에서 고른다(구역 하드코딩 제거)", TOWN.includes("const dd = districtData(district);") && TOWN.includes("const activeMap = dd.map;") && TOWN.includes("const activeSpawn = dd.spawn;") && TOWN.includes("const activePortals = dd.portals;") && TOWN.includes("const activePortalMap = dd.portalMap;") && TOWN.includes("const activeBlocks = dd.blocks;") && !TOWN.includes("isHongdae"));
  ok("① TownPage — 지하철 탭은 TOWN_DISTRICTS 4개 전부(곧 오픈 배지 코드는 남지만 4개 다 open 이라 안 뜬다)", TOWN.includes("TOWN_DISTRICTS.map((d) => {") && TOWN.includes("const soon = d.status !== \"open\";") && TOWN_DISTRICTS.every((d) => d.status === "open"));
  ok("① TownPage — 익선동 미니 건물·오클루더는 익선동 지도에서만(isIksun)", TOWN.includes("{isIksun && TOWN_SHOPS.map(") && TOWN.includes("{isIksun && TOWN_OCCLUDERS.map("));
  ok("① TownPage — 입장/퇴장/말로 이동이 구역별 portalMap·blocks·buildings 를 그대로 쓴다", TOWN.includes("districtData(district).portalMap[insideId]") && TOWN.includes("districtData(cmd.district).portalMap") && TOWN.includes("const blocks = districtData(distId).blocks;") && TOWN.includes("districtData(district).buildings[insideId]") && TOWN.includes("districtData(d.id).spawn"));
  ok("① TownPage — 실내 스크롤 잠금도 구역별 건물(districtData(district).buildings[insideId]) 로 검사", TOWN.includes("const insideB = insideId ? districtData(district).buildings[insideId] : null;"));
  ok("① TownPage — 실내는 기존 공통 컴포넌트(TownRoleplay·TownExploreOverlay) 재사용, 남산·경복궁 전용 하드코딩 0", TOWN.includes("<TownRoleplay") && TOWN.includes("<TownExploreOverlay") && !TOWN.includes("full-namsan-") && !TOWN.includes("full-gyeongbok-") && !TOWN.includes("namsan_tower") && !TOWN.includes("gyeongbok_hanbok"));
  ok("① TownPage — 폴백 패널 구역 칩은 열린 구역(TOWN_DISTRICTS)에서 만든다", TOWN.includes("TOWN_DISTRICTS.filter((d) => d.status === \"open\")") && TOWN.includes("town-voice-chip-district-"));
}

/* ②③ 남산·경복궁 6곳 — 문·충돌·BFS */
{
  const SETS = [
    ["남산", NAMSAN_SPAWN, NAMSAN_PORTALS, T.NAMSAN_BLOCKS, NAMSAN_BUILDINGS, ["namsan_tower", "namsan_cablecar", "namsan_lock", "namsan_dongas", "namsan_pavilion", "namsan_gift"], ["N서울타워", "케이블카", "사랑의 자물쇠", "남산 돈가스", "팔각정 전망대", "타워 기념품샵"]],
    ["경복궁", GYEONGBOK_SPAWN, GYEONGBOK_PORTALS, T.GYEONGBOK_BLOCKS, GYEONGBOK_BUILDINGS, ["gyeongbok_photo", "gyeongbok_geunjeongjeon", "gyeongbok_guard", "gyeongbok_hanbok", "gyeongbok_teahouse", "gyeongbok_hangwa"], ["광화문 포토존", "근정전", "수문장 교대식", "궁중 한복방", "전통 찻집", "궁중 한과방"]],
  ];
  for (const [name, spawn, portals, blocks, buildings, ids, names] of SETS) {
    ok(`${name} — 포털 정확히 6곳 · id 순서`, portals.length === 6 && portals.map((p) => p.id).join(",") === ids.join(","));
    ok(`${name} — 장소 이름 순서 그대로`, portals.map((p) => p.name).join(",") === names.join(","));
    ok(`${name} — 모든 포털에 이모지·sub·배지·문·발광·문앞·출구·반경`, portals.every((p) => p.emoji && p.sub && p.badge && p.door && p.leak && p.front && p.exit && p.r > 0));
    ok(`${name} — 좌표·배지·문·출구 모두 지도 0~100% 안`, portals.every((p) => insideB(p.x, p.y) && insideB(p.badge.x, p.badge.y) && insideB(p.front.x, p.front.y) && insideB(p.exit.x, p.exit.y) && insideB(p.leak.x, p.leak.y)));
    ok(`${name} — 문 터치 박스 최소 14×12 · 지도 안 · zIndex 2500(TOWN_PORTAL_Z) > 건물 z(townZFor) · 발광 2490`, TOWN_PORTAL_Z === 2500 && TOWN_DOOR_LEAK_Z === 2490 && portals.every((p) => p.door.w >= 14 && p.door.h >= 12 && p.door.x - p.door.w / 2 >= 0 && p.door.x + p.door.w / 2 <= 100 && p.door.y - p.door.h / 2 >= 0 && p.door.y + p.door.h / 2 <= 100 && TOWN_PORTAL_Z > T.townZFor(p.door.y + p.door.h / 2)));
    ok(`${name} — 문 박스 6곳 서로 겹침 0`, (() => {
      for (let i = 0; i < portals.length; i += 1) for (let j = i + 1; j < portals.length; j += 1) {
        const a = portals[i].door; const b = portals[j].door;
        const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
        const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
        if (ox > 0 && oy > 0) return false;
      }
      return true;
    })());
    ok(`${name} — 발광 힌트(leak)가 문 박스 안`, portals.every((p) => Math.abs(p.leak.x - p.door.x) <= p.door.w / 2 && Math.abs(p.leak.y - p.door.y) <= p.door.h / 2 && p.leak.w > 0 && p.leak.w < 10));
    ok(`${name} — 스폰 (${spawn.x}, ${spawn.y}) 충돌 밖 · 어느 포털 반경 밖`, !T.pointBlocked(spawn.x, spawn.y, blocks, T.TOWN_CHAR_MARGIN) && T.nearestPortal(spawn.x, spawn.y, portals) === null);
    ok(`${name} — 걸을 수 없는 충돌 블록에 주요 건물 5곳 포함`, blocks.length >= 5 && (name === "남산" ? ["namsan-tower", "namsan-pavilion", "namsan-dongas", "namsan-gift", "namsan-cablecar"] : ["gb-geunjeongjeon", "gb-hanbok", "gb-teahouse", "gb-hangwa", "gb-photo-gate", "gb-guardpost"]).every((bid) => blocks.some((b) => b.id === bid)));
    for (const p of portals) {
      ok(`${name} ${p.emoji} ${p.name} — 문 앞(front ${p.front.x}, ${p.front.y}) 블록 밖 · 반경 안 · nearestPortal === ${p.id}`, !T.pointBlocked(p.front.x, p.front.y, blocks, T.TOWN_CHAR_MARGIN) && T.portalDistance(p, p.front.x, p.front.y) <= p.r && (T.nearestPortal(p.front.x, p.front.y, portals) || {}).id === p.id);
      ok(`${name} ${p.emoji} ${p.name} — 출구(exit ${p.exit.x}, ${p.exit.y}) 블록 밖 · 어느 포털 반경 밖`, !T.pointBlocked(p.exit.x, p.exit.y, blocks, T.TOWN_CHAR_MARGIN) && T.nearestPortal(p.exit.x, p.exit.y, portals) === null);
    }
    const { seen, key, reach } = portalBfs(spawn, portals, blocks);
    ok(`${name} — BFS 걸어 다닐 수 있는 칸 2만 칸 이상`, reach.length >= 20000, String(reach.length));
    for (const p of portals) {
      const own = reach.filter(([x, y]) => T.portalDistance(p, x, y) <= p.r && (T.nearestPortal(x, y, portals) || {}).id === p.id);
      ok(`${name} BFS ${p.emoji} ${p.name} — 걸어서 반경 안에 들어 [입장]이 켜지는 칸 40개 이상`, own.length >= 40, `${own.length}칸`);
      ok(`${name} BFS ${p.emoji} ${p.name} — 문 앞·출구가 스폰에서 걸어 닿는 곳`, seen.has(key(p.front.x, p.front.y)) && seen.has(key(p.exit.x, p.exit.y)));
    }
  }
  ok("경복궁 — 6곳 전부 궁궐 콘셉트 이름(광화문·근정전·수문장·한복방·찻집·한과방)", GYEONGBOK_PORTALS.every((p) => /광화문|근정전|수문장|한복|찻집|한과/.test(p.name)));
}

/* ④ 신규 실내 12곳 — 그림·미션·핫스팟 */
{
  const FULLS = {
    namsan_tower: "full-namsan-tower.jpg", namsan_cablecar: "full-namsan-cablecar.jpg", namsan_lock: "full-namsan-lock.jpg",
    namsan_dongas: "full-namsan-dongas.jpg", namsan_pavilion: "full-namsan-pavilion.jpg", namsan_gift: "full-namsan-giftshop.jpg",
    gyeongbok_photo: "full-gyeongbok-photozone.jpg", gyeongbok_geunjeongjeon: "full-gyeongbok-geunjeongjeon.jpg", gyeongbok_guard: "full-gyeongbok-guard.jpg",
    gyeongbok_hanbok: "full-gyeongbok-hanbok.jpg", gyeongbok_teahouse: "full-gyeongbok-teahouse.jpg", gyeongbok_hangwa: "full-gyeongbok-hangwa.jpg",
  };
  const ALL = { ...NAMSAN_BUILDINGS, ...GYEONGBOK_BUILDINGS };
  ok("④ 남산 건물 6곳 키", Object.keys(NAMSAN_BUILDINGS).join(",") === "namsan_tower,namsan_cablecar,namsan_lock,namsan_dongas,namsan_pavilion,namsan_gift");
  ok("④ 경복궁 건물 6곳 키", Object.keys(GYEONGBOK_BUILDINGS).join(",") === "gyeongbok_photo,gyeongbok_geunjeongjeon,gyeongbok_guard,gyeongbok_hanbok,gyeongbok_teahouse,gyeongbok_hangwa");
  ok("④ 신규 건물 총 12곳", Object.keys(ALL).length === 12);
  let totalScenarios = 0;
  let totalHotspots = 0;
  for (const [id, b] of Object.entries(ALL)) {
    ok(`④ ${id} — full = ${FULLS[id]} · 9:16(720×1280) JPEG · 120~380KB`, b.full === FULLS[id] && (() => { const f = `public/miniroom/${FULLS[id]}`; const s = exists(f) ? jpgSize(path.join(ROOT, f)) : null; return Boolean(s) && s.w === 720 && s.h === 1280 && s.bytes >= 120 * 1024 && s.bytes <= 380 * 1024; })(), (() => { const f = `public/miniroom/${FULLS[id]}`; const s = exists(f) ? jpgSize(path.join(ROOT, f)) : null; return s ? `${s.w}×${s.h} ${Math.round(s.bytes / 1024)}KB` : "없음"; })());
    ok(`④ ${id} — NPC 이름·이모지·첫 인사·안내·자유 탐험 안내`, Boolean(b.npcName && b.npcEmoji && b.greet && b.desc && b.exploreHint));
    ok(`④ ${id} — 질문(시나리오) 정확히 6개 · id 중복 0`, Array.isArray(b.scenarios) && b.scenarios.length === 6 && new Set(b.scenarios.map((s) => s.id)).size === 6);
    for (const sc of b.scenarios) {
      totalScenarios += 1;
      ok(`④ ${id}/${sc.id} — 제목·힌트·NPC 대사·모범 문장·응답·규칙`, Boolean(sc.title && sc.hint && sc.npc && sc.model && sc.reply) && Array.isArray(sc.rules) && sc.rules.length >= 1);
      ok(`④ ${id}/${sc.id} — 보기 3개 · 정답 정확히 1개`, Array.isArray(sc.choices) && sc.choices.length === 3 && sc.choices.filter((c) => c.ok).length === 1);
      const jm = T.judgeReply(sc, sc.model);
      ok(`④ ${id}/${sc.id} — 모범 문장 judgeReply 75%+ 통과`, jm.ok === true && jm.score >= 75, `${jm.score}%`);
      for (const a of sc.altModels || []) {
        const ja = T.judgeReply(sc, a);
        ok(`④ ${id}/${sc.id} — 대체 정상 표현 통과 “${a}”`, ja.ok === true, `${ja.score}%`);
      }
      for (const c of sc.choices) {
        const j = T.judgeReply(sc, c.text);
        ok(`④ ${id}/${sc.id} — 보기 판정 일치 “${c.text}”`, j.ok === Boolean(c.ok), `score=${j.score}`);
      }
      const good = sc.choices.find((c) => c.ok);
      ok(`④ ${id}/${sc.id} — 신뢰도 0.2는 unclear(차감 0)`, T.judgeReply(sc, good.text, { confidence: 0.2 }).reason === "unclear");
    }
    ok(`④ ${id} — 핫스팟 정확히 6개 · id 중복 0`, Array.isArray(b.hotspots) && b.hotspots.length === 6 && new Set(b.hotspots.map((s) => s.id)).size === 6);
    for (const s of b.hotspots) {
      totalHotspots += 1;
      ok(`④ ${id}/${s.id} — 이름·이모지·역할·물어보기·문장·팁·키워드`, Boolean(s.name && s.emoji && s.label && s.ask && s.line && s.tip) && Array.isArray(s.keywords) && s.keywords.length >= 1);
      ok(`④ ${id}/${s.id} — 좌표 0~100% 안`, s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100);
      const j = T.judgeReply(X.spotScenario(s), s.line);
      ok(`④ ${id}/${s.id} — 핫스팟 문장 75% 채점 통과 “${s.line}”`, j.ok === true, `${j.score}%`);
      for (const a of s.alts || []) {
        const ja = T.judgeReply(X.spotScenario(s), a);
        ok(`④ ${id}/${s.id} — 핫스팟 대체 표현 통과 “${a}”`, ja.ok === true, `${ja.score}%`);
      }
    }
    let closest = 999;
    for (let i = 0; i < b.hotspots.length; i += 1) for (let k = i + 1; k < b.hotspots.length; k += 1) closest = Math.min(closest, Math.hypot(b.hotspots[i].x - b.hotspots[k].x, b.hotspots[i].y - b.hotspots[k].y));
    ok(`④ ${id} — 핫스팟끼리 5% 이상 떨어짐(겹침 0)`, closest >= 5, `가장 가까운 거리 ${closest.toFixed(1)}%`);
    for (const [w, h] of [[390, 844], [390, 680], [360, 640], [720, 1280]]) {
      const box = X.coverBox(w, h);
      const visible = b.hotspots.every((s) => { const sp = X.spotScreenPos(s, box); return sp.x >= 0 && sp.x <= w && sp.y >= 0 && sp.y <= h; });
      ok(`④ ${id} — object-cover ${w}×${h} 에서 핫스팟 6개 모두 화면 안 좌표`, visible && box.width >= w - 0.5 && box.height >= h - 0.5);
    }
  }
  ok("④ 질문 6개×12곳 = 72 미션", totalScenarios === 72);
  ok("④ 핫스팟 6개×12곳 = 72 곳", totalHotspots === 72);

  // 브리프 지정 주제가 실제로 들어갔는지
  const has = (id, text) => ALL[id].scenarios.some((s) => s.model.includes(text));
  ok("④ N서울타워 — 전망대 티켓·야경·층수·사진·엘리베이터·인사", has("namsan_tower", "표") && has("namsan_tower", "야경") && has("namsan_tower", "몇 층") && has("namsan_tower", "사진") && has("namsan_tower", "엘리베이터") && has("namsan_tower", "안녕하세요"));
  ok("④ 케이블카 — 편도/왕복·표 구매·대기·소요 시간·고소공포·도착", has("namsan_cablecar", "왕복") && has("namsan_cablecar", "표는 어디") && has("namsan_cablecar", "기다려요") && has("namsan_cablecar", "걸려요") && has("namsan_cablecar", "무서워요") && has("namsan_cablecar", "도착"));
  ok("④ 사랑의 자물쇠 — 자물쇠 사기·메시지·걸기·사진·소원·열쇠", has("namsan_lock", "자물쇠 하나") && has("namsan_lock", "메시지") && has("namsan_lock", "걸어요") && has("namsan_lock", "사진") && has("namsan_lock", "소원") && has("namsan_lock", "열쇠"));
  ok("④ 남산 돈가스 — 주문·매운맛·리필·사이드·계산·포장", has("namsan_dongas", "돈가스 하나") && has("namsan_dongas", "매운") && has("namsan_dongas", "리필") && has("namsan_dongas", "우동") && has("namsan_dongas", "계산") && has("namsan_dongas", "포장"));
  ok("④ 팔각정 전망대 — 서울 전경·방향·바람·벤치·사진·휴식", has("namsan_pavilion", "전경") && has("namsan_pavilion", "어느 쪽") && has("namsan_pavilion", "바람") && has("namsan_pavilion", "벤치") && has("namsan_pavilion", "사진") && has("namsan_pavilion", "쉬고"));
  ok("④ 타워 기념품샵 — 엽서·마그넷·열쇠고리·선물·포장·가격", has("namsan_gift", "엽서") && has("namsan_gift", "마그넷") && has("namsan_gift", "열쇠고리") && has("namsan_gift", "선물") && has("namsan_gift", "포장") && has("namsan_gift", "얼마예요"));
  ok("④ 광화문 포토존 — 입장·시간·사진 부탁·휴궁일·해태·인사", has("gyeongbok_photo", "들어가도") && has("gyeongbok_photo", "몇 시") && has("gyeongbok_photo", "사진") && has("gyeongbok_photo", "쉬어요") && has("gyeongbok_photo", "해태") && has("gyeongbok_photo", "안녕하세요"));
  ok("④ 근정전 — 왕좌·역사·질문·조용히·길·감탄", has("gyeongbok_geunjeongjeon", "왕좌") && has("gyeongbok_geunjeongjeon", "지어졌어요") && has("gyeongbok_geunjeongjeon", "질문") && has("gyeongbok_geunjeongjeon", "조용히") && has("gyeongbok_geunjeongjeon", "길") && has("gyeongbok_geunjeongjeon", "멋있어요"));
  ok("④ 수문장 교대식 — 시간·사진·복장·북소리·자리·박수", has("gyeongbok_guard", "몇 시") && has("gyeongbok_guard", "사진") && has("gyeongbok_guard", "옷") && has("gyeongbok_guard", "북소리") && has("gyeongbok_guard", "어디에서 보는") && has("gyeongbok_guard", "박수"));
  ok("④ 궁중 한복방 — 대여·색상·사이즈·치마/저고리·반납·사진", has("gyeongbok_hanbok", "빌리고") && has("gyeongbok_hanbok", "분홍색") && has("gyeongbok_hanbok", "사이즈") && has("gyeongbok_hanbok", "치마와 저고리") && has("gyeongbok_hanbok", "반납") && has("gyeongbok_hanbok", "사진"));
  ok("④ 전통 찻집 — 대추차·유자차·오미자차·따뜻하게·다과·계산", has("gyeongbok_teahouse", "대추차") && has("gyeongbok_teahouse", "유자차") && has("gyeongbok_teahouse", "오미자차") && has("gyeongbok_teahouse", "따뜻하게") && has("gyeongbok_teahouse", "다과") && has("gyeongbok_teahouse", "계산"));
  ok("④ 궁중 한과방 — 약과·강정·선물세트·시식·포장·유통기한", has("gyeongbok_hangwa", "약과") && has("gyeongbok_hangwa", "강정") && has("gyeongbok_hangwa", "선물세트") && has("gyeongbok_hangwa", "먹어 봐도") && has("gyeongbok_hangwa", "포장") && has("gyeongbok_hangwa", "유통기한"));
}

/* ⑤ 홍대 랜드마크 보강 — 기존 6곳 무손상 + 아치 충돌 블록 */
{
  const map = exists("public/miniroom/town-map-hongdae.png") ? pngSize(path.join(ROOT, "public/miniroom/town-map-hongdae.png")) : null;
  ok("⑤ town-map-hongdae.png — 768×1024 · 350KB 미만 · 9번출구 아치 보강 지도", Boolean(map) && map.w === 768 && map.h === 1024 && map.bytes < 350 * 1024, map ? `${map.w}×${map.h} ${Math.round(map.bytes / 1024)}KB` : "없음");
  ok("⑤ 홍대 충돌 블록 — 기존 6개(hdclothes·hdkpop·hdtteok·hdsalon·hdsubway·hdbusking-stage) + 랜드마크 아치(hongdae-arch)", ["hdclothes", "hdkpop", "hdtteok", "hdsalon", "hdsubway", "hdbusking-stage", "hongdae-arch"].every((id) => T.HONGDAE_BLOCKS.some((b) => b.id === id)));
  ok("⑤ 홍대 아치 블록은 왼쪽 아래(9번출구 아치 자리) — rect x1 8~x2 39.5 · y1 80.5~y2 99.9", (() => { const b = T.HONGDAE_BLOCKS.find((x) => x.id === "hongdae-arch"); return b.kind === "rect" && b.x1 === 8 && b.y1 === 80.5 && b.x2 === 39.5 && b.y2 === 99.9; })());
  ok("⑤ 홍대 포털 6곳 좌표·이름 그대로", HONGDAE_PORTALS.length === 6 && HONGDAE_PORTALS.map((p) => p.id).join(",") === "hdclothes,hdkpop,hdtteok,hdsalon,hdbusking,hdsubway" && HONGDAE_PORTALS.map((p) => p.name).join(",") === "홍대 옷가게,K-팝 굿즈샵,떡볶이 식당,미용실,버스킹 광장,홍대입구역");
  for (const p of HONGDAE_PORTALS) {
    ok(`⑤ 홍대 ${p.emoji} ${p.name} — 문 앞·출구 안전 · 문 박스 안 겹침`, !T.pointBlocked(p.front.x, p.front.y, T.HONGDAE_BLOCKS, T.TOWN_CHAR_MARGIN) && (T.nearestPortal(p.front.x, p.front.y, HONGDAE_PORTALS) || {}).id === p.id && !T.pointBlocked(p.exit.x, p.exit.y, T.HONGDAE_BLOCKS, T.TOWN_CHAR_MARGIN) && T.nearestPortal(p.exit.x, p.exit.y, HONGDAE_PORTALS) === null);
  }
  const { seen, key, reach } = portalBfs(HONGDAE_SPAWN, HONGDAE_PORTALS, T.HONGDAE_BLOCKS);
  ok("⑤ 홍대 BFS — 걸어 다닐 수 있는 칸 2만 칸 이상", reach.length >= 20000, String(reach.length));
  for (const p of HONGDAE_PORTALS) {
    const own = reach.filter(([x, y]) => T.portalDistance(p, x, y) <= p.r && (T.nearestPortal(x, y, HONGDAE_PORTALS) || {}).id === p.id);
    ok(`⑤ 홍대 BFS ${p.name} — 반경 안 입장 칸 40개 이상 · 출구 도달`, own.length >= 40 && seen.has(key(p.exit.x, p.exit.y)), `${own.length}칸`);
  }
}

/* ⑥ 🎤 말로 이동하기 — 26곳 + 구역 4곳 */
{
  const NEW = {
    namsan_tower: ["N서울타워", "남산타워", "남산 타워", "서울타워", "타워"],
    namsan_cablecar: ["케이블카", "남산 케이블카"],
    namsan_lock: ["사랑의 자물쇠", "자물쇠"],
    namsan_dongas: ["남산 돈가스", "돈가스", "돈까스"],
    namsan_pavilion: ["팔각정 전망대", "팔각정"],
    namsan_gift: ["타워 기념품샵", "기념품샵"],
    gyeongbok_photo: ["광화문 포토존", "광화문", "포토존"],
    gyeongbok_geunjeongjeon: ["근정전"],
    gyeongbok_guard: ["수문장 교대식", "수문장", "교대식"],
    gyeongbok_hanbok: ["궁중 한복방", "한복방", "한복"],
    gyeongbok_teahouse: ["전통 찻집", "찻집"],
    gyeongbok_hangwa: ["궁중 한과방", "한과방", "한과"],
  };
  ok("⑥ 말로 이동 대상 26곳 — 익선동 8 + 홍대 6 + 남산 6 + 경복궁 6", V.VOICE_PLACES.length === 26);
  ok("⑥ 26곳 모두 실제 포털과 이름·이모지·구역 일치", V.VOICE_PLACES.every((p) => {
    const map = { iksun: TOWN_PORTALS, hongdae: HONGDAE_PORTALS, namsan: NAMSAN_PORTALS, gyeongbok: GYEONGBOK_PORTALS };
    const portal = (map[p.district] || []).find((q) => q.id === p.id);
    return portal && portal.name === p.name && portal.emoji === p.emoji;
  }));
  ok("⑥ 남산 6곳 · 경복궁 6곳 구역 분배", V.VOICE_PLACES.filter((p) => p.district === "namsan").length === 6 && V.VOICE_PLACES.filter((p) => p.district === "gyeongbok").length === 6);
  ok("⑥ 모든 26곳 포털이 말로 이동 목록에 포함", V.VOICE_PLACE_IDS.length === 26 && [...TOWN_PORTALS, ...HONGDAE_PORTALS, ...NAMSAN_PORTALS, ...GYEONGBOK_PORTALS].every((p) => V.VOICE_PLACES.some((v) => v.id === p.id)));
  for (const [id, list] of Object.entries(NEW)) {
    const district = V.VOICE_PLACES.find((p) => p.id === id).district;
    for (const alias of list) {
      const r = V.parseTownVoiceCommand(alias);
      ok(`⑥ 신규 별칭 “${alias}” → ${id}`, Boolean(r) && r.kind === "place" && r.placeId === id && r.district === district, JSON.stringify(r));
      const rGo = V.parseTownVoiceCommand(`${alias} 가자!`);
      ok(`⑥ 신규 별칭+가자 “${alias} 가자!” → ${id}`, Boolean(rGo) && rGo.kind === "place" && rGo.placeId === id, JSON.stringify(rGo));
    }
  }
  const SENTENCES = [
    ["남산타워 가자", "namsan_tower"],
    ["남산 타워 보러 갈래", "namsan_tower"],
    ["케이블카 타고 싶어", "namsan_cablecar"],
    ["사랑의 자물쇠 걸러 가자", "namsan_lock"],
    ["자물쇠 사러 가자", "namsan_lock"],
    ["남산 돈가스 먹자", "namsan_dongas"],
    ["돈까스 어디야", "namsan_dongas"],
    ["팔각정 전망대 가자", "namsan_pavilion"],
    ["팔각정에서 쉬고 싶어", "namsan_pavilion"],
    ["타워 기념품샵 들러", "namsan_gift"],
    ["기념품 사러 가자", "namsan_gift"],
    ["광화문 가자", "gyeongbok_photo"],
    ["광화문 포토존에서 사진 찍자", "gyeongbok_photo"],
    ["근정전 보러 가자", "gyeongbok_geunjeongjeon"],
    ["수문장 교대식 보자", "gyeongbok_guard"],
    ["수문장 언제 봐요", "gyeongbok_guard"],
    ["궁중 한복방 가자", "gyeongbok_hanbok"],
    ["한복 대여하러 가자", "gyeongbok_hanbok"],
    ["전통 찻집 가자", "gyeongbok_teahouse"],
    ["찻집에서 차 마시자", "gyeongbok_teahouse"],
    ["궁중 한과방 가자", "gyeongbok_hangwa"],
    ["한과 사러 가자", "gyeongbok_hangwa"],
  ];
  for (const [text, id] of SENTENCES) {
    const r = V.parseTownVoiceCommand(text);
    ok(`⑥ 자연어 “${text}” → ${id}`, Boolean(r) && r.kind === "place" && r.placeId === id, JSON.stringify(r));
  }
  for (const text of ["남산", "남산 가자", "남산공원 가자", "남산으로 데려가 줘"]) {
    const r = V.parseTownVoiceCommand(text);
    ok(`⑥ 구역 “${text}” → 남산(namsan)`, Boolean(r) && r.kind === "district" && r.district === "namsan", JSON.stringify(r));
  }
  for (const text of ["경복궁", "경복궁 가자", "경복궁으로 가자", "궁궐 가자"]) {
    const r = V.parseTownVoiceCommand(text);
    ok(`⑥ 구역 “${text}” → 경복궁(gyeongbok)`, Boolean(r) && r.kind === "district" && r.district === "gyeongbok", JSON.stringify(r));
  }
  ok("⑥ “궁중 한복방 가자”는 구역(경복궁)보다 건물(한복방) 우선", (V.parseTownVoiceCommand("경복궁 궁중 한복방 가자") || {}).placeId === "gyeongbok_hanbok");
  ok("⑥ “경복궁 가자”는 구역 전환", (V.parseTownVoiceCommand("경복궁 가자") || {}).kind === "district");
  ok("⑥ “남산타워 가자”는 구역(남산)보다 건물(타워) 우선", (V.parseTownVoiceCommand("남산타워 가자") || {}).placeId === "namsan_tower");
  for (const bad of ["바나나", "안녕하세요", "오늘 날씨 좋다", "!!!"]) {
    ok(`⑥ 못 알아듣는 문장 ${JSON.stringify(bad)} → null`, V.parseTownVoiceCommand(bad) === null, JSON.stringify(V.parseTownVoiceCommand(bad)));
  }

  // 실제 걷기 규칙 시뮬레이션 — 신규 12곳 스폰→문 앞 + 출구→문 앞 전수
  const simulate = (start, front, blocks) => {
    let queue = V.findTownPath(start, front, { blocks, margin: T.TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS });
    if (!queue || !queue.length) return { ok: false, reason: "nopath" };
    let pos = { ...start };
    let guard = 0;
    let retries = 0;
    while (queue.length && guard < 30000) {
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
          queue = retry;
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
  for (const [name, spawn, portals, blocks] of [["남산", NAMSAN_SPAWN, NAMSAN_PORTALS, T.NAMSAN_BLOCKS], ["경복궁", GYEONGBOK_SPAWN, GYEONGBOK_PORTALS, T.GYEONGBOK_BLOCKS]]) {
    for (const p of portals) {
      const path = V.findTownPath(spawn, p.front, { blocks, margin: T.TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS });
      ok(`⑥ ${name} 스폰 → ${p.emoji} ${p.name} 문 앞 — BFS 경로`, Array.isArray(path) && path.length >= 1 && path.every((pt) => !T.pointBlocked(pt.x, pt.y, blocks, T.TOWN_CHAR_MARGIN)));
      const sim = simulate(spawn, p.front, blocks);
      ok(`⑥ ${name} 스폰 → ${p.name} — 실제 걷기 규칙(resolveTownMove+stepToward)으로 문 앞 도착(순간이동 0)`, sim.ok, JSON.stringify(sim));
      ok(`⑥ ${name} ${p.name} — 경로 끝 = 문 앞 · nearestPortal === ${p.id}`, (() => { const last = path && path[path.length - 1]; return Boolean(last) && Math.hypot(last.x - p.front.x, last.y - p.front.y) <= 0.01 && (T.nearestPortal(p.front.x, p.front.y, portals) || {}).id === p.id; })());
    }
    let allOk = true; let detail = "";
    for (const fromPort of portals) {
      for (const p of portals) {
        const sim = simulate(fromPort.exit, p.front, blocks);
        if (!sim.ok) { allOk = false; detail = `${fromPort.id} 출구 → ${p.id}: ${JSON.stringify(sim)}`; break; }
      }
      if (!allOk) break;
    }
    ok(`⑥ ${name} — 문 출구에서 다른 건물 문 앞까지 전부 걸어서 도착(6×6)`, allOk, detail);
  }
  ok("⑥ 말로 이동 대상 12곳 모두 건물 데이터 존재", [...NAMSAN_PORTALS, ...GYEONGBOK_PORTALS].every((p) => NAMSAN_BUILDINGS[p.id] || GYEONGBOK_BUILDINGS[p.id]));
}

/* ⑦ 🔊 듣기(TTS) 수리 — speakKorean */
{
  ok("⑦ pickKoreanVoice — ko-KR 음성을 최우선 선택(Google 한국의 우선 · en-US/ja 제외)", (() => {
    const voices = [
      { lang: "en-US", name: "Samantha", localService: true },
      { lang: "ko-KR", name: "네이버 음성", localService: true },
      { lang: "ko-KR", name: "Google 한국의", localService: false },
      { lang: "ko_KR", name: "삼성 음성", localService: true },
    ];
    const v = T.pickKoreanVoice(voices);
    return Boolean(v) && v.lang === "ko-KR" && v.name === "Google 한국의";
  })());
  ok("⑦ pickKoreanVoice — ko-KR 정확 일치가 없으면 ko 음성 · 한국어 없으면 null", (() => {
    const koOnly = T.pickKoreanVoice([{ lang: "en-US", name: "A" }, { lang: "ko", name: "B" }]);
    const none = T.pickKoreanVoice([{ lang: "en-US", name: "A" }, { lang: "ja-JP", name: "C" }]);
    return koOnly && koOnly.name === "B" && none === null && T.pickKoreanVoice([]) === null && T.pickKoreanVoice(null) === null;
  })());
  ok("⑦ pickKoreanVoice — ko-KR 이 여러 개면 Google 음성 우선", (() => {
    const v = T.pickKoreanVoice([{ lang: "ko-KR", name: "기본 음성", localService: true }, { lang: "ko-KR", name: "Google 한국의", localService: false }]);
    return v && /Google/.test(v.name);
  })());
  ok("⑦ TOWN_TTS_NOTICE — '기기 한국어 음성(TTS)이 꺼져 있어요'", T.TOWN_TTS_NOTICE === "기기 한국어 음성(TTS)이 꺼져 있어요");

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // 가짜 브라우저 (speechSynthesis + SpeechSynthesisUtterance)
  const makeEnv = ({ voices = [{ lang: "ko-KR", name: "Google 한국의", localService: false }], paused = false, withVoicesChanged = false } = {}) => {
    const log = [];
    const synth = {
      paused,
      cancel() { log.push("cancel"); },
      resume() { log.push("resume"); synth.paused = false; },
      getVoices() { return voices; },
      speak(u) { log.push(["speak", u.text, u.lang, u.rate, u.voice ? u.voice.name : null]); },
      addEventListener(ev, fn) { log.push(["addEventListener", ev]); if (withVoicesChanged) synth._vc = fn; },
      removeEventListener(ev, fn) { log.push(["removeEventListener", ev]); },
    };
    class Utt { constructor(text) { this.text = text; this.lang = ""; this.rate = 1; this.voice = null; } }
    const win = { speechSynthesis: synth, SpeechSynthesisUtterance: Utt, dispatchEvent() {}, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } } };
    return { synth, log, win, Utt };
  };
  const prevWindow = globalThis.window;
  try {
    // 1) cancel 직후 같은 틱에 speak 하지 않는다 — 70ms 뒤에 말한다(안드로이드 크롬 묵음 방지)
    {
      const env = makeEnv({ paused: true });
      globalThis.window = env.win;
      const r = T.speakKorean("안녕하세요!", 1);
      ok("⑦ speakKorean 반환 true · cancel 은 즉시 호출", r === true && env.log.includes("cancel"));
      ok("⑦ cancel 직후 같은 틱에는 speak 안 함(지연 발화)", !env.log.some((x) => Array.isArray(x) && x[0] === "speak"));
      ok("⑦ paused 상태면 resume() 호출", env.log.includes("resume"));
      await sleep(120);
      const spoken = env.log.filter((x) => Array.isArray(x) && x[0] === "speak");
      ok("⑦ 70ms 뒤에 speak 정확히 1회 호출 · lang ko-KR · 선택한 ko 음성", spoken.length === 1 && spoken[0][2] === "ko-KR" && spoken[0][4] === "Google 한국의", JSON.stringify(spoken));
      ok("⑦ window.__townLastUtterance 에 발화 참조 유지(GC 방지)", Boolean(globalThis.window.__townLastUtterance) && globalThis.window.__townLastUtterance.text === "안녕하세요!");
      ok("⑦ rate 전달(0.7배속 느리게 듣기)", (() => { env.log.length = 0; T.speakKorean("천천히", 0.7); return true; })());
      await sleep(120);
      const sp2 = env.log.filter((x) => Array.isArray(x) && x[0] === "speak");
      ok("⑦ 0.7배속 → u.rate 0.7", sp2.length === 1 && Math.abs(sp2[0][3] - 0.7) < 1e-6, JSON.stringify(sp2));
    }
    // 2) 연달아 말하면 마지막 문장만 말한다(seq 가드)
    {
      const env = makeEnv();
      globalThis.window = env.win;
      T.speakKorean("첫 번째", 1);
      await sleep(20);
      T.speakKorean("두 번째", 1);
      await sleep(140);
      const spoken = env.log.filter((x) => Array.isArray(x) && x[0] === "speak");
      ok("⑦ 연달아 부르면 마지막 문장만 speak(이전 요청 취소)", spoken.length === 1 && spoken[0][1] === "두 번째", JSON.stringify(spoken));
    }
    // 3) getVoices 가 비면 voiceschanged 1회를 기다렸다가 그때 고른다
    {
      const env = makeEnv({ voices: [], withVoicesChanged: true });
      globalThis.window = env.win;
      const r = T.speakKorean("음성 기다리기", 1);
      await sleep(100);
      ok("⑦ 음성 목록이 비면 voiceschanged 리스너 등록 · 그 전에는 speak 안 함", r === true && env.log.some((x) => Array.isArray(x) && x[0] === "addEventListener" && x[1] === "voiceschanged") && !env.log.some((x) => Array.isArray(x) && x[0] === "speak"));
      env.synth.getVoices = () => [{ lang: "ko-KR", name: "Google 한국의", localService: false }];
      env.synth._vc();
      await sleep(20);
      const spoken = env.log.filter((x) => Array.isArray(x) && x[0] === "speak");
      ok("⑦ voiceschanged 가 오면 ko 음성을 골라 speak", spoken.length === 1 && spoken[0][4] === "Google 한국의", JSON.stringify(spoken));
    }
    // 4) 음성이 없고 onerror 가 나면 안내(TOWN_TTS_NOTICE)를 보낸다
    {
      const env = makeEnv({ voices: [{ lang: "en-US", name: "Samantha", localService: true }] });
      globalThis.window = env.win;
      const notices = [];
      T.speakKorean("소리 안 나와요", 1, { onNotice: (m) => notices.push(m) });
      await sleep(110);
      const u = globalThis.window.__townLastUtterance;
      ok("⑦ 한국어 음성이 없으면 u.voice 없이 speak · onerror 시 안내 토스트", u && !u.voice && env.log.some((x) => Array.isArray(x) && x[0] === "speak"));
      u.onerror();
      ok("⑦ 안내 문구 = TOWN_TTS_NOTICE", notices.length === 1 && notices[0] === T.TOWN_TTS_NOTICE, JSON.stringify(notices));
    }
    // 5) speechSynthesis 미지원 → false + 안내
    {
      const notices = [];
      globalThis.window = { dispatchEvent() {}, CustomEvent: class {} };
      const r = T.speakKorean("안녕", 1, { onNotice: (m) => notices.push(m) });
      ok("⑦ speechSynthesis 미지원 → false · 안내 문구", r === false && notices[0] === T.TOWN_TTS_NOTICE);
    }
    // 6) 창 없음(Node) → false (크래시 0)
    {
      globalThis.window = undefined;
      ok("⑦ window 없는 환경 → false (크래시 0)", T.speakKorean("안녕", 1) === false);
    }
  } finally {
    globalThis.window = prevWindow;
  }

  // 소스·컴포넌트 배선 — TownRoleplay · TownExploreOverlay · TownShopPanel · TownPage 전부 speakKorean 경로
  const RP = src("components/town/TownRoleplay.jsx");
  const EX = src("components/town/TownExploreOverlay.jsx");
  const SH = src("components/town/TownShopPanel.jsx");
  const TOWN = src("pages/TownPage.jsx");
  const TOWNLIB = src("lib/town.js");
  ok("⑦ TownRoleplay — 점원 말풍선 듣기 + 예문 듣기(1x)·0.7배속 전부 speakKorean", RP.includes("speakKorean(npcLine, 1)") && RP.includes("speakKorean(sc.model, 1)") && RP.includes("speakKorean(sc.model, 0.7)") && RP.includes('data-testid="town-npc-listen"') && RP.includes('data-testid="town-listen-btn"'));
  ok("⑦ TownExploreOverlay — 핫스팟 듣기·0.7배속 speakKorean", EX.includes("speakKorean(active.line, 1)") && EX.includes("speakKorean(active.line, 0.7)") && EX.includes('data-testid="town-explore-listen"'));
  ok("⑦ TownShopPanel — 점주 말 듣기 speakKorean", SH.includes("speakKorean(building.greet, 1)") && SH.includes('data-testid="town-shop-listen"'));
  ok("⑦ TownPage — 은행원 인사 듣기 speakKorean + kcf-tts-notice 토스트(town-tts-notice)", TOWN.includes("speakKorean(fullInside.greet, 1)") && TOWN.includes('window.addEventListener("kcf-tts-notice"') && TOWN.includes('data-testid="town-tts-notice"') && TOWN.includes("{ttsNotice}"));
  ok("⑦ town.js — 70ms 지연 상수 · __townLastUtterance · resume · voiceschanged · pickKoreanVoice · TOWN_TTS_NOTICE", TOWNLIB.includes("const TOWN_TTS_DELAY_MS = 70;") && TOWNLIB.includes("window.__townLastUtterance = u;") && TOWNLIB.includes("synth.resume()") && TOWNLIB.includes('addEventListener(\'voiceschanged\'') && TOWNLIB.includes("export function pickKoreanVoice") && TOWNLIB.includes("TOWN_TTS_NOTICE"));
  ok("⑦ town.js — 서버 호출·유료 API 0 (speechSynthesis 만 · fetch/XHR 없음)", !/fetch\(|XMLHttpRequest|firebase|generativelanguage|openai|gemini/i.test(TOWNLIB));
}

/* ⑧ 말하기(SpeechRecognition) 3곳 최종 점검 */
{
  const RP = src("components/town/TownRoleplay.jsx");
  const EX = src("components/town/TownExploreOverlay.jsx");
  const TOWN = src("pages/TownPage.jsx");
  for (const [name, code] of [["TownRoleplay(말해 보기)", RP], ["TownExploreOverlay(따라 말하기)", EX], ["TownPage(🎤 가자!)", TOWN]]) {
    ok(`⑧ ${name} — SpeechRecognition ko-KR · 1회성(continuous false) · interimResults false · maxAlternatives 1`, code.includes('rec.lang = "ko-KR"') && code.includes("rec.interimResults = false") && code.includes("rec.continuous = false") && code.includes("rec.maxAlternatives = 1"));
    ok(`⑧ ${name} — 마이크 미지원(Ctor 없음) 폴백 안내`, code.includes("window.SpeechRecognition || window.webkitSpeechRecognition") && /if \(!Ctor\)|if \(!Ctor \|\| !micSupported\(\)\)/.test(code));
    ok(`⑧ ${name} — finish() 로 리스너 정리(onresult/onerror/onend=null) + 중복 방지 done 플래그`, code.includes("if (done) return;") && code.includes("rec.onresult = null;") && code.includes("rec.onerror = null;") && code.includes("rec.onend = null;"));
    ok(`⑧ ${name} — 오류 코드별 안내(not-allowed·no-speech·기타) + 타임아웃`, code.includes("not-allowed") && code.includes("no-speech") && (code.includes("}, 8000);") || code.includes("}, 9000);")));
  }
  ok("⑧ 🎤 가자! — runVoiceCommand · afterDistrictSwitchRef · 도착 자동 입장 그대로", TOWN.includes("const runVoiceCommand = (raw) => {") && TOWN.includes("afterDistrictSwitchRef.current = (spawn, distId) => {") && TOWN.includes("enterPortal(portal);") && TOWN.includes('data-testid="town-voice-btn"'));
}

/* ⑨ SW v2.2.0 · 안전 원칙 */
{
  const SW = read("public/sw.js");
  ok("⑨ SW 캐시 malmunclick-v2.2.x (v2.2.0 포함 · 현재 v2.3.0)", /const CACHE = 'malmunclick-v(2\.2|2\.3)\.\d+';/.test(SW));
  ok("⑨ SW v2.2.0 변경 주석 — 남산 · 경복궁 · 홍대 랜드마크 · 듣기(TTS) · speakKorean · __townLastUtterance · malmunclick-v2.1.0", SW.includes("(v2.2.0)") && SW.includes("남산") && SW.includes("경복궁") && SW.includes("랜드마크") && SW.includes("듣기(TTS)") && SW.includes("speakKorean") && SW.includes("__townLastUtterance") && SW.includes("malmunclick-v2.1.0") && SW.includes("malmunclick-v2.2.0"));
  ok("⑨ SW 이전 버전 주석 보존 — (v2.1.0)(v2.0.0)(v1.3.2)(v1.3.1)(v1.3.0)", ["(v2.1.0)", "(v2.0.0)", "(v1.3.2)", "(v1.3.1)", "(v1.3.0)"].every((v) => SW.includes(v)));
  ok("⑨ public/miniroom PNG 총 용량 3MB 미만", (() => {
    const dir = path.join(ROOT, "public/miniroom");
    const total = fs.readdirSync(dir).filter((f) => f.endsWith(".png")).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0);
    return total < 3 * 1024 * 1024;
  })());
  const files = {
    "pages/TownPage.jsx": src("pages/TownPage.jsx"),
    "components/town/TownRoleplay.jsx": src("components/town/TownRoleplay.jsx"),
    "components/town/TownExploreOverlay.jsx": src("components/town/TownExploreOverlay.jsx"),
    "components/town/TownShopPanel.jsx": src("components/town/TownShopPanel.jsx"),
    "data/townData.js": src("data/townData.js"),
    "data/townSeoulV22.js": src("data/townSeoulV22.js"),
    "lib/town.js": src("lib/town.js"),
    "lib/townVoiceNav.js": src("lib/townVoiceNav.js"),
    "lib/miniroom.js": src("lib/miniroom.js"),
  };
  const joined = Object.values(files).join("\n");
  ok("⑨ 서버 호출·유료 API 0 (firebase·fetch·gemini 없음)", !/firebase|firestore|setDoc\(|addDoc\(|getDocs\(|collection\(|generativelanguage|openai|gemini|fetch\(/i.test(joined));
  ok("⑨ 현금 결제·구독·환전·충전하기 UI 0", !/stripe|checkout|결제하기|구독하기|충전하기|환전하기|priceKRW/i.test(joined));
  ok("⑨ 금지어 0 (e스포츠·국가공인·취업 보장·누구나 무료·과금 0원) · 도토리 0", !/e스포츠|국가공인|취업\s*보장|누구나\s*무료|과금\s*0원|도토리|🌰|acorn/i.test(joined));
  ok("⑨ 이메일·전화번호 하드코딩 0", !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(joined) && !/010-\d{4}-\d{4}/.test(joined));
  ok("⑨ 쌀알은 기존 localStorage(kcf_miniroom_v1)에만 · 공식 랭킹 분리 유지", src("lib/miniroom.js").includes("MINIROOM_STORAGE_KEY = 'kcf_miniroom_v1'"));
  ok("⑨ 기존 익선동 8곳 · 홍대 6곳 데이터 무손상", TOWN_PORTALS.length === 8 && Object.keys(TOWN_BUILDINGS).length === 8 && HONGDAE_PORTALS.length === 6 && Object.keys(HONGDAE_BUILDINGS).length === 6 && TOWN_BUILDINGS.cafe && HONGDAE_BUILDINGS.hdclothes);
}

if (fails.length) {
  console.log(`\n🗼🏯 미니 서울 v2.2.0 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🗼🏯 미니 서울 v2.2.0(남산·경복궁 오픈 + 홍대 랜드마크 + 말로 이동 26곳 + 듣기 TTS 수리) 회귀 테스트: ${pass}/${pass} PASS`);

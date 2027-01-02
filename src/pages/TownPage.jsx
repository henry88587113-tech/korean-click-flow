import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { WalkJoystick, useWalkKeys, readKeyVector } from "@/components/town/WalkJoystick";
import TownRoleplay from "@/components/town/TownRoleplay";
import TownShopPanel from "@/components/town/TownShopPanel";
import TownExploreOverlay from "@/components/town/TownExploreOverlay";
import MiniSeoulInstallButton from "@/components/pwa/MiniSeoulInstallButton";
import DoorTransition, { DOOR_FX_MS } from "@/components/miniroom/DoorTransition";
import {
  TOWN_ASSET_BASE,
  TOWN_BUILDINGS,
  TOWN_HINT_KEY,
  TOWN_HINT_TEXT,
  TOWN_MAP,
  TOWN_OCCLUDERS,
  TOWN_PORTALS,
  TOWN_PORTAL_MAP,
  TOWN_PORTAL_Z,
  TOWN_DOOR_LEAK_Z,
  TOWN_SAFETY_LINE,
  TOWN_SHOPS,
  TOWN_SPAWN,
  TOWN_DISTRICTS,
  TOWN_DISTRICT_MAP,
  TOWN_DISTRICT_KEY,
  HONGDAE_MAP,
  HONGDAE_SPAWN,
  HONGDAE_PORTALS,
  HONGDAE_PORTAL_MAP,
  HONGDAE_BUILDINGS,
} from "@/data/townData";
import { MINIROOM_CHAR_MAP, MINIROOM_PET_MAP } from "@/data/miniroomData";
import {
  RICE_SAFETY_LINE,
  addTownLog,
  adoptPet,
  buyPetSnack,
  buyPropstoreItem,
  dayKey,
  exploreSpotKey,
  exploreStatus,
  feedPetSnack,
  levelFor,
  loadMiniroomState,
  penalizeTownRoleplay,
  rewardExploreSpot,
  rewardTownRoleplay,
  saveMiniroomState,
  sellPropstoreItem,
  setActivePet,
} from "@/lib/miniroom";
import { PET_FOLLOW_DELAY_MS, petWidthPct, pushTrail, sampleTrail, seedTrail } from "@/lib/pet";
import {
  TOWN_SPEED,
  TOWN_BLOCKS,
  HONGDAE_BLOCKS,
  clampTownPos,
  combineVector,
  nearestPortal,
  resolveTownMove,
  speakKorean,
  stepToward,
  townCharWidthPct,
  townZFor,
} from "@/lib/town";
import { applyShadowScale, applySpriteFrame, dirFromVector, walkColAt } from "@/lib/walkSprite";
import { celebrateMiniroomLevelUp, celebrateMiniroomQuiz } from "@/lib/confetti";
import { isMiniroomSoundOn, playSfx, setMiniroomSoundOn } from "@/lib/miniroomSfx";

// 🏙️ 미니 서울 (Mini Seoul) (v1.3.2 · 2027-01-02) — ZEP 스타일 파스텔 픽셀 마을 #/town
//   · v1.3.2 🔍 실내 7곳 자유 탐험 + 질문 탭 확장 — 접으면 그림 위 반짝이는 물건·시설 핫스팟(공통 TownExploreOverlay)으로 가격·문장을 배우고
//     (+5🍚 하루 1번 · 연습 무제한), 펼치면 질문 칩을 좌우로 스와이프해 6~8개 중에 고른다 · 상단 바를 흐름(relative)으로 옮겨 접기/펼치기 어느 상태에서도 안 잘린다
//   · v1.3.2 🏦 은행 [말하기 미션 | 내 통장] · 🏫 학교 [말하기 미션 | 학습 게임] 탭 + 교실 그림(full-school.jpg · 코드 드로잉 ₩0)
//   · v1.3.1 🔧 8곳 문 진입 수리 — 문 터치 박스를 건물 본체로 확대 + zIndex 2500(건물·소품 위, 간판 3000 아래) · 문 발광 힌트 분리(p.leak · 2490) · 강아지샵·소품가게 걸어서 입장 트리거/출구 재조정
//   · v1.3.0 🐶 따라다니는 강아지(말티즈·치와와 · 주인 발자국 0.35초 지연) · 강아지샵(petshop) · 소품가게(propstore) 포털 2곳 추가(8곳)
//     · 강아지샵: 한국어 미션 3종 + 🍚 쌀알로 입양·간식·동행 / 소품가게: 한국어 미션 3종 + 사고팔기(유저 간 거래 0) · 📲 앱 설치 버튼
//   · v1.1.98 🚶 걷기 스프라이트 + 접지 그림자 + 원근 크기 + y 깊이 정렬 + 문 전환
//   · 내 미니룸(#/miniroom) 현관문으로 나와 광장에 스폰 → 조이스틱·방향키·터치로 걸어 다니며 6곳 포털 입장
//   · 🏠 내 미니룸 · 🏦 쌀알 은행(출석·레벨·쌀알·기록) · ☕ 서울 카페 · 🏪 편의점 · 🏥 병원(한국어 롤플레잉 +15/-5🍚) · 🏫 학교(학습 게임 직통)
//   · 100% 무료 · 서버 호출 0 · 유료 API 0 · 기존 localStorage(kcf_miniroom_v1) 상태와 100% 연동(쌀알·레벨·기록 그대로)

const TOWN_CSS = `
@keyframes kcfMrBreathe { 0%,100% { transform: scale(1, 1); } 50% { transform: scale(1.012, 1.02); } }
.kcf-mr-breathe { animation: kcfMrBreathe 2.6s ease-in-out infinite; transform-origin: 50% 100%; }
/* v1.1.98 걷기는 통째로 흔드는 대신 스프라이트 4프레임이 실제로 다리를 번갈아 디딘다 — .kcf-mr-walk 는 상태 표시용 */
.kcf-town-walk .kcf-town-sprite { will-change: background-position; }
@keyframes kcfTownDoorLeak { 0%, 100% { opacity: 0.3; transform: translateX(-50%) scaleX(0.9); } 50% { opacity: 0.75; transform: translateX(-50%) scaleX(1.1); } }
.kcf-town-sprite { background-size: 500% 400%; background-position: 0% 0%; background-repeat: no-repeat; aspect-ratio: 32 / 46; image-rendering: pixelated; }
.kcf-town-shadow { position: absolute; border-radius: 9999px; pointer-events: none; background: radial-gradient(ellipse at center, rgba(70,50,32,0.38) 0%, rgba(70,50,32,0.22) 44%, rgba(70,50,32,0) 72%); transform: translateX(-50%) scaleX(1); transform-origin: 50% 50%; will-change: transform; z-index: 1; }
.kcf-town-door-leak { position: absolute; height: 9%; border-radius: 9999px; pointer-events: none; background: radial-gradient(ellipse at center, rgba(255,226,130,0.95) 0%, rgba(255,214,102,0.4) 45%, rgba(255,214,102,0) 74%); filter: blur(1px); animation: kcfTownDoorLeak 2.4s ease-in-out infinite; opacity: 0.45; }
@keyframes kcfMrWiggle { 0%, 100% { transform: rotate(0deg) scale(1); } 20% { transform: rotate(-6deg) scale(1.03); } 45% { transform: rotate(6deg) scale(1.03); } 70% { transform: rotate(-3deg) scale(1.01); } }
.kcf-mr-wiggle { animation: kcfMrWiggle 0.62s ease-in-out 1; transform-origin: 50% 100%; }
@keyframes kcfMrJump { 0% { transform: translateY(0) scale(1); } 22% { transform: translateY(-15%) scale(1.06, 0.94); } 48% { transform: translateY(0) scale(0.96, 1.05); } 68% { transform: translateY(-7%) scale(1.02, 0.98); } 100% { transform: translateY(0) scale(1); } }
.kcf-mr-jump { animation: kcfMrJump 0.8s ease-out 1; transform-origin: 50% 100%; }
@keyframes kcfMrPuff { 0% { transform: translate(0, 0) scale(0.5); opacity: 0.95; } 100% { transform: translate(var(--px, 0px), 10px) scale(1.8); opacity: 0; } }
.kcf-mr-puff { position: absolute; bottom: 0; width: 9px; height: 9px; border-radius: 9999px; background: radial-gradient(circle, rgba(255,255,255,0.95), rgba(232,214,186,0.65) 60%, rgba(232,214,186,0) 72%); animation: kcfMrPuff 0.75s ease-out forwards; opacity: 0; }
@keyframes kcfMrPop { 0% { transform: translate(-50%, -50%) scale(0.4); opacity: 0; } 35% { transform: translate(-50%, -50%) scale(1.18); opacity: 1; } 70% { transform: translate(-50%, -50%) scale(0.96); } 100% { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
.kcf-mr-pop { animation: kcfMrPop 0.5s ease-out 1 both; }
@keyframes kcfTownPulse { 0%, 100% { transform: translate(-50%, 0) scale(1); } 50% { transform: translate(-50%, -3px) scale(1.05); } }
.kcf-town-pulse { animation: kcfTownPulse 0.95s ease-in-out infinite; }
/* v1.3.0 🐶 강아지 인사 「멍! 💛」 팝업 */
@keyframes kcfPetPop { 0% { transform: translate(-50%, 0) scale(0.6); opacity: 0; } 18% { transform: translate(-50%, -8px) scale(1.12); opacity: 1; } 75% { opacity: 1; } 100% { transform: translate(-50%, -30px) scale(1); opacity: 0; } }
.kcf-pet-pop { position: absolute; left: 50%; top: -10px; transform: translate(-50%, 0); padding: 1px 8px; border-radius: 9999px; border: 2px solid #f9a8d4; background: #fff; color: #be185d; font-size: 11px; font-weight: 900; line-height: 1.4; white-space: nowrap; pointer-events: none; animation: kcfPetPop 1.05s ease-out forwards; z-index: 5; }
@media (prefers-reduced-motion: reduce) {
  .kcf-mr-breathe, .kcf-mr-walk, .kcf-mr-wiggle, .kcf-mr-jump, .kcf-mr-puff, .kcf-mr-pop, .kcf-town-pulse, .kcf-town-door-leak, .kcf-pet-pop { animation: none !important; }
  .kcf-mr-puff { display: none !important; }
}
/* v1.2.0 — 짧은 폰 화면(360×640 · 390×700)에서도 하단 UI가 중앙 캐릭터·바리스타를 덮지 않게 여백·패딩 컴팩트 조정 */
@media (max-height: 720px) {
  /* v1.3.2 — 실내 오버레이는 상단 바가 흐름(relative)에 있고 말풍선은 safeTop={false} 로 무대 안에서 배치한다.
     아래 두 줄은 풀블리드가 아닌 예전 실내 화면(safeTop=1)에만 적용한다. */
  .kcf-rp-top[data-safe-top="1"] { top: calc(56px + env(safe-area-inset-top, 0px)) !important; }
  /* v1.3.0 — 강아지샵·소품가게는 상단에 [미션|가게] 탭(56~92px)이 있어 말풍선을 그 아래로 내린다 */
  .kcf-rp-top[data-safe-top="1"][data-top-offset="104"] { top: calc(100px + env(safe-area-inset-top, 0px)) !important; }
  .kcf-rp-npc { padding: 8px 12px; }
  .kcf-rp-npc [data-testid="town-npc-line"] { margin-top: 4px; font-size: 14px; }
  .kcf-rp-top [data-testid="town-npc-listen"] { height: 50px; width: 50px; font-size: 12.5px; }
  .kcf-rp-chips { gap: 5px; }
  .kcf-rp-chips > button { min-height: 34px; font-size: 11px; padding-top: 2px; padding-bottom: 2px; }
  .kcf-rp-chips-scroll > button { width: 96px; }
  .kcf-rp-model { margin-top: 6px; padding: 7px 12px; }
  .kcf-rp-model [data-testid="town-model"] { margin-top: 4px; font-size: 15px; }
  .kcf-rp-model-btns { margin-top: 6px; }
  .kcf-rp-model-btns > button { min-height: 38px; font-size: 12.5px; }
  .kcf-rp-mic { margin-top: 6px; min-height: 52px; font-size: 17px; }
  .kcf-rp-rule { margin-top: 3px; font-size: 9.5px; }
  .kcf-rp-result { padding: 8px 12px; }
}
`;

const readHintSeen = () => {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(TOWN_HINT_KEY) === "1";
  } catch {
    return false;
  }
};

export default function TownPage() {
  const navigate = useNavigate();
  const location = useLocation();
  // 🚪 v1.1.98 — 내 미니룸 현관문으로 막 들어왔으면 도착 페이드 + 현관 앞 스폰(TOWN_SPAWN)
  const fromMini = useRef(Boolean(location.state && location.state.fromDoor === "miniroom"));
  const today = useMemo(() => dayKey(), []);
  const [state, setState] = useState(null);
  const stateRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [mode, setMode] = useState("map"); // map | inside
  // 🚇 v2.0.0 지하철 구역 이동 — 익선동(기존 8곳) · 홍대(신규 6곳) · 남산/경복궁은 곧 오픈
  const [district, setDistrict] = useState(() => {
    try {
      const saved = typeof window !== "undefined" ? window.localStorage.getItem(TOWN_DISTRICT_KEY) : null;
      const d = TOWN_DISTRICT_MAP[saved];
      return d && d.status === "open" ? d.id : "iksun";
    } catch {
      return "iksun";
    }
  });
  const [districtNotice, setDistrictNotice] = useState("");
  const [insideId, setInsideId] = useState(null);
  const [hintSeen, setHintSeen] = useState(false);
  const [posState, setPosState] = useState({ ...TOWN_SPAWN });
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState(1);
  const [arriveKey, setArriveKey] = useState(0);
  const [puffKey, setPuffKey] = useState(0);
  const [happyKey, setHappyKey] = useState(0);
  const [nearId, setNearId] = useState(null);
  const [celebrate, setCelebrate] = useState(null);
  const [doorFx, setDoorFx] = useState(
    fromMini.current ? { phase: "in", emoji: "🏙️", label: "미니 서울 (Mini Seoul)" } : null,
  );
  // v1.1.99 풀블리드 오버레이 — 버튼 접기/펼치기(접으면 방 그림만 크게 감상)
  const [overlayCollapsed, setOverlayCollapsed] = useState(false);
  // 🐶🛍️ v1.3.0 — 강아지 인사 팝업 · 강아지샵/소품가게 탭(말하기 미션 | 가게) · 상점 안내 한 줄
  const [petHappyKey, setPetHappyKey] = useState(0);
  const [shopTab, setShopTab] = useState("mission"); // mission | store
  const [shopNote, setShopNote] = useState("");
  // 🏦🏫 v1.3.2 — 은행(말하기 미션 | 내 통장) · 학교(말하기 미션 | 학습 게임) 탭
  const [bankTab, setBankTab] = useState("mission"); // mission | info
  const [schoolTab, setSchoolTab] = useState("mission"); // mission | games
  // 🐶 v1.3.0 지금 따라다니는 강아지(동행 중) — state 가 바뀔 때마다 다시 계산
  const activePetId = state && state.activePet && Array.isArray(state.pets) && state.pets.includes(state.activePet) ? state.activePet : null;
  const activePetDef = activePetId ? MINIROOM_PET_MAP[activePetId] || null : null;

  const stageRef = useRef(null);
  const charRef = useRef(null);
  const spriteRef = useRef(null);
  const shadowRef = useRef(null);
  const dirRef = useRef("down");
  const walkStartRef = useRef(0);
  const doorFxRef = useRef(null);
  doorFxRef.current = doorFx;
  const posRef = useRef({ ...TOWN_SPAWN });
  const vecRef = useRef({ x: 0, y: 0 });
  const tapRef = useRef(null);
  const nearRef = useRef(null);
  const happyTimer = useRef(null);
  const arriveTimer = useRef(null);
  const fxTimer = useRef(null);
  // 🐶 v1.3.0 강아지 동행 — 주인 발자국 트레일과 강아지 DOM 참조(rAF 마다 리렌더 없이 바로 반영)
  const petRef = useRef(null);
  const petSpriteRef = useRef(null);
  const petShadowRef = useRef(null);
  const petTrailRef = useRef([]);
  const petWalkStartRef = useRef(0);
  const petMovingRef = useRef(false);
  const petHappyTimer = useRef(null);
  const keysRef = useWalkKeys(mode === "map");
  // 🚇 v2.0.0 지금 구역의 지도·포털·충돌·스폰 — 익선동 데이터(TOWN_*)는 그대로 두고 구역별로 골라 쓴다
  const isHongdae = district === "hongdae";
  const activeDistrict = TOWN_DISTRICT_MAP[district] || TOWN_DISTRICTS[0];
  const activeMap = isHongdae ? HONGDAE_MAP : TOWN_MAP;
  const activeSpawn = isHongdae ? HONGDAE_SPAWN : TOWN_SPAWN;
  const activePortals = isHongdae ? HONGDAE_PORTALS : TOWN_PORTALS;
  const activePortalMap = isHongdae ? HONGDAE_PORTAL_MAP : TOWN_PORTAL_MAP;
  const activeBlocks = isHongdae ? HONGDAE_BLOCKS : TOWN_BLOCKS;
  const portalsRef = useRef(activePortals);
  portalsRef.current = activePortals;
  const blocksRef = useRef(activeBlocks);
  blocksRef.current = activeBlocks;

  useEffect(() => {
    const loaded = loadMiniroomState();
    stateRef.current = loaded;
    setState(loaded);
    setSoundOn(isMiniroomSoundOn());
    setHintSeen(readHintSeen());
    setReady(true);
    return () => {
      if (happyTimer.current) clearTimeout(happyTimer.current);
      if (arriveTimer.current) clearTimeout(arriveTimer.current);
      if (fxTimer.current) clearTimeout(fxTimer.current);
      if (petHappyTimer.current) clearTimeout(petHappyTimer.current);
    };
  }, []);

  // 🔧 v1.3.2 상단 바 잘림 수리 — 실내(풀블리드)에 있는 동안 문서 스크롤을 잠그고 맨 위로 올린다.
  //   · 화면이 스크롤된 채 fixed 오버레이가 뜨면 안드로이드 웹뷰·브라우저 주소창 전환 순간에 상단 바가 위로 잘려 보였다
  useEffect(() => {
    if (mode !== "inside" || !(insideId && TOWN_BUILDINGS[insideId] && TOWN_BUILDINGS[insideId].full)) return undefined;
    if (typeof document === "undefined") return undefined;
    const html = document.documentElement;
    const prevHtml = html.style.overflow;
    const prevBody = document.body.style.overflow;
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    try {
      window.scrollTo(0, 0);
    } catch {
      /* noop */
    }
    return () => {
      html.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
    };
  }, [mode, insideId]);

  // 🚪 문으로 막 들어왔을 때: 도착 페이드가 끝나면 오버레이를 치운다 (현관 앞 스폰)
  useEffect(() => {
    if (!fromMini.current) return undefined;
    fromMini.current = false;
    fxTimer.current = setTimeout(() => setDoorFx(null), DOOR_FX_MS + 60);
    return () => clearTimeout(fxTimer.current);
  }, []);

  useEffect(() => {
    if (ready && state) saveMiniroomState(state);
  }, [state, ready]);

  useEffect(() => {
    if (!celebrate) return undefined;
    const t = setTimeout(() => setCelebrate(null), 1500);
    return () => clearTimeout(t);
  }, [celebrate]);

  const sfx = (kind, force = false) => playSfx(kind, force);

  // 스프라이트 프레임 + 발밑 그림자 배율을 DOM에 바로 반영
  const showFrame = useCallback((dir, col) => {
    applySpriteFrame(spriteRef.current, dir, col);
    applyShadowScale(shadowRef.current, col);
  }, []);

  // 캐릭터 위치·원근 크기·깊이 z-index 를 DOM에 바로 반영(리렌더 없이 매 프레임)
  //   · 너비 = 지도 높이 대비 캐릭터 키(4.1% ~ 5.45% · y 보간) ÷ 스프라이트 비율 → 문 높이의 ~75~100%
  //   · zIndex = 발끝 y 기준(아래일수록 위) → 분수대·나무·문 앞뒤가 자연스럽게 바뀐다
  const paintChar = useCallback((x, y, now) => {
    posRef.current = { x, y };
    const el = charRef.current;
    if (el) {
      el.style.left = `${x}%`;
      el.style.top = `${y}%`;
      el.style.width = `${townCharWidthPct(y)}%`;
      el.style.zIndex = String(townZFor(y));
      el.dataset.charX = x.toFixed(1);
      el.dataset.charY = y.toFixed(1);
      el.dataset.charWidth = townCharWidthPct(y).toFixed(2);
    }
    // 🐶 v1.3.0 — 주인이 지나간 발자국을 기록(강아지가 0.35초 뒤 이 자리를 따라온다 · 순간이동은 자동으로 새로 시작)
    const t = Number.isFinite(Number(now)) ? Number(now) : (typeof performance !== "undefined" ? performance.now() : Date.now());
    petTrailRef.current = pushTrail(petTrailRef.current, x, y, dirRef.current, t);
  }, []);

  // 🕹️ 마을 걷기 루프 — 조이스틱·방향키·바닥 터치 목표를 향해 걷고, 문 앞 반경 안이면 [입장] 이 켜진다
  //   · v1.1.98: 건물·분수대·나무 충돌 보정(resolveTownMove — 벽에 막히면 벽을 따라 미끄러짐)
  //     · 실제로 움직인 방향으로 스프라이트 4방향 행을 고르고 걷기 4프레임을 돌린다 · 멈추면 idle 프레임
  useEffect(() => {
    if (mode !== "map") return undefined;
    let raf = 0;
    let last = 0;
    let moving = false;
    let lastPuff = 0;
    const step = (now) => {
      if (!last) last = now;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const kv = readKeyVector(keysRef);
      const v = combineVector(vecRef.current, kv);
      let nx = posRef.current.x;
      let ny = posRef.current.y;
      let wanted = false;
      if (v.x || v.y) {
        tapRef.current = null;
        nx += v.x * TOWN_SPEED * dt;
        ny += v.y * TOWN_SPEED * dt;
        wanted = true;
      } else if (tapRef.current) {
        const r = stepToward(posRef.current, tapRef.current, TOWN_SPEED * dt);
        nx = r.x;
        ny = r.y;
        if (r.arrived) tapRef.current = null;
        wanted = true;
      }
      if (wanted) {
        // 건물·분수대·나무를 통과하지 못하게 — 막히면 x만/y만 시도해 벽을 따라 미끄러진다
        const mv = resolveTownMove(posRef.current, { x: nx, y: ny }, { blocks: blocksRef.current });
        const dx = mv.x - posRef.current.x;
        const dy = mv.y - posRef.current.y;
        const movedNow = Math.abs(dx) > 0.005 || Math.abs(dy) > 0.005;
        if (movedNow) {
          const dir = dirFromVector(dx, dy, dirRef.current);
          dirRef.current = dir;
          paintChar(mv.x, mv.y, now);
          if (!moving) {
            moving = true;
            walkStartRef.current = now;
            setArriveKey(0);
            setWalking(true);
          }
          showFrame(dir, walkColAt(now - walkStartRef.current));
          if (now - lastPuff > 420) {
            lastPuff = now;
            setPuffKey(Math.round(now));
          }
        } else if (mv.blocked) {
          // 벽에 딱 붙어 더 못 가면 바닥 터치 목표는 포기한다(계속 제자리걸음 방지)
          tapRef.current = null;
          if (moving) {
            moving = false;
            showFrame(dirRef.current, 0);
            setWalking(false);
            setArriveKey(Date.now());
            if (arriveTimer.current) clearTimeout(arriveTimer.current);
            arriveTimer.current = setTimeout(() => setArriveKey(0), 900);
          }
        }
      } else if (moving) {
        moving = false;
        showFrame(dirRef.current, 0);
        setWalking(false);
        setArriveKey(Date.now());
        if (arriveTimer.current) clearTimeout(arriveTimer.current);
        arriveTimer.current = setTimeout(() => setArriveKey(0), 900);
      }
      const np = nearestPortal(posRef.current.x, posRef.current.y, portalsRef.current);
      const id = np ? np.id : null;
      if (id !== nearRef.current) {
        nearRef.current = id;
        setNearId(id);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [mode, paintChar, keysRef, showFrame]);

  // 첫 프레임(스폰 위치)을 바로 그린다 — 위치·원근 크기·그림자·깊이 z 를 DOM 에 먼저 박아 둔다
  useEffect(() => {
    paintChar(posRef.current.x, posRef.current.y, performance.now());
    showFrame(dirRef.current, 0);
  }, [paintChar, showFrame]);

  // 🐶 v1.3.0 — 따라다니는 강아지 전용 rAF 루프: 0.35초 전 주인 발자국을 보간해 강아지 위치·프레임·그림자를 바로 반영
  useEffect(() => {
    if (mode !== "map" || !activePetDef) return undefined;
    let raf = 0;
    const tick = (now) => {
      const s = sampleTrail(petTrailRef.current, now, PET_FOLLOW_DELAY_MS);
      if (s) {
        const el = petRef.current;
        if (el) {
          el.style.left = `${s.x}%`;
          el.style.top = `${s.y}%`;
          el.style.width = `${petWidthPct(townCharWidthPct(s.y))}%`;
          el.style.zIndex = String(townZFor(s.y) + 1);
          el.dataset.petX = s.x.toFixed(1);
          el.dataset.petY = s.y.toFixed(1);
          el.dataset.petMoving = s.moving ? "1" : "0";
          el.dataset.petDir = s.dir;
        }
        let col = 0;
        if (s.moving) {
          if (!petMovingRef.current) petWalkStartRef.current = now;
          col = walkColAt(now - petWalkStartRef.current);
        }
        petMovingRef.current = s.moving;
        applySpriteFrame(petSpriteRef.current, s.dir, col);
        applyShadowScale(petShadowRef.current, col);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, activePetDef]);

  // 동행 강아지가 바뀌거나 입양되면 — 지금 주인 자리에서 새 발자국을 시작해 부드럽게 따라오게 한다
  useEffect(() => {
    const t = typeof performance !== "undefined" ? performance.now() : Date.now();
    petTrailRef.current = seedTrail(posRef.current.x, posRef.current.y, dirRef.current, t);
    petMovingRef.current = false;
  }, [activePetDef]);

  const onJoystick = useCallback((x, y) => {
    vecRef.current = { x, y };
  }, []);

  const dismissHint = () => {
    setHintSeen(true);
    try {
      window.localStorage.setItem(TOWN_HINT_KEY, "1");
    } catch {
      /* noop */
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setMiniroomSoundOn(next);
    if (next) playSfx("tap", true);
  };

  // 🚪 문 전환 헬퍼 — 0.34초 확대·페이드(out) → 화면 교체 → 0.36초 드러나기(in)
  const runDoorFx = (outFx, switchScene, inFx) => {
    if (doorFxRef.current) return;
    doorFxRef.current = outFx;
    sfx("door");
    setDoorFx({ phase: "out", ...outFx });
    if (fxTimer.current) clearTimeout(fxTimer.current);
    fxTimer.current = setTimeout(() => {
      switchScene();
      if (!inFx) {
        setDoorFx(null);
        return;
      }
      setDoorFx({ phase: "in", ...inFx });
      fxTimer.current = setTimeout(() => setDoorFx(null), DOOR_FX_MS + 60);
    }, DOOR_FX_MS);
  };

  const enterPortal = (portal) => {
    if (!portal) return;
    sfx("tap");
    dismissHint();
    if (portal.id === "home") {
      runDoorFx(
        { emoji: "🚪", label: "내 미니룸" },
        () => navigate("/miniroom", { state: { fromDoor: "town" } }),
        null,
      );
      return;
    }
    nearRef.current = null;
    setNearId(null);
    runDoorFx(
      { emoji: portal.emoji, label: portal.name },
      () => {
        setInsideId(portal.id);
        setOverlayCollapsed(false);
        setShopTab("mission");
        setShopNote("");
        setBankTab("mission");
        setSchoolTab("mission");
        setMode("inside");
      },
      { emoji: portal.emoji, label: portal.name },
    );
  };

  // 🚇 v2.0.0 지하철 구역 전환 — 열린 구역은 문 전환 연출과 함께 지도·스폰·강아지 발자국을 새 구역으로 바꾼다
  const switchDistrict = (d) => {
    if (!d) return;
    sfx("tap");
    if (d.status !== "open") {
      setDistrictNotice(`${d.emoji} ${d.name}은(는) 곧 오픈해요! 지금은 1. 익선동 · 2. 홍대를 걸어 다닐 수 있어요 🚧`);
      return;
    }
    if (d.id === district) return;
    setDistrictNotice("");
    const nextSpawn = d.id === "hongdae" ? HONGDAE_SPAWN : TOWN_SPAWN;
    runDoorFx(
      { emoji: "🚇", label: `지하철 이동 · ${d.name}` },
      () => {
        setDistrict(d.id);
        setDistrictNotice("");
        try {
          window.localStorage.setItem(TOWN_DISTRICT_KEY, d.id);
        } catch {
          /* noop */
        }
        dirRef.current = "down";
        posRef.current = { ...nextSpawn };
        setPosState({ ...nextSpawn });
        nearRef.current = null;
        setNearId(null);
        tapRef.current = null;
        vecRef.current = { x: 0, y: 0 };
        setInsideId(null);
        setWalking(false);
        setArriveKey(0);
        showFrame("down", 0);
        paintChar(nextSpawn.x, nextSpawn.y, typeof performance !== "undefined" ? performance.now() : Date.now());
        petTrailRef.current = seedTrail(nextSpawn.x, nextSpawn.y, "down", typeof performance !== "undefined" ? performance.now() : Date.now());
      },
      { emoji: "🚇", label: `${d.name} 도착!` },
    );
  };

  const exitInside = () => {
    const p = TOWN_PORTAL_MAP[insideId] || HONGDAE_PORTAL_MAP[insideId];
    const ex = (p && p.exit) || TOWN_SPAWN;
    runDoorFx(
      { emoji: p ? p.emoji : "🚪", label: "마을로 나가기" },
      () => {
        sfx("tap");
        dirRef.current = "down";
        posRef.current = { ...ex };
        setPosState({ ...ex });
        nearRef.current = null;
        setNearId(null);
        tapRef.current = null;
        setOverlayCollapsed(false);
        setShopTab("mission");
        setShopNote("");
        setBankTab("mission");
        setSchoolTab("mission");
        setMode("map");
        setInsideId(null);
        petTrailRef.current = seedTrail(ex.x, ex.y, "down", typeof performance !== "undefined" ? performance.now() : Date.now());
        showFrame("down", 0);
      },
      { emoji: "🏙️", label: "미니 서울 (Mini Seoul)" },
    );
  };

  const onStageDown = (e) => {
    if (e.target !== e.currentTarget && e.target?.dataset?.townbg !== "1") return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    tapRef.current = clampTownPos(x, y);
  };

  const onCharTap = () => {
    setHappyKey(Date.now());
    sfx("heart");
    if (happyTimer.current) clearTimeout(happyTimer.current);
    happyTimer.current = setTimeout(() => setHappyKey(0), 1050);
  };

  // 🐶 v1.3.0 강아지 탭 — 「멍! 💛」 팝업 + 무료 효과음(음소거 존중)
  const onPetTap = () => {
    setPetHappyKey(Date.now());
    sfx("bark");
    if (petHappyTimer.current) clearTimeout(petHappyTimer.current);
    petHappyTimer.current = setTimeout(() => setPetHappyKey(0), 1100);
  };

  // 🐶🛍️ v1.3.0 상점 동작 — 모두 기존 kcf_miniroom_v1 상태에 쌀알·인벤토리를 그대로 반영한다
  const commit = (next) => {
    stateRef.current = next;
    setState(next);
  };
  const onAdopt = (petId) => {
    const r = adoptPet(stateRef.current, petId);
    if (r.ok) {
      commit(addTownLog(r.state, { kind: "spend", amount: r.pet.price, emoji: r.pet.emoji, place: "강아지샵", label: `${r.pet.name} 입양` }));
      sfx("coin");
      setShopNote(`${r.pet.emoji} ${r.pet.name} 입양 완료! 이제 미니 서울 어디서든 따라와요 🐾`);
    } else {
      sfx("wrong");
      setShopNote(r.reason === "poor" ? "쌀알이 부족해요! 말하기 미션에 성공하면 +15🍚" : "이미 입양한 강아지예요!");
    }
  };
  const onSetActive = (petId) => {
    const r = setActivePet(stateRef.current, petId);
    if (!r.ok) return;
    commit(r.state);
    sfx("pop");
    setShopNote(petId ? `${MINIROOM_PET_MAP[petId].name}와 함께 걸어요 🐾` : "강아지가 방에서 쉬어요. 혼자 걸어요 🚶");
  };
  const onBuySnack = () => {
    const r = buyPetSnack(stateRef.current, 1);
    if (r.ok) {
      commit(addTownLog(r.state, { kind: "spend", amount: r.cost, emoji: "🦴", place: "강아지샵", label: "간식 구매" }));
      sfx("coin");
      setShopNote(`간식 ${r.amount}개 샀어요! (-${r.cost}🍚)`);
    } else {
      sfx("wrong");
      setShopNote("쌀알이 부족해요!");
    }
  };
  const onFeedSnack = () => {
    const r = feedPetSnack(stateRef.current);
    if (r.ok) {
      commit(r.state);
      sfx("bark");
      setShopNote("냠냠! 강아지가 꼬리를 흔들어요 🐶💛");
    } else {
      sfx("wrong");
      setShopNote(stateRef.current.activePet ? "간식이 없어요. 간식을 먼저 사 주세요!" : "동행 중인 강아지에게만 간식을 줄 수 있어요!");
    }
  };
  const onBuyItem = (itemId) => {
    const r = buyPropstoreItem(stateRef.current, itemId);
    if (r.ok) {
      commit(addTownLog(r.state, { kind: "spend", amount: r.item.price, emoji: r.item.emoji, place: "소품가게", label: `${r.item.name} 구매` }));
      sfx("coin");
      setShopNote(`${r.item.emoji} ${r.item.name} 샀어요! (-${r.item.price}🍚)`);
    } else {
      sfx("wrong");
      setShopNote(r.reason === "poor" ? "쌀알이 부족해요! 말하기 미션에 성공하면 +15🍚" : "구매하지 못했어요.");
    }
  };
  const onSellItem = (itemId) => {
    const r = sellPropstoreItem(stateRef.current, itemId);
    if (r.ok) {
      commit(addTownLog(r.state, { kind: "gain", amount: r.amount, emoji: r.item.emoji, place: "소품가게", label: `${r.item.name} 되팔기` }));
      sfx("coin");
      setShopNote(`${r.item.emoji} ${r.item.name} 되팔았어요! +${r.amount}🍚`);
    } else {
      sfx("wrong");
      setShopNote("되팔 소품이 없어요.");
    }
  };

  // 🍚 롤플레잉 결과를 기존 미니룸 상태(kcf_miniroom_v1)에 그대로 반영
  const handleSuccess = (building, label) => {
    const before = levelFor(stateRef.current.lifetime);
    const r = rewardTownRoleplay(stateRef.current, building.emoji, building.name, label);
    stateRef.current = r.state;
    setState(r.state);
    const after = levelFor(r.state.lifetime);
    if (after.level > before.level) {
      setCelebrate({ text: `Lv.${after.level} ${after.name} 🎉`, sub: "한국어 지식 레벨 업!" });
      celebrateMiniroomLevelUp();
      sfx("levelup");
    } else {
      celebrateMiniroomQuiz();
      sfx("coin");
    }
    return { amount: r.amount, rice: r.state.rice };
  };
  const handleFail = (building, label) => {
    const r = penalizeTownRoleplay(stateRef.current, building.emoji, building.name, label);
    stateRef.current = r.state;
    setState(r.state);
    sfx("wrong");
    return { amount: r.amount, rice: r.state.rice };
  };

  // 🔍 v1.3.2 자유 탐험 — 접기 상태에서 물건·시설을 톡 눌러 따라 말하기에 성공하면 하루 1번 +5🍚
  //   · 쌀알은 기존 kcf_miniroom_v1 생활 재화로만 적립(공식 랭킹과 분리) · 0 아래로 내려가지 않는다
  const handleExploreReward = (spot) => {
    const b = mode === "inside" && insideId ? TOWN_BUILDINGS[insideId] || HONGDAE_BUILDINGS[insideId] : null;
    if (!b || !spot || !spot.id) return { ok: false, reason: "nobuilding" };
    const key = exploreSpotKey(b.id, spot.id);
    const r = rewardExploreSpot(stateRef.current, today, key, b.emoji, b.name, `${spot.name} ${spot.label}`);
    if (!r.ok) {
      sfx("tap");
      return { ok: false, reason: r.reason, rice: stateRef.current.rice };
    }
    stateRef.current = r.state;
    setState(r.state);
    celebrateMiniroomQuiz();
    sfx("coin");
    return { ok: true, amount: r.amount, rice: r.state.rice };
  };

  const safeState = state || { rice: 0, lifetime: 0, streak: 0, lastAttendDay: null, townLog: [], char: "char-hanbok" };
  const rice = safeState.rice;
  const level = levelFor(safeState.lifetime);
  const attendedToday = safeState.lastAttendDay === today;
  const logs = Array.isArray(safeState.townLog) ? safeState.townLog.filter((e) => e && e.amount > 0) : [];
  const charDef = MINIROOM_CHAR_MAP[safeState.char] || MINIROOM_CHAR_MAP["char-hanbok"];
  // 🔍 오늘 이미 보상받은 물건 키 목록(하루가 지나면 자동으로 비워진다)
  const exploreDoneKeys = exploreStatus(safeState, today).got;
  const nearPortal = nearId ? activePortalMap[nearId] || TOWN_PORTAL_MAP[nearId] || HONGDAE_PORTAL_MAP[nearId] : null;
  const inside = insideId ? TOWN_BUILDINGS[insideId] || HONGDAE_BUILDINGS[insideId] : null;
  // v1.1.99 — 풀블리드 9:16 배경이 있는 건물(서울 카페·쌀알 은행·편의점·병원)은 화면 가득 오버레이로 띄운다
  const fullInside = mode === "inside" && inside && inside.full ? inside : null;
  const bodyClass = walking
    ? "kcf-mr-walk"
    : happyKey > 0
      ? "kcf-mr-jump"
      : arriveKey > 0
        ? "kcf-mr-wiggle"
        : "kcf-mr-breathe";

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-amber-50 to-rose-50" data-testid="town-page" data-mode={mode}>
      <style>{TOWN_CSS}</style>

      {/* ── 상단 바: 내 방 · 제목 · 🍚 쌀알 · 🔊/🔇 + 첫 입장 한 줄 힌트 ── */}
      {/*    v1.1.99 — 건물 실내(풀블리드 오버레이)에 들어가면 기존 헤더는 숨기고 1줄 반투명 바만 띄운다 */}
      {!fullInside ? (
      <header className="sticky top-0 z-40 border-b border-amber-100 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-[520px] px-3 pb-2 pt-2">
          <div className="flex items-center justify-between gap-1.5">
            <Link
              to="/miniroom"
              data-testid="town-home-link"
              className="inline-flex min-h-[38px] shrink-0 items-center rounded-xl px-1.5 text-[12.5px] font-black text-slate-500 hover:bg-slate-100"
            >
              ⬅ 내 방
            </Link>
            <h1 data-testid="town-title" className="min-w-0 flex-1 truncate text-center text-[15px] font-black text-slate-900">
              🏙️ 미니 서울
            </h1>
            <span
              data-testid="town-rice"
              className="flex shrink-0 items-center gap-1 rounded-full border-2 border-amber-300 bg-amber-50 px-2 py-1 text-[13px] font-black leading-none text-amber-900"
            >
              🍚 <span data-testid="town-rice-count">{rice}</span>
            </span>
            <MiniSeoulInstallButton />
            <button
              type="button"
              data-testid="town-sound-toggle"
              aria-pressed={soundOn}
              aria-label={soundOn ? "효과음 끄기" : "효과음 켜기"}
              onClick={toggleSound}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-slate-200 bg-white text-[16px] active:scale-95"
            >
              {soundOn ? "🔊" : "🔇"}
            </button>
          </div>
          {/* 🚇 v2.0.0 지하철 구역 이동 — 1. 익선동 · 2. 홍대 · 3. 남산(곧 오픈) · 4. 경복궁(곧 오픈) */}
          {mode === "map" ? (
            <div
              data-testid="town-subway-switcher"
              className="mt-1.5 rounded-2xl border-2 border-sky-200 bg-sky-50/80 px-1.5 py-1"
            >
              <div className="flex items-center justify-between px-1">
                <span
                  data-testid="town-subway-label"
                  className="whitespace-nowrap text-[10.5px] font-black leading-none text-sky-800"
                >
                  🚇 지하철 이동
                </span>
                <span className="whitespace-nowrap text-[9.5px] font-bold leading-none text-sky-500">탭해서 구역을 옮겨요</span>
              </div>
              <div className="mt-1 flex items-stretch gap-1">
                {TOWN_DISTRICTS.map((d) => {
                  const on = district === d.id;
                  const soon = d.status !== "open";
                  return (
                    <button
                      key={d.id}
                      type="button"
                      data-testid={`town-district-${d.id}`}
                      data-status={d.status}
                      aria-pressed={on}
                      aria-label={`${d.no}. ${d.name}${soon ? " (곧 오픈)" : ""}`}
                      onClick={() => switchDistrict(d)}
                      className={
                        "inline-flex min-h-[40px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl border-2 px-0.5 text-[11.5px] font-black leading-none active:scale-95 " +
                        (on
                          ? "border-amber-400 bg-amber-100 text-amber-950"
                          : soon
                            ? "border-slate-200 bg-white/80 text-slate-400"
                            : "border-white bg-white text-sky-800")
                      }
                    >
                      <span>
                        {d.no}. {d.name}
                      </span>
                      {soon ? (
                        <span
                          data-testid={`town-district-badge-${d.id}`}
                          className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[8.5px] font-black leading-none text-slate-500"
                        >
                          곧 오픈
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          {districtNotice ? (
            <p
              data-testid="town-district-notice"
              className="mt-1 break-keep rounded-xl border-2 border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-black text-slate-600"
            >
              {districtNotice}
            </p>
          ) : null}
          {mode === "map" && !hintSeen ? (
            <div
              data-testid="town-hint"
              className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border-2 border-amber-200 bg-amber-50 px-2.5 py-1.5"
            >
              <p className="break-keep text-[12px] font-black leading-snug text-amber-900">🕹️ {TOWN_HINT_TEXT}</p>
              <button
                type="button"
                data-testid="town-hint-close"
                aria-label="안내 닫기"
                onClick={dismissHint}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-[13px] font-black text-amber-800 active:scale-95"
              >
                ✕
              </button>
            </div>
          ) : null}
        </div>
      </header>
      ) : null}

      {!fullInside ? (
      <main
        className={
          "mx-auto max-w-[520px] px-2 pb-6 pt-2 " +
          (doorFx ? (doorFx.phase === "out" ? "kcf-door-zoom" : "kcf-door-arrive") : "")
        }
      >
        {mode === "map" ? (
          <div
            ref={stageRef}
            data-testid="town-stage"
            data-district={district}
            className="relative mx-auto w-full max-w-[460px] touch-none select-none overflow-hidden rounded-3xl border-2 border-amber-200 bg-[#faf5e9] shadow-sm"
            style={{ aspectRatio: `${activeMap.w} / ${activeMap.h}` }}
            onPointerDown={onStageDown}
          >
            <img
              src={`${TOWN_ASSET_BASE}${activeMap.img}`}
              alt="미니 서울 마을 지도"
              data-townbg="1"
              data-testid="town-map-bg"
              draggable={false}
              className="absolute inset-0 h-full w-full select-none"
            />

            {/* 🏪 v1.3.0 강아지샵·소품가게 미니 건물 2장 — 익선동 지도에만 얹는다(홍대 지도는 건물이 그림 안에 있다) */}
            {!isHongdae && TOWN_SHOPS.map((s) => (
              <img
                key={s.id}
                src={`${TOWN_ASSET_BASE}${s.img}`}
                alt=""
                aria-hidden="true"
                data-testid={`town-shop-${s.id}`}
                draggable={false}
                className="pointer-events-none absolute select-none"
                style={{
                  left: `${s.box.left}%`,
                  top: `${s.box.top}%`,
                  width: `${s.box.w}%`,
                  height: `${s.box.h}%`,
                  zIndex: townZFor(s.baseY),
                }}
              />
            ))}

            {/* 🎭 v1.1.98 앞·뒤 가림(깊이 정렬) — 분수대·벚꽃 나무를 지도 위에 한 겹 더 얹어 두고,
                캐릭터가 그 뒤(y가 작음)로 가면 소품이 캐릭터를 가린다(z-index = 발밑 y) */}
            {!isHongdae && TOWN_OCCLUDERS.map((o) => (
              <img
                key={o.id}
                src={`${TOWN_ASSET_BASE}${o.img}`}
                alt=""
                data-testid={`town-occluder-${o.id}`}
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute select-none"
                style={{
                  left: `${o.box.left}%`,
                  top: `${o.box.top}%`,
                  width: `${o.box.w}%`,
                  height: `${o.box.h}%`,
                  zIndex: townZFor(o.baseY),
                }}
              />
            ))}

            {/* 건물 — 이름 간판 핀 + 닫힌 문 발광 힌트 + 문 터치 영역(건물 본체를 눌러도 바로 입장) */}
            {activePortals.map((p) => (
              <React.Fragment key={p.id}>
                <button
                  type="button"
                  data-testid={`town-badge-${p.id}`}
                  aria-label={`${p.name} 입장`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    enterPortal(p);
                  }}
                  className={
                    "absolute z-[3000] inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full border-2 border-white bg-white/95 px-2 py-1 text-[11px] font-black leading-none text-slate-800 shadow-[0_4px_10px_-4px_rgba(15,23,42,0.55)] active:scale-95 " +
                    (nearId === p.id ? "ring-2 ring-amber-400" : "")
                  }
                  style={{ left: `${p.badge.x}%`, top: `${p.badge.y}%` }}
                >
                  <span aria-hidden="true">{p.emoji}</span> {p.name}
                </button>
                {/* 닫힌 문 틈으로 새어 나오는 따뜻한 빛 — 문이 어디 있는지 은은하게 알려 준다
                    v1.3.1 — 문 터치 박스가 건물 본체로 넓어진 대신, 발광 힌트는 실제 문 위치(p.leak)에만 그리고
                    zIndex 는 미니 건물(townZFor(baseY))·캐릭터 위 · 문 버튼(2500) 아래로 올려 어떤 건물에도 가리지 않는다 */}
                <span
                  data-testid={`town-door-leak-${p.id}`}
                  aria-hidden="true"
                  data-near={nearId === p.id ? "1" : "0"}
                  className="kcf-town-door-leak"
                  style={{
                    left: `${p.leak.x}%`,
                    top: `${p.leak.y}%`,
                    width: `${p.leak.w}%`,
                    zIndex: TOWN_DOOR_LEAK_Z,
                    opacity: nearId === p.id ? 0.95 : undefined,
                  }}
                />
                {/* v1.3.1 — 문 터치 박스: 8곳 모두 건물 본체를 넉넉히 덮어 어디를 눌러도 바로 입장 · zIndex 2500(건물·소품 위, 간판 배지 z-[3000] 아래) */}
                <button
                  type="button"
                  data-testid={`town-portal-${p.id}`}
                  data-near={nearId === p.id ? "1" : "0"}
                  aria-label={`${p.name} 문 · 입장`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    enterPortal(p);
                  }}
                  className={
                    "absolute -translate-x-1/2 -translate-y-1/2 rounded-xl border-0 bg-transparent p-0 " +
                    (nearId === p.id ? "animate-pulse ring-4 ring-amber-300/90" : "")
                  }
                  style={{
                    left: `${p.door.x}%`,
                    top: `${p.door.y}%`,
                    width: `${p.door.w}%`,
                    height: `${p.door.h}%`,
                    zIndex: TOWN_PORTAL_Z,
                  }}
                />
              </React.Fragment>
            ))}

            {/* 미니미 — v1.1.98 걷기 스프라이트(앞·뒤·왼·오른 × 걷기 4프레임) + 발밑 접지 그림자 + 원근 크기 + 깊이 정렬
                · 앵커 아래 끝 = 발끝(지면 y). 그림자는 같은 지면에 그려지고 걷기 프레임에 맞춰 넓어졌다 좁아진다 */}
            <div
              ref={charRef}
              data-testid="town-character-anchor"
              data-char-x={posState.x.toFixed(1)}
              data-char-y={posState.y.toFixed(1)}
              data-walking={walking ? "1" : "0"}
              data-facing={dirRef.current}
              className="absolute -translate-x-1/2 -translate-y-full"
              style={{
                left: `${posState.x}%`,
                top: `${posState.y}%`,
                width: `${townCharWidthPct(posState.y)}%`,
                zIndex: townZFor(posState.y),
              }}
            >
              <span
                ref={shadowRef}
                data-testid="town-shadow"
                aria-hidden="true"
                className="kcf-town-shadow"
                style={{ width: "64%", height: "13%", left: "50%", bottom: "-3%" }}
              />
              <button
                type="button"
                data-testid="town-character"
                aria-label="미니미와 인사하기"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onCharTap();
                }}
                className="relative block w-full cursor-pointer rounded-xl border-0 bg-transparent p-0 active:scale-95"
                style={{ WebkitTapHighlightColor: "transparent", zIndex: 2 }}
              >
                <span key={happyKey} data-testid="town-character-body" className={"block w-full " + bodyClass}>
                  <span
                    ref={spriteRef}
                    data-testid="town-sprite"
                    data-sprite-dir={dirRef.current}
                    data-sprite-col="0"
                    aria-hidden="true"
                    className="kcf-town-sprite block w-full"
                    style={{ backgroundImage: `url(${TOWN_ASSET_BASE}${charDef.sprite})` }}
                  />
                </span>
                {happyKey > 0 ? (
                  <span key={`h-${happyKey}`} className="pointer-events-none absolute inset-x-0 top-0 block" aria-hidden="true">
                    {["💕", "🎵", "✨"].map((em, i) => (
                      <span
                        key={em}
                        className="absolute -top-1 text-[13px]"
                        style={{ left: `${40 + i * 18}%` }}
                      >
                        {em}
                      </span>
                    ))}
                  </span>
                ) : null}
              </button>
              {(arriveKey > 0 || puffKey > 0) ? (
                <span
                  key={`puff-${arriveKey || puffKey}`}
                  data-testid="town-puff"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 block h-[14%]"
                  style={{ zIndex: 3 }}
                >
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="kcf-mr-puff"
                      style={{ left: `${24 + i * 26}%`, animationDelay: `${i * 70}ms`, ["--px"]: `${(i - 1) * 10}px` }}
                    />
                  ))}
                </span>
              ) : null}
            </div>

            {/* 🐶 v1.3.0 따라다니는 강아지 — 주인 발자국을 0.35초 지연으로 쫄랑쫄랑 (y 깊이 정렬 · 타원 접지 그림자) */}
            {activePetDef ? (
              <div
                ref={petRef}
                data-testid="town-pet"
                data-pet-id={activePetDef.id}
                data-pet-moving="0"
                className="absolute -translate-x-1/2 -translate-y-full"
                style={{
                  left: `${posState.x}%`,
                  top: `${posState.y}%`,
                  width: `${petWidthPct(townCharWidthPct(posState.y))}%`,
                  zIndex: townZFor(posState.y) + 1,
                }}
              >
                <span
                  ref={petShadowRef}
                  data-testid="town-pet-shadow"
                  aria-hidden="true"
                  className="kcf-town-shadow"
                  style={{ width: "66%", height: "13%", left: "50%", bottom: "-3%" }}
                />
                <button
                  type="button"
                  data-testid="town-pet-btn"
                  aria-label={`${activePetDef.name}와 인사하기`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPetTap();
                  }}
                  className="relative block w-full cursor-pointer rounded-xl border-0 bg-transparent p-0 active:scale-95"
                  style={{ WebkitTapHighlightColor: "transparent", zIndex: 2 }}
                >
                  <span
                    ref={petSpriteRef}
                    data-testid="town-pet-sprite"
                    data-pet-sprite-dir="down"
                    data-pet-sprite-col="0"
                    aria-hidden="true"
                    className="kcf-town-sprite block w-full"
                    style={{ backgroundImage: `url(${TOWN_ASSET_BASE}${activePetDef.sprite})` }}
                  />
                </button>
                {petHappyKey > 0 ? (
                  <span key={petHappyKey} data-testid="town-pet-pop" className="kcf-pet-pop" aria-hidden="true">
                    멍! 💛
                  </span>
                ) : null}
              </div>
            ) : null}

            {/* 문 앞(반경 안)에 오면 펄스로 켜지는 [입장] 버튼 */}
            {nearPortal ? (
              <button
                type="button"
                data-testid="town-enter-btn"
                data-portal={nearPortal.id}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  enterPortal(nearPortal);
                }}
                className="kcf-town-pulse absolute bottom-[3%] left-1/2 z-[5000] inline-flex min-h-[54px] -translate-x-1/2 items-center justify-center whitespace-nowrap rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-amber-400 px-4 text-[16px] font-black text-amber-950 shadow-[0_12px_24px_-12px_rgba(251,146,60,0.95)] ring-4 ring-amber-200 active:scale-95"
              >
                {nearPortal.emoji} 입장 · {nearPortal.name}
              </button>
            ) : null}

            {/* 🕹️ 가상 조이스틱 — v1.3.0 왼쪽 아래 강아지샵 건물·간판을 가리지 않도록 오른쪽 아래로 (PC 는 방향키·WASD) */}
            <WalkJoystick onChange={onJoystick} className="absolute bottom-2 right-2 z-[6000]" />
          </div>
        ) : null}

        {/* ── 건물 실내 뷰(기존 — 풀블리드 배경이 없는 학교 전용) ───────────────── */}
        {mode === "inside" && inside && !inside.full ? (
          <div data-testid="town-inside" data-inside={inside.id} className="mx-auto w-full max-w-[460px]">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                data-testid="town-inside-exit"
                onClick={exitInside}
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl border-2 border-slate-200 bg-white px-2.5 text-[13px] font-black text-slate-700 active:scale-95"
              >
                ⬅ 마을로
              </button>
              <h2 data-testid="town-inside-title" className="min-w-0 flex-1 truncate text-center text-[16px] font-black text-slate-900">
                {inside.emoji} {inside.name}
              </h2>
              <span className="flex shrink-0 items-center gap-1 rounded-full border-2 border-amber-300 bg-amber-50 px-2 py-1 text-[12.5px] font-black leading-none text-amber-900">
                🍚 <span data-testid="town-inside-rice">{rice}</span>
              </span>
            </div>

            {inside.interior ? (
              <img
                data-testid="town-inside-bg"
                src={`${TOWN_ASSET_BASE}${inside.interior}`}
                alt={`${inside.name} 실내`}
                draggable={false}
                className="mt-2 w-full select-none rounded-2xl border-2 border-white shadow-sm"
                style={{ aspectRatio: "4 / 3" }}
              />
            ) : null}

            {/* 🏦 쌀알 은행 — 오늘 출석 · 지식 레벨 · 보유 쌀알 · 최근 적립/차감 기록 */}
            {inside.id === "bank" ? (
              <div data-testid="town-bank" className="mt-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl border-2 border-emerald-200 bg-white px-2.5 py-2">
                    <p className="text-[11px] font-black leading-none text-slate-500">📅 오늘 출석</p>
                    <p data-testid="town-bank-attend" className="mt-1 text-[14px] font-black leading-tight text-slate-900">
                      {attendedToday ? "✅ 출석 완료!" : "⏳ 아직 안 했어요"}
                    </p>
                  </div>
                  <div className="rounded-2xl border-2 border-emerald-200 bg-white px-2.5 py-2">
                    <p className="text-[11px] font-black leading-none text-slate-500">🌱 지식 레벨</p>
                    <p data-testid="town-bank-level" className="mt-1 text-[14px] font-black leading-tight text-slate-900">
                      {level.emoji} {level.label}
                    </p>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={level.pct} aria-label="한국어 지식 레벨 게이지">
                      <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-lime-400" style={{ width: `${level.pct}%` }} />
                    </div>
                  </div>
                  <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 px-2.5 py-2">
                    <p className="text-[11px] font-black leading-none text-amber-700">🍚 보유 쌀알</p>
                    <p data-testid="town-bank-rice" className="mt-1 text-[20px] font-black leading-none text-amber-900">
                      {rice}
                    </p>
                  </div>
                  <div className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-2.5 py-2">
                    <p className="text-[11px] font-black leading-none text-rose-700">🔥 연속 출석</p>
                    <p data-testid="town-bank-streak" className="mt-1 text-[20px] font-black leading-none text-rose-900">
                      {Math.max(0, Math.floor(Number(safeState.streak) || 0))}일
                    </p>
                  </div>
                </div>
                <div className="mt-2 rounded-2xl border-2 border-emerald-200 bg-white p-2.5">
                  <p className="text-[12px] font-black leading-none text-emerald-800">🧾 최근 적립/차감 기록</p>
                  {logs.length ? (
                    <ul data-testid="town-bank-log" className="mt-1.5 space-y-1">
                      {logs.slice(0, 8).map((e, i) => (
                        <li
                          key={`${e.t}-${i}`}
                          data-kind={e.kind}
                          className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2 py-1.5"
                        >
                          <span className="min-w-0 truncate text-[12px] font-black text-slate-700">
                            {e.emoji} {e.place} · {e.label}
                          </span>
                          <span
                            className={
                              "shrink-0 text-[13px] font-black " + (e.kind === "spend" ? "text-rose-500" : "text-emerald-600")
                            }
                          >
                            {e.kind === "spend" ? `-${e.amount}🍚` : `+${e.amount}🍚`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p data-testid="town-bank-log-empty" className="mt-1.5 break-keep text-[12px] font-bold leading-snug text-slate-500">
                      아직 기록이 없어요. ☕ 서울 카페 · 🏪 편의점 · 🏥 병원에서 한국어로 말해 보세요!
                    </p>
                  )}
                </div>
                <p className="mt-2 break-keep text-center text-[11px] font-bold text-slate-500">
                  출석 도장은 내 방 [📖 적립 방법]에서 찍어요 · {RICE_SAFETY_LINE}
                </p>
              </div>
            ) : null}

            {/* 🏫 학교 — 기존 말문클릭 학습 게임 직통 */}
            {inside.id === "school" ? (
              <div data-testid="town-school" className="mt-2 rounded-2xl border-2 border-sky-200 bg-white p-3">
                <p className="break-keep text-[12.5px] font-black leading-snug text-sky-800">🏫 {inside.desc}</p>
                <div className="mt-2 grid gap-2">
                  {inside.links.map((l) =>
                    l.to ? (
                      <Link
                        key={l.id}
                        to={l.to}
                        data-testid={`town-school-link-${l.id}`}
                        className="flex min-h-[58px] items-center gap-2.5 rounded-2xl border-2 border-sky-200 bg-sky-50 px-3 active:scale-[0.98]"
                      >
                        <span className="text-[26px] leading-none" aria-hidden="true">{l.emoji}</span>
                        <span className="min-w-0">
                          <span className="block break-keep text-[14.5px] font-black leading-tight text-slate-900">{l.title}</span>
                          <span className="block break-keep text-[11.5px] font-bold leading-tight text-slate-500">{l.sub}</span>
                        </span>
                      </Link>
                    ) : (
                      <a
                        key={l.id}
                        href={l.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`town-school-link-${l.id}`}
                        className="flex min-h-[58px] items-center gap-2.5 rounded-2xl border-2 border-sky-200 bg-sky-50 px-3 active:scale-[0.98]"
                      >
                        <span className="text-[26px] leading-none" aria-hidden="true">{l.emoji}</span>
                        <span className="min-w-0">
                          <span className="block break-keep text-[14.5px] font-black leading-tight text-slate-900">{l.title}</span>
                          <span className="block break-keep text-[11.5px] font-bold leading-tight text-slate-500">{l.sub}</span>
                        </span>
                      </a>
                    ),
                  )}
                </div>
              </div>
            ) : null}

            {/* ☕ 서울 카페 · 🏪 편의점 · 🏥 병원 — 한국어 롤플레잉 (+15/-5🍚) */}
            {Array.isArray(inside.scenarios) ? (
              <TownRoleplay building={inside} rice={rice} onSuccess={handleSuccess} onFail={handleFail} collapsed={overlayCollapsed} onToggleCollapsed={() => setOverlayCollapsed((v) => !v)} />
            ) : null}
          </div>
        ) : null}

        <p className="mt-2.5 break-keep text-center text-[10.5px] font-bold leading-relaxed text-slate-400">
          {TOWN_SAFETY_LINE} · 이 기기에만 저장돼요
        </p>
      </main>
      ) : null}

      {/* ══ v1.1.99 풀블리드 실내 오버레이 — 화면 가득(여백 0%) 방 그림 + 반투명 플로팅 UI ══ */}
      {/*    v1.3.2 🔧 상단 바 잘림 수리 — 오버레이를 flex 세로 배치로 바꿔 1줄 상단 바를 고정(fixed)이 아닌 흐름(relative)에 두고,
                   그림·말풍선·하단 패널은 그 아래 단계(stage) 안에서만 움직인다. 안드로이드 웹뷰·브라우저 주소창이 접히는 순간에도
                   바가 화면 위로 잘려 나가지 않는다(문서 스크롤도 잠그고 들어올 때 맨 위로 올린다) */}
      {fullInside ? (
        <div
          data-testid="town-inside"
          data-inside={fullInside.id}
          data-fullbleed="1"
          className={
            "fixed inset-0 z-[45] flex h-[100dvh] w-full flex-col overflow-hidden bg-cover bg-center " +
            (doorFx ? (doorFx.phase === "out" ? "kcf-door-zoom" : "kcf-door-arrive") : "")
          }
          style={{
            backgroundImage: `url(${TOWN_ASSET_BASE}${fullInside.full})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          {/* ── 1줄 반투명 상단 바: ← 마을로 | 건물명 | 🍚 쌀알 ── */}
          {/*    v1.3.2 — fixed → 흐름(relative) 안전 영역: 어떤 화면·접기 상태에서도 위로 잘리지 않는다 */}
          <div
            data-testid="town-inside-topbar"
            className="kcf-full-top relative z-[70] flex shrink-0 items-center gap-2 px-3 pb-2"
            style={{ paddingTop: "calc(12px + env(safe-area-inset-top, 0px))" }}
          >
            <button
              type="button"
              data-testid="town-inside-exit"
              onClick={exitInside}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-full border-2 border-white/70 bg-white/85 px-3.5 text-[13px] font-black text-slate-800 shadow-[0_8px_18px_-10px_rgba(15,23,42,0.55)] backdrop-blur-md active:scale-95"
            >
              ← 마을로
            </button>
            <h2
              data-testid="town-inside-title"
              className="min-w-0 flex-1 truncate rounded-full border-2 border-white/70 bg-white/85 px-3 py-2.5 text-center text-[14px] font-black leading-none text-slate-900 shadow-[0_8px_18px_-10px_rgba(15,23,42,0.55)] backdrop-blur-md"
            >
              {fullInside.name}
            </h2>
            <span className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full border-2 border-amber-300 bg-amber-100/95 px-3 text-[13px] font-black leading-none text-amber-900 shadow-[0_8px_18px_-10px_rgba(15,23,42,0.55)] backdrop-blur-md">
              🍚 <span data-testid="town-inside-rice">{rice}</span>
            </span>
          </div>

          {/* ── 무대(stage): 상단 바 아래 남은 영역. 그림 위 플로팅 UI·핫스팟은 모두 이 안에서 절대 배치 ── */}
          <div data-testid="town-inside-stage" className="relative min-h-0 flex-1">
            {fullInside.id === "bank" || fullInside.id === "school" ? (
              <div data-testid={`town-inside-${fullInside.id}`} className="absolute inset-0 z-20">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[52%] bg-gradient-to-t from-slate-900/30 via-slate-900/5 to-transparent"
                />
                {overlayCollapsed ? (
                  /* 🔍 접기 = 자유 탐험 — 은행·학교도 그림 위 반짝이는 핫스팟 학습 */
                  <div className="absolute inset-0 z-20">
                    <TownExploreOverlay
                      building={fullInside}
                      spots={fullInside.hotspots}
                      charSprite={charDef.sprite}
                      doneKeys={exploreDoneKeys}
                      onReward={handleExploreReward}
                      hint={fullInside.exploreHint}
                    />
                    <div className="pointer-events-none absolute inset-x-3 top-1 z-30 flex justify-end">
                      <button
                        type="button"
                        data-testid="town-overlay-collapse"
                        aria-expanded={false}
                        onClick={() => setOverlayCollapsed(false)}
                        className="pointer-events-auto inline-flex min-h-[32px] items-center rounded-full border border-white/70 bg-white/80 px-3 text-[11.5px] font-black text-slate-500 shadow-[0_6px_14px_-10px_rgba(15,23,42,0.6)] backdrop-blur active:scale-95"
                      >
                        버튼 펼치기
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* [🎤 말하기 미션 | 내 통장 / 학습 게임] 탭 */}
                    <div
                      data-testid={fullInside.id === "bank" ? "town-bank-tabs" : "town-school-tabs"}
                      className="absolute inset-x-0 top-0 z-[65] flex justify-center gap-1.5 px-3"
                    >
                      <button
                        type="button"
                        data-testid={fullInside.id === "bank" ? "town-bank-tab-mission" : "town-school-tab-mission"}
                        aria-pressed={(fullInside.id === "bank" ? bankTab : schoolTab) === "mission"}
                        onClick={() => {
                          sfx("tap");
                          if (fullInside.id === "bank") setBankTab("mission");
                          else setSchoolTab("mission");
                        }}
                        className={
                          "min-h-[36px] rounded-full border-2 px-3 text-[12px] font-black shadow-[0_8px_18px_-10px_rgba(15,23,42,0.55)] backdrop-blur-md active:scale-95 " +
                          ((fullInside.id === "bank" ? bankTab : schoolTab) === "mission"
                            ? "border-amber-300 bg-amber-100/95 text-amber-950"
                            : "border-white/80 bg-white/80 text-slate-600")
                        }
                      >
                        🎤 말하기 미션
                      </button>
                      <button
                        type="button"
                        data-testid={fullInside.id === "bank" ? "town-bank-tab-info" : "town-school-tab-games"}
                        aria-pressed={(fullInside.id === "bank" ? bankTab : schoolTab) !== "mission"}
                        onClick={() => {
                          sfx("tap");
                          if (fullInside.id === "bank") setBankTab("info");
                          else setSchoolTab("games");
                        }}
                        className={
                          "min-h-[36px] rounded-full border-2 px-3 text-[12px] font-black shadow-[0_8px_18px_-10px_rgba(15,23,42,0.55)] backdrop-blur-md active:scale-95 " +
                          ((fullInside.id === "bank" ? bankTab : schoolTab) !== "mission"
                            ? "border-emerald-300 bg-emerald-100/95 text-emerald-900"
                            : "border-white/80 bg-white/80 text-slate-600")
                        }
                      >
                        {fullInside.id === "bank" ? "🏦 내 통장" : "🏫 학습 게임"}
                      </button>
                    </div>

                    {(fullInside.id === "bank" ? bankTab : schoolTab) === "mission" ? (
                      <TownRoleplay
                        building={fullInside}
                        rice={rice}
                        onSuccess={handleSuccess}
                        onFail={handleFail}
                        collapsed={overlayCollapsed}
                        onToggleCollapsed={() => setOverlayCollapsed((v) => !v)}
                        topOffset={44}
                        safeTop={false}
                        charSprite={charDef.sprite}
                        doneKeys={exploreDoneKeys}
                        onExploreReward={handleExploreReward}
                      />
                    ) : fullInside.id === "bank" ? (
                      /* ── 🏦 내 통장 — 오늘 출석 · 지식 레벨 · 보유 쌀알 · 최근 적립/차감 기록 ── */
                      <div className="absolute inset-x-0 bottom-0 top-[44px] z-20 overflow-y-auto overscroll-contain px-3 pb-1.5" style={{ paddingBottom: "max(6px, env(safe-area-inset-bottom, 0px))" }}>
                        <div
                          data-testid="town-bank"
                          data-bank-panel="1"
                          className="rounded-[20px] border-2 border-white/90 bg-white/85 px-3 py-2.5 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.6)] backdrop-blur-md"
                        >
                          {/* 은행원 인사 + 원형 듣기(무료 브라우저 음성) — 말하기 미션 탭과 같은 톤 */}
                          <div className="mb-1.5 flex items-center gap-2 rounded-[18px] border-2 border-sky-100/70 bg-[rgba(38,62,72,0.88)] px-3 py-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-black leading-none text-amber-300">{fullInside.npcName}</p>
                              <p data-testid="town-bank-greet" className="mt-1 break-keep text-[13.5px] font-black leading-snug text-white">
                                {fullInside.greet}
                              </p>
                            </div>
                            <button
                              type="button"
                              data-testid="town-bank-listen"
                              aria-label="은행원 말 듣기"
                              onClick={() => speakKorean(fullInside.greet, 1)}
                              className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full border-2 border-sky-200 bg-white/95 text-[12px] font-black text-sky-700 active:scale-95"
                            >
                              듣기
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <div className="rounded-2xl border-2 border-emerald-200 bg-white/90 px-2.5 py-1.5">
                              <p className="text-[10.5px] font-black leading-none text-slate-500">📅 오늘 출석</p>
                              <p data-testid="town-bank-attend" className="mt-1 text-[13.5px] font-black leading-tight text-slate-900">
                                {attendedToday ? "✅ 출석 완료!" : "⏳ 아직 안 했어요"}
                              </p>
                            </div>
                            <div className="rounded-2xl border-2 border-emerald-200 bg-white/90 px-2.5 py-1.5">
                              <p className="text-[10.5px] font-black leading-none text-slate-500">🌱 지식 레벨</p>
                              <p data-testid="town-bank-level" className="mt-1 text-[13.5px] font-black leading-tight text-slate-900">
                                {level.emoji} {level.label}
                              </p>
                              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={level.pct} aria-label="한국어 지식 레벨 게이지">
                                <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-lime-400" style={{ width: `${level.pct}%` }} />
                              </div>
                            </div>
                            <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/95 px-2.5 py-1.5">
                              <p className="text-[10.5px] font-black leading-none text-amber-700">🍚 보유 쌀알</p>
                              <p data-testid="town-bank-rice" className="mt-0.5 text-[20px] font-black leading-none text-amber-900">
                                {rice}
                              </p>
                            </div>
                            <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/95 px-2.5 py-1.5">
                              <p className="text-[10.5px] font-black leading-none text-rose-700">🔥 연속 출석</p>
                              <p data-testid="town-bank-streak" className="mt-0.5 text-[20px] font-black leading-none text-rose-900">
                                {Math.max(0, Math.floor(Number(safeState.streak) || 0))}일
                              </p>
                            </div>
                          </div>
                          <div className="mt-1.5 rounded-2xl border-2 border-emerald-200 bg-white/95 p-2.5">
                            <p className="text-[12px] font-black leading-none text-emerald-800">🧾 최근 적립/차감 기록</p>
                            {logs.length ? (
                              <ul data-testid="town-bank-log" className="mt-1.5 max-h-[104px] space-y-1 overflow-y-auto">
                                {logs.slice(0, 8).map((e, i) => (
                                  <li
                                    key={`${e.t}-${i}`}
                                    data-kind={e.kind}
                                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2 py-1.5"
                                  >
                                    <span className="min-w-0 truncate text-[12px] font-black text-slate-700">
                                      {e.emoji} {e.place} · {e.label}
                                    </span>
                                    <span
                                      className={
                                        "shrink-0 text-[13px] font-black " + (e.kind === "spend" ? "text-rose-500" : "text-emerald-600")
                                      }
                                    >
                                      {e.kind === "spend" ? `-${e.amount}🍚` : `+${e.amount}🍚`}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p data-testid="town-bank-log-empty" className="mt-1.5 break-keep text-[12px] font-bold leading-snug text-slate-500">
                                아직 기록이 없어요. ☕ 서울 카페 · 🏪 편의점 · 🏥 병원에서 한국어로 말해 보세요!
                              </p>
                            )}
                          </div>
                          <p className="mt-1.5 break-keep text-center text-[10.5px] font-bold text-slate-500">
                            출석 도장은 내 방 [📖 적립 방법]에서 찍어요
                          </p>
                        </div>
                        <p className="mt-1 break-keep text-center text-[10px] font-black text-white [text-shadow:0_1px_3px_rgba(15,23,42,0.8)]">
                          {TOWN_SAFETY_LINE} · 이 기기에만 저장돼요
                        </p>
                      </div>
                    ) : (
                      /* ── 🏫 학습 게임 바로 가기 ── */
                      <div className="absolute inset-x-0 bottom-0 top-[44px] z-20 overflow-y-auto overscroll-contain px-3 pb-1.5" style={{ paddingBottom: "max(6px, env(safe-area-inset-bottom, 0px))" }}>
                        <div data-testid="town-school" className="rounded-[20px] border-2 border-white/90 bg-white/88 p-3 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.6)] backdrop-blur-md">
                          <p className="break-keep text-[12.5px] font-black leading-snug text-sky-800">🏫 {fullInside.desc}</p>
                          <div className="mt-2 grid gap-2">
                            {fullInside.links.map((l) =>
                              l.to ? (
                                <Link
                                  key={l.id}
                                  to={l.to}
                                  data-testid={`town-school-link-${l.id}`}
                                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border-2 border-sky-200 bg-sky-50 px-3 active:scale-[0.98]"
                                >
                                  <span className="text-[24px] leading-none" aria-hidden="true">{l.emoji}</span>
                                  <span className="min-w-0">
                                    <span className="block break-keep text-[14px] font-black leading-tight text-slate-900">{l.title}</span>
                                    <span className="block break-keep text-[11.5px] font-bold leading-tight text-slate-500">{l.sub}</span>
                                  </span>
                                </Link>
                              ) : (
                                <a
                                  key={l.id}
                                  href={l.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  data-testid={`town-school-link-${l.id}`}
                                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border-2 border-sky-200 bg-sky-50 px-3 active:scale-[0.98]"
                                >
                                  <span className="text-[24px] leading-none" aria-hidden="true">{l.emoji}</span>
                                  <span className="min-w-0">
                                    <span className="block break-keep text-[14px] font-black leading-tight text-slate-900">{l.title}</span>
                                    <span className="block break-keep text-[11.5px] font-bold leading-tight text-slate-500">{l.sub}</span>
                                  </span>
                                </a>
                              ),
                            )}
                          </div>
                        </div>
                        <p className="mt-1 break-keep text-center text-[10px] font-black text-white [text-shadow:0_1px_3px_rgba(15,23,42,0.8)]">
                          {TOWN_SAFETY_LINE} · 이 기기에만 저장돼요
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : fullInside.shop ? (
              /* ── 🐶 강아지샵 · 🛍️ 소품가게 — [🎤 말하기 미션 | 가게] 탭 오버레이 ── */
              <div data-testid="town-shop-overlay" data-shop={fullInside.shop} className="absolute inset-0 z-20">
                {!overlayCollapsed ? (
                  <div
                    data-testid="town-shop-tabs"
                    className="absolute inset-x-0 top-0 z-[65] flex justify-center gap-1.5 px-3"
                  >
                    <button
                      type="button"
                      data-testid="town-shop-tab-mission"
                      aria-pressed={shopTab === "mission"}
                      onClick={() => {
                        sfx("tap");
                        setShopTab("mission");
                        setShopNote("");
                      }}
                      className={
                        "min-h-[36px] rounded-full border-2 px-3 text-[12px] font-black shadow-[0_8px_18px_-10px_rgba(15,23,42,0.55)] backdrop-blur-md active:scale-95 " +
                        (shopTab === "mission" ? "border-amber-300 bg-amber-100/95 text-amber-950" : "border-white/80 bg-white/80 text-slate-600")
                      }
                    >
                      🎤 말하기 미션
                    </button>
                    <button
                      type="button"
                      data-testid="town-shop-tab-store"
                      aria-pressed={shopTab === "store"}
                      onClick={() => {
                        sfx("tap");
                        setShopTab("store");
                      }}
                      className={
                        "min-h-[36px] rounded-full border-2 px-3 text-[12px] font-black shadow-[0_8px_18px_-10px_rgba(15,23,42,0.55)] backdrop-blur-md active:scale-95 " +
                        (shopTab === "store" ? "border-rose-300 bg-rose-100/95 text-rose-900" : "border-white/80 bg-white/80 text-slate-600")
                      }
                    >
                      {fullInside.shop === "petshop" ? "🐶 입양·간식" : "🛍️ 사고팔기"}
                    </button>
                  </div>
                ) : null}
                {shopTab === "mission" ? (
                  <TownRoleplay
                    building={fullInside}
                    rice={rice}
                    onSuccess={handleSuccess}
                    onFail={handleFail}
                    collapsed={overlayCollapsed}
                    onToggleCollapsed={() => setOverlayCollapsed((v) => !v)}
                    topOffset={44}
                    safeTop={false}
                    charSprite={charDef.sprite}
                    doneKeys={exploreDoneKeys}
                    onExploreReward={handleExploreReward}
                  />
                ) : (
                  <TownShopPanel
                    building={fullInside}
                    state={safeState}
                    rice={rice}
                    note={shopNote}
                    topOffset={44}
                    safeTop={false}
                    collapsed={overlayCollapsed}
                    onToggleCollapsed={() => setOverlayCollapsed((v) => !v)}
                    onAdopt={onAdopt}
                    onSetActive={onSetActive}
                    onBuySnack={onBuySnack}
                    onFeedSnack={onFeedSnack}
                    onBuyItem={onBuyItem}
                    onSellItem={onSellItem}
                    charSprite={charDef.sprite}
                    doneKeys={exploreDoneKeys}
                    onExploreReward={handleExploreReward}
                  />
                )}
              </div>
            ) : (
              <TownRoleplay
                building={fullInside}
                rice={rice}
                onSuccess={handleSuccess}
                onFail={handleFail}
                collapsed={overlayCollapsed}
                onToggleCollapsed={() => setOverlayCollapsed((v) => !v)}
                topOffset={12}
                safeTop={false}
                charSprite={charDef.sprite}
                doneKeys={exploreDoneKeys}
                onExploreReward={handleExploreReward}
              />
            )}
          </div>
        </div>
      ) : null}

      {/* ── 🚪 문 전환 연출 (페이드 + 살짝 확대) ─────────────────────────── */}
      <DoorTransition fx={doorFx} />

      {/* ── 레벨 업 축하 모션 ── */}
      {celebrate ? (
        <div
          data-testid="town-celebrate"
          aria-live="polite"
          className="kcf-mr-pop pointer-events-none fixed left-1/2 top-[20%] z-[2147483250] w-[260px] text-center"
        >
          <div className="text-[40px] font-black leading-none text-amber-500 drop-shadow-[0_3px_0_rgba(255,255,255,0.95)]">
            {celebrate.text}
          </div>
          <div className="mt-1 text-[15px] font-black text-emerald-700 drop-shadow-[0_1px_0_rgba(255,255,255,0.95)]">
            {celebrate.sub}
          </div>
        </div>
      ) : null}
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { WalkJoystick, useWalkKeys, readKeyVector } from "@/components/town/WalkJoystick";
import TownRoleplay from "@/components/town/TownRoleplay";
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
  TOWN_SAFETY_LINE,
  TOWN_SPAWN,
} from "@/data/townData";
import { MINIROOM_CHAR_MAP } from "@/data/miniroomData";
import {
  RICE_SAFETY_LINE,
  dayKey,
  levelFor,
  loadMiniroomState,
  penalizeTownRoleplay,
  rewardTownRoleplay,
  saveMiniroomState,
} from "@/lib/miniroom";
import {
  TOWN_SPEED,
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

// 🏘️ 코리언클릭 타운 (v1.1.98 · 2027-01-01) — ZEP 스타일 픽셀 마을 #/town
//   · v1.1.98 🚶 진짜 걷기 스프라이트(앞·뒤·왼·오른 × 걷기 4프레임) + 발밑 접지 그림자 + 문 높이에 맞춘 캐릭터 키(원근 y 보간)
//     · y 깊이 z-index 정렬(분수대·나무 뒤로 가면 가려진다) · 건물·분수대 충돌 보정(벽을 따라 미끄러짐) · 🚪 문 페이드+확대 전환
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
@media (prefers-reduced-motion: reduce) {
  .kcf-mr-breathe, .kcf-mr-walk, .kcf-mr-wiggle, .kcf-mr-jump, .kcf-mr-puff, .kcf-mr-pop, .kcf-town-pulse, .kcf-town-door-leak { animation: none !important; }
  .kcf-mr-puff { display: none !important; }
}
/* v1.2.0 — 짧은 폰 화면(360×640 · 390×700)에서도 하단 UI가 중앙 캐릭터·바리스타를 덮지 않게 여백·패딩 컴팩트 조정 */
@media (max-height: 720px) {
  .kcf-rp-top { top: calc(56px + env(safe-area-inset-top, 0px)) !important; }
  .kcf-rp-npc { padding: 8px 12px; }
  .kcf-rp-npc [data-testid="town-npc-line"] { margin-top: 4px; font-size: 14px; }
  .kcf-rp-top [data-testid="town-npc-listen"] { height: 50px; width: 50px; font-size: 12.5px; }
  .kcf-rp-chips { gap: 5px; }
  .kcf-rp-chips > button { min-height: 34px; font-size: 11px; padding-top: 2px; padding-bottom: 2px; }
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
    fromMini.current ? { phase: "in", emoji: "🏘️", label: "코리언클릭 타운" } : null,
  );
  // v1.1.99 풀블리드 오버레이 — 버튼 접기/펼치기(접으면 방 그림만 크게 감상)
  const [overlayCollapsed, setOverlayCollapsed] = useState(false);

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
  const keysRef = useWalkKeys(mode === "map");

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
    };
  }, []);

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
  const paintChar = useCallback((x, y) => {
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
        const mv = resolveTownMove(posRef.current, { x: nx, y: ny });
        const dx = mv.x - posRef.current.x;
        const dy = mv.y - posRef.current.y;
        const movedNow = Math.abs(dx) > 0.005 || Math.abs(dy) > 0.005;
        if (movedNow) {
          const dir = dirFromVector(dx, dy, dirRef.current);
          dirRef.current = dir;
          paintChar(mv.x, mv.y);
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
      const np = nearestPortal(posRef.current.x, posRef.current.y);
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
    paintChar(posRef.current.x, posRef.current.y);
    showFrame(dirRef.current, 0);
  }, [paintChar, showFrame]);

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
        setMode("inside");
      },
      { emoji: portal.emoji, label: portal.name },
    );
  };

  const exitInside = () => {
    const p = TOWN_PORTAL_MAP[insideId];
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
        setMode("map");
        setInsideId(null);
        showFrame("down", 0);
      },
      { emoji: "🏘️", label: "코리언클릭 타운" },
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

  const safeState = state || { rice: 0, lifetime: 0, streak: 0, lastAttendDay: null, townLog: [], char: "char-hanbok" };
  const rice = safeState.rice;
  const level = levelFor(safeState.lifetime);
  const attendedToday = safeState.lastAttendDay === today;
  const logs = Array.isArray(safeState.townLog) ? safeState.townLog.filter((e) => e && e.amount > 0) : [];
  const charDef = MINIROOM_CHAR_MAP[safeState.char] || MINIROOM_CHAR_MAP["char-hanbok"];
  const nearPortal = nearId ? TOWN_PORTAL_MAP[nearId] : null;
  const inside = insideId ? TOWN_BUILDINGS[insideId] : null;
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
              🏘️ 코리언클릭 타운
            </h1>
            <span
              data-testid="town-rice"
              className="flex shrink-0 items-center gap-1 rounded-full border-2 border-amber-300 bg-amber-50 px-2 py-1 text-[13px] font-black leading-none text-amber-900"
            >
              🍚 <span data-testid="town-rice-count">{rice}</span>
            </span>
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
            className="relative mx-auto w-full max-w-[460px] touch-none select-none overflow-hidden rounded-3xl border-2 border-amber-200 bg-[#faf5e9] shadow-sm"
            style={{ aspectRatio: `${TOWN_MAP.w} / ${TOWN_MAP.h}` }}
            onPointerDown={onStageDown}
          >
            <img
              src={`${TOWN_ASSET_BASE}${TOWN_MAP.img}`}
              alt="코리언클릭 타운 지도"
              data-townbg="1"
              data-testid="town-map-bg"
              draggable={false}
              className="absolute inset-0 h-full w-full select-none"
            />

            {/* 🎭 v1.1.98 앞·뒤 가림(깊이 정렬) — 분수대·벚꽃 나무를 지도 위에 한 겹 더 얹어 두고,
                캐릭터가 그 뒤(y가 작음)로 가면 소품이 캐릭터를 가린다(z-index = 발밑 y) */}
            {TOWN_OCCLUDERS.map((o) => (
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

            {/* 건물 6곳 — 이름 간판 핀 + 닫힌 문 발광 힌트 + 문 터치 영역(문을 눌러도 바로 입장) */}
            {TOWN_PORTALS.map((p) => (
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
                {/* 닫힌 문 틈으로 새어 나오는 따뜻한 빛 — 문이 어디 있는지 은은하게 알려 준다 */}
                <span
                  data-testid={`town-door-leak-${p.id}`}
                  aria-hidden="true"
                  data-near={nearId === p.id ? "1" : "0"}
                  className="kcf-town-door-leak"
                  style={{
                    left: `${p.door.x}%`,
                    top: `${p.door.y + p.door.h * 0.34}%`,
                    width: `${p.door.w * 0.62}%`,
                    zIndex: 40,
                    opacity: nearId === p.id ? 0.95 : undefined,
                  }}
                />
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
                    zIndex: townZFor(p.door.y + p.door.h / 2),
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

            {/* 🕹️ 가상 조이스틱(하단 왼쪽) — PC 는 방향키·WASD */}
            <WalkJoystick onChange={onJoystick} className="absolute bottom-2 left-2 z-[6000]" />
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
      {fullInside ? (
        <div
          data-testid="town-inside"
          data-inside={fullInside.id}
          data-fullbleed="1"
          className={
            "fixed inset-0 z-[45] h-[100dvh] w-full overflow-hidden bg-cover bg-center " +
            (doorFx ? (doorFx.phase === "out" ? "kcf-door-zoom" : "kcf-door-arrive") : "")
          }
          style={{
            backgroundImage: `url(${TOWN_ASSET_BASE}${fullInside.full})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          {/* ── 1줄 반투명 상단 바: ← 마을로 | 건물명 | 🍚 쌀알 ── */}
          {/*    v1.2.0 — position: fixed 로 화면 맨 위에 고정(스크롤·키보드·어떤 상태에서도 안 잘림) */}
          <div
            className="kcf-full-top fixed inset-x-0 top-0 z-[70] flex items-center gap-2 px-3"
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

          {fullInside.id === "bank" ? (
            <div className="absolute inset-0 z-20">
              {/* 상단 벽 영역: 은행원 말풍선 + 원형 듣기 + 버튼 접기 */}
              <div className="absolute inset-x-3 top-[62px]">
                {overlayCollapsed ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      data-testid="town-overlay-collapse"
                      aria-expanded={!overlayCollapsed}
                      onClick={() => setOverlayCollapsed((v) => !v)}
                      className="inline-flex min-h-[32px] items-center rounded-full border border-white/70 bg-white/80 px-3 text-[11.5px] font-black text-slate-500 shadow-[0_6px_14px_-10px_rgba(15,23,42,0.6)] backdrop-blur active:scale-95"
                    >
                      버튼 펼치기
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1 rounded-[20px] border-2 border-sky-100/70 bg-[rgba(38,62,72,0.88)] px-3.5 py-2.5 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.85)] backdrop-blur-[2px]">
                        <p className="text-[12px] font-black leading-none text-amber-300">{fullInside.npcName}</p>
                        <p data-testid="town-bank-greet" className="mt-1.5 break-keep text-[15px] font-black leading-snug text-white">
                          {fullInside.greet}
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="town-bank-listen"
                        aria-label="은행원 말 듣기"
                        onClick={() => speakKorean(fullInside.greet, 1)}
                        className="grid h-[58px] w-[58px] shrink-0 place-items-center rounded-full border-2 border-sky-200 bg-white/95 text-[13.5px] font-black text-sky-700 shadow-[0_10px_22px_-12px_rgba(15,23,42,0.7)] active:scale-95"
                      >
                        듣기
                      </button>
                    </div>
                    <div className="mt-1.5 flex justify-end pr-0.5">
                      <button
                        type="button"
                        data-testid="town-overlay-collapse"
                        aria-expanded={!overlayCollapsed}
                        onClick={() => setOverlayCollapsed((v) => !v)}
                        className="inline-flex min-h-[32px] items-center rounded-full border border-white/70 bg-white/80 px-3 text-[11.5px] font-black text-slate-500 shadow-[0_6px_14px_-10px_rgba(15,23,42,0.6)] backdrop-blur active:scale-95"
                      >
                        버튼 접기
                      </button>
                    </div>
                  </>
                )}
              </div>

              {!overlayCollapsed ? (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[52%] bg-gradient-to-t from-slate-900/30 via-slate-900/5 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 z-20 max-h-[66dvh] overflow-y-auto overscroll-contain px-3 pb-1.5">
                    {/* 🏦 쌀알 은행 — 오늘 출석 · 지식 레벨 · 보유 쌀알 · 최근 적립/차감 기록 */}
                    <div
                      data-testid="town-bank"
                      className="rounded-[20px] border-2 border-white/90 bg-white/85 px-3 py-2.5 shadow-[0_12px_28px_-16px_rgba(15,23,42,0.6)] backdrop-blur-md"
                    >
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
                </>
              ) : null}
            </div>
          ) : (
            <TownRoleplay
              building={fullInside}
              rice={rice}
              onSuccess={handleSuccess}
              onFail={handleFail}
              collapsed={overlayCollapsed}
              onToggleCollapsed={() => setOverlayCollapsed((v) => !v)}
            />
          )}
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

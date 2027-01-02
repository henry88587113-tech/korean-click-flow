import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  MINIROOM_ASSET_BASE,
  MINIROOM_PROP_MAP,
  MINIROOM_CHAR_MAP,
} from "@/data/miniroomData";
import {
  MINIROOM_CHAR_HOME,
  MINIROOM_WALK_EVERY_MAX,
  MINIROOM_WALK_EVERY_MIN,
  clampToFloor,
  miniroomPerspectiveScale,
  miniroomWalkTarget,
  miniroomZFor,
} from "@/lib/miniroom";
import { MINIROOM_DOOR_SPEED } from "@/lib/town";
import {
  applyShadowScale,
  applySpriteFrame,
  dirFromVector,
  walkColAt,
} from "@/lib/walkSprite";
import { PET_FOLLOW_DELAY_MS, petWidthPct, pushTrail, sampleTrail, seedTrail } from "@/lib/pet";
import { playSfx } from "@/lib/miniroomSfx";
import { WalkJoystick, useWalkKeys, readKeyVector } from "@/components/town/WalkJoystick";

// 가운데 픽셀 미니룸 무대 — 빈 방 배경 위에 미니미 + 배치된 소품 + 말풍선 + 창밖 벚꽃잎.
// · interactive=true(내 방): 소품을 손가락/마우스로 끌어서 옮길 수 있다(터치 완벽 대응 · touch-action:none).
// · interactive=false(친구 방): 구경만 한다. 미니미는 언제나 톡톡 치면 반갑게 점프(하트·음표)!
// · v1.1.98 🚶 진짜 걷기 스프라이트: 5열(idle+걷기 4프레임)×4행(앞·뒤·왼·오른) — 다리·팔이 실제로 교대하고
//   발끝은 언제나 지면선에 붙어 있다. 발밑에는 걷기 주기에 맞춰 넓어졌다 좁아지는 타원형 접지 그림자.
//   깊이(z-index)는 발끝 y 로 정렬 → 테이블·시바·화분 앞/뒤를 자연스럽게 오간다(원근 스케일 0.93~1.07배).
const CHAR_X = MINIROOM_CHAR_HOME.x; // 무대 기준 % (가로 · 시작 위치)
const CHAR_Y = MINIROOM_CHAR_HOME.y; // 무대 기준 % (미니미 발끝 · 시작 위치)
const CHAR_HEAD_TOP = 30; // 말풍선이 머리 위에 뜨도록 (무대 높이 기준 %)
const BUBBLE_MIN_X = 27; // 말풍선이 화면 밖으로 잘리지 않게 (최대 너비 52% → 반폭 26%)
const BUBBLE_MAX_X = 73;
const WALK_SPEED = 26; // 무대 % / 초 — 아장아장 천천히
const WALK_MIN_MS = 380;
const WALK_MAX_MS = 2300;

// 창밖으로 살랑살랑 떨어지는 벚꽃잎 CSS 파티클 (외부 에셋 0 · 순수 CSS) — v1.1.96 풍성하게 9장
const PETALS = [
  { left: 12, size: 7, dur: 5.2, delay: 0.0 },
  { left: 32, size: 6, dur: 6.4, delay: 1.1 },
  { left: 52, size: 8, dur: 5.8, delay: 2.3 },
  { left: 72, size: 6, dur: 6.9, delay: 0.6 },
  { left: 88, size: 7, dur: 5.5, delay: 3.1 },
  { left: 22, size: 5, dur: 7.4, delay: 3.8 },
  { left: 42, size: 5, dur: 6.1, delay: 0.4 },
  { left: 62, size: 7, dur: 5.0, delay: 1.7 },
  { left: 80, size: 5, dur: 6.6, delay: 2.7 },
];
const HAPPY_EMOJIS = ["💕", "🎵", "✨", "❤️"];

// 소품별 살아있는 모션 — 이미지에 얹는 CSS 애니메이션 클래스
const PROP_IMG_MOTION = {
  plant: "kcf-mr-sway", // 벚꽃 미니 화분 — 살랑살랑
  flag: "kcf-mr-wave", // 미니 태극기 — 살짝 팔랑
  shiba: "kcf-mr-shiba", // 자는 시바 — 천천히 숨쉬기
};

export default function MiniRoomStage({
  placed,
  char,
  message,
  interactive = false,
  onMoveProp,
  onSelectProp,
  onClearSelect,
  onBubbleClick,
  onCharTap,
  happyKey = 0,
  freshId = null,
  selectedId = null,
  // 🕹️ v1.1.97 — 조이스틱·방향키 실시간 걷기 + 🚪 현관문 포털(마을로 나가기)
  walkControls = false,
  portal = null,
  // 🚪 v1.1.98 — 마을 현관문으로 막 들어왔을 때 문 안쪽에서 자연스럽게 스폰
  spawnAt = null,
  initialDir = "down",
  // 🐶 v1.3.0 — 동행 강아지(말티즈·치와와) — 주인 발자국을 0.35초 지연으로 쫄랑쫄랑 따라 걷는다
  pet = null,
  // 🏠 v2.0.0 — 내 방 3개(1층 거실·2층 침실·옥상 테라스): 방 배경 그림과 장식 옵션(창밖 벚꽃잎)
  room = null,
}) {
  const roomImg = (room && room.img) || "room-empty.png";
  const roomPetals = !room || room.petals !== false;
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const charWrapRef = useRef(null);
  const scaleWrapRef = useRef(null);
  const spriteRef = useRef(null);
  const shadowRef = useRef(null);
  const bubbleRef = useRef(null);
  const posRef = useRef({
    x: spawnAt && Number.isFinite(Number(spawnAt.x)) ? Number(spawnAt.x) : CHAR_X,
    y: spawnAt && Number.isFinite(Number(spawnAt.y)) ? Number(spawnAt.y) : CHAR_Y,
  });
  const dirRef = useRef(["down", "up", "left", "right"].includes(initialDir) ? initialDir : "down");
  const walkStartRef = useRef(0);
  const walkRef = useRef({ raf: 0 });
  const arriveTimerRef = useRef(null);
  const lastTouchRef = useRef(0);
  const reducedRef = useRef(false);
  const vecRef = useRef({ x: 0, y: 0 });
  const keysRef = useWalkKeys(Boolean(walkControls));
  const nearRef = useRef(false);
  const portalRef = useRef(portal);
  portalRef.current = portal;
  // 🐶 v1.3.0 강아지 동행 — 주인 발자국 트레일 · 강아지 DOM 참조 · 인사 팝업
  const petRef = useRef(null);
  const petScaleRef = useRef(null);
  const petSpriteRef = useRef(null);
  const petShadowRef = useRef(null);
  const petTrailRef = useRef([]);
  const petWalkStartRef = useRef(0);
  const petMovingRef = useRef(false);
  const petHappyTimerRef = useRef(null);
  const [petHappyKey, setPetHappyKey] = useState(0);
  const [walking, setWalking] = useState(false);
  const [arriveKey, setArriveKey] = useState(0);
  const [puffKey, setPuffKey] = useState(0);
  const [nearPortal, setNearPortal] = useState(false);
  const charDef = MINIROOM_CHAR_MAP[char] || MINIROOM_CHAR_MAP["char-hanbok"];

  // 스프라이트 프레임 + 발밑 그림자 배율을 DOM에 바로 반영(리렌더 없이 rAF 안에서 부른다)
  const showFrame = useCallback((dir, col) => {
    applySpriteFrame(spriteRef.current, dir, col);
    applyShadowScale(shadowRef.current, col);
  }, []);

  // 미니미 + 말풍선 위치를 DOM에 바로 반영(매 프레임 리렌더 없이 부드럽게)
  //   · 깊이 z-index = 발끝 y 기준 (아래로 내려올수록 소품 앞으로)
  //   · 원근 스케일 = 방 뒤 0.93배 ~ 앞 1.07배 (발끝을 축으로)
  const paintChar = useCallback((x, y) => {
    posRef.current = { x, y };
    const wrap = charWrapRef.current;
    if (wrap) {
      wrap.style.left = `${x}%`;
      wrap.style.top = `${y}%`;
      wrap.style.zIndex = String(miniroomZFor(y));
      wrap.dataset.charX = x.toFixed(1);
      wrap.dataset.charY = y.toFixed(1);
    }
    // 🐶 v1.3.0 — 주인이 지나간 발자국을 기록(강아지가 0.35초 뒤 이 자리를 따라온다)
    const t = typeof performance !== "undefined" ? performance.now() : Date.now();
    petTrailRef.current = pushTrail(petTrailRef.current, x, y, dirRef.current, t);
    const sw = scaleWrapRef.current;
    if (sw) {
      sw.style.transform = `scale(${miniroomPerspectiveScale(y)})`;
      sw.dataset.charScale = miniroomPerspectiveScale(y).toFixed(3);
    }
    const b = bubbleRef.current;
    if (b) {
      const bx = Math.max(BUBBLE_MIN_X, Math.min(BUBBLE_MAX_X, x));
      b.style.left = `${bx}%`;
      b.style.top = `${Math.max(3, y - CHAR_HEAD_TOP)}%`;
    }
  }, []);

  // 미니미를 목표 좌표까지 아장아장 걷게 한다(도착하면 흔들흔들 + 발먼지).
  const walkTo = useCallback(
    (target) => {
      const from = { ...posRef.current };
      const dx = target.x - from.x;
      const dy = target.y - from.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.9) return false;
      const dir = dirFromVector(dx, dy, dirRef.current);
      dirRef.current = dir;
      if (walkRef.current.raf) cancelAnimationFrame(walkRef.current.raf);
      if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);
      setArriveKey(0);
      if (reducedRef.current) {
        // 동작 줄이기: 걷기 프레임 없이 조용히 그 자리로
        paintChar(target.x, target.y);
        showFrame(dir, 0);
        setWalking(false);
        return true;
      }
      const dur = Math.max(WALK_MIN_MS, Math.min(WALK_MAX_MS, (dist / WALK_SPEED) * 1000));
      setWalking(true);
      const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      const step = (now) => {
        const k = Math.min(1, Math.max(0, (now - t0) / dur));
        paintChar(from.x + dx * k, from.y + dy * k);
        // 걷기 4프레임 — 실제로 다리가 번갈아 디디고 팔이 흔들린다
        showFrame(dir, walkColAt(now - t0));
        if (k < 1) {
          walkRef.current.raf = requestAnimationFrame(step);
          return;
        }
        walkRef.current.raf = 0;
        showFrame(dir, 0);
        setWalking(false);
        setArriveKey(Date.now());
        arriveTimerRef.current = setTimeout(() => setArriveKey(0), 900);
      };
      walkRef.current.raf = requestAnimationFrame(step);
      return true;
    },
    [paintChar, showFrame],
  );

  // 첫 프레임(또는 스폰 위치)을 바로 그린다 — 문 안쪽 스폰이어도 그림자가·프레임이 맞게
  useEffect(() => {
    paintChar(posRef.current.x, posRef.current.y);
    showFrame(dirRef.current, 0);
  }, [paintChar, showFrame, char]);

  // 🐶 v1.3.0 — 따라다니는 강아지 rAF 루프: 0.35초 전 주인 발자국을 보간해 위치·원근·깊이·프레임을 바로 반영
  useEffect(() => {
    if (!pet) return undefined;
    let raf = 0;
    const tick = (now) => {
      const s = sampleTrail(petTrailRef.current, now, PET_FOLLOW_DELAY_MS);
      if (s) {
        const el = petRef.current;
        if (el) {
          el.style.left = `${s.x}%`;
          el.style.top = `${s.y}%`;
          el.style.zIndex = String(miniroomZFor(s.y));
          el.dataset.petX = s.x.toFixed(1);
          el.dataset.petY = s.y.toFixed(1);
          el.dataset.petMoving = s.moving ? "1" : "0";
          el.dataset.petDir = s.dir;
        }
        const sw = petScaleRef.current;
        if (sw) {
          sw.style.transform = `scale(${miniroomPerspectiveScale(s.y)})`;
          sw.dataset.petScale = miniroomPerspectiveScale(s.y).toFixed(3);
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
  }, [pet]);

  // 동행 강아지가 바뀌면 지금 주인 자리에서 새 발자국을 시작해 부드럽게 따라오게 한다
  useEffect(() => {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    petTrailRef.current = seedTrail(posRef.current.x, posRef.current.y, dirRef.current, now);
    petMovingRef.current = false;
  }, [pet, char]);

  // 🐶 강아지 탭 — 「멍! 💛」 팝업 + 무료 효과음(음소거 존중)
  const handlePetTap = () => {
    lastTouchRef.current = Date.now();
    setPetHappyKey(Date.now());
    playSfx("bark");
    if (petHappyTimerRef.current) clearTimeout(petHappyTimerRef.current);
    petHappyTimerRef.current = setTimeout(() => setPetHappyKey(0), 1100);
  };

  // 아무 조작이 없어도 5~8초마다 바닥 안전 좌표로 혼자 산책
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    reducedRef.current = Boolean(mq && mq.matches);
    const onMq = (e) => {
      reducedRef.current = Boolean(e.matches);
    };
    if (mq && mq.addEventListener) mq.addEventListener("change", onMq);
    let timer = 0;
    let cancelled = false;
    const schedule = () => {
      if (cancelled || reducedRef.current) return;
      const delay =
        MINIROOM_WALK_EVERY_MIN + Math.random() * (MINIROOM_WALK_EVERY_MAX - MINIROOM_WALK_EVERY_MIN);
      timer = setTimeout(() => {
        if (cancelled) return;
        const busy = dragRef.current || walkRef.current.raf || Date.now() - lastTouchRef.current < 2500;
        if (!reducedRef.current && !document.hidden && !busy) {
          // 지금 자리에서 너무 가까우면 제자리 셀 스텝처럼 보이므로, 최소 10% 이상 떨어진 안전 좌표를 고른다.
          let target = miniroomWalkTarget();
          for (let i = 0; i < 8 && Math.hypot(target.x - posRef.current.x, target.y - posRef.current.y) < 10; i += 1) {
            target = miniroomWalkTarget();
          }
          if (Math.hypot(target.x - posRef.current.x, target.y - posRef.current.y) >= 8) walkTo(target);
        }
        schedule();
      }, delay);
    };
    schedule();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (mq && mq.removeEventListener) mq.removeEventListener("change", onMq);
    };
  }, [walkTo]);

  useEffect(
    () => () => {
      if (walkRef.current.raf) cancelAnimationFrame(walkRef.current.raf);
      if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);
      if (petHappyTimerRef.current) clearTimeout(petHappyTimerRef.current);
    },
    [],
  );

  // 🕹️ v1.1.97 — 조이스틱·방향키를 누르고 있는 동안 걷기 4프레임이 계속 돈다(발먼지 puff 포함).
  //   매 프레임 paintChar 로 DOM 위치만 바꿔 리렌더 없이 부드럽게 · 바닥 마름모(clampToFloor) 밖으로는 못 나간다.
  useEffect(() => {
    if (!walkControls) return undefined;
    let raf = 0;
    let last = 0;
    let lastPuff = 0;
    let moving = false;
    const step = (now) => {
      if (!last) last = now;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const kv = readKeyVector(keysRef);
      const jv = vecRef.current;
      let vx = 0;
      let vy = 0;
      if (Math.hypot(jv.x, jv.y) > 0.01) {
        vx = jv.x;
        vy = jv.y;
      } else if (kv.x || kv.y) {
        vx = kv.x;
        vy = kv.y;
      }
      if (vx || vy) {
        lastTouchRef.current = Date.now();
        if (walkRef.current.raf) {
          cancelAnimationFrame(walkRef.current.raf);
          walkRef.current.raf = 0;
        }
        const from = posRef.current;
        const c = clampToFloor(from.x + vx * MINIROOM_DOOR_SPEED * dt, from.y + vy * MINIROOM_DOOR_SPEED * dt);
        const dir = dirFromVector(c.x - from.x, c.y - from.y, dirRef.current);
        dirRef.current = dir;
        paintChar(c.x, c.y);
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
      } else if (moving) {
        moving = false;
        showFrame(dirRef.current, 0);
        setWalking(false);
        setArriveKey(Date.now());
        arriveTimerRef.current = setTimeout(() => setArriveKey(0), 900);
      }
      // 🚪 현관문 앞(반경 안)인지 매 프레임 확인 — 가까우면 [🚪 마을로 나가기] 펄스 버튼이 켜진다
      const p = portalRef.current;
      if (p) {
        const d = Math.hypot(posRef.current.x - p.x, posRef.current.y - p.y);
        const nearNow = d <= p.r;
        if (nearNow !== nearRef.current) {
          nearRef.current = nearNow;
          setNearPortal(nearNow);
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [walkControls, keysRef, paintChar, showFrame]);

  // 조이스틱을 움직이면 그 방향 벡터를 기억(손을 떼면 0,0)
  const onJoystick = useCallback((x, y) => {
    vecRef.current = { x, y };
    if (x || y) lastTouchRef.current = Date.now();
  }, []);

  const relPos = (clientX, clientY) => {
    const rect = stageRef.current.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    };
  };

  const handleDown = (e, id) => {
    if (!interactive) return;
    lastTouchRef.current = Date.now();
    dragRef.current = { id, sx: e.clientX, sy: e.clientY, moved: false, pid: e.pointerId };
    onSelectProp?.(id);
  };
  const handleMove = (e) => {
    const d = dragRef.current;
    if (!d || !interactive) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    if (!d.moved) {
      d.moved = true;
      try {
        e.currentTarget.setPointerCapture?.(d.pid);
      } catch {
        /* noop */
      }
    }
    if (e.cancelable) e.preventDefault();
    const pos = relPos(e.clientX, e.clientY);
    onMoveProp?.(d.id, pos.x, pos.y);
  };
  const handleUp = (e) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d && e?.currentTarget?.releasePointerCapture) {
      try {
        e.currentTarget.releasePointerCapture(d.pid);
      } catch {
        /* noop */
      }
    }
  };

  // 미니미 터치 → 걷던 발걸음은 멈추고 반갑게 점프 + 하트/음표 + 「반가워요!」
  const handleCharTap = () => {
    lastTouchRef.current = Date.now();
    if (walkRef.current.raf) {
      cancelAnimationFrame(walkRef.current.raf);
      walkRef.current.raf = 0;
      setWalking(false);
    }
    showFrame(dirRef.current, 0);
    onCharTap?.();
  };

  const pos = posRef.current;
  const bubbleX = Math.max(BUBBLE_MIN_X, Math.min(BUBBLE_MAX_X, pos.x));
  const bubbleY = Math.max(3, pos.y - CHAR_HEAD_TOP);
  const bodyClass = walking
    ? "kcf-mr-walk"
    : happyKey > 0
      ? "kcf-mr-jump"
      : arriveKey > 0
        ? "kcf-mr-wiggle"
        : "kcf-mr-breathe";

  // 소품별 살아있는 디테일 (순수 CSS · 장식)
  const renderPropFx = (id) => {
    if (id === "ramen") {
      // 모락모락 올라오는 하얀 김 3줄
      return (
        <span className="kcf-mr-steam-wrap" data-testid="miniroom-steam" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="kcf-mr-steam"
              style={{
                left: `${18 + i * 24}%`,
                animationDelay: `${i * 0.55}s`,
                ["--drift"]: `${(i - 1) * 6}px`,
              }}
            />
          ))}
        </span>
      );
    }
    if (id === "shiba") {
      // 둥실 떠오르는 Zzz
      return (
        <span className="kcf-mr-zzz-wrap" data-testid="miniroom-zzz" aria-hidden="true">
          {["Z", "Z", "z"].map((ch, i) => (
            <span
              key={i}
              className="kcf-mr-zzz"
              style={{
                left: `${12 + i * 26}%`,
                fontSize: `${10 + i * 2}px`,
                animationDelay: `${i * 1.05}s`,
              }}
            >
              {ch}
            </span>
          ))}
        </span>
      );
    }
    if (id === "lamp") {
      // 은은하게 숨 쉬는 따뜻한 노란 빛 번짐
      return (
        <span
          className="kcf-mr-glow"
          data-testid="miniroom-lamp-glow"
          aria-hidden="true"
          style={{ left: "54%", top: "38%" }}
        />
      );
    }
    return null;
  };

  return (
    <div
      ref={stageRef}
      data-testid="miniroom-stage"
      className="relative mx-auto w-full max-w-[460px] select-none"
      style={{ aspectRatio: "960 / 1031" }}
      onPointerDown={(e) => {
        const onBg = e.target === e.currentTarget || e.target?.dataset?.roombg === "1";
        if (!onBg) return;
        onClearSelect?.();
        // 소품을 끌고 있는 중에는 걷기 트리거와 충돌하지 않게 분리
        if (dragRef.current) return;
        const p = relPos(e.clientX, e.clientY);
        const spot = clampToFloor(p.x, p.y);
        if (!spot.inside) return; // 벽·창문을 누르면 이동하지 않음
        lastTouchRef.current = Date.now();
        walkTo(spot);
      }}
    >
      <img
        src={`${MINIROOM_ASSET_BASE}${roomImg}`}
        alt=""
        data-roombg="1"
        data-testid="miniroom-room-bg"
        data-room-img={roomImg}
        draggable={false}
        className="pointer-events-auto absolute inset-0 h-full w-full select-none"
      />

      {/* 창밖 벚꽃잎 살랑살랑 (순수 CSS 파티클 · 순수 장식 · 옥상 테라스는 끔) */}
      {roomPetals ? (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute overflow-hidden"
        style={{ left: "22%", top: "25%", width: "25%", height: "29%", zIndex: 14 }}
      >
        {PETALS.map((p, i) => (
          <span
            key={i}
            className="kcf-mr-petal"
            style={{
              left: `${p.left}%`,
              width: p.size,
              height: Math.round(p.size * 0.72),
              animationDuration: `${p.dur}s`,
              animationDelay: `${p.delay}s`,
            }}
          />
        ))}
      </div>
      ) : null}

      {/* 🐶 v1.3.0 따라다니는 강아지 — 주인 발자국을 0.35초 지연으로 쫄랑쫄랑 (원근 스케일 · y 깊이 정렬 · 타원 접지 그림자) */}
      {pet ? (
        <div
          ref={petRef}
          data-testid="miniroom-pet"
          data-pet-id={pet.id}
          data-pet-moving="0"
          className="absolute -translate-x-1/2 -translate-y-full"
          style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${petWidthPct(charDef.w)}%`, zIndex: miniroomZFor(pos.y) }}
        >
          <div ref={petScaleRef} className="relative w-full" style={{ transformOrigin: "50% 100%" }}>
            <span
              ref={petShadowRef}
              data-testid="miniroom-pet-shadow"
              aria-hidden="true"
              className="kcf-mr-shadow"
              style={{ width: "66%", height: "12%", left: "50%", bottom: "-2%" }}
            />
            <button
              type="button"
              data-testid="miniroom-pet-btn"
              aria-label={`${pet.name}와 인사하기`}
              onClick={handlePetTap}
              className="relative block w-full cursor-pointer rounded-2xl border-0 bg-transparent p-0 active:scale-95"
              style={{ WebkitTapHighlightColor: "transparent" }}
            >
              <span
                ref={petSpriteRef}
                data-testid="miniroom-pet-sprite"
                data-pet-sprite-dir="down"
                data-pet-sprite-col="0"
                aria-hidden="true"
                className="kcf-mr-sprite block w-full"
                style={{ backgroundImage: `url(${MINIROOM_ASSET_BASE}${pet.sprite})` }}
              />
            </button>
            {petHappyKey > 0 ? (
              <span key={petHappyKey} data-testid="miniroom-pet-pop" className="kcf-pet-pop" aria-hidden="true">
                멍! 💛
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* 미니미 캐릭터 — 걷기 스프라이트(앞·뒤·왼·오른 × 걷기 4프레임) + 발밑 접지 그림자 + 원근 스케일
          · 발끝(y)이 앵커 아래 끝에 정확히 닿는다 → 그림자도 같은 지면에 그려진다
          · z-index 는 발끝 y 로 정렬돼 소품 앞/뒤를 자연스럽게 오간다 */}
      <div
        ref={charWrapRef}
        data-testid="miniroom-character-anchor"
        data-char-x={pos.x.toFixed(1)}
        data-char-y={pos.y.toFixed(1)}
        data-walking={walking ? "1" : "0"}
        data-facing={dirRef.current}
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${charDef.w}%`, zIndex: miniroomZFor(pos.y) }}
      >
        <div ref={scaleWrapRef} className="relative w-full" style={{ transformOrigin: "50% 100%" }}>
          {/* 발밑 타원형 접지 그림자 — 걷기 프레임에 맞춰 넓어졌다 좁아진다 */}
          <span
            ref={shadowRef}
            data-testid="miniroom-shadow"
            aria-hidden="true"
            className="kcf-mr-shadow"
            style={{ width: "62%", height: "11%", left: "50%", bottom: "-2%" }}
          />
          <button
            type="button"
            data-testid="miniroom-character"
            aria-label="미니미와 인사하기"
            onClick={handleCharTap}
            className="relative block w-full cursor-pointer rounded-2xl border-0 bg-transparent p-0 active:scale-95"
            style={{ WebkitTapHighlightColor: "transparent" }}
          >
            <span key={happyKey} data-testid="miniroom-character-body" className={"block w-full " + bodyClass}>
              <span
                ref={spriteRef}
                data-testid="miniroom-sprite"
                data-sprite-dir={dirRef.current}
                data-sprite-col="0"
                aria-hidden="true"
                className="kcf-mr-sprite block w-full"
                style={{ backgroundImage: `url(${MINIROOM_ASSET_BASE}${charDef.sprite})` }}
              />
            </span>
            {happyKey > 0 && (
              <span key={`h-${happyKey}`} className="pointer-events-none absolute inset-x-0 top-0 block" aria-hidden="true">
                {HAPPY_EMOJIS.map((em, i) => (
                  <span
                    key={em + i}
                    className="kcf-mr-heart text-[15px]"
                    style={{ left: `${46 + (i - 1.5) * 18}%`, ["--dx"]: `${(i - 1.5) * 12}px`, animationDelay: `${i * 90}ms` }}
                  >
                    {em}
                  </span>
                ))}
              </span>
            )}
          </button>
          {/* 터치 인사 미니 팝 — 「반가워요!」 */}
          {happyKey > 0 && (
            <span key={`greet-${happyKey}`} data-testid="miniroom-greet" className="kcf-mr-greet" aria-hidden="true">
              반가워요!
            </span>
          )}
          {/* 도착하면 · 걷는 동안 작은 발먼지 2~3개 */}
          {(arriveKey > 0 || puffKey > 0) && !reducedRef.current && (
            <span
              key={`puff-${arriveKey || puffKey}`}
              className="pointer-events-none absolute inset-x-0 bottom-0 block h-[16%]"
              data-testid="miniroom-puff"
              aria-hidden="true"
            >
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="kcf-mr-puff"
                  style={{ left: `${24 + i * 26}%`, animationDelay: `${i * 70}ms`, ["--px"]: `${(i - 1) * 10}px` }}
                />
              ))}
            </span>
          )}
        </div>
      </div>

      {/* 🚪 v1.1.97 현관문 포털 — 벽 아래 바닥과 이어지는 문. 문을 직접 톡 누르면 바로 마을로 나간다
          · v1.1.98 문 아래로 새어 나오는 은은한 발광 힌트 + 문 앞에 오면 밝아지고 반짝인다 */}
      {portal ? (
        <button
          type="button"
          data-testid={portal.testId || "miniroom-door"}
          data-near={nearPortal ? "1" : "0"}
          aria-label={portal.label || "마을로 나가기"}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            portal.onEnter?.();
          }}
          className={
            "absolute cursor-pointer rounded-t-xl border-[3px] border-amber-900 bg-gradient-to-b from-amber-500 via-amber-600 to-amber-800 p-0 shadow-[0_4px_0_rgba(120,53,15,0.55)] transition active:scale-95 " +
            (nearPortal ? "ring-4 ring-amber-300" : "")
          }
          style={{
            left: `${portal.box.left}%`,
            top: `${portal.box.top}%`,
            width: `${portal.box.w}%`,
            height: `${portal.box.h}%`,
            zIndex: miniroomZFor(portal.box.top + portal.box.h),
          }}
        >
          <span className="pointer-events-none absolute left-1/2 top-[6%] block h-[52%] w-[68%] -translate-x-1/2 rounded-t-lg border-2 border-amber-900/50 bg-amber-400/55" aria-hidden="true" />
          <span className="pointer-events-none absolute right-[14%] top-[52%] h-[8%] w-[16%] rounded-full bg-yellow-200 shadow" aria-hidden="true" />
          {/* 닫힌 문 틈으로 새어 나오는 따뜻한 빛 — 문 앞에 오면 더 밝아진다 */}
          <span
            data-testid="miniroom-door-leak"
            aria-hidden="true"
            className={"kcf-mr-door-leak pointer-events-none absolute -bottom-[7%] left-1/2 block h-[16%] w-[120%] -translate-x-1/2 " + (nearPortal ? "is-near" : "")}
          />
          <span className="pointer-events-none absolute -bottom-[26%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-amber-300 bg-white px-1.5 py-0.5 text-[9.5px] font-black leading-none text-amber-900">
            🚪 마을로
          </span>
          {nearPortal ? (
            <span className="kcf-mr-door-glow pointer-events-none absolute -inset-1 block rounded-t-xl border-[3px] border-amber-200" aria-hidden="true" />
          ) : null}
        </button>
      ) : null}

      {/* 🕹️ v1.1.97 모바일 가상 조이스틱 — 손가락으로 밀면 그 방향으로 걷는다 (PC 는 방향키·WASD) */}
      {walkControls ? (
        <WalkJoystick onChange={onJoystick} className="absolute bottom-1.5 left-1.5 z-[8000]" />
      ) : null}

      {/* 🚪 문 앞(반경 안)에 오면 펄스로 켜지는 [🚪 마을로 나가기] 버튼 */}
      {portal && nearPortal ? (
        <button
          type="button"
          data-testid="miniroom-door-prompt"
          onClick={(e) => {
            e.stopPropagation();
            portal.onEnter?.();
          }}
          className="kcf-mr-prompt absolute bottom-[3%] left-1/2 z-[9000] inline-flex min-h-[48px] -translate-x-1/2 items-center justify-center whitespace-nowrap rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 text-[15px] font-black text-amber-950 shadow-[0_10px_22px_-10px_rgba(251,146,60,0.95)] ring-4 ring-amber-200 active:scale-95"
        >
          {portal.emoji || "🚪"} {portal.label || "마을로 나가기"}
        </button>
      ) : null}

      {/* 오늘의 한국어 한마디 말풍선 — 미니미를 따라다니고 화면 밖으로 잘리지 않게 clamp */}
      <div
        ref={bubbleRef}
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ left: `${bubbleX}%`, top: `${bubbleY}%`, zIndex: 7000, maxWidth: "52%" }}
      >
        {interactive ? (
          <button
            type="button"
            data-testid="miniroom-bubble"
            onClick={onBubbleClick}
            className="relative flex min-h-[34px] w-full items-center justify-center rounded-2xl border-2 border-amber-300 bg-white px-2.5 py-1.5 text-left text-[12px] font-black leading-tight text-slate-800 shadow-[0_6px_14px_-8px_rgba(15,23,42,0.45)] transition active:scale-95"
            style={{ marginBottom: 8 }}
          >
            <span className="break-keep line-clamp-2">{message}</span>
            <span className="ml-0.5 shrink-0 text-[10px] text-amber-500">✏️</span>
            <span className="absolute -bottom-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-amber-300 bg-white" aria-hidden="true" />
          </button>
        ) : (
          <div
            data-testid="miniroom-bubble"
            className="relative flex w-full items-center justify-center rounded-2xl border-2 border-amber-300 bg-white px-2.5 py-1.5 text-center text-[12px] font-black leading-tight text-slate-800 shadow-[0_6px_14px_-8px_rgba(15,23,42,0.45)]"
            style={{ marginBottom: 8 }}
          >
            <span className="break-keep line-clamp-2">{message}</span>
            <span className="absolute -bottom-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-amber-300 bg-white" aria-hidden="true" />
          </div>
        )}
      </div>

      {/* 배치된 소품들 — v1.1.98 깊이 정렬: z-index = 발밑 y 기준 → 미니미가 소품 뒤로 가면 가려지고 앞으로 나오면 덮는다 */}
      {placed.map((p, i) => {
        const def = MINIROOM_PROP_MAP[p.id];
        if (!def) return null;
        const selected = interactive && selectedId === p.id;
        const fresh = freshId === p.id;
        const Comp = interactive ? "button" : "div";
        const imgMotion = PROP_IMG_MOTION[p.id] || "";
        return (
          <Comp
            key={p.id}
            {...(interactive
              ? { type: "button", "aria-label": `${def.name} 소품 옮기기`, onPointerDown: (e) => handleDown(e, p.id) }
              : {})}
            data-testid={`miniroom-prop-${p.id}`}
            data-selected={selected ? "1" : "0"}
            onPointerMove={interactive ? handleMove : undefined}
            onPointerUp={interactive ? handleUp : undefined}
            onPointerCancel={interactive ? handleUp : undefined}
            className={
              "absolute -translate-x-1/2 -translate-y-full p-0 " +
              (fresh ? "kcf-mr-popin " : "") +
              (interactive
                ? "cursor-grab rounded-xl active:cursor-grabbing " +
                  (selected ? "drop-shadow-[0_0_4px_rgba(245,158,11,0.95)] ring-2 ring-amber-400 ring-offset-1 ring-offset-transparent" : "")
                : "pointer-events-none")
            }
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: `${def.w}%`,
              zIndex: miniroomZFor(p.y),
              touchAction: "none",
              WebkitUserSelect: "none",
              WebkitTouchCallout: "none",
            }}
          >
            <img
              src={`${MINIROOM_ASSET_BASE}${def.img}`}
              alt={def.name}
              draggable={false}
              className={"pointer-events-none relative h-auto w-full select-none" + (imgMotion ? ` ${imgMotion}` : "")}
            />
            {renderPropFx(p.id)}
          </Comp>
        );
      })}
    </div>
  );
}

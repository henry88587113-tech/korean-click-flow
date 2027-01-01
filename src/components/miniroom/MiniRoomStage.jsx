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
  miniroomWalkTarget,
} from "@/lib/miniroom";

// 가운데 픽셀 미니룸 무대 — 빈 방 배경 위에 미니미 + 배치된 소품 + 말풍선 + 창밖 벚꽃잎.
// · interactive=true(내 방): 소품을 손가락/마우스로 끌어서 옮길 수 있다(터치 완벽 대응 · touch-action:none).
// · interactive=false(친구 방): 구경만 한다. 미니미는 언제나 톡톡 치면 반갑게 점프(하트·음표)!
// · v1.1.96 🚶 산책: 빈 바닥을 톡 치면 그 자리로 좌우 방향 전환 + 아장아장 걷기 바운스로 이동,
//   가만히 있어도 5~8초마다 방 안 안전 좌표로 혼자 천천히 산책한다. 말풍선은 미니미를 따라온다.
//   (모두 순수 CSS/JS — 추가 에셋·비용 ₩0 · prefers-reduced-motion 존중)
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
}) {
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const charWrapRef = useRef(null);
  const bubbleRef = useRef(null);
  const posRef = useRef({ x: CHAR_X, y: CHAR_Y });
  const walkRef = useRef({ raf: 0 });
  const arriveTimerRef = useRef(null);
  const lastTouchRef = useRef(0);
  const reducedRef = useRef(false);
  const [facing, setFacing] = useState(1);
  const [walking, setWalking] = useState(false);
  const [arriveKey, setArriveKey] = useState(0);
  const charDef = MINIROOM_CHAR_MAP[char] || MINIROOM_CHAR_MAP["char-hanbok"];

  // 미니미 + 말풍선 위치를 DOM에 바로 반영(매 프레임 리렌더 없이 부드럽게)
  const paintChar = useCallback((x, y) => {
    posRef.current = { x, y };
    const wrap = charWrapRef.current;
    if (wrap) {
      wrap.style.left = `${x}%`;
      wrap.style.top = `${y}%`;
      wrap.dataset.charX = x.toFixed(1);
      wrap.dataset.charY = y.toFixed(1);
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
      if (Math.abs(dx) >= 0.9) setFacing(dx < 0 ? -1 : 1);
      if (walkRef.current.raf) cancelAnimationFrame(walkRef.current.raf);
      if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);
      setArriveKey(0);
      if (reducedRef.current) {
        // 동작 줄이기: 걷기 바운스 없이 조용히 그 자리로
        paintChar(target.x, target.y);
        setWalking(false);
        return true;
      }
      const dur = Math.max(WALK_MIN_MS, Math.min(WALK_MAX_MS, (dist / WALK_SPEED) * 1000));
      setWalking(true);
      const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      const step = (now) => {
        const k = Math.min(1, Math.max(0, (now - t0) / dur));
        paintChar(from.x + dx * k, from.y + dy * k);
        if (k < 1) {
          walkRef.current.raf = requestAnimationFrame(step);
          return;
        }
        walkRef.current.raf = 0;
        setWalking(false);
        setArriveKey(Date.now());
        arriveTimerRef.current = setTimeout(() => setArriveKey(0), 900);
      };
      walkRef.current.raf = requestAnimationFrame(step);
      return true;
    },
    [paintChar],
  );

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
    },
    [],
  );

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
        src={`${MINIROOM_ASSET_BASE}room-empty.png`}
        alt=""
        data-roombg="1"
        data-testid="miniroom-room-bg"
        draggable={false}
        className="pointer-events-auto absolute inset-0 h-full w-full select-none"
      />

      {/* 창밖 벚꽃잎 살랑살랑 (순수 CSS 파티클 · 순수 장식) */}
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

      {/* 미니미 캐릭터 — 숨쉬기(평상시) · 아장아장 걷기 · 터치하면 반갑게 점프 + 하트/음표 */}
      <div
        ref={charWrapRef}
        data-testid="miniroom-character-anchor"
        data-char-x={pos.x.toFixed(1)}
        data-char-y={pos.y.toFixed(1)}
        data-walking={walking ? "1" : "0"}
        data-facing={facing < 0 ? "left" : "right"}
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${charDef.w}%`, zIndex: 12 }}
      >
        <button
          type="button"
          data-testid="miniroom-character"
          aria-label="미니미와 인사하기"
          onClick={handleCharTap}
          className="relative block w-full cursor-pointer rounded-2xl border-0 bg-transparent p-0 active:scale-95"
          style={{ WebkitTapHighlightColor: "transparent" }}
        >
          <span key={happyKey} data-testid="miniroom-character-body" className={"block w-full " + bodyClass}>
            <img
              src={`${MINIROOM_ASSET_BASE}${charDef.img}`}
              alt=""
              draggable={false}
              className="pointer-events-none h-auto w-full select-none"
              style={{ transform: facing < 0 ? "scaleX(-1)" : undefined }}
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
        {/* 도착하면 작은 발먼지 2~3개 */}
        {arriveKey > 0 && !reducedRef.current && (
          <span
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

      {/* 오늘의 한국어 한마디 말풍선 — 미니미를 따라다니고 화면 밖으로 잘리지 않게 clamp */}
      <div
        ref={bubbleRef}
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ left: `${bubbleX}%`, top: `${bubbleY}%`, zIndex: 60, maxWidth: "52%" }}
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

      {/* 배치된 소품들 — placed 배열 순서 = z-order(뒤 → 앞) */}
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
              zIndex: 20 + i,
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

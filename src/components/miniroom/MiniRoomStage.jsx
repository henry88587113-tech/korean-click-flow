import React, { useRef } from "react";
import {
  MINIROOM_ASSET_BASE,
  MINIROOM_PROP_MAP,
  MINIROOM_CHAR_MAP,
} from "@/data/miniroomData";

// 가운데 픽셀 미니룸 무대 — 빈 방 배경 위에 미니미 + 배치된 소품 + 말풍선 + 창밖 벚꽃잎.
// · interactive=true(내 방): 소품을 손가락/마우스로 끌어서 옮길 수 있다(터치 완벽 대응 · touch-action:none).
// · interactive=false(친구 방): 구경만 한다. 미니미는 언제나 톡톡 치면 반갑게 점프(하트·음표)!
const CHAR_X = 47; // 무대 기준 % (가로)
const CHAR_Y = 79; // 무대 기준 % (미니미 발끝)
const CHAR_HEAD_TOP = 30; // 말풍선이 머리 위에 뜨도록 (무대 높이 기준 %)

// 창밖으로 살랑살랑 떨어지는 벚꽃잎 CSS 파티클 (외부 에셋 0 · 순수 CSS)
const PETALS = [
  { left: 12, size: 7, dur: 5.2, delay: 0.0 },
  { left: 32, size: 6, dur: 6.4, delay: 1.1 },
  { left: 52, size: 8, dur: 5.8, delay: 2.3 },
  { left: 72, size: 6, dur: 6.9, delay: 0.6 },
  { left: 88, size: 7, dur: 5.5, delay: 3.1 },
  { left: 22, size: 5, dur: 7.4, delay: 3.8 },
];
const HAPPY_EMOJIS = ["💕", "🎵", "✨", "❤️"];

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
  const charDef = MINIROOM_CHAR_MAP[char] || MINIROOM_CHAR_MAP["char-hanbok"];

  const relPos = (clientX, clientY) => {
    const rect = stageRef.current.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    };
  };

  const handleDown = (e, id) => {
    if (!interactive) return;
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

  return (
    <div
      ref={stageRef}
      data-testid="miniroom-stage"
      className="relative mx-auto w-full max-w-[460px] select-none"
      style={{ aspectRatio: "960 / 1031" }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget || e.target?.dataset?.roombg === "1") onClearSelect?.();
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

      {/* 미니미 캐릭터 — 숨쉬기(평상시) · 터치하면 반갑게 점프 + 하트/음표 */}
      <div
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ left: `${CHAR_X}%`, top: `${CHAR_Y}%`, width: `${charDef.w}%`, zIndex: 12 }}
      >
        <button
          type="button"
          data-testid="miniroom-character"
          aria-label="미니미와 인사하기"
          onClick={onCharTap}
          className="relative block w-full cursor-pointer rounded-2xl border-0 bg-transparent p-0 active:scale-95"
          style={{ WebkitTapHighlightColor: "transparent" }}
        >
          <span
            key={happyKey}
            data-testid="miniroom-character-body"
            className={"block w-full " + (happyKey > 0 ? "kcf-mr-jump" : "kcf-mr-breathe")}
          >
            <img
              src={`${MINIROOM_ASSET_BASE}${charDef.img}`}
              alt=""
              draggable={false}
              className="pointer-events-none h-auto w-full select-none"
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
      </div>

      {/* 오늘의 한국어 한마디 말풍선 */}
      <div
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ left: `${CHAR_X}%`, top: `${CHAR_Y - CHAR_HEAD_TOP}%`, zIndex: 60, maxWidth: "52%" }}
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
              className="pointer-events-none h-auto w-full select-none"
            />
          </Comp>
        );
      })}
    </div>
  );
}

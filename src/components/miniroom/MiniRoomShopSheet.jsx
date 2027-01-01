import React from "react";
import MiniRoomSheet from "./MiniRoomSheet";
import { MINIROOM_ASSET_BASE, MINIROOM_PROPS } from "@/data/miniroomData";
import { RICE_SAFETY_LINE, RICE_SAFETY_LINE_EN } from "@/lib/miniroom";

// 🛍️ 소품 상점 — 8종 소품(0~50🍚) · 1탭 구매 + 바로 배치 · 보유/배치 토글
export default function MiniRoomShopSheet({ open, onClose, rice, owned, placed, onBuy, onTogglePlace, onOpenEarn }) {
  const placedSet = new Set((placed || []).map((p) => p.id));
  return (
    <MiniRoomSheet open={open} onClose={onClose} title="🛍️ 소품 상점" testId="miniroom-shop-sheet">
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2">
        <p className="break-keep text-[12.5px] font-black text-amber-900">1번 누르면 사고 바로 방에 놓여요!</p>
        <span
          data-testid="shop-rice"
          className="shrink-0 rounded-full border-2 border-amber-300 bg-white px-2.5 py-1 text-[13px] font-black text-amber-900"
        >
          🍚 {rice}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5" data-testid="shop-grid">
        {MINIROOM_PROPS.map((prop) => {
          const isOwned = owned.includes(prop.id);
          const isPlaced = placedSet.has(prop.id);
          const poor = !isOwned && rice < prop.price;
          return (
            <div
              key={prop.id}
              data-testid={`shop-item-${prop.id}`}
              className="flex flex-col rounded-2xl border-2 border-slate-100 bg-white p-2 shadow-sm"
            >
              <div className="flex h-[70px] items-center justify-center rounded-xl bg-gradient-to-b from-sky-50 to-amber-50">
                <img
                  src={`${MINIROOM_ASSET_BASE}${prop.img}`}
                  alt=""
                  className="max-h-[62px] w-auto max-w-[82%] object-contain"
                  draggable={false}
                />
              </div>
              <p className="mt-1.5 truncate text-[13px] font-black text-slate-800">
                <span className={prop.id === "flag" ? "kcf-flag" : ""}>{prop.emoji}</span> {prop.name}
              </p>
              <div className="mt-0.5 flex items-center justify-between gap-1">
                <span className="text-[12.5px] font-black text-amber-700">
                  {prop.price === 0 ? "무료" : `🍚 ${prop.price}`}
                </span>
                {isOwned ? (
                  <span className="shrink-0 text-[10.5px] font-black text-emerald-600">{isPlaced ? "방에 있음" : "보유 중"}</span>
                ) : (
                  <span className="truncate text-[10px] font-bold text-slate-400">{prop.nameEn}</span>
                )}
              </div>
              <button
                type="button"
                data-testid={`shop-action-${prop.id}`}
                disabled={poor}
                onClick={() => (isOwned ? onTogglePlace(prop.id) : onBuy(prop.id))}
                className={
                  "mt-1.5 min-h-[44px] w-full rounded-xl px-1 text-[13px] font-black transition active:scale-[0.97] " +
                  (poor
                    ? "cursor-not-allowed border-2 border-slate-200 bg-slate-100 text-slate-400"
                    : isOwned
                      ? isPlaced
                        ? "border-2 border-slate-200 bg-slate-50 text-slate-600"
                        : "border-2 border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-2 border-amber-400 bg-gradient-to-b from-amber-300 to-amber-400 text-amber-950 shadow-sm")
                }
              >
                {isOwned ? (isPlaced ? "방에서 빼기" : "방에 놓기") : poor ? "쌀알 부족" : `🍚 ${prop.price} 사고 놓기`}
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        data-testid="shop-earn-link"
        onClick={onOpenEarn}
        className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-3 text-[14px] font-black text-emerald-800 active:scale-[0.98]"
      >
        📖 쌀알 🍚 더 모으는 방법 보기
      </button>

      <p data-testid="rice-safety-line" className="mt-2.5 break-keep text-[11px] font-bold leading-snug text-slate-500">
        {RICE_SAFETY_LINE}
      </p>
      <p className="mt-0.5 break-keep text-[10px] leading-snug text-slate-400">{RICE_SAFETY_LINE_EN}</p>
    </MiniRoomSheet>
  );
}

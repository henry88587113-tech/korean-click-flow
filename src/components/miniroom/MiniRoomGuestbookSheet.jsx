import React, { useState } from "react";
import MiniRoomSheet from "./MiniRoomSheet";
import { MINIROOM_CHEER_CHIPS } from "@/data/miniroomData";
import { GUESTBOOK_TEXT_MAX } from "@/lib/miniroom";

const FLAG_TAIL_RE = /^(.*?)\s*([\u{1F1E6}-\u{1F1FF}]{2,})$/u;
const renderGuestName = (name) => {
  const s = String(name || "손님").trim();
  const m = s.match(FLAG_TAIL_RE);
  if (!m) return s;
  return (
    <>
      {m[1]} <span className="kcf-flag">{m[2]}</span>
    </>
  );
};

const relLabel = (entry) => {
  if (entry.ts) {
    const min = Math.floor(Math.max(0, Date.now() - entry.ts) / 60000);
    if (min < 1) return "방금 전";
    if (min < 60) return `${min}분 전`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}시간 전`;
    return `${Math.floor(hr / 24)}일 전`;
  }
  const min = Number(entry.min) || 0;
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  return `${Math.floor(hr / 24)}일 전`;
};

// 💌 방명록 · 👏 응원 — 빠른 응원 칩 3종(1탭 전송) + 1줄 작성 + 박수 카운트
export default function MiniRoomGuestbookSheet({ open, onClose, entries, cheerCount, onCheer, onAdd }) {
  const [text, setText] = useState("");

  const submit = () => {
    const clean = text.trim();
    if (!clean) return;
    const r = onAdd?.(clean);
    if (r?.ok) setText("");
  };

  return (
    <MiniRoomSheet open={open} onClose={onClose} title="💌 방명록 · 👏 응원" testId="miniroom-guestbook-sheet">
      {/* 👏 박수(응원) 카운트 */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-rose-200 bg-gradient-to-r from-rose-50 to-amber-50 px-3 py-2.5">
        <div>
          <p className="text-[12px] font-black text-rose-700">👏 응원 박수</p>
          <p className="text-[24px] font-black leading-tight text-rose-900" data-testid="cheer-count">
            {cheerCount}
          </p>
        </div>
        <button
          type="button"
          data-testid="cheer-btn"
          onClick={onCheer}
          className="min-h-[52px] shrink-0 rounded-2xl border-2 border-rose-400 bg-gradient-to-b from-rose-300 to-rose-400 px-4 text-[17px] font-black text-rose-950 shadow-sm transition active:scale-95"
        >
          👏 박수 치기
        </button>
      </div>

      {/* 빠른 응원 칩 3종 — 누르면 바로 방명록에 남아요 */}
      <div className="mt-3 flex flex-wrap gap-1.5" data-testid="guestbook-chips">
        {MINIROOM_CHEER_CHIPS.map((chip, i) => (
          <button
            key={chip}
            type="button"
            data-testid={`guest-chip-${i}`}
            onClick={() => onAdd?.(chip)}
            className="min-h-[44px] rounded-full border-2 border-amber-300 bg-amber-50 px-3 text-[14px] font-black text-amber-900 transition active:scale-95"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* 1줄 직접 작성 */}
      <div className="mt-2.5 flex gap-1.5">
        <input
          data-testid="guestbook-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
          maxLength={GUESTBOOK_TEXT_MAX}
          placeholder="한 줄 응원 남기기 (40자)"
          className="min-h-[48px] min-w-0 flex-1 rounded-2xl border-2 border-slate-200 px-3 text-[15px] font-bold text-slate-800 outline-none placeholder:text-slate-400 focus:border-amber-400"
        />
        <button
          type="button"
          data-testid="guestbook-submit"
          onClick={submit}
          disabled={!text.trim()}
          className={
            "min-h-[48px] shrink-0 rounded-2xl px-4 text-[15px] font-black transition active:scale-95 " +
            (text.trim() ? "bg-amber-400 text-amber-950 shadow-sm" : "cursor-not-allowed bg-slate-100 text-slate-400")
          }
        >
          남기기
        </button>
      </div>

      {/* 방명록 목록 */}
      <ul className="mt-3 space-y-1.5" data-testid="guestbook-list">
        {entries.length === 0 ? (
          <li className="rounded-2xl border border-dashed border-slate-200 px-3 py-5 text-center text-[13px] font-bold text-slate-400">
            첫 번째 방명록을 남겨 보세요! 💌
          </li>
        ) : (
          entries.map((e, i) => (
            <li
              key={e.key || `${e.name}-${i}`}
              data-testid={`guestbook-item-${i}`}
              className="flex items-start gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-2.5 py-2"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[13px] font-black text-amber-700 shadow-sm" aria-hidden="true">
                {String(e.name || "손").trim().slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center justify-between gap-2 text-[11px] font-black text-slate-500">
                  <span className="truncate">{renderGuestName(e.name)}</span>
                  <span className="shrink-0 font-bold text-slate-400">{relLabel(e)}</span>
                </p>
                <p className="break-keep text-[14px] font-bold text-slate-800">{e.text}</p>
              </div>
            </li>
          ))
        )}
      </ul>
    </MiniRoomSheet>
  );
}

import React, { useEffect, useState } from "react";
import MiniRoomSheet from "./MiniRoomSheet";
import { MINIROOM_CHARS, MINIROOM_MESSAGE_MAX, MINIROOM_PRESETS } from "@/data/miniroomData";

// 💬 오늘의 한국어 한마디 말풍선 편집 — 프리셋 6종 1탭 변경 또는 직접 20자 이내 작성 + 미니미(한복/후드티) 바꾸기
export default function MiniRoomMessageSheet({ open, onClose, message, char, onSaveMessage, onSaveChar }) {
  const [text, setText] = useState(message || "");

  useEffect(() => {
    if (open) setText(message || "");
  }, [open, message]);

  const len = Array.from(text).length;

  return (
    <MiniRoomSheet open={open} onClose={onClose} title="💬 오늘의 한국어 한마디" testId="miniroom-message-sheet">
      <p className="text-[12px] font-bold text-slate-500">미니미 머리 위 말풍선이에요. 누르면 바로 바뀌어요!</p>
      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {MINIROOM_PRESETS.map((p, i) => (
          <button
            key={p}
            type="button"
            data-testid={`bubble-preset-${i}`}
            onClick={() => {
              onSaveMessage?.(p);
              setText(p);
            }}
            className={
              "min-h-[48px] rounded-2xl border-2 px-3 py-1.5 text-left text-[14px] font-black transition active:scale-[0.98] " +
              (message === p
                ? "border-amber-400 bg-amber-50 text-amber-950"
                : "border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50/50")
            }
          >
            {message === p ? "✓ " : ""}
            {p}
          </button>
        ))}
      </div>

      <div className="mt-3 flex gap-1.5">
        <input
          data-testid="bubble-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MINIROOM_MESSAGE_MAX}
          placeholder="직접 쓰기 (20자 이내)"
          className="min-h-[48px] min-w-0 flex-1 rounded-2xl border-2 border-slate-200 px-3 text-[15px] font-bold text-slate-800 outline-none placeholder:text-slate-400 focus:border-amber-400"
        />
        <button
          type="button"
          data-testid="bubble-save"
          disabled={!text.trim()}
          onClick={() => onSaveMessage?.(text)}
          className={
            "min-h-[48px] shrink-0 rounded-2xl px-4 text-[15px] font-black transition active:scale-95 " +
            (text.trim() ? "bg-amber-400 text-amber-950 shadow-sm" : "cursor-not-allowed bg-slate-100 text-slate-400")
          }
        >
          저장
        </button>
      </div>
      <p className="mt-1 text-right text-[11px] font-bold text-slate-400">{len}/{MINIROOM_MESSAGE_MAX}자</p>

      <p className="mt-3 text-[12px] font-black text-slate-600">미니미 바꾸기</p>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {MINIROOM_CHARS.map((c) => (
          <button
            key={c.id}
            type="button"
            data-testid={`char-opt-${c.id}`}
            onClick={() => onSaveChar?.(c.id)}
            className={
              "flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl border-2 px-2 text-[14px] font-black transition active:scale-[0.98] " +
              (char === c.id ? "border-emerald-400 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-600")
            }
          >
            <span aria-hidden="true">{c.emoji}</span>
            {char === c.id ? "✓ " : ""}
            {c.name}
          </button>
        ))}
      </div>
    </MiniRoomSheet>
  );
}

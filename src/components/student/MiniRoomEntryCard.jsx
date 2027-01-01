import React from "react";
import { Link } from "react-router-dom";

// 🍚 2027-01-01 v1.1.95 — 2027 학생 화면(마이페이지)에 추가한 「내 픽셀 미니룸」 진입 카드 1개.
//   기존 화면·기능은 그대로 두고, 작은 한 줄 카드만 더한다(초심플 유지 · ₩0).
export default function MiniRoomEntryCard() {
  return (
    <Link
      to="/miniroom"
      data-testid="student-miniroom-entry"
      className="mt-3 flex min-h-[64px] w-full items-center gap-3 rounded-2xl border-2 border-amber-200 bg-gradient-to-r from-amber-50 via-rose-50 to-sky-50 px-3 py-2.5 shadow-sm transition hover:border-amber-400 active:scale-[0.99]"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-[24px] leading-none shadow-sm" aria-hidden="true">
        🍚
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-black text-amber-950">🍚 내 픽셀 미니룸</span>
        <span className="block break-keep text-[11.5px] font-bold text-amber-800/80">
          1문제 풀고 +10🍚 · 소품으로 내 방 꾸미기 (무료)
        </span>
      </span>
      <span className="shrink-0 text-[13px] font-black text-amber-700">들어가기 ›</span>
    </Link>
  );
}

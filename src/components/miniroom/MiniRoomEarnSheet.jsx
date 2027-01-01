import React from "react";
import MiniRoomSheet from "./MiniRoomSheet";
import { MINIROOM_EARN_METHODS } from "@/data/miniroomData";
import {
  RICE_SAFETY_LINE,
  RICE_SAFETY_LINE_EN,
  ATTEND_REWARD,
  QUIZ_DAILY_MAX,
} from "@/lib/miniroom";

// 📖 쌀알 적립 방법 — 한국어 지식(게임·출석·읽기·입트임)으로 무료 쌀알을 쌓는 6가지 안내.
// · 지금 여기서 바로 되는 것(출석 체크 · 미니 퀴즈)은 버튼으로 바로 적립
// · 게임·읽기·입트임은 어디서 쌓는지·얼마인지 투명하게 안내(로그인 학습 기록 연동은 준비 중이라고 정직하게 표시)
export default function MiniRoomEarnSheet({
  open,
  onClose,
  level,
  streak,
  attendedToday,
  onAttend,
  quizLeft,
}) {
  return (
    <MiniRoomSheet open={open} onClose={onClose} title="📖 쌀알 🍚 적립 방법" testId="miniroom-earn-sheet">
      {/* 내 한국어 지식 레벨 게이지 */}
      <div className="rounded-2xl border-2 border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-lime-50 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span data-testid="earn-level-badge" className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[13px] font-black text-emerald-800">
            {level.emoji} {level.label}
          </span>
          <span className="text-[12px] font-black text-emerald-700">
            {level.isMax ? "최고 레벨 도달! 🏆" : `다음 레벨까지 ${level.remain}🍚`}
          </span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-lime-400" style={{ width: `${level.pct}%` }} />
        </div>
        <p className="mt-1 text-[11px] font-bold text-slate-500">
          누적 쌀알 {level.score}🍚 · {level.pct}% — 한국어 지식을 쌓을수록 레벨이 올라요!
        </p>
      </div>

      {/* 적립 방법 6가지 */}
      <ul className="mt-3 space-y-1.5" data-testid="earn-methods">
        {MINIROOM_EARN_METHODS.map((m) => (
          <li
            key={m.id}
            data-testid={`earn-method-${m.id}`}
            className="flex items-center gap-2.5 rounded-2xl border border-slate-100 bg-slate-50 px-2.5 py-2"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-[22px] leading-none shadow-sm" aria-hidden="true">
              {m.emoji}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-black text-slate-800">{m.title}</span>
              <span className="block truncate text-[11px] font-bold text-slate-500">{m.sub}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-[15px] font-black text-amber-600">+{m.amount}🍚</span>
              <span className={"block text-[10px] font-black " + (m.live ? "text-emerald-600" : "text-slate-400")}>
                {m.live ? "지금 바로" : "학습 후 적립"}
              </span>
            </span>
          </li>
        ))}
      </ul>

      {/* 오늘 출석 체크 */}
      <button
        type="button"
        data-testid="earn-attend-btn"
        disabled={attendedToday}
        onClick={onAttend}
        className={
          "mt-3 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-3 text-[16px] font-black transition active:scale-[0.98] " +
          (attendedToday
            ? "cursor-default border-2 border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-2 border-amber-400 bg-gradient-to-b from-amber-300 to-orange-300 text-amber-950 shadow-sm")
        }
      >
        {attendedToday ? `✅ 오늘 출석 완료! 🔥 연속 ${streak}일` : `📅 오늘 출석하고 +${ATTEND_REWARD}🍚 받기`}
      </button>
      <p className="mt-1 text-center text-[11px] font-bold text-slate-500">
        🔥 연속 3일 출석하면 보너스 +30🍚 · 오늘의 1문제 정답은 하루 {QUIZ_DAILY_MAX}번까지 · 남은 문제 {quizLeft}개
      </p>

      <p className="mt-2.5 break-keep rounded-xl bg-slate-50 px-2.5 py-2 text-[11px] font-bold leading-snug text-slate-500">
        지금은 이 기기에만 저장되는 무료 체험 모드예요. 게임 1판 · 읽기클릭 완독 · 입트임 세트는 각 학습 화면에서 쌓고, 2027 로그인
        학습 기록과 자동으로 이어지는 연동은 다음 업데이트에서 붙여요.
      </p>

      <p data-testid="rice-safety-line-earn" className="mt-2 break-keep text-[11px] font-bold leading-snug text-slate-500">
        {RICE_SAFETY_LINE}
      </p>
      <p className="mt-0.5 break-keep text-[10px] leading-snug text-slate-400">{RICE_SAFETY_LINE_EN}</p>
    </MiniRoomSheet>
  );
}

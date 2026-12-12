import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { LEVEL_LABELS, PREMIUM_LABELS } from "@/lib/memberUtils";
import { maskEmail } from "@/lib/adminOverviewUtils";
import {
  formatDurationShort,
  formatPercent,
} from "@/lib/learningAnalyticsStats";

/** 학습 분석 카드 클릭 시 상세 학생 목록 다이얼로그. */
export default function LearningAnalyticsStudentDialog({
  open,
  onOpenChange,
  cardType,
  title,
  rows,
  userInfoMap,
  onSelectUser,
  gameTrend,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-slate-800">{title}</DialogTitle>
          <DialogDescription className="sr-only">학생 목록</DialogDescription>
        </DialogHeader>

        {cardType === "game" && gameTrend && gameTrend.length > 0 && (
          <div className="rounded-lg bg-slate-50 p-3">
            <h4 className="mb-2 text-xs font-semibold text-slate-600">최근 세션 정확도 추세</h4>
            <div className="flex items-end gap-1">
              {gameTrend.map((t) => (
                <div key={t.index} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t bg-blue-400"
                    style={{ height: `${Math.max(2, t.accuracy)}px` }}
                    title={`${t.accuracy}%`}
                  />
                  <span className="text-[10px] text-slate-400">{t.accuracy}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            해당 조건에 맞는 학생이 없습니다.
          </p>
        ) : (
          <>
            {/* PC 테이블 */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                    {columnsFor(cardType).map((c) => (
                      <th key={c.key} className="whitespace-nowrap px-3 py-2">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.userId}
                      className="cursor-pointer border-b border-slate-100 hover:bg-slate-50"
                      onClick={() => onSelectUser(r.userId)}
                    >
                      {columnsFor(cardType).map((c) => (
                        <td key={c.key} className="whitespace-nowrap px-3 py-2.5 text-sm text-slate-600">
                          {c.render(r, userInfoMap)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 모바일 카드 */}
            <div className="space-y-2 md:hidden">
              {rows.map((r) => (
                <button
                  type="button"
                  key={r.userId}
                  onClick={() => onSelectUser(r.userId)}
                  className="w-full rounded-xl border border-slate-100 bg-white p-3 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold text-slate-800">
                      {r.nickname || userInfoMap[r.userId]?.nickname || "(닉네임 없음)"}
                    </span>
                    {r.badge && <StatusPill badge={r.badge} />}
                    {r.status && cardType === "inactive" && <InactivePill status={r.status} />}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-500">
                    {mobileLinesFor(cardType, r, userInfoMap).map((m, i) => (
                      <span key={i} className="break-words">
                        {m.label}: {m.value}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function columnsFor(cardType) {
  switch (cardType) {
    case "increase":
      return [
        { key: "nickname", label: "닉네임", render: (r) => r.nickname },
        { key: "country", label: "국가", render: (r) => r.country || "—" },
        { key: "cur", label: "현재 학습시간", render: (r) => formatDurationShort(r.currentSeconds) },
        { key: "prev", label: "이전 학습시간", render: (r) => formatDurationShort(r.prevSeconds) },
        { key: "rate", label: "증가율", render: (r) => formatPercent(r.rate) },
        { key: "sessions", label: "세션 수", render: (r) => r.currentSessions },
        { key: "questions", label: "문제 수", render: (r) => r.currentQuestions },
        { key: "recent", label: "최근 학습일", render: (r) => (r.recentKey || "—") },
      ];
    case "decrease":
      return [
        { key: "nickname", label: "닉네임", render: (r) => r.nickname },
        { key: "cur", label: "현재 학습시간", render: (r) => formatDurationShort(r.currentSeconds) },
        { key: "prev", label: "이전 학습시간", render: (r) => formatDurationShort(r.prevSeconds) },
        { key: "rate", label: "감소율", render: (r) => `-${Math.round(r.rate * 100)}%` },
        { key: "last", label: "마지막 학습일", render: (r) => (r.recentKey || "—") },
        { key: "inactive", label: "미학습 일수", render: (r) => r.inactiveDays ?? "—" },
        { key: "acc", label: "정확도 변화", render: (r) => accChange(r) },
        { key: "badge", label: "상태", render: (r) => <StatusPill badge={r.badge} /> },
      ];
    case "scoreUp":
      return [
        { key: "nickname", label: "닉네임", render: (r) => r.nickname },
        { key: "prev", label: "이전 정확도", render: (r) => `${r.prevAvg}%` },
        { key: "recent", label: "최근 정확도", render: (r) => `${r.recentAvg}%` },
        { key: "diff", label: "상승폭", render: (r) => `+${r.diff}pp` },
        { key: "q", label: "최근 문제 수", render: (r) => r.recentQuestions },
        { key: "games", label: "최근 게임", render: (r) => (r.recentGames || []).join(", ") || "—" },
        { key: "level", label: "레벨", render: (r) => (r.level ? LEVEL_LABELS[r.level] || r.level : "—") },
      ];
    case "inactive":
      return [
        { key: "nickname", label: "닉네임", render: (r) => r.nickname },
        { key: "email", label: "이메일", render: (r) => maskEmail(r.email) },
        { key: "country", label: "국가", render: (r) => r.country || "—" },
        { key: "last", label: "마지막 학습일", render: (r) => (r.neverLearned ? "학습 기록 없음" : r.lastKey || "—") },
        { key: "days", label: "미학습 일수", render: (r) => (r.neverLearned ? `가입 후 ${r.inactiveDays ?? 0}일` : `${r.inactiveDays ?? 0}일`) },
        { key: "time", label: "총 학습시간", render: (r) => formatDurationShort(r.totalSeconds) },
        { key: "games", label: "완료 게임", render: (r) => `${r.completedGames}개` },
        { key: "premium", label: "프리미엄/무료교육", render: (r) => `${PREMIUM_LABELS[r.premium] || r.premium}${r.freeEducation ? "/무료교육" : ""}` },
        { key: "status", label: "상태", render: (r) => <InactivePill status={r.status} /> },
      ];
    case "game":
      return [
        { key: "nickname", label: "닉네임", render: (r) => r.nickname || "(닉네임 없음)" },
        { key: "country", label: "국가", render: (r, info) => info?.[r.userId]?.country_code || "—" },
        { key: "time", label: "학습시간", render: (r) => formatDurationShort(r.seconds) },
        { key: "sessions", label: "세션 수", render: (r) => r.sessions },
        { key: "recent", label: "최근 학습일", render: (r) => (r.lastKey || "—") },
      ];
    default:
      return [];
  }
}

function mobileLinesFor(cardType, r, info) {
  switch (cardType) {
    case "increase":
      return [
        { label: "현재", value: formatDurationShort(r.currentSeconds) },
        { label: "이전", value: formatDurationShort(r.prevSeconds) },
        { label: "증가율", value: formatPercent(r.rate) },
        { label: "세션", value: r.currentSessions },
        { label: "문제", value: r.currentQuestions },
        { label: "최근", value: r.recentKey || "—" },
      ];
    case "decrease":
      return [
        { label: "현재", value: formatDurationShort(r.currentSeconds) },
        { label: "이전", value: formatDurationShort(r.prevSeconds) },
        { label: "감소율", value: `-${Math.round(r.rate * 100)}%` },
        { label: "미학습", value: `${r.inactiveDays ?? 0}일` },
        { label: "정확도 변화", value: accChange(r) },
        { label: "마지막", value: r.recentKey || "—" },
      ];
    case "scoreUp":
      return [
        { label: "이전", value: `${r.prevAvg}%` },
        { label: "최근", value: `${r.recentAvg}%` },
        { label: "상승", value: `+${r.diff}pp` },
        { label: "문제", value: r.recentQuestions },
        { label: "게임", value: (r.recentGames || []).join(", ") || "—" },
        { label: "레벨", value: r.level ? LEVEL_LABELS[r.level] || r.level : "—" },
      ];
    case "inactive":
      return [
        { label: "이메일", value: maskEmail(r.email) },
        { label: "국가", value: r.country || "—" },
        { label: "마지막", value: r.neverLearned ? "학습 없음" : r.lastKey || "—" },
        { label: "미학습", value: r.neverLearned ? `가입 후 ${r.inactiveDays ?? 0}일` : `${r.inactiveDays ?? 0}일` },
        { label: "총 시간", value: formatDurationShort(r.totalSeconds) },
        { label: "완료", value: `${r.completedGames}개` },
        { label: "프리미엄", value: PREMIUM_LABELS[r.premium] || r.premium },
        { label: "무료교육", value: r.freeEducation ? "승인" : "—" },
      ];
    case "game":
      return [
        { label: "국가", value: info?.[r.userId]?.country_code || "—" },
        { label: "학습시간", value: formatDurationShort(r.seconds) },
        { label: "세션", value: r.sessions },
        { label: "최근", value: r.lastKey || "—" },
      ];
    default:
      return [];
  }
}

function accChange(r) {
  if (r.recentAccuracy == null || r.prevAccuracy == null) return "—";
  const diff = Math.round((r.recentAccuracy - r.prevAccuracy) * 10) / 10;
  return `${diff > 0 ? "+" : ""}${diff}pp`;
}

function StatusPill({ badge }) {
  const styles = {
    주의: "bg-amber-50 text-amber-700",
    경고: "bg-orange-50 text-orange-700",
    위험: "bg-red-50 text-red-700",
  };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${styles[badge] || "bg-slate-100 text-slate-600"}`}>
      {badge}
    </span>
  );
}

function InactivePill({ status }) {
  const map = {
    caution: { t: "주의(7일+)", c: "bg-amber-50 text-amber-700" },
    warn: { t: "경고(14일+)", c: "bg-orange-50 text-orange-700" },
    long: { t: "장기(30일+)", c: "bg-red-50 text-red-700" },
    none: { t: "학습 기록 없음", c: "bg-slate-100 text-slate-600" },
  };
  const m = map[status];
  if (!m) return null;
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${m.c}`}>{m.t}</span>;
}
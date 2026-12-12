import React, { useMemo, useState } from "react";
import { Clock, Pencil, Send, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dueRemainingLabel, formatDueLabel, HOMEWORK_KIND_LABELS, HOMEWORK_STATUS_LABELS, gameDisplayName } from "@/lib/homework";

function kindTarget(a) {
  if (a.kind === "game") {
    return `${gameDisplayName(a.game_code)}${a.difficulty && a.difficulty !== "any" ? ` · ${a.difficulty}` : " · 난이도 무관"}${
      Number(a.min_score) > 0 ? ` · ${a.min_score}점 이상` : ""
    }`;
  }
  if (a.kind === "escape") return `미로 방탈출${a.escape_course && a.escape_course !== "any" ? ` · ${a.escape_course} 코스` : " · 코스 무관"}`;
  return `${a.textbook_title || "교재"}${Number(a.textbook_target_percent) > 0 ? ` · ${a.textbook_target_percent}% 이상 읽기` : ""}`;
}

export default function HomeworkAssignmentList({ summaries, onEdit, onChangeStatus, onDelete, onSendReminder }) {
  const [expanded, setExpanded] = useState(null);

  return (
    <div className="space-y-3">
      {summaries.map((s) => {
        const a = s.assignment;
        const closed = a.status === "closed";
        const overdue = a.due_at && new Date(a.due_at).getTime() < Date.now();
        return (
          <div key={a.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                    {HOMEWORK_KIND_LABELS[a.kind] || "숙제"}
                  </span>
                  {closed ? (
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">종료됨</span>
                  ) : overdue ? (
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-600">기한 지남</span>
                  ) : (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">진행 중</span>
                  )}
                </div>
                <p className="mt-1.5 break-keep text-base font-bold text-slate-800">{a.title}</p>
                <p className="mt-0.5 text-xs text-slate-500">{kindTarget(a)}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> 마감 {formatDueLabel(a.due_at)}
                    {a.due_at && !closed && <b className={overdue ? "text-red-600" : "text-blue-600"}>· {dueRemainingLabel(a.due_at)}</b>}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> 대상 {a.target_type === "selected" ? `${(a.target_user_ids || []).length}명 지정` : "전체 학습자"}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <Button variant="outline" size="sm" onClick={() => onEdit(a)} className="rounded-lg">
                  <Pencil className="mr-1 h-3.5 w-3.5" /> 수정
                </Button>
                <Button variant="outline" size="sm" onClick={() => onChangeStatus(a, closed ? "reopen" : "close")} className="rounded-lg">
                  {closed ? "다시 열기" : "종료"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onDelete(a)}
                  className="rounded-lg border-red-200 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* 완료율 */}
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  완료 <b className="text-slate-800">{s.completed}</b> / 대상 <b className="text-slate-800">{s.targeted}</b>명
                </span>
                <span className="font-bold text-blue-600">{s.completionRate === null ? "-" : `${s.completionRate}%`}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-blue-500" style={{ width: `${s.completionRate || 0}%` }} />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setExpanded(expanded === a.id ? null : a.id)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                {expanded === a.id ? "학생별 상태 닫기" : "학생별 상태 보기"}
              </button>
              {s.incomplete > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onSendReminder({
                      userIds: s.rows.filter((r) => !r.status.completed).map((r) => r.student.id),
                      assignmentIds: [a.id],
                    })
                  }
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 hover:bg-amber-100"
                >
                  <Send className="h-3.5 w-3.5" /> 미완료 {s.incomplete}명에게 독촉 알림
                </button>
              )}
            </div>

            {expanded === a.id && (
              <div className="mt-2 overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full min-w-[420px] text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500">
                      <th className="px-3 py-2 text-left font-semibold">학생</th>
                      <th className="px-3 py-2 text-center font-semibold">상태</th>
                      <th className="px-3 py-2 text-left font-semibold">근거</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.rows.map((r) => (
                      <tr key={r.student.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-semibold text-slate-700">{r.student.name}</td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={
                              "rounded-full px-2 py-0.5 font-bold " +
                              (r.status.completed
                                ? "bg-emerald-50 text-emerald-700"
                                : r.status.status === "overdue"
                                  ? "bg-red-50 text-red-600"
                                  : r.status.status === "in_progress"
                                    ? "bg-blue-50 text-blue-700"
                                    : "bg-slate-100 text-slate-500")
                            }
                          >
                            {HOMEWORK_STATUS_LABELS[r.status.status] || r.status.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-500">
                          {a.kind === "game" && `${r.status.detail?.plays || 0}회 · 최고 ${r.status.detail?.bestScore ?? "-"}점`}
                          {a.kind === "escape" && `${r.status.detail?.plays || 0}회 탈출`}
                          {a.kind === "textbook" && `${r.status.detail?.progressPercent ?? 0}% 읽음`}
                        </td>
                      </tr>
                    ))}
                    {s.rows.length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-3 py-6 text-center text-slate-400">
                          대상 학생이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

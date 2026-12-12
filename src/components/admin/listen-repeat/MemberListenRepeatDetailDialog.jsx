import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatStudySeconds, formatDateLabel, rangeLabelFromNumbers } from "@/lib/listenRepeatStatsFormat";

// 관리자 회원별 듣고 따라 말하기 상세.
// 개인 업로드는 "내 이미지로 듣기"로만 표시(파일명/이미지/OCR 원문/문장내용 노출 금지).
export default function MemberListenRepeatDetailDialog({ open, loading, data, error, onClose }) {
  const summary = data?.summary;
  const cards = [
    { label: "총 학습시간", value: formatStudySeconds(summary?.total_seconds) },
    { label: "최근 7일 학습시간", value: formatStudySeconds(summary?.last_7d_seconds) },
    { label: "총 Session", value: `${summary?.total_sessions ?? 0}개` },
    { label: "총 문장 재생", value: `${summary?.total_plays ?? 0}회` },
    { label: "고유 문장", value: `${summary?.unique_total ?? 0}개` },
    { label: "연속 학습일", value: `${summary?.streak_days ?? 0}일` },
    { label: "마지막 학습일", value: summary?.last_study_date ? formatDateLabel(summary.last_study_date) : "-" },
  ];

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? null : onClose())}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-slate-800">
            🎧 듣고 따라 말하기 상세
            {data?.member ? (
              <span className="ml-2 text-sm font-medium text-slate-500">
                {data.member.full_name || "-"} · {data.member.email || "-"}
              </span>
            ) : null}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
            {error}
          </div>
        ) : data ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {cards.map((c) => (
                <div key={c.label} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">{c.label}</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-800">{c.value}</p>
                </div>
              ))}
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-800">공식 교재별 진도</h4>
              {data.books?.length ? (
                <ul className="mt-2 space-y-2">
                  {data.books.map((b) => (
                    <li
                      key={b.book_id}
                      className="rounded-xl border border-slate-100 bg-white px-4 py-3 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{b.title}</span>
                        <span className="shrink-0 font-bold text-blue-600">진도 {b.progress_percent}%</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        PAGE {b.completed_pages} / {b.total_pages} · 학습 문장{" "}
                        {b.completed_sentences} / {b.total_sentences}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">공식 교재 학습 기록이 없어요.</p>
              )}
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-800">최근 Session</h4>
              <div className="mt-2 overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full min-w-[560px] text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500">
                      <th className="px-3 py-2 text-left font-medium">날짜</th>
                      <th className="px-3 py-2 text-left font-medium">교재</th>
                      <th className="px-3 py-2 text-left font-medium">PAGE</th>
                      <th className="px-3 py-2 text-left font-medium">SET</th>
                      <th className="px-3 py-2 text-right font-medium">학습시간</th>
                      <th className="px-3 py-2 text-right font-medium">재생횟수</th>
                      <th className="px-3 py-2 text-right font-medium">반복설정</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent?.length ? (
                      data.recent.map((s) => (
                        <tr key={s.id} className="border-t border-slate-100">
                          <td className="px-3 py-2 text-slate-600">{formatDateLabel(s.started_at)}</td>
                          <td className="px-3 py-2 text-slate-700">
                            {s.source_type === "official_book" ? s.book_title || "-" : "내 이미지로 듣기"}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {s.source_type === "official_book"
                              ? rangeLabelFromNumbers(s.page_numbers) || "-"
                              : "-"}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {s.source_type === "official_book" && s.set_numbers?.length
                              ? `SET ${s.set_numbers.join("·")}`
                              : "-"}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-slate-800">
                            {formatStudySeconds(s.listened_seconds)}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-600">{s.sentence_play_count}회</td>
                          <td className="px-3 py-2 text-right text-slate-600">{s.repeat_setting || "-"}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                          학습 기록이 없어요.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
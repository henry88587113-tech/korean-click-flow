import React, { useState } from "react";
import { Eye, Loader2, PauseCircle, PlayCircle, RefreshCw, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";

const STATUS = {
  importing: { label: "저장 중", className: "bg-blue-50 text-blue-700" },
  draft: { label: "승인 대기", className: "bg-amber-50 text-amber-700" },
  active: { label: "활성", className: "bg-emerald-50 text-emerald-700" },
  inactive: { label: "비활성", className: "bg-slate-100 text-slate-600" },
  replaced: { label: "교체됨", className: "bg-violet-50 text-violet-700" },
  failed: { label: "실패", className: "bg-red-50 text-red-700" },
};

const GAME_LABEL = {
  typing: "일반 타이핑",
  verb_typing: "동사 타이핑",
  fill_blank: "빈칸 채우기",
  sentence_order: "문장 순서",
  tikitaka: "티키타카",
  listening: "듣기",
  listening_dictation: "듣기 받아쓰기",
  wrong_sentence: "맞는 문장·틀린 문장 찾기",
};
const LANGUAGE_LABEL = { korean: "한국어", english: "영어" };
const DIFFICULTY_LABEL = { beginner: "초급자", intermediate: "중급자", advanced: "고급자" };

export default function QuestionMaterialBatchTable({ batches, loading, actionBatchCode, onRefresh, onPreview, onActivate, onDeactivate, onManage }) {
  const [confirmCode, setConfirmCode] = useState("");

  if (loading) {
    return (
      <div className="flex min-h-36 items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800">업로드된 교재 파일</h3>
          <p className="mt-1 text-sm text-slate-500">활성 상태인 파일의 문제만 게임에서 무작위로 출제됩니다.</p>
        </div>
        <Button variant="outline" className="rounded-xl" onClick={onRefresh}>
          <RefreshCw className="mr-2 h-4 w-4" /> 새로고침
        </Button>
      </div>

      {batches.length === 0 ? (
        <div className="mt-5 rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">등록된 CSV 교재가 없습니다.</div>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-[980px] w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-3">파일</th>
                <th className="px-3 py-3">교재 코드</th>
                <th className="px-3 py-3">구분</th>
                <th className="px-3 py-3">문제</th>
                <th className="px-3 py-3">버전</th>
                <th className="px-3 py-3">상태</th>
                <th className="px-3 py-3">관리</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((batch) => {
                const status = STATUS[batch.status] ?? STATUS.draft;
                const busy = actionBatchCode === batch.batch_code;
                const confirming = confirmCode === batch.batch_code;
                return (
                  <tr key={batch.batch_code} className="border-t border-slate-100 align-top">
                    <td className="max-w-64 px-3 py-3">
                      <p className="break-all font-medium text-slate-700">{batch.original_file_name}</p>
                      <p className="mt-1 text-xs text-slate-400">{batch.batch_code}</p>
                    </td>
                    <td className="max-w-52 break-all px-3 py-3 text-xs text-slate-600">{batch.material_code}</td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      <p>{GAME_LABEL[batch.game_type] || batch.game_type} / {LANGUAGE_LABEL[batch.language] || batch.language} · {DIFFICULTY_LABEL[batch.difficulty] || batch.difficulty}</p>
                    </td>
                    <td className="px-3 py-3 font-bold text-slate-700">{batch.valid_rows}</td>
                    <td className="px-3 py-3 text-slate-600">v{batch.version}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${status.className}`}>{status.label}</span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" className="rounded-lg" onClick={() => onPreview(batch.batch_code)}>
                          <Eye className="mr-1 h-3.5 w-3.5" /> 미리보기
                        </Button>
                        <Button size="sm" variant="outline" className="rounded-lg border-blue-200 text-blue-700" onClick={() => onManage?.(batch)}>
                          <ListChecks className="mr-1 h-3.5 w-3.5" /> 문제 관리
                        </Button>
                        {batch.status === "active" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            className="rounded-lg border-slate-300 text-slate-600"
                            onClick={() => onDeactivate(batch.batch_code)}
                          >
                            {busy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <PauseCircle className="mr-1 h-3.5 w-3.5" />}
                            비활성화
                          </Button>
                        ) : ["draft", "inactive", "replaced"].includes(batch.status) ? (
                          confirming ? (
                            <div className="flex gap-1">
                              <Button size="sm" className="rounded-lg bg-emerald-600 hover:bg-emerald-700" disabled={busy} onClick={() => { setConfirmCode(""); onActivate(batch.batch_code); }}>
                                승인 확정
                              </Button>
                              <Button size="sm" variant="ghost" className="rounded-lg" onClick={() => setConfirmCode("")}>취소</Button>
                            </div>
                          ) : (
                            <Button size="sm" variant="outline" disabled={busy} className="rounded-lg border-emerald-200 text-emerald-700" onClick={() => setConfirmCode(batch.batch_code)}>
                              {busy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <PlayCircle className="mr-1 h-3.5 w-3.5" />}
                              승인·활성화
                            </Button>
                          )
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
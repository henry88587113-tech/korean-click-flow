import React from "react";
import { Button } from "@/components/ui/button";
import { X, Clock, AlertTriangle, Bot, User } from "lucide-react";
import { SENTENCE_CHAIN_DIFFICULTY_LABELS } from "./sentenceChainAIConfig";

const ERROR_TYPE_LABELS = {
  TYPO: "오타",
  PARTICLE: "조사 오류",
  ENDING: "어미 오류",
  WORD_ORDER: "어순 오류",
  CONTEXT: "문맥 오류",
  UNNATURAL: "자연스러움",
  CONNECTOR_RELATION: "연결어 관계",
  TIMEOUT: "시간 초과",
  SYSTEM_UNCERTAIN: "시스템 불확실",
  NONE: "",
};

export default function SentenceChainWrongNoteDialog({ open, onClose, wrongNotes }) {
  if (!open) return null;
  const notes = Array.isArray(wrongNotes) ? wrongNotes.filter((n) => n.record_type === "wrong_note") : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" role="dialog" aria-modal="true">
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-base font-bold text-slate-800">오답노트 ({notes.length})</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="닫기">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {notes.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">저장된 오답이 없어요.</p>
          ) : (
            <div className="space-y-3">
              {notes.map((n, i) => {
                const isTimeout = n.failure_type === "TIMEOUT";
                return (
                  <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">문제 {n.question_number}</span>
                      <span className="text-[11px] text-slate-400">{SENTENCE_CHAIN_DIFFICULTY_LABELS[n.difficulty] || ""}</span>
                      <span
                        className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          isTimeout ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"
                        }`}
                      >
                        {isTimeout ? <Clock className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                        {isTimeout ? "⏰ 시간 초과" : `❌ ${ERROR_TYPE_LABELS[n.error_type] || "오답"}`}
                      </span>
                    </div>

                    <div className="mt-2 space-y-1.5 text-sm">
                      <div className="flex items-start gap-1.5">
                        <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
                        <p className="break-keep text-slate-700" dir="auto">
                          <span className="text-[11px] text-slate-400">AI: </span>
                          {n.ai_prompt_fragment || n.accumulated_context || ""}
                          {n.connector ? <span className="ml-1 font-bold text-violet-600">[ {n.connector} ]</span> : null}
                        </p>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <p className="break-keep text-slate-700" dir="auto">
                          <span className="text-[11px] text-slate-400">내 답: </span>
                          <span className="font-semibold">{n.student_answer || "(입력 없음)"}</span>
                        </p>
                      </div>

                      {!isTimeout && n.wrong_part && (
                        <p className="break-keep text-xs text-slate-700" dir="auto">
                          틀린 부분: <span className="font-semibold text-red-600">{n.wrong_part}</span>
                        </p>
                      )}
                      {n.correction_example && (
                        <p className="break-keep text-xs text-slate-700" dir="auto">
                          자연스러운 표현 예시: <span className="font-semibold text-emerald-700">{n.correction_example}</span>
                        </p>
                      )}
                      {n.reason && (
                        <p className="break-keep text-xs leading-relaxed text-slate-600" dir="auto">이유: {n.reason}</p>
                      )}
                      {!isTimeout && n.partial_completed_sentence && (
                        <p className="break-keep text-[11px] text-slate-400" dir="auto">여기까지 완성: {n.partial_completed_sentence}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 px-4 py-3">
          <Button className="w-full rounded-xl" onClick={onClose}>닫기</Button>
        </div>
      </div>
    </div>
  );
}
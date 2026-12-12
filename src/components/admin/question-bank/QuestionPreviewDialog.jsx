import React from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function QuestionPreviewDialog({ open, onOpenChange, loading, data }) {
  const questions = data?.questions || [];
  const batch = data?.batch || {};
  const batchCode = batch.batch_code || "";
  const batchLanguage = batch.language || "";
  const batchDifficulty = batch.difficulty || "";
  const isWordRushBatch = String(batch.game_type || "") === "word_rush";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>{isWordRushBatch ? "단어 폭주 문제 미리보기" : "교재 문제 미리보기"}</DialogTitle>
          <DialogDescription>
            {isWordRushBatch
              ? "관리자 검수용 미리보기 — 테마, 단어, 영어 뜻, 초성 힌트, 상태를 확인합니다."
              : "관리자 검수용 미리보기 — 문장 조각, 정답, 뜻, 힌트, 유효성을 확인합니다."}
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex min-h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-blue-600" /></div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              {data?.batch?.original_file_name || "파일"} · 최대 50문제 미리보기
            </div>
            {questions.map((item, index) => {
              const isSentenceOrder = item.gameType === "sentence_order" || item.shuffledSegments.length > 0;
              const statusLabel = item.status === "published" ? "승인됨(published)"
                : item.status === "draft" ? "초안(draft)"
                : item.status === "retired" ? "은퇴됨(retired)"
                : item.status || "-";
              const validationStatus = item.validationStatus || (item.correctAnswer ? "정상" : "데이터 누락");
              const isValid = validationStatus === "정상";

              if (isSentenceOrder) {
                return (
                  <div key={`${item.questionCode}-${index}`} className="rounded-xl border border-slate-200 p-4" data-testid={`preview-card-${index}`}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{index + 1}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${item.status === "published" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{statusLabel}</span>
                    </div>

                    <p className="mt-3 text-xs font-semibold text-slate-500">문장 조각 ({item.shuffledSegments.length}개)</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5" data-testid={`preview-segments-${index}`}>
                      {item.shuffledSegments.length > 0 ? item.shuffledSegments.map((piece, pieceIndex) => (
                        <span key={`${item.questionCode}-piece-${pieceIndex}`} className="inline-flex items-center gap-1.5">
                          <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-sm font-medium text-slate-800">{piece}</span>
                          {pieceIndex < item.shuffledSegments.length - 1 && <span className="text-slate-400">/</span>}
                        </span>
                      )) : <span className="text-xs text-red-500">조각 없음</span>}
                    </div>

                    <p className="mt-3 text-xs font-semibold text-slate-500">올바른 정답</p>
                    <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-base font-bold text-slate-800" data-testid={`preview-answer-${index}`}>
                      {item.correctAnswer || <span className="text-xs text-red-500">정답 없음</span>}
                    </p>

                    <p className="mt-3 text-xs font-semibold text-slate-500">
                      추가 인정 정답 ({Array.isArray(item.acceptedAnswers) ? item.acceptedAnswers.length : 0}개)
                    </p>
                    {Array.isArray(item.acceptedAnswers) && item.acceptedAnswers.length > 0 ? (
                      <ol className="mt-1 space-y-1" data-testid={`preview-accepted-${index}`}>
                        {item.acceptedAnswers.map((accepted, acceptedIndex) => (
                          <li key={`${item.questionCode}-accepted-${acceptedIndex}`} className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
                            {acceptedIndex + 1}. {accepted}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="mt-1 text-sm text-slate-400" data-testid={`preview-accepted-${index}`}>없음</p>
                    )}

                    {item.meaning && (
                      <>
                        <p className="mt-3 text-xs font-semibold text-slate-500">뜻</p>
                        <p className="mt-1 text-sm font-medium text-blue-700" data-testid={`preview-meaning-${index}`}>{item.meaning}</p>
                      </>
                    )}

                    {item.hint && (
                      <>
                        <p className="mt-2 text-xs font-semibold text-slate-500">힌트</p>
                        <p className="mt-1 text-sm text-slate-600" data-testid={`preview-hint-${index}`}>{item.hint}</p>
                      </>
                    )}

                    {(item.pronunciation || item.pronunciationSymbol) && (
                      <p className="mt-2 text-xs text-slate-500">발음: {item.pronunciation || ""}{item.pronunciationSymbol ? ` [${item.pronunciationSymbol}]` : ""}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-400">
                      <span>question_code: <span className="font-mono text-slate-600">{item.questionCode}</span></span>
                      <span>source_batch_code: <span className="font-mono text-slate-600">{item.sourceBatchCode || batchCode || "-"}</span></span>
                      <span className={isValid ? "text-emerald-600" : "text-red-500"} data-testid={`preview-validation-${index}`}>
                        유효성: {validationStatus}
                      </span>
                    </div>
                  </div>
                );
              }

              const isFillBlank = item.gameType === "fill_blank" || item.gameType === "tikitaka";
              if (isFillBlank) {
                const wrongChoices = Array.isArray(item.wrongChoices) ? item.wrongChoices : [];
                return (
                  <div key={`${item.questionCode}-${index}`} className="rounded-xl border border-slate-200 p-4" data-testid={`preview-card-${index}`}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{index + 1}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${item.status === "published" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{statusLabel}</span>
                    </div>

                    <p className="mt-3 text-xs font-semibold text-slate-500">문제</p>
                    <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-base font-bold text-slate-800" data-testid={`preview-prompt-${index}`}>
                      {item.prompt || <span className="text-xs text-red-500">문제 없음</span>}
                    </p>

                    <p className="mt-3 text-xs font-semibold text-slate-500">정답</p>
                    <p className="mt-1 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800" data-testid={`preview-answer-${index}`}>
                      {item.correctAnswer || <span className="text-xs text-red-500">정답 없음</span>}
                    </p>

                    <p className="mt-3 text-xs font-semibold text-slate-500">오답 선택지 ({wrongChoices.length}개)</p>
                    <div className="mt-1 flex flex-wrap gap-1.5" data-testid={`preview-wrong-${index}`}>
                      {wrongChoices.length > 0 ? wrongChoices.map((wrong, wrongIndex) => (
                        <span key={`${item.questionCode}-wrong-${wrongIndex}`} className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-sm font-medium text-red-700">{wrong}</span>
                      )) : <span className="text-xs text-red-500">오답 없음</span>}
                    </div>

                    {item.meaning && (
                      <p className="mt-3 text-sm font-medium text-blue-700" data-testid={`preview-meaning-${index}`}>뜻: {item.meaning}</p>
                    )}
                    {item.example && (
                      <p className="mt-2 text-sm text-slate-600">예문: {item.example}</p>
                    )}
                    {item.exampleTranslation && (
                      <p className="mt-1 text-sm text-slate-500">해석: {item.exampleTranslation}</p>
                    )}
                    {item.hint && (
                      <p className="mt-2 text-sm text-slate-600">힌트: {item.hint}</p>
                    )}
                    {(item.pronunciation || item.pronunciationSymbol) && (
                      <p className="mt-2 text-xs text-slate-500">발음: {item.pronunciation || ""}{item.pronunciationSymbol ? ` [${item.pronunciationSymbol}]` : ""}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-400">
                      <span>language_type: <span className="font-mono text-slate-600">{batchLanguage || "-"}</span></span>
                      <span>level: <span className="font-mono text-slate-600">{batchDifficulty || "-"}</span></span>
                      <span>game_type: <span className="font-mono text-slate-600">{item.gameType || "-"}</span></span>
                      <span>question_code: <span className="font-mono text-slate-600">{item.questionCode}</span></span>
                      <span>source_batch_code: <span className="font-mono text-slate-600">{item.sourceBatchCode || batchCode || "-"}</span></span>
                      <span className={isValid ? "text-emerald-600" : "text-red-500"} data-testid={`preview-validation-${index}`}>
                        유효성: {validationStatus}
                      </span>
                      {!isValid && Array.isArray(item.validationReasons) && item.validationReasons.length > 0 && (
                        <span className="text-red-500" data-testid={`preview-validation-reasons-${index}`}>
                          오류 사유: {item.validationReasons.join(", ")}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              if (item.gameType === "word_rush") {
                const wrStatus = item.status === "published" ? "승인됨(published)"
                  : item.status === "draft" ? "초안(draft)"
                  : item.status === "retired" ? "은퇴됨(retired)"
                  : item.status || "-";
                const wrValid = item.validationStatus || (item.correctAnswer && item.theme ? "정상" : "데이터 누락");
                return (
                  <div key={`${item.questionCode}-${index}`} className="rounded-xl border border-slate-200 p-4" data-testid={`preview-card-${index}`}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{index + 1}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${item.status === "published" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{wrStatus}</span>
                    </div>
                    <p className="mt-3 text-xs font-semibold text-slate-500">테마</p>
                    <p className="mt-1 rounded-lg bg-blue-50 px-3 py-2 text-base font-bold text-slate-800" data-testid={`preview-theme-${index}`}>
                      {item.theme || <span className="text-xs text-red-500">테마 없음</span>}
                    </p>
                    <p className="mt-3 text-xs font-semibold text-slate-500">단어</p>
                    <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-base font-bold text-slate-800" data-testid={`preview-answer-${index}`}>
                      {item.correctAnswer || <span className="text-xs text-red-500">단어 없음</span>}
                    </p>
                    <p className="mt-3 text-xs font-semibold text-slate-500">영어 뜻</p>
                    <p className="mt-1 text-sm font-medium text-blue-700" data-testid={`preview-meaning-${index}`}>
                      {item.meaning || <span className="text-xs text-red-500">뜻 없음</span>}
                    </p>
                    <p className="mt-3 text-xs font-semibold text-slate-500">초성 힌트</p>
                    <p className="mt-1 text-sm font-medium text-slate-700" data-testid={`preview-hint-${index}`}>
                      {item.hint || <span className="text-xs text-red-500">힌트 없음</span>}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-400">
                      <span>question_code: <span className="font-mono text-slate-600">{item.questionCode}</span></span>
                      <span>source_batch_code: <span className="font-mono text-slate-600">{item.sourceBatchCode || batchCode || "-"}</span></span>
                      <span className={wrValid === "정상" ? "text-emerald-600" : "text-red-500"} data-testid={`preview-validation-${index}`}>
                        유효성: {wrValid}
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <div key={`${item.questionCode}-${index}`} className="rounded-xl border border-slate-200 p-4" data-testid={`preview-card-${index}`}>
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                    <span>{item.questionCode}</span>
                    <span>{item.status}</span>
                  </div>
                  <p className="mt-2 text-lg font-bold text-slate-800" data-testid={`preview-answer-${index}`}>{item.prompt}</p>
                  {item.correctAnswer && <p className="mt-1 text-sm text-slate-600">정답: {item.correctAnswer}</p>}
                  {item.meaning && <p className="mt-2 text-sm font-medium text-blue-700" data-testid={`preview-meaning-${index}`}>뜻: {item.meaning}</p>}
                  {(item.pronunciation || item.pronunciationSymbol) && (
                    <p className="mt-1 text-sm text-slate-500">발음: {item.pronunciation || ""}{item.pronunciationSymbol ? ` [${item.pronunciationSymbol}]` : ""}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
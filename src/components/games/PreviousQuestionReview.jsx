import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
import { useI18n } from "@/i18n/I18nContext";
import { ArrowLeft, ChevronLeft, ChevronRight, X, Volume2, Check, X as XIcon } from "lucide-react";

// =============================================================================
// 읽기 전용 "이전 문제 보기" — 이미 완료된 answerRecord를 재판정 없이 표시.
// =============================================================================
// - currentIndex(현재 진행 중인 문제)는 변경하지 않는다.
// - 과거 records[0..currentIndex-1]만 탐색 가능.
// - 모든 입력 컨트롤 비활성화. 점수/answerRecords/판정에 영향 없음.
// - 음성은 실제 학습 문장(prompt/option text)만 재생. 관리용 label TTS 금지.
// - 게임 러너의 판정 로직과 무관하게 표시 전용 UI만 제공.
// =============================================================================

function isManagementLabel(text) {
  // 실제 관리용 label: "객관식 1/10", "이미지 2/10", "문제 1/10", "question 1/10"
  // 슬래시+숫자 패턴이 있어야 관리용 label로 간주 (실제 학습 문장 "문제3" 등 오인식 방지).
  return /^(객관식|이미지|문제|question)\s*\d+\s*\/\s*\d/i.test(String(text || ""));
}

export default function PreviousQuestionReview({ open, records, currentIndex, onClose }) {
  const { t } = useI18n();
  const { state, speaking, loading, speak, cancel } = useSpeechPlayer();
  const [viewIndex, setViewIndex] = useState(Math.max(0, currentIndex - 1));

  // open 될 때마다 가장 최근 과거 문제로 초기화
  useEffect(() => {
    if (open) {
      setViewIndex(Math.max(0, currentIndex - 1));
    }
  }, [open, currentIndex]);

  // 닫힐 때 음성 정리
  useEffect(() => {
    if (!open) {
      try { cancel(); } catch { /* noop */ }
    }
  }, [open, cancel]);

  if (!open) return null;

  // 표시 가능한 과거 문제 범위: 0 .. currentIndex-1
  const maxViewIndex = Math.max(0, currentIndex - 1);
  const safeViewIndex = Math.min(viewIndex, maxViewIndex);
  const rawRecord = records[safeViewIndex];
  // Dictation defensive adapter — answerRecords 배열 index와 questionIndex가
  // 일치하지 않는 drift가 발생할 수 있는 경우를 대비해, dictation record는
  // questionIndex로 정확히 식별한다. 정상 1:1 흐름에서는 records[safeViewIndex]와 동일.
  // (공통 컴포넌트에 game-specific if/else를 누적하지 않도록 dictation에만 한정.)
  const record = rawRecord?.gameType === "listening_dictation"
    ? (records.find((r) => r?.questionIndex === safeViewIndex) || rawRecord)
    : rawRecord;

  const canPrev = safeViewIndex > 0;
  const canNext = safeViewIndex < maxViewIndex;

  const language = record?.languageType === "english" ? "en-US" : "ko-KR";
  const isImageChoice = record?.gameType === "image_word_typing" && Array.isArray(record?.options) && record.options.length > 0;
  const managementPrompt = isManagementLabel(record?.prompt);
  // 받아쓰기(listening_dictation) canonical review prompt — 화면·TTS 모두 이 단일 값만 사용.
  // 우선순위: record.dictationPrompt → 당시 보존된 실제 prompt.
  // correctAnswer/userAnswer/meaning/관리용 label 등 다른 필드로 fallback하지 않는다.
  const dictationReviewPrompt = record?.gameType === "listening_dictation"
    ? (record?.dictationPrompt || record?.prompt || "")
    : "";
  const displayPrompt = dictationReviewPrompt || record?.prompt || "";
  // TTS용 텍스트 — 관리용 label/이미지 선택형은 정답 문장(판정 후 공개 정보)만 사용.
  // 받아쓰기는 반드시 canonical review prompt만 재생한다.
  const speakableText = managementPrompt || isImageChoice
    ? (record?.correctAnswer || "")
    : (record?.gameType === "listening_dictation"
      ? dictationReviewPrompt
      : (record?.prompt || record?.correctAnswer || ""));

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl">
        {/* 헤더 */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-blue-600">
              이전 문제 보기 ({safeViewIndex + 1}/{maxViewIndex + 1}) · 읽기 전용
            </p>
            <h2 className="text-xl font-black text-slate-800">과거 문제 확인</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-slate-100" aria-label="닫기">
            <X className="h-5 w-5" />
          </button>
        </div>

        {!record ? (
          <div className="py-10 text-center text-sm text-slate-500">확인할 과거 문제가 없습니다.</div>
        ) : (
          <>
            {/* 이미지 (image choice 등) */}
            {record.image_url ? (
              <img src={record.image_url} alt="과거 문제 이미지" className="mt-4 max-h-48 w-full rounded-2xl object-contain" />
            ) : null}

            {/* 문제 내용 — 관리용 label이면 숨김. 받아쓰기는 dictationPrompt(실제 음성 문장) 우선. */}
            {!managementPrompt && displayPrompt ? (
              <div className="mt-4 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-500">{t("p2.review.questionLabel")}</p>
                <p className="mt-1 break-keep text-lg font-bold text-slate-800" dir="auto">{displayPrompt}</p>
              </div>
            ) : null}

            {/* 객관식 선택지 (image choice / listening / fill_blank / tikitaka / wrong_sentence) */}
            {isImageChoice || (Array.isArray(record?.options) && record.options.length > 0 && (record?.gameType === "listening" || record?.gameType === "fill_blank" || record?.gameType === "tikitaka" || record?.gameType === "wrong_sentence")) ? (
              <div className="mt-3 space-y-2">
                {record.options.map((opt, i) => {
                  const isUserChoice = String(record.userAnswer || record.selectedOption || "") === String(opt) || String(record.selected_option_id || "") === String(opt);
                  const isCorrectOpt = String(opt) === String(record.correctAnswer || "");
                  return (
                    <div key={i} className={`flex items-center gap-2 rounded-xl border-2 p-2 ${isCorrectOpt ? "border-emerald-400 bg-emerald-50" : isUserChoice ? "border-red-400 bg-red-50" : "border-slate-200 bg-white"}`}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">{i + 1}</span>
                      {isImageChoice && record.choice_variant === "audio" ? (
                        <>
                          <button type="button" onClick={() => speak(opt, "ko-KR")} disabled={loading || speaking} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50">
                            <Volume2 className="h-4 w-4" /> 듣기
                          </button>
                          <span className="flex-1 text-sm font-medium text-slate-700" dir="auto">{opt}</span>
                        </>
                      ) : (
                        <span className="flex-1 text-sm font-medium text-slate-700" dir="auto">{opt}</span>
                      )}
                      {isCorrectOpt && <Check className="h-4 w-4 text-emerald-600" />}
                      {isUserChoice && !isCorrectOpt && <XIcon className="h-4 w-4 text-red-500" />}
                    </div>
                  );
                })}
              </div>
            ) : null}

            {/* 내 답 / 정답 / 결과 */}
            <div className="mt-4 space-y-2">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-bold text-slate-500">내 답</p>
                <p className="mt-1 break-keep font-semibold text-slate-800" dir="auto">{record.userAnswer || "입력 없음"}</p>
              </div>
              {record.correctAnswer ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-xs font-bold text-emerald-600">{t("p2.result.correctAnswer")}</p>
                  <p className="mt-1 break-keep font-semibold text-emerald-800" dir="auto">{record.correctAnswer}</p>
                </div>
              ) : null}
              <div className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold ${record.isCorrect ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                {record.isCorrect ? <Check className="h-4 w-4" /> : <XIcon className="h-4 w-4" />}
                {record.isCorrect ? "정답" : "오답"}
              </div>
            </div>

            {/* 음성 듣기 — 실제 학습 문장만 (관리용 label 금지) */}
            {speakableText && !isImageChoice ? (
              <div className="mt-3">
                <Button type="button" variant="outline" disabled={loading || speaking} onClick={() => speak(speakableText, language)} className="rounded-xl">
                  <Volume2 className="mr-2 h-4 w-4" />
                  {speaking || loading ? t("p2.review.playing") : t("p2.review.listenQuestion")}
                </Button>
              </div>
            ) : null}
          </>
        )}

        {/* 네비게이션 */}
        <div className="mt-5 flex items-center justify-between gap-2">
          <Button type="button" variant="outline" disabled={!canPrev} onClick={() => setViewIndex((v) => Math.max(0, v - 1))} className="rounded-xl">
            <ChevronLeft className="mr-1 h-4 w-4" /> 이전
          </Button>
          <Button type="button" onClick={onClose} className="rounded-xl bg-blue-600 px-6 hover:bg-blue-700">
            <ArrowLeft className="mr-1 h-4 w-4" /> 현재 문제로 돌아가기
          </Button>
          <Button type="button" variant="outline" disabled={!canNext} onClick={() => setViewIndex((v) => Math.min(maxViewIndex, v + 1))} className="rounded-xl">
            다음 <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
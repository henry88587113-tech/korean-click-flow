import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Lightbulb, RotateCcw, Volume2, X, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
import { useI18n } from "@/i18n/I18nContext";
import {
  createPieceInstances,
  createInitialSelection,
  selectPiece,
  deselectPiece,
  resetSelection,
  isAllSelected,
  judgeSentenceOrder,
  parsePiecesFromQuestion,
} from "@/lib/sentenceOrderUtils";
import { resolveImageWordTarget } from "@/lib/imageWordTypingUtils";
import WrongAnswerNotebook from "@/components/games/WrongAnswerNotebook";
import { listWrongRecords, notebookItemId, recordWrongAnswersOnce } from "@/lib/wrongAnswerNotebook";
import { RATING_BUTTONS, autoRatingFor, formatNextDue, previewSchedule, rateReviewItem } from "@/lib/fsrsReview";
import { judgeSentenceTransformAnswer } from "../../../base44/shared/sentenceTransformUtils";

function normalize(value) {
  return String(value || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
}
function firstHint(answer, t) {
  const chars = Array.from(String(answer || "").trim());
  return chars.length ? t("p2.review.firstHint", { first: chars[0], total: chars.length }) : "";
}

// 티키타카 prompt "가: <가 대사> / 나: ___" 에서 가 대사만 추출 (TikitakaGameRunner.extractGaLine 동일 로직).
// 본 게임과 동일하게 복습에서도 가 대사만 재생, "나 대사(정답)"는 음성으로 읽지 않는다.
function extractGaLine(prompt) {
  const text = String(prompt || "").trim();
  if (!text) return "";
  const match = text.match(/^가\s*[:：]\s*([\s\S]*?)\s*\/?\s*나\s*[:：]/);
  if (match) return match[1].replace(/[\/\-\s]+$/, "").trim();
  return text.replace(/^가\s*[:：]\s*/, "").trim();
}

export default function WrongAnswerPractice({
  records = [],
  title,
  reviewQuestions = {},
  autoOpen = false,
  hideTrigger = false,
  showNotebook = true,
  onClose = null,
}) {
  const { t } = useI18n();
  const ttl = title || t("p2.review.practiceTitle");
  // 다시 풀기 대상: 정답이 기록된 오답(이미지 단어 찾기는 정답 배열이 없어도 재학습 가능).
  const wrong = useMemo(
    () => listWrongRecords(records).filter((r) => r.gameType === "image_word_typing" || r.correctAnswer),
    [records]
  );
  const [open, setOpen] = useState(!!autoOpen);
  // 복습 창을 열어 둔 동안에는 우하단 플로팅 버튼(🐛·💬·AI)을 잠시 숨긴다.
  //  — 창 아래쪽 '4버튼 안내문'을 플로팅 버튼이 가리던 문제를 막는다.
  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const root = document.documentElement;
    root.setAttribute("data-fabs-hidden", "true");
    return () => root.removeAttribute("data-fabs-hidden");
  }, [open]);
  // 결과 화면이 이 컴포넌트를 그릴 때 오답을 기기 오답노트에 한 번만 누적한다.
  useEffect(() => {
    if (!hideTrigger) recordWrongAnswersOnce(records, records?.[0]?.gameType || "");
  }, [records, hideTrigger]);
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState("");
  const [judged, setJudged] = useState(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [selected, setSelected] = useState("");
  // sentence_order 오답풀이 전용 상태
  const [soSelection, setSoSelection] = useState(() => createInitialSelection([]));
  const [soJudged, setSoJudged] = useState(null);
  // image_word_typing retry 전용 상태 (타이핑 모드)
  const [imageWordInput, setImageWordInput] = useState("");
  const [imageWordFound, setImageWordFound] = useState([]);
  const [imageWordFeedback, setImageWordFeedback] = useState(null);
  const { state: speechState, speaking, loading, speak, cancel } = useSpeechPlayer();

  // Hooks는 early return 이전에 항상 동일 순서로 호출되어야 한다.
  const record = wrong[index];
  const gameType = record?.gameType;
  const soPieces = useMemo(() => {
    const raw = Array.isArray(record?.displayedParts) && record.displayedParts.length > 0
      ? record.displayedParts
      : (Array.isArray(record?.originalParts) && record.originalParts.length > 0
        ? record.originalParts
        : parsePiecesFromQuestion(record?.prompt));
    return raw.filter((p) => String(p || "").trim().length > 0);
  }, [record]);
  const soPieceInstances = useMemo(() => createPieceInstances(soPieces, index), [soPieces, index]);
  useEffect(() => {
    if (!open) return;
    if (gameType !== "sentence_order") return;
    setSoSelection(createInitialSelection(soPieceInstances));
    setSoJudged(null);
  }, [open, index, gameType, soPieceInstances]);

  // image_word retry 상태는 record/index가 바뀌면 초기화
  useEffect(() => {
    setImageWordInput("");
    setImageWordFound([]);
    setImageWordFeedback(null);
  }, [open, index]);

  if (!wrong.length) {
    return (
      <Button type="button" disabled variant="outline" className="h-11 rounded-xl border-amber-200 bg-amber-50 px-5 font-bold text-amber-700 opacity-70">
        <RotateCcw className="mr-2 h-4 w-4" /> {t("p2.result.viewWrong")} (0)
      </Button>
    );
  }  const isWrongSentence = gameType === "wrong_sentence";
  const isFillBlank = gameType === "fill_blank";
  const isTikitaka = gameType === "tikitaka";
  const isSentenceOrder = gameType === "sentence_order";
  // 듣기 게임 retry 전용 분기: prompt(정답 문장)는 화면에 노출하지 않고 음성으로만 재생, options 객관식.
  const isListening = gameType === "listening";
  // 받아쓰기 게임 retry 전용 분기: prompt(정답 문장) 화면 미출력, dictationPrompt 우선 음성 재생, 주관식 입력 유지.
  const isDictation = gameType === "listening_dictation";
  // V6 이미지 객관식(image_word_typing choice mode) — 원래 게임 형태(이미지+4선택지+option별 듣기)로 복원.
  // record.options 에 실제 option text 배열이 저장되어 있을 때만 활성화.
  const isImageChoice = gameType === "image_word_typing" && Array.isArray(record?.options) && record.options.length > 0;
  const isImageWordRetry = gameType === "image_word_typing" && !isImageChoice;
  // sentence_transform 격리 분기 — 본 게임 전용 deterministic normalization만 사용한다.
  const isSentenceTransform = gameType === "sentence_transform";
  // 🔑 방탈출 오답 — 4지선다(객관식) 문제만 보기 선택으로 다시 풀고, 타이핑·나열 문제는 기본 입력으로 푼다.
  const isEscapeChoice = gameType === "escape" && Array.isArray(record?.options) && record.options.length > 1;
  const isMultipleChoice = isWrongSentence || isFillBlank || isTikitaka || isEscapeChoice;
  const language = record?.languageType === "english" ? "en-US" : "ko-KR";
  // audioText: 관리용 label("객관식 1/10" 등)을 TTS로 읽는 것을 방지.
  // image choice는 option별 듣기 버튼에서 실제 option text를 읽으므로 단일 audioText 사용 안 함.
  const isManagementLabel = /^(객관식|이미지|문제|question)\s*\d+\s*\/\s*\d/i.test(String(record?.prompt || ""));
  const audioText = isImageChoice || isManagementLabel ? (record?.correctAnswer || "") : (record?.prompt || record?.correctAnswer || "");
  const wsQuestion = isWrongSentence && record?.questionCode ? reviewQuestions[record.questionCode] : null;
  // 객관식 보기: tikitaka/fill_blank는 record.options, wrong_sentence는 reviewQuestions에서.
  const mcOptions = isWrongSentence
    ? (Array.isArray(wsQuestion?.options) ? wsQuestion.options : [])
    : (Array.isArray(record?.options) ? record.options : []);

  // ── 망각곡선(FSRS) 복습 표시 ─────────────────────────────────
  // 이 문항의 고유 id(오답노트와 동일)와, 4버튼을 눌렀을 때의 다음 복습 날짜 미리보기.
  const reviewItemId = record ? record.id || notebookItemId(record) : "";
  const reviewOutcome =
    judged === "correct" || soJudged === "correct" || imageWordFeedback?.type === "complete"
      ? "correct"
      : judged === "wrong" || soJudged === "wrong"
        ? "wrong"
        : null;
  const reviewPreview = reviewItemId && reviewOutcome ? previewSchedule(reviewItemId) : null;

  const judgeImageWord = (e) => {
    e?.preventDefault?.();
    const typed = imageWordInput.trim();
    if (!typed) return;
    const targets = Array.isArray(record?.targetWords) ? record.targetWords : [];
    const aliases = record?.questionAliases && typeof record.questionAliases === "object" ? record.questionAliases : {};
    const targetCount = Number(record?.targetWordCount) || 0;
    if (targets.length === 0 || targetCount <= 0) {
      setImageWordFeedback({ type: "invalid", text: "이 문제는 다시 풀기 판정 정보가 부족해 재학습할 수 없습니다." });
      return;
    }
    const res = resolveImageWordTarget(typed, targets, aliases, imageWordFound);
    if (res.reason === "correct" && res.target) {
      const nextFound = [...imageWordFound, res.target];
      setImageWordFound(nextFound);
      setImageWordInput("");
      if (nextFound.length >= targetCount) {
        setCorrect((v) => v + 1);
        setImageWordFeedback({ type: "complete", text: "모든 단어를 발견했습니다!" });
      } else {
        setImageWordFeedback({ type: "correct", text: "정답! 계속 단어를 찾아보세요." });
      }
    } else if (res.reason === "duplicate") {
      setImageWordFeedback({ type: "duplicate", text: "이미 찾은 단어입니다." });
      setImageWordInput("");
    } else {
      setImageWordFeedback({ type: "wrong", text: "틀렸습니다. 다시 시도해 보세요." });
      setImageWordInput("");
    }
  };

  const resetAll = () => {
    cancel();
    setOpen(false);
    setIndex(0);
    setInput("");
    setSelected("");
    setJudged(null);
    setHintLevel(0);
    setCorrect(0);
    setSoSelection(createInitialSelection([]));
    setSoJudged(null);
    setImageWordInput("");
    setImageWordFound([]);
    setImageWordFeedback(null);
    if (typeof onClose === "function") onClose();
  };
  const next = (explicitRating) => {
    // ── 망각곡선(FSRS) 복습 결과 반영 ─────────────────────────────
    // 4버튼을 눌렀으면 그 평가를, 그냥 '다음 문제'로 넘겼으면 정답/오답으로 자동 평가한다.
    try {
      const id = record ? record.id || notebookItemId(record) : "";
      const outcome = judged === "correct" || soJudged === "correct" || imageWordFeedback?.type === "complete"
        ? "correct"
        : judged === "wrong" || soJudged === "wrong"
          ? "wrong"
          : null;
      // onClick={next} 로 들어오는 MouseEvent 는 평가가 아니다 → 숫자일 때만 4버튼 평가로 본다.
      const rating = typeof explicitRating === "number" ? explicitRating : null;
      if (id && outcome) rateReviewItem(id, rating || autoRatingFor(outcome));
    } catch {
      /* 복습 일정 저장이 실패해도 복습 화면은 그대로 진행한다 */
    }
    cancel();
    setInput("");
    setSelected("");
    setJudged(null);
    setHintLevel(0);
    setSoSelection(createInitialSelection([]));
    setSoJudged(null);
    if (index >= wrong.length - 1) {
      setJudged("finished");
      return;
    }
    setIndex((v) => v + 1);
  };

  const judgeText = (e) => {
    e?.preventDefault?.();
    if (judged) return;
    // sentence_transform 격리 분기 — 게임 내 판정과 동일한 전용 normalization 사용.
    // (띄어쓰기/문장부호 variant는 CORRECT, 다른 게임 판정은 변경 없음)
    const ok = isSentenceTransform
      ? judgeSentenceTransformAnswer(input, record.correctAnswer).isCorrect
      : normalize(input) === normalize(record.correctAnswer);
    setJudged(ok ? "correct" : "wrong");
    if (ok) setCorrect((v) => v + 1);
  };
  const judgeOption = (option) => {
    if (judged) return;
    setSelected(option);
    const ok = normalize(option) === normalize(record.correctAnswer);
    setJudged(ok ? "correct" : "wrong");
    if (ok) setCorrect((v) => v + 1);
  };
  const handleSoSelect = (pieceInstanceId) => {
    if (soJudged) return;
    setSoSelection((prev) => selectPiece(prev, pieceInstanceId));
  };
  const handleSoDeselect = (pieceInstanceId) => {
    if (soJudged) return;
    setSoSelection((prev) => deselectPiece(prev, pieceInstanceId));
  };
  const handleSoReset = () => {
    if (soJudged) return;
    setSoSelection((prev) => resetSelection(prev));
  };
  const judgeSentenceOrderPractice = () => {
    if (soJudged) return;
    if (!isAllSelected(soSelection)) return;
    const result = judgeSentenceOrder({
      selectedOrder: soSelection.selected,
      correctAnswer: record.correctAnswer,
      pieces: soPieces,
      language: record?.languageType === "english" ? "english" : "korean",
      gameType: "sentence_order",
    });
    const ok = result.isCorrect;
    setSoJudged(ok ? "correct" : "wrong");
    if (ok) setCorrect((v) => v + 1);
  };

  return <>
    {showNotebook && !hideTrigger && <WrongAnswerNotebook records={records} reviewQuestions={reviewQuestions} showPracticeButton={false} className="wrong-review-notebook" />}
    {!hideTrigger && <Button type="button" onClick={() => setOpen(true)} variant="outline" className="h-11 rounded-xl border-amber-300 bg-amber-50 px-5 font-bold text-amber-800 hover:bg-amber-100"><RotateCcw className="mr-2 h-4 w-4" /> {t("p2.review.retryWrongOnly", { n: wrong.length })}</Button>}
    {open && <div className="wrong-review-overlay fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
      <div className="wrong-review-shell w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl">
        <div className="wrong-review-header flex items-center justify-between"><div><p className="text-xs font-bold text-blue-600">{t("p2.review.reviewProgress", { x: Math.min(index + 1, wrong.length), y: wrong.length })}</p><h2 className="text-xl font-black text-slate-800">{ttl}</h2></div><button type="button" onClick={resetAll} className="rounded-full p-2 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
        {judged === "finished" ? <div className="py-10 text-center"><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500"/><p className="mt-4 text-2xl font-black text-slate-800">{t("p2.review.reviewComplete")}</p><p className="mt-2 text-slate-600">{t("p2.review.reviewResult", { n: wrong.length, m: correct })}</p><p className="mx-auto mt-3 max-w-sm text-xs font-semibold leading-relaxed text-slate-500">복습한 문제는 망각곡선(FSRS)에 맞춰 오답노트에 <b>다음 복습 날짜</b>로 다시 나타나요.</p><Button onClick={resetAll} className="mt-6 rounded-xl px-8">{t("common.close")}</Button></div> : <>
          {record.image_url ? <img src={record.image_url} alt={t("p2.review.reviewQuestionAlt")} className="mt-4 max-h-64 w-full rounded-2xl object-contain"/> : null}
          <div className="wrong-review-problem mt-4 rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold text-slate-500">{t("p2.review.questionLabel")}</p><p className="mt-1 break-keep text-lg font-bold text-slate-800" dir="auto">{isImageChoice ? "이미지를 보고 가장 잘 어울리는 문장을 선택하세요." : (isListening ? "음성을 듣고 알맞은 답을 선택하세요." : (isDictation ? "음성을 듣고 받아쓰세요." : (record.prompt || t("p2.review.enterAnswerAgain"))))}</p></div>
          {isImageChoice ? (
            <>
              <div className="mt-4 space-y-2">
                {record.options.map((opt, i) => {
                  const isCorrectOpt = judged && normalize(opt) === normalize(record.correctAnswer);
                  const isSelected = selected === opt;
                  return (
                    <div key={i} className={`flex items-center gap-2 rounded-xl border-2 p-2 ${judged ? isCorrectOpt ? "border-emerald-400 bg-emerald-50" : isSelected ? "border-red-400 bg-red-50" : "border-slate-200 bg-white" : "border-slate-200 bg-white"}`}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">{i + 1}</span>
                      {record.choice_variant === "audio" ? (
                        <>
                          <button type="button" onClick={() => speak(opt, "ko-KR")} disabled={loading || speaking} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50"><Volume2 className="h-4 w-4" /> 듣기</button>
                          <button type="button" disabled={!!judged} onClick={() => judgeOption(opt)} className="flex-1 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">선택</button>
                        </>
                      ) : (
                        <button type="button" disabled={!!judged} onClick={() => judgeOption(opt)} className="flex-1 text-left text-sm font-medium text-slate-800 disabled:opacity-50" dir="auto">{opt}</button>
                      )}
                    </div>
                  );
                })}
              </div>
              {judged && (
                <div className={`mt-4 rounded-2xl p-4 ${judged === "correct" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
                  <p className="font-black">{judged === "correct" ? t("p2.game.correctFeedback") : t("p2.game.wrongFeedback")}</p>
                  <p className="mt-1 text-sm" dir="auto">{t("p2.result.correctAnswer")}: {record.correctAnswer}</p>
                  <Button type="button" onClick={() => next()} className="mt-3 rounded-xl">{index >= wrong.length - 1 ? t("p2.review.viewReviewResult") : t("p2.game.nextQuestion")}</Button>
                </div>
              )}
            </>
          ) : isImageWordRetry ? (
            <>
              {record.image_url ? (
                <img src={record.image_url} alt={t("p2.review.reviewQuestionAlt")} className="mt-4 max-h-64 w-full rounded-2xl object-contain" />
              ) : null}
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-slate-50 p-3">
                <p className="text-xs font-bold text-slate-500">{t("p2.review.questionLabel")}</p>
                <p className="text-sm font-black text-blue-700">{imageWordFound.length} / {Number(record.targetWordCount) || 0}</p>
              </div>
              <div className="mt-3 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-500">이미지를 보고 떠오르는 단어를 입력하세요.</p>
                {imageWordFound.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {imageWordFound.map((word, i) => (
                      <span key={`iwf-${word}-${i}`} className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />{word}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">아직 발견한 단어가 없습니다.</p>
                )}
              </div>
              {(() => {
                const targets = Array.isArray(record?.targetWords) ? record.targetWords : [];
                const targetCount = Number(record?.targetWordCount) || 0;
                const invalid = targets.length === 0 || targetCount <= 0;
                if (invalid) {
                  return (
                    <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-amber-800">
                      <p className="text-sm font-bold">이 문제는 다시 풀기 판정 정보가 부족해 재학습할 수 없습니다.</p>
                      <Button type="button" onClick={() => next()} className="mt-3 rounded-xl">{index >= wrong.length - 1 ? t("p2.review.viewReviewResult") : t("p2.game.nextQuestion")}</Button>
                    </div>
                  );
                }
                const complete = imageWordFound.length >= targetCount;
                return (
                  <>
                    <form onSubmit={judgeImageWord} className="wrong-review-input mt-4">
                      <input
                        autoFocus
                        value={imageWordInput}
                        onChange={(e) => setImageWordInput(e.target.value)}
                        disabled={complete}
                        autoComplete="off"
                        spellCheck={false}
                        dir="auto"
                        className="h-12 w-full rounded-xl border-2 border-slate-200 px-4 text-base outline-none focus:border-blue-400"
                        placeholder="단어를 입력하세요"
                      />
                      <Button type="submit" disabled={!imageWordInput.trim() || complete} className="mt-3 h-11 w-full rounded-xl">{t("common.ok")}</Button>
                    </form>
                    {imageWordFeedback ? (
                      <div className={`mt-4 rounded-2xl p-4 ${imageWordFeedback.type === "correct" ? "bg-emerald-50 text-emerald-800" : imageWordFeedback.type === "duplicate" ? "bg-amber-50 text-amber-800" : imageWordFeedback.type === "complete" ? "bg-emerald-50 text-emerald-800" : imageWordFeedback.type === "invalid" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-800"}`}>
                        <p className="font-black">{imageWordFeedback.text}</p>
                        {complete ? (
                          <Button type="button" onClick={() => next()} className="mt-3 rounded-xl">{index >= wrong.length - 1 ? t("p2.review.viewReviewResult") : t("p2.game.nextQuestion")}</Button>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                );
              })()}
            </>
          ) : isSentenceOrder ? (
            <>
              {/* 선택 영역 (학생이 선택한 순서) */}
              <div className="mt-4">
                <p className="mb-2 text-xs font-medium text-slate-500">{t("p2.run.selectedOrder")}</p>
                <div className="min-h-[64px] rounded-xl border-2 border-dashed border-slate-300 bg-white p-3">
                  {soSelection.selected.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-400">{t("p2.run.selectedOrderEmpty")}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {soSelection.selected.map((piece) => (
                        <button key={piece.piece_instance_id} type="button" disabled={!!soJudged} onClick={() => handleSoDeselect(piece.piece_instance_id)} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-slate-800 transition hover:border-blue-400 disabled:opacity-60" dir="auto">{piece.text}</button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {/* 사용 가능 조각 */}
              <div className="mt-4">
                <p className="mb-2 text-xs font-medium text-slate-500">{t("p2.run.availablePieces")}</p>
                <div className="min-h-[64px] rounded-xl border border-slate-200 bg-slate-50 p-3">
                  {soSelection.available.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-400">{t("p2.run.allPiecesSelected")}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {soSelection.available.map((piece) => (
                        <button key={piece.piece_instance_id} type="button" disabled={!!soJudged} onClick={() => handleSoSelect(piece.piece_instance_id)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm transition hover:border-blue-400 hover:bg-blue-50 disabled:opacity-60" dir="auto">{piece.text}</button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Button type="button" variant="outline" onClick={handleSoReset} disabled={!!soJudged || soSelection.selected.length === 0} className="rounded-xl"><Shuffle className="mr-2 h-4 w-4" />{t("p2.run.resetArrangement")}</Button>
                <Button type="button" onClick={judgeSentenceOrderPractice} disabled={!!soJudged || !isAllSelected(soSelection)} className="rounded-xl">{t("common.ok")}</Button>
              </div>
              {soJudged && (
                <div className={`mt-4 rounded-2xl p-4 ${soJudged === "correct" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
                  <p className="font-black">{soJudged === "correct" ? t("p2.game.correctFeedback") : t("p2.review.checkAgain")}</p>
                  <p className="mt-1 text-sm" dir="auto">{t("p2.result.correctAnswer")}: {record.correctAnswer}</p>
                  <Button type="button" onClick={() => next()} className="mt-3 rounded-xl">{index >= wrong.length - 1 ? t("p2.review.viewReviewResult") : t("p2.game.nextQuestion")}</Button>
                </div>
              )}
            </>
          ) : isListening ? (
            <>
              {record.prompt ? (
                <div className="mt-3">
                  <Button type="button" variant="outline" disabled={loading || speaking} onClick={() => speak(record.prompt, language)} className="rounded-xl"><Volume2 className="mr-2 h-4 w-4" />{speaking || loading ? t("p2.review.playing") : t("p2.review.listenQuestion")}</Button>
                </div>
              ) : null}
              <div className="mt-4 space-y-2">
                {Array.isArray(record.options) && record.options.length > 0 ? record.options.map((opt, i) => {
                  const isCorrectOpt = judged && normalize(opt) === normalize(record.correctAnswer);
                  const isSelected = selected === opt;
                  return (
                    <button key={i} type="button" disabled={!!judged} onClick={() => judgeOption(opt)} className={`w-full rounded-xl border-2 p-3 text-left text-sm leading-relaxed transition ${judged ? isCorrectOpt ? "border-emerald-400 bg-emerald-50 text-emerald-800" : isSelected ? "border-red-400 bg-red-50 text-red-800" : "border-slate-200 bg-white text-slate-600" : "border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50"}`} dir="auto">
                      <span className="mr-2 font-bold text-slate-500">{i + 1}.</span>{opt}
                    </button>
                  );
                }) : <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("p2.review.optionsLoadFail")}</p>}
              </div>
              {judged && (
                <div className={`mt-4 rounded-2xl p-4 ${judged === "correct" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
                  <p className="font-black">{judged === "correct" ? t("p2.game.correctFeedback") : t("p2.game.wrongFeedback")}</p>
                  <p className="mt-1 text-sm" dir="auto">{t("p2.result.correctAnswer")}: {record.correctAnswer}</p>
                  <Button type="button" onClick={() => next()} className="mt-3 rounded-xl">{index >= wrong.length - 1 ? t("p2.review.viewReviewResult") : t("p2.game.nextQuestion")}</Button>
                </div>
              )}
            </>
          ) : isDictation ? (
            <>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={loading || speaking} onClick={() => speak(record.dictationPrompt || record.prompt, language)} className="rounded-xl"><Volume2 className="mr-2 h-4 w-4" />{speaking || loading ? t("p2.review.playing") : t("p2.review.listenQuestion")}</Button>
              </div>
              <form onSubmit={judgeText} className="wrong-review-input mt-4"><input autoFocus value={input} onChange={(e)=>setInput(e.target.value)} disabled={!!judged} autoComplete="off" spellCheck={false} dir="auto" className="h-12 w-full rounded-xl border-2 border-slate-200 px-4 text-base outline-none focus:border-blue-400" placeholder={t("p2.review.enterAnswer")}/><Button type="submit" disabled={!input.trim() || !!judged} className="mt-3 h-11 w-full rounded-xl">{t("common.ok")}</Button></form>
              {judged && <div className={`mt-4 rounded-2xl p-4 ${judged === "correct" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}><p className="font-black">{judged === "correct" ? t("p2.game.correctFeedback") : t("p2.review.checkAgain")}</p><p className="mt-1 text-sm" dir="auto">{t("p2.result.correctAnswer")}: {record.correctAnswer}</p><Button type="button" onClick={() => next()} className="mt-3 rounded-xl">{index >= wrong.length - 1 ? t("p2.review.viewReviewResult") : t("p2.game.nextQuestion")}</Button></div>}
            </>
          ) : isMultipleChoice ? (
            <>
              {isFillBlank && record.prompt ? (
                <div className="mt-3">
                  <Button type="button" variant="outline" disabled={loading || speaking} onClick={() => speak(record.prompt, language)} className="rounded-xl"><Volume2 className="mr-2 h-4 w-4" />{speaking || loading ? t("p2.review.playing") : t("p2.review.listenQuestion")}</Button>
                </div>
              ) : null}
              {isTikitaka && record.prompt ? (() => {
                const gaLine = extractGaLine(record.prompt);
                return gaLine ? (
                  <div className="mt-3">
                    <Button type="button" variant="outline" disabled={loading || speaking} onClick={() => speak(gaLine, language)} className="rounded-xl"><Volume2 className="mr-2 h-4 w-4" />{speaking || loading ? t("p2.review.playing") : t("p2.review.listenQuestion")}</Button>
                  </div>
                ) : null;
              })() : null}
              <div className="mt-4 space-y-2">
                {mcOptions.length > 0 ? mcOptions.map((opt, i) => {
                  const isCorrectOpt = judged && normalize(opt) === normalize(record.correctAnswer);
                  const isSelected = selected === opt;
                  return (
                    <button key={i} type="button" disabled={!!judged} onClick={() => judgeOption(opt)} className={`w-full rounded-xl border-2 p-3 text-left text-sm leading-relaxed transition ${judged ? isCorrectOpt ? "border-emerald-400 bg-emerald-50 text-emerald-800" : isSelected ? "border-red-400 bg-red-50 text-red-800" : "border-slate-200 bg-white text-slate-600" : "border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50"}`} dir="auto">
                      <span className="mr-2 font-bold text-slate-500">{i + 1}.</span>{opt}
                    </button>
                  );
                }) : <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("p2.review.optionsLoadFail")}</p>}
              </div>
              {judged && (
                <div className={`mt-4 rounded-2xl p-4 ${judged === "correct" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
                  <p className="font-black">{judged === "correct" ? t("p2.game.correctFeedback") : t("p2.game.wrongFeedback")}</p>
                  {wsQuestion?.corrected_sentence ? <p className="mt-2 text-sm" dir="auto"><b>{t("p2.review.correctSentence")}:</b> {wsQuestion.corrected_sentence}</p> : null}
                  {wsQuestion?.translation ? <p className="mt-1 text-sm" dir="auto"><b>{t("p2.result.meaningLabel")}:</b> {wsQuestion.translation}</p> : null}
                  {wsQuestion?.pronunciation ? <p className="mt-1 text-sm" dir="auto"><b>{t("p2.review.pronunciationLabel")}:</b> {wsQuestion.pronunciation}</p> : null}
                  {record.explanation ? <p className="mt-1 text-sm"><b>{t("p2.review.explanationLabel")}:</b> {record.explanation}</p> : null}
                  <Button type="button" onClick={() => next()} className="mt-3 rounded-xl">{index >= wrong.length - 1 ? t("p2.review.viewReviewResult") : t("p2.game.nextQuestion")}</Button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={loading || speaking} onClick={() => speak(audioText, language)} className="rounded-xl"><Volume2 className="mr-2 h-4 w-4" />{speaking || loading ? t("p2.review.playing") : t("p2.review.listenQuestion")}</Button>
                <Button type="button" variant="outline" onClick={() => setHintLevel((v) => Math.min(3, v + 1))} className="rounded-xl border-amber-200 text-amber-700"><Lightbulb className="mr-2 h-4 w-4" />{t("p2.review.hint")}</Button>
              </div>
              {hintLevel >= 1 && record.meaning ? <p className="mt-3 rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-800" dir="auto">{t("p2.result.meaningLabel")}: {record.meaning}</p> : null}
              {hintLevel >= 2 && (record.pronunciation || record.pronunciationSymbol) ? <p className="mt-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-800" dir="auto">{t("p2.review.pronunciationLabel")}: {record.pronunciation || record.pronunciationSymbol}</p> : null}
              {hintLevel >= 3 ? <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{firstHint(record.correctAnswer, t)}</p> : null}
              <form onSubmit={judgeText} className="wrong-review-input mt-4"><input autoFocus value={input} onChange={(e)=>setInput(e.target.value)} disabled={!!judged} autoComplete="off" spellCheck={false} dir="auto" className="h-12 w-full rounded-xl border-2 border-slate-200 px-4 text-base outline-none focus:border-blue-400" placeholder={t("p2.review.enterAnswer")}/><Button type="submit" disabled={!input.trim() || !!judged} className="mt-3 h-11 w-full rounded-xl">{t("common.ok")}</Button></form>
              {judged && <div className={`mt-4 rounded-2xl p-4 ${judged === "correct" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}><p className="font-black">{judged === "correct" ? t("p2.game.correctFeedback") : t("p2.review.checkAgain")}</p><p className="mt-1 text-sm" dir="auto">{t("p2.result.correctAnswer")}: {record.correctAnswer}</p><Button type="button" onClick={() => next()} className="mt-3 rounded-xl">{index >= wrong.length - 1 ? t("p2.review.viewReviewResult") : t("p2.game.nextQuestion")}</Button></div>}
            </>
          )}

          {reviewOutcome ? (
            <div className="fsrs-rate" data-testid="fsrs-rating-bar">
              <p className="fsrs-rate__title">이 문제, 얼마나 기억났나요?</p>
              <div className="fsrs-rate__btns">
                {RATING_BUTTONS.map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    className={`fsrs-rate__btn fsrs-rate__btn--${b.key}`}
                    onClick={() => next(b.rating)}
                    data-testid={`fsrs-rate-${b.key}`}
                  >
                    <b>{b.label}</b>
                    <span>{reviewPreview ? formatNextDue(reviewPreview[b.key], new Date()) : b.hint}</span>
                  </button>
                ))}
              </div>
              <p className="fsrs-rate__note">
                누르면 다음 복습 날짜가 정해져요. 그냥 [{index >= wrong.length - 1 ? "결과 보기" : "다음 문제"}]를 누르면
                정답은 ‘좋음’, 오답은 ‘다시’로 저장돼요.
              </p>
            </div>
          ) : null}
        </>}
      </div>
    </div>}
  </>;
}
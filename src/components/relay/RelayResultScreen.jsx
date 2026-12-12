import React, { useState } from "react";
import { Trophy, CheckCircle2, XCircle, Clock, ListChecks, Home, Loader2, Save, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { useI18n } from "@/i18n/I18nContext";

function formatDuration(ms) {
  const s = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function getDisplayPrompt(snap) {
  if (!snap || typeof snap !== "object") return "";
  if (typeof snap.sentence === "string" && snap.sentence) return snap.sentence;
  if (typeof snap.prompt === "string" && snap.prompt) return snap.prompt;
  if (Array.isArray(snap.parts)) return snap.parts.join(" ");
  // verb_typing: 영어 뜻 프롬프트. wrong_sentence: 지시문.
  if (typeof snap.prompt_translation === "string" && snap.prompt_translation) return snap.prompt_translation;
  if (typeof snap.instruction === "string" && snap.instruction) return snap.instruction;
  return "";
}

function getString(snap, key) {
  if (!snap || typeof snap !== "object") return "";
  const v = snap[key];
  return typeof v === "string" ? v : "";
}

export default function RelayResultScreen({ aggregated, saveState = "idle", saveError = null, onRetrySave, onExit }) {
  const { t } = useI18n();
  const a = aggregated || {};
  const gameResults = Array.isArray(a.game_results) ? a.game_results : [];
  const allAnswers = Array.isArray(a.answers) ? a.answers : [];
  // 게임별 오답만 보기 토글 (게임 인덱스 → boolean). 데이터가 없으면 빈값으로 안전 처리.
  const [wrongOnlyByGame, setWrongOnlyByGame] = useState({});
  const GAME_LABELS = {
    typing: t("p2.relay.gameLabel.typing"),
    fill_blank: t("p2.relay.gameLabel.fill_blank"),
    sentence_order: t("p2.relay.gameLabel.sentence_order"),
    tikitaka: t("p2.relay.gameLabel.tikitaka"),
    listening: t("p2.relay.gameLabel.listening"),
    listening_dictation: t("p2.relay.gameLabel.listening_dictation"),
    verb_typing: t("p2.relay.gameLabel.verb_typing"),
    wrong_sentence: t("p2.relay.gameLabel.wrong_sentence"),
    word_match: t("p2.relay.gameLabel.word_match"),
  };
  const SAVE_ERROR_MESSAGES = {
    client_learning_session_id_required: t("p2.relay.err.client_learning_session_id_required"),
    invalid_payload: t("p2.relay.err.invalid_payload"),
    unauthenticated: t("p2.relay.err.unauthenticated"),
    invalid_game_count: t("p2.relay.err.invalid_game_count"),
    duplicate_game: t("p2.relay.err.duplicate_game"),
    unsupported_game: t("p2.relay.err.unsupported_game"),
    difficulty_required: t("p2.relay.err.difficulty_required"),
    invalid_total_questions: t("p2.relay.err.invalid_total_questions"),
    invalid_max_score: t("p2.relay.err.invalid_max_score"),
    score_mismatch: t("p2.relay.err.score_mismatch"),
    game_count_mismatch: t("p2.relay.err.game_count_mismatch"),
    answer_count_mismatch: t("p2.relay.err.answer_count_mismatch"),
    answer_length_mismatch: t("p2.relay.err.answer_length_mismatch"),
    game_result_invalid: t("p2.relay.err.game_result_invalid"),
    learning_session_create_failed: t("p2.relay.err.learning_session_create_failed"),
    relay_save_failed: t("p2.relay.err.relay_save_failed"),
    relay_save_network_error: t("p2.relay.err.relay_save_network_error"),
    internal_error: t("p2.relay.err.internal_error"),
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
        {/* 헤더 */}
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100">
            <Trophy className="h-8 w-8 text-amber-600" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.relay.title")}</h1>
        </div>

        {/* 종합 점수 카드 (기존 유지) */}
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm">
            <p className="text-xs font-medium text-slate-500">{t("p2.relay.totalScore")}</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">{a.score ?? 0}<span className="text-base text-slate-400"> / {a.max_score ?? 100}</span></p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-center shadow-sm">
            <p className="text-xs font-medium text-emerald-600">{t("p2.relay.correctCount")}</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{a.correct_count ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-center shadow-sm">
            <p className="text-xs font-medium text-red-600">{t("p2.relay.wrongCount")}</p>
            <p className="mt-1 text-2xl font-bold text-red-700">{a.wrong_count ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-center shadow-sm">
            <p className="text-xs font-medium text-blue-600">{t("p2.relay.accuracy")}</p>
            <p className="mt-1 text-2xl font-bold text-blue-700">{a.accuracy ?? 0}%</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm">
            <p className="text-xs font-medium text-slate-500">{t("p2.relay.totalQuestions")}</p>
            <p className="mt-1 text-2xl font-bold text-slate-800">{a.total_questions ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm">
            <p className="flex items-center justify-center gap-1 text-xs font-medium text-slate-500"><Clock className="h-3.5 w-3.5" />{t("p2.relay.totalDuration")}</p>
            <p className="mt-1 text-2xl font-bold text-slate-800">{formatDuration(a.duration_ms)}</p>
          </div>
        </div>

        {/* 선택 게임 순서 (기존 유지) */}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-700"><ListChecks className="h-4 w-4" />{t("p2.relay.selectedOrder")}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {(a.selected_games || []).map((g, i) => (
              <span key={`${g}-${i}`} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                {i + 1}. {GAME_LABELS[g] || g}
              </span>
            ))}
          </div>
        </div>

        {/* 게임별 오답노트 — 선택 게임 순서 유지, 게임별 접기/펼치기 + 전체/오답 토글 */}
        <div className="mt-6 space-y-3">
          {gameResults.map((gr, i) => {
            const gameAnswers = allAnswers.filter((x) => x && x.relay_game_index === i);
            const wrongOnly = !!wrongOnlyByGame[i];
            const visible = wrongOnly ? gameAnswers.filter((x) => !x.is_correct) : gameAnswers;
            const accuracy = gr.question_count > 0 ? Math.round((gr.correct_count / gr.question_count) * 100) : 0;
            return (
              <Collapsible key={`${gr.game_type}-${i}`} defaultOpen className="group rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between gap-2 p-4">
                  <CollapsibleTrigger asChild>
                    <button type="button" className="flex flex-1 items-center gap-2 text-left focus-visible:outline-none">
                      <ChevronDown className="h-4 w-4 text-slate-500 transition-transform group-data-[state=closed]:-rotate-90" />
                      <h3 className="text-sm font-bold text-slate-800 md:text-base">
                        {i + 1}. {GAME_LABELS[gr.game_type] || gr.game_type}
                      </h3>
                    </button>
                  </CollapsibleTrigger>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-600">{t("p2.run.correctLabel")} {gr.correct_count}</span>
                    <span className="rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-600">{t("p2.run.wrongLabel")} {gr.wrong_count}</span>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                      {gr.game_type === "word_match"
                        ? `${gr.score} / ${gr.max_score} (${t("p2.relay.wordMatchConverted")} ${(gr.score || 0) * 2} / 100)`
                        : `${gr.score}${t("p2.game.scoreUnit")}`}
                    </span>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">{accuracy}%</span>
                  </div>
                </div>
                <CollapsibleContent>
                  <div className="border-t border-slate-100 px-4 pb-4 pt-3">
                    <div className="mb-3 flex justify-end gap-2">
                      <Button size="sm" variant={!wrongOnly ? "default" : "outline"} onClick={() => setWrongOnlyByGame((p) => ({ ...p, [i]: false }))}>{t("p2.relay.allAnswers")}</Button>
                      <Button size="sm" variant={wrongOnly ? "destructive" : "outline"} onClick={() => setWrongOnlyByGame((p) => ({ ...p, [i]: true }))}>{t("p2.relay.wrongOnly")}</Button>
                    </div>
                    {visible.length === 0 ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-500">{t("p2.relay.noAnswers")}</div>
                    ) : (
                      <div className="space-y-3">
                        {visible.map((ans, ai) => {
                          const snap = ans.public_question_snapshot || {};
                          const prompt = getDisplayPrompt(snap);
                          const meaning = getString(snap, "meaning");
                          const pronunciation = getString(snap, "pronunciation");
                          const pronunciationSymbol = getString(snap, "pronunciation_symbol");
                          const hint = getString(snap, "hint");
                          const example = getString(snap, "example");
                          const translation = getString(snap, "translation");
                          const correctedSentence = getString(snap, "corrected_sentence");
                          const explanation = typeof ans.explanation === "string" ? ans.explanation : "";
                          const isTikitaka = gr.game_type === "tikitaka";
                          const isWrongSentence = gr.game_type === "wrong_sentence";
                          const userAnswerLabel = isWrongSentence ? t("p2.relay.myChoiceSent") : t("p2.relay.myInputAnswer");
                          return (
                            <div key={`${ans.question_code}-${ai}`} className={`rounded-xl border-2 p-4 ${ans.is_correct ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-500">{t("p2.relay.questionNum", { n: ai + 1 })}</span>
                                {ans.is_correct ? (
                                  <span className="flex items-center gap-1 text-xs font-bold text-emerald-700"><CheckCircle2 className="h-4 w-4" />{t("p2.review.correctShort")}</span>
                                ) : (
                                  <span className="flex items-center gap-1 text-xs font-bold text-red-600"><XCircle className="h-4 w-4" />{t("p2.review.wrongShort")}</span>
                                )}
                              </div>
                              {isTikitaka && example && (
                                <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2">
                                  <p className="text-xs font-bold text-blue-500">{t("p2.relay.completedConversation")}</p>
                                  <p className="mt-1 break-keep text-sm font-semibold text-blue-800">{example}</p>
                                </div>
                              )}
                              {prompt && <p className="mt-2 break-keep text-sm font-semibold text-slate-800">{prompt}</p>}
                              {hint && <p className="mt-1 text-xs text-slate-500">{t("p2.relay.hintLabel")} {hint}</p>}
                              {(meaning || translation) && <p className="mt-1 text-xs text-slate-500">{t("p2.relay.meaningLabel")} {meaning || translation}</p>}
                              {(pronunciation || pronunciationSymbol) && (
                                <p className="mt-1 text-xs text-slate-500">{t("p2.relay.pronunciationLabel")} {pronunciation}{pronunciationSymbol ? ` [${pronunciationSymbol}]` : ""}</p>
                              )}
                              <div className="mt-2 space-y-1 text-sm">
                                <p className="text-slate-600">{userAnswerLabel}: <span className="font-semibold text-slate-800">{ans.user_answer || t("p2.relay.emptyAnswer")}</span></p>
                                <p className="text-slate-600">{t("p2.relay.correctAnswerLabel")} <span className="font-semibold text-emerald-700">{ans.correct_answer || ""}</span></p>
                              </div>
                              {correctedSentence && (
                                <p className="mt-1 text-xs text-slate-500">{t("p2.relay.correctedSentenceLabel")} {correctedSentence}</p>
                              )}
                              {explanation && (
                                <p className="mt-2 break-keep text-xs text-slate-600"><span className="font-bold">{t("p2.relay.explanationPrefix")}</span>{explanation}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            );
          })}
        </div>

        {/* 학습 이력 저장 상태 (기존 유지) */}
        <div className="mt-6">
          {saveState === "saved" && (
            <div className="rounded-xl bg-emerald-50 px-4 py-3 text-center text-sm font-semibold text-emerald-700">
              {t("p2.relay.savedHistory")}
            </div>
          )}
          {saveState === "saving" && (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-center text-sm font-medium text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" />{t("p2.relay.savingHistory")}
            </div>
          )}
          {saveState === "error" && (
            <div className="rounded-xl bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-700 break-keep">
              {saveError ? SAVE_ERROR_MESSAGES[saveError.error] || t("p2.relay.saveFailDefault") : t("p2.relay.saveFailDefault")}
              {saveError?.message ? <span className="ml-1 text-xs font-medium text-red-500">({saveError.message})</span> : null}
            </div>
          )}
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {saveState === "error" && typeof onRetrySave === "function" && (
            <Button onClick={onRetrySave} className="rounded-xl px-8 py-3">
              <Save className="mr-2 h-4 w-4" />{t("p2.relay.retrySave")}
            </Button>
          )}
          <Button variant="outline" onClick={onExit} className="rounded-xl px-8 py-3">
            <Home className="mr-2 h-4 w-4" />{t("p2.relay.toGameList")}
          </Button>
        </div>
      </div>
    </div>
  );
}
import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { RELAY_SUPPORTED_GAMES } from "../../shared/relayPracticeContract.ts";
import { filterByOwner } from "../../shared/ownerId.ts";

/**
 * 릴레이 최종 종합 결과 저장 Backend Function (Phase 1).
 *
 * - 기존 saveGameResult의 중복 방지 구조(client_learning_session_id 기준)를 재사용한다.
 * - 각 게임 중간 결과는 저장하지 않고, 릴레이 전체 종료 시 1회만 LearningSession(relay)을 생성한다.
 * - Entity/Firebase 스키마는 수정하지 않는다. 상세 game_results/answers는 기존 result_summary(문자열) 필드에 JSON으로 보관한다.
 * - ranking_eligible은 릴레이를 연습으로 취급해 false로 고정한다(랭킹 검증/공식 점수와 분리).
 */
function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function clampNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

function toIsoString(value: unknown): string {
  if (!value) return new Date().toISOString();
  const d = new Date(value as any);
  if (isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}

// 릴레이 지원 게임은 createRelayPracticePlan과 동일한 단일 원본(RELAY_SUPPORTED_GAMES)을 사용한다.
// 과거 6종 하드코딩 배열을 제거하고 8종(typing, fill_blank, sentence_order, tikitaka,
// listening, listening_dictation, verb_typing, wrong_sentence)으로 통일했다.
// wrong_sentence intermediate 전용 정책은 createRelayPracticePlan에서 이미 강제한다.
const ALLOWED_RELAY_GAMES = new Set<string>(RELAY_SUPPORTED_GAMES);

const RELAY_MIN_GAMES = 2;
const RELAY_MAX_GAMES = 5;
const RELAY_PER_GAME_QUESTIONS = 10;
const RELAY_PER_GAME_MAX_SCORE = 100;

const MAX_STR = 200;

function truncateString(value: unknown, max = MAX_STR): string {
  if (value == null) return "";
  const s = String(value);
  return s.length <= max ? s : s.slice(0, max);
}

// 게임별 결과를 요약만 저장(전체 answers/문제 스냅샷 제외).
function compactGameResult(gr: any, gameType: string, index: number) {
  if (!gr || typeof gr !== "object") return null;
  const questionCount = Number(gr.question_count) || 0;
  const correctCount = Number(gr.correct_count) || 0;
  const wrongCount = Number(gr.wrong_count) || 0;
  const score = Number(gr.score) || 0;
  const maxScore = Number(gr.max_score) || 0;
  const durationMs = Number(gr.duration_ms) || Number(gr.elapsed_ms) || 0;
  const accuracy = questionCount > 0 ? Math.round((correctCount / questionCount) * 100) : 0;
  // word_match는 raw pair 점수(0~50)와 100점 환산 점수(×2)를 모두 보관한다.
  // 다른 게임은 raw 점수가 곧 100점 체계 점수다.
  const normalizedScore =
    gameType === "word_match" ? Math.min(100, Math.round(score * 2)) : score;
  return {
    game_type: gameType,
    relay_game_index: index,
    question_count: questionCount,
    correct_count: correctCount,
    wrong_count: wrongCount,
    score,
    max_score: maxScore,
    normalized_score: normalizedScore,
    accuracy,
    duration_ms: durationMs,
  };
}

// 오답만 compact 저장(최대 30개). public_question_snapshot 전체는 제외.
function compactWrongAnswer(ans: any, gameType: string, gameIndex: number): any | null {
  if (!ans || typeof ans !== "object") return null;
  if (ans.is_correct === true) return null;
  const snap = (ans.public_question_snapshot && typeof ans.public_question_snapshot === "object") ? ans.public_question_snapshot : {};
  return {
    question_code: truncateString(ans.question_code || snap.question_code, 80),
    game_type: gameType,
    question_index: Number(ans.question_index) || 0,
    relay_game_index: gameIndex,
    user_answer: truncateString(ans.user_answer, 200),
    correct_answer: truncateString(ans.correct_answer, 200),
    is_correct: false,
    points_earned: Number(ans.points_earned) || 0,
    response_time_ms: Number(ans.response_time_ms) || 0,
    explanation: truncateString(ans.explanation, 200),
    prompt: truncateString(snap.sentence || snap.prompt || snap.prompt_translation || snap.instruction || snap.category || "", 200),
    translation: truncateString(snap.translation || snap.meaning || "", 120),
    pronunciation: truncateString(snap.pronunciation || "", 80),
    corrected_sentence: truncateString(snap.corrected_sentence || "", 200),
  };
}

export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);

    // 1. 인증 — 게스트 자동 차단
    let user;
    try {
      user = await base44.auth.me();
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);

    // 2. payload 파싱
    let body: any;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_payload" }, 400);
    }

    const clientLearningSessionId = String(body?.clientLearningSessionId || "");
    if (!clientLearningSessionId) {
      return json({ ok: false, error: "client_learning_session_id_required" }, 400);
    }

    const selectedGames: string[] = Array.isArray(body?.selectedGames)
      ? body.selectedGames.map((g: any) => String(g || "").toLowerCase())
      : [];
    if (selectedGames.length < RELAY_MIN_GAMES || selectedGames.length > RELAY_MAX_GAMES) {
      return json({ ok: false, error: "invalid_game_count" }, 400);
    }
    for (const g of selectedGames) {
      if (!ALLOWED_RELAY_GAMES.has(g)) {
        return json({ ok: false, error: "unsupported_game", game: g }, 400);
      }
    }

    const difficulty = String(body?.difficulty || "");
    if (!difficulty) return json({ ok: false, error: "difficulty_required" }, 400);

    const totalGames = clampNonNegative(Number(body?.totalGames) || selectedGames.length);
    const totalQuestions = clampNonNegative(Number(body?.totalQuestions) || 0);
    const correctCount = clampNonNegative(Number(body?.correctCount) || 0);
    const wrongCount = clampNonNegative(Number(body?.wrongCount) || 0);
    const score = clampNonNegative(Number(body?.score) || 0);
    const maxScore = clampNonNegative(Number(body?.maxScore) || selectedGames.length * RELAY_PER_GAME_MAX_SCORE);
    const accuracy = clampPercent(Number(body?.accuracy || 0));
    const startedAt = toIsoString(body?.startedAt);
    const endedAt = toIsoString(body?.endedAt);
    const durationMs = clampNonNegative(Number(body?.durationMs) || 0);
    const gameResults = Array.isArray(body?.gameResults) ? body.gameResults : [];
    const answers = Array.isArray(body?.answers) ? body.answers : [];

    const expectedTotalQuestions = selectedGames.length * RELAY_PER_GAME_QUESTIONS;
    const expectedMaxScore = selectedGames.length * RELAY_PER_GAME_MAX_SCORE;
    const pointsPerQuestion = RELAY_PER_GAME_MAX_SCORE / RELAY_PER_GAME_QUESTIONS; // 10

    // 중복 게임 선택 금지
    if (new Set(selectedGames).size !== selectedGames.length) {
      return json({ ok: false, error: "duplicate_game" }, 400);
    }
    // 게임 수 일치
    if (totalGames !== selectedGames.length) {
      return json({ ok: false, error: "game_count_mismatch" }, 400);
    }
    if (totalQuestions !== expectedTotalQuestions) {
      return json({ ok: false, error: "invalid_total_questions" }, 400);
    }
    if (maxScore !== expectedMaxScore) {
      return json({ ok: false, error: "invalid_max_score" }, 400);
    }
    if (correctCount + wrongCount !== totalQuestions) {
      return json({ ok: false, error: "answer_count_mismatch" }, 400);
    }
    // 전체 점수는 게임별 100점 환산 점수 합과 일치해야 한다.
    // word_match는 raw pair 점수(0~50)를 ×2 환산해 합산하고, 다른 게임은 기존 방식(correct×10) 그대로다.
    const expectedAggregatedScore = gameResults.reduce((sum: number, gr: any) => {
      if (!gr || typeof gr !== "object") return sum;
      if (gr.game_type === "word_match") {
        return sum + Math.max(0, Math.round(Number(gr.score) || 0)) * 2;
      }
      return sum + (Number(gr.correct_count) || 0) * pointsPerQuestion;
    }, 0);
    if (score !== expectedAggregatedScore) {
      return json({ ok: false, error: "score_mismatch" }, 400);
    }
    if (answers.length !== totalQuestions) {
      return json({ ok: false, error: "answer_length_mismatch" }, 400);
    }
    if (gameResults.length !== totalGames) {
      return json({ ok: false, error: "game_count_mismatch" }, 400);
    }

    // 게임별 결과 검증 — 선택 순서·문제 수·정오답 합·최대점수·점수·답변 수
    for (let i = 0; i < gameResults.length; i++) {
      const gr = gameResults[i];
      if (!gr || typeof gr !== "object") {
        return json({ ok: false, error: "game_result_invalid", game: selectedGames[i] || "" }, 400);
      }
      if (gr.game_type !== selectedGames[i]) {
        return json({ ok: false, error: "game_result_invalid", game: String(gr.game_type || "") }, 400);
      }
      if (Number(gr.question_count) !== RELAY_PER_GAME_QUESTIONS) {
        return json({ ok: false, error: "game_result_invalid", game: gr.game_type }, 400);
      }
      const grCorrect = Number(gr.correct_count) || 0;
      const grWrong = Number(gr.wrong_count) || 0;
      if (grCorrect + grWrong !== RELAY_PER_GAME_QUESTIONS) {
        return json({ ok: false, error: "game_result_invalid", game: gr.game_type }, 400);
      }
      if (gr.game_type === "word_match") {
        // word_match — pair 부분점수(0~50): raw 점수 범위만 검증한다.
        if (Number(gr.max_score) !== 50) {
          return json({ ok: false, error: "game_result_invalid", game: gr.game_type }, 400);
        }
        const grScore = Number(gr.score) || 0;
        if (!Number.isInteger(grScore) || grScore < 0 || grScore > 50) {
          return json({ ok: false, error: "game_result_invalid", game: gr.game_type }, 400);
        }
      } else {
        if (Number(gr.max_score) !== RELAY_PER_GAME_MAX_SCORE) {
          return json({ ok: false, error: "game_result_invalid", game: gr.game_type }, 400);
        }
        if (Number(gr.score) !== grCorrect * pointsPerQuestion) {
          return json({ ok: false, error: "game_result_invalid", game: gr.game_type }, 400);
        }
      }
      const grAnswers = Array.isArray(gr.answers) ? gr.answers : null;
      if (!grAnswers || grAnswers.length !== RELAY_PER_GAME_QUESTIONS) {
        return json({ ok: false, error: "game_result_invalid", game: gr.game_type }, 400);
      }
    }

    // 3. 중복 확인 — client_learning_session_id 기준(새로고침·중복 클릭 방지)
    // 소유자 스코프 dual-filter(legacy created_by_id + new owner_user_id).
    const existing = await filterByOwner(
      base44.asServiceRole.entities.LearningSession,
      user.id,
      { client_learning_session_id: clientLearningSessionId },
      "-created_date",
      5
    );
    if (existing && existing.length > 0) {
      return json({
        ok: true,
        duplicate: true,
        learningSessionId: existing[0].id,
        rankingEligible: false,
      });
    }

    const elapsedSeconds = clampNonNegative(Math.round(durationMs / 1000));
    const scorePercent = clampPercent(maxScore > 0 ? (score / maxScore) * 100 : 0);

    // 상세 릴레이 결과는 기존 result_summary 문자열 필드에 JSON으로 보관.
    // 전체 문제 객체·전체 답변 중복 저장을 피해 요약 + 오답(최대 30개) compact만 저장한다.
    const compactGameResults = gameResults
      .map((gr, i) => compactGameResult(gr, selectedGames[i], i))
      .filter(Boolean);
    const wrongAnswers: any[] = [];
    for (let gi = 0; gi < gameResults.length && wrongAnswers.length < 30; gi++) {
      const gr = gameResults[gi];
      const grAnswers = Array.isArray(gr?.answers) ? gr.answers : [];
      for (let ai = 0; ai < grAnswers.length && wrongAnswers.length < 30; ai++) {
        const compacted = compactWrongAnswer(grAnswers[ai], selectedGames[gi], gi);
        if (compacted) wrongAnswers.push(compacted);
      }
    }
    // 게임별 answers가 비어있을 때 대비해 평탄화 answers에서도 오답을 보조 추출.
    if (wrongAnswers.length === 0 && Array.isArray(answers)) {
      for (let ai = 0; ai < answers.length && wrongAnswers.length < 30; ai++) {
        const compacted = compactWrongAnswer(answers[ai], "", -1);
        if (compacted) wrongAnswers.push(compacted);
      }
    }
    const resultSummary = JSON.stringify({
      execution_mode: "relay",
      selected_games: selectedGames,
      game_count: totalGames,
      total_question_count: totalQuestions,
      correct_count: correctCount,
      incorrect_count: wrongCount,
      total_score: score,
      max_score: maxScore,
      accuracy,
      total_elapsed_ms: durationMs,
      game_results: compactGameResults,
      wrong_answers: wrongAnswers,
    });

    const payload = {
      session_mode: "relay",
      source: "standard",
      game_types: selectedGames,
      difficulty,
      total_games: totalGames,
      completed_games: totalGames,
      total_questions: totalQuestions,
      answered_count: totalQuestions,
      correct_count: correctCount,
      wrong_count: wrongCount,
      skipped_count: 0,
      total_raw_score: score,
      total_max_score: maxScore,
      score_percent: scorePercent,
      ranking_points: Math.min(expectedMaxScore, Math.round(score)),
      accuracy_percent: accuracy,
      started_at: startedAt,
      ended_at: endedAt,
      active_duration_seconds: elapsedSeconds,
      elapsed_duration_seconds: elapsedSeconds,
      completion_status: "completed",
      ranking_eligible: false,
      scoring_version: 1,
      schema_version: 1,
      client_learning_session_id: clientLearningSessionId,
      // B-3A-2: owner_user_id는 서버가 auth.me().id로 고정(클라이언트 값 무시).
      owner_user_id: user.id,
      result_summary: resultSummary,
    };

    let learningSession;
    try {
      // B-3B: service-role 저장 — 소유 식별은 owner_user_id(user.id)로 고정.
      learningSession = await base44.asServiceRole.entities.LearningSession.create(payload);
    } catch (createError) {
      return json(
        {
          ok: false,
          error: "learning_session_create_failed",
          message: "학습 이력 생성 중 오류가 발생했습니다.",
          resultSummaryLength: resultSummary.length,
        },
        500
      );
    }

    return json({
      ok: true,
      duplicate: false,
      learningSessionId: learningSession?.id || null,
      rankingEligible: false,
      resultSummaryLength: resultSummary.length,
    });
  } catch (error) {
    return json(
      {
        ok: false,
        error: "internal_error",
        message: "릴레이 결과 저장 중 오류가 발생했습니다.",
      },
      500
    );
  }
}
import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  validateGameResultData,
  buildGameSessionPayload,
  buildGameAnswerPayloads,
  buildLearningSessionPayload,
  determineRankingEligible,
  isWordMatchGameType,
} from "../../shared/gameResultPayload.ts";
import { judgeFillBlankAnswer, parseJsonPayload } from "../../shared/fillBlankJudge.ts";
import { judgeTikitakaAnswer, judgeTikitakaAnswerFull } from "../../shared/tikitakaJudge.ts";
import { judgeListeningAnswer } from "../../shared/listeningJudge.ts";
import { POINTS_PER_CORRECT, POINTS_PER_WRONG, MAX_GAME_SCORE } from "../../shared/scoringConfig.ts";
import { judgeDictationAnswer } from "../../shared/dictationJudge.ts";
import { judgeSceneSentence, judgeSceneExpression } from "../../shared/imageSceneJudge.ts";
import { judgeSceneSemantic } from "../../shared/imageSceneSemanticJudge.ts";
import { judgeBeginnerWord } from "../../shared/beginnerWordJudge.ts";
import { isV5BeginnerLexiconEligible, mergeV5BeginnerLexicon } from "../../shared/imageWordV5BeginnerLexicon.ts";
import { rejudgeChoiceAnswer } from "../../shared/imageChoicePilotQuestions.ts";
import {
  computeSentenceTransformScore,
  rejudgeSentenceTransformRecords,
} from "../../shared/sentenceTransformUtils.ts";
import {
  rejudgeWordMatchRecords,
  parseWordMatchQuestion,
} from "../../shared/wordMatchJudge.ts";
import {
  rejudgeWordPuzzleRecords,
  parseWordPuzzlePayload,
} from "../../shared/wordPuzzleUtils.ts";
import { filterByOwner } from "../../shared/ownerId.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 게임 결과 저장 Backend Function
 *
 * 보안: 클라이언트가 전달한 ranking_eligible 값을 신뢰하지 않고,
 * 서버에서 determineRankingEligible()로 결정합니다.
 *
 * 흐름:
 * 1. 인증 확인 (게스트 자동 차단)
 * 2. payload 검증
 * 3. 중복 확인 (client_learning_session_id / client_session_id)
 * 4. ranking_eligible 서버 판정
 * 5. GameSession / GameAnswer / LearningSession 생성
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);

    // 1. 인증 확인 — 게스트는 auth.me() 실패로 자동 차단
    let user;
    try {
      user = await base44.auth.me();
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);

    // 2. payload 파싱 및 검증
    let payload: any;
    try {
      payload = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_payload" }, 400);
    }

    const validation = validateGameResultData(payload);
    if (!validation.valid) {
      return json({ ok: false, error: validation.error }, 400);
    }

    // 3. 중복 확인 — client_learning_session_id 기준
    // 소유자 스코프 dual-filter(legacy created_by_id + new owner_user_id).
    const existingLearning = await filterByOwner(
      base44.asServiceRole.entities.LearningSession,
      user.id,
      { client_learning_session_id: payload.clientLearningSessionId },
      "-created_date",
      5
    );
    if (existingLearning && existingLearning.length > 0) {
      // 중복 attempt — 새 기록을 생성하지 않고 기존 기록 반환
      const existingSession = await filterByOwner(
        base44.asServiceRole.entities.GameSession,
        user.id,
        { client_session_id: payload.clientSessionId },
        "-created_date",
        5
      );
      return json({
        ok: true,
        duplicate: true,
        gameSessionId: existingSession?.[0]?.id || null,
        learningSessionId: existingLearning[0].id,
        rankingEligible: existingLearning[0].ranking_eligible ?? false,
      });
    }

    // fill_blank 서버 재판정 — 클라이언트 is_correct/score/correct_answer를 신뢰하지 않고
    // QuestionBank 비밀 정답으로 서버에서 재계산한다 (타이핑·문장 나열은 기존 경로 유지).
    // 점수는 세션 단위로 1회만 집산되므로 재전송해도 중복 누적되지 않는다.
    const gameType = String(payload.gameType || "typing");
    if (gameType === "fill_blank" || gameType === "listening" || gameType === "listening_dictation") {
      const codes = Array.from(
        new Set(
          (Array.isArray(payload.answerRecords) ? payload.answerRecords : [])
            .map((r: any) => String(r?.questionCode || ""))
            .filter((c: string) => c.length > 0)
        )
      );
      const correctByCode: Record<string, string> = {};
      if (codes.length > 0) {
        const qbRecords = await base44.asServiceRole.entities.QuestionBank.filter(
          { question_code: { $in: codes }, status: "published" },
          "-revision",
          5000,
          0,
          ["question_code", "revision", "game_type", "language", "difficulty", "status", "secret_answer_payload_json"]
        );
        const submittedDifficulty = String(payload.difficulty || "");
        for (const r of (qbRecords || []) as Record<string, unknown>[]) {
          const code = String(r.question_code || "");
          if (!code || correctByCode[code]) continue;
          // listening·listening_dictation 결과 저장 시 문제 무결성 검증 — 다른 게임·다른 언어·다른 난이도·비활성 문제는 점수 계산에서 배제.
          if (gameType === "listening" || gameType === "listening_dictation") {
            if (String(r.game_type || "") !== gameType) continue;
            if (String(r.language || "") !== "korean") continue;
            if (submittedDifficulty && String(r.difficulty || "") !== submittedDifficulty) continue;
          }
          const sec = parseJsonPayload(r.secret_answer_payload_json);
          const ca = String(sec?.correct_answer ?? "").trim();
          if (ca) correctByCode[code] = ca;
        }
      }
      // listening·listening_dictation 세션에서 제출된 각 문제가 유효한 한국어/published/동일난이도 문제인지 확인.
      // 하나라도 유효하지 않으면 전체 저장 요청을 거부한다 (부분 점수 인정 없음).
      if (gameType === "listening" || gameType === "listening_dictation") {
        if (codes.length === 0) {
          return json({ ok: false, error: "invalid_listening_question", question_code: "" }, 400);
        }
        for (const code of codes) {
          if (!correctByCode[code]) {
            return json({ ok: false, error: "invalid_listening_question", question_code: code }, 400);
          }
        }
      }
      let reScore = 0;
      let reCorrect = 0;
      let reWrong = 0;
      const reJudgedRecords = (
        Array.isArray(payload.answerRecords) ? payload.answerRecords : []
      ).map((r: any) => {
        // QuestionBank 비밀 정답만 사용 — 클라이언트 correctAnswer는 절대 신뢰하지 않는다.
        // 조회 실패(비정상 question_code) 시 correct="" → 판정은 오답·0점으로 안전하게 처리된다.
        const correct = correctByCode[String(r?.questionCode || "")] || "";
        const judgment = gameType === "tikitaka"
          ? judgeTikitakaAnswer(r?.userAnswer, correct)
          : gameType === "listening"
          ? judgeListeningAnswer(r?.userAnswer, correct)
          : gameType === "listening_dictation"
          ? judgeDictationAnswer(r?.userAnswer, correct)
          : judgeFillBlankAnswer(r?.userAnswer, correct);
        reScore += judgment.score;
        if (judgment.isCorrect) reCorrect++;
        else reWrong++;
        return {
          ...r,
          isCorrect: judgment.isCorrect,
          points: judgment.score,
          correctAnswer: judgment.correctAnswer,
          userAnswer: judgment.selectedAnswer || r?.userAnswer || "",
          errorType: judgment.errorType,
          explanation: judgment.explanation,
          errorDetail: judgment.explanation,
        };
      });
      payload = {
        ...payload,
        answerRecords: reJudgedRecords,
        score: reScore,
        correctCount: reCorrect,
        wrongCount: reWrong,
      };
    }

    // tikitaka 서버 재판정 — 단일 정답 exact match + AI 의미 판정.
    // 클라이언트 isCorrect/score/correctAnswer 신뢰 안 함(서버 권위).
    // 단, AI 의미 판정 장애 시 클라이언트 실시간 판정(이미 서버 권위)을 보존하여
    // 시스템 오류로 인한 학생 불이익을 방지한다.
    if (gameType === "tikitaka") {
      const tkCodes = Array.from(
        new Set(
          (Array.isArray(payload.answerRecords) ? payload.answerRecords : [])
            .map((r: any) => String(r?.questionCode || ""))
            .filter((c: string) => c.length > 0)
        )
      );
      const tkCorrectByCode: Record<string, string> = {};
      const tkPubByCode: Record<string, { prompt: string; options: string[] }> = {};
      if (tkCodes.length > 0) {
        const qbRecords = await base44.asServiceRole.entities.QuestionBank.filter(
          { question_code: { $in: tkCodes }, status: "published", game_type: "tikitaka" },
          "-revision",
          5000,
          0,
          ["question_code", "revision", "game_type", "secret_answer_payload_json", "public_payload_json"]
        );
        for (const r of (qbRecords || []) as Record<string, unknown>[]) {
          const code = String(r.question_code || "");
          if (!code || tkCorrectByCode[code]) continue;
          const sec = parseJsonPayload(r.secret_answer_payload_json);
          const ca = String(sec?.correct_answer ?? "").trim();
          if (!ca) continue;
          tkCorrectByCode[code] = ca;
          try {
            const pub = JSON.parse(String(r.public_payload_json || "{}"));
            const p = String(pub?.prompt ?? "").trim();
            const opts = Array.isArray(pub?.options)
              ? (pub.options as unknown[]).map((o) => String(o ?? "")).filter((s) => s.length > 0)
              : [];
            tkPubByCode[code] = { prompt: p, options: opts };
          } catch {
            tkPubByCode[code] = { prompt: "", options: [] };
          }
        }
      }
      let tkReScore = 0;
      let tkReCorrect = 0;
      let tkReWrong = 0;
      const tkReJudged = await Promise.all(
        (Array.isArray(payload.answerRecords) ? payload.answerRecords : []).map(async (r: any) => {
          const code = String(r?.questionCode || "");
          const correct = tkCorrectByCode[code] || "";
          const pub = tkPubByCode[code] || { prompt: "", options: [] };
          const result = await judgeTikitakaAnswerFull({
            selectedAnswer: r?.userAnswer,
            correctAnswer: correct,
            prompt: pub.prompt,
            options: pub.options,
            client: base44.asServiceRole,
          });
          let isCorrect: boolean;
          let points: number;
          let errorType: string;
          let explanation: string;
          if (result.kind === "judged") {
            isCorrect = result.judgment.isCorrect;
            points = result.judgment.score;
            errorType = result.judgment.errorType;
            explanation = result.judgment.explanation;
          } else {
            // AI 의미 판정 장애 — 클라이언트 실시간 판정(서버 권위) 보존.
            isCorrect = !!r?.isCorrect;
            points = isCorrect ? POINTS_PER_CORRECT : POINTS_PER_WRONG;
            errorType = isCorrect ? "none" : "wrong_choice";
            explanation = isCorrect ? "정답입니다." : `정답은 "${correct}"입니다.`;
          }
          tkReScore += points;
          if (isCorrect) tkReCorrect++; else tkReWrong++;
          return {
            ...r,
            isCorrect,
            points,
            correctAnswer: correct,
            userAnswer: String(r?.userAnswer || ""),
            errorType,
            explanation,
            errorDetail: explanation,
          };
        })
      );
      payload = {
        ...payload,
        answerRecords: tkReJudged,
        score: tkReScore,
        correctCount: tkReCorrect,
        wrongCount: tkReWrong,
      };
    }

    // sentence_transform 서버 재판정 — 클라이언트 isCorrect/score를 신뢰하지 않고
    // QuestionBank secret 5형태 + round_type으로 deterministic 재채점한다 (AI 판정 0회).
    // lookup 실패 / invalid round_type / secret 누락 시 임의 CORRECT 없이 저장을 거부한다.
    // 기존 게임(typing/sentence_order/fill_blank/listening/verb_typing/wrong_sentence/image)의
    // 채점 분기는 전혀 수정하지 않는 격리 분기다.
    if (gameType === "sentence_transform") {
      const stCodes = Array.from(
        new Set(
          (Array.isArray(payload.answerRecords) ? payload.answerRecords : [])
            .map((r: any) => String(r?.questionCode || ""))
            .filter((c: string) => c.length > 0)
        )
      );
      const stFormsByCode: Record<string, Record<string, unknown>> = {};
      if (stCodes.length > 0) {
        const qbRecords = await base44.asServiceRole.entities.QuestionBank.filter(
          { question_code: { $in: stCodes }, status: "published", game_type: "sentence_transform" },
          "-revision",
          5000,
          0,
          ["question_code", "revision", "game_type", "secret_answer_payload_json"]
        );
        for (const r of (qbRecords || []) as Record<string, unknown>[]) {
          const code = String(r.question_code || "");
          if (!code || stFormsByCode[code]) continue;
          try {
            const sec = JSON.parse(String(r.secret_answer_payload_json || "{}"));
            if (sec && typeof sec === "object" && !Array.isArray(sec)) {
              stFormsByCode[code] = sec as Record<string, unknown>;
            }
          } catch {
            // malformed payload — 미등록 코드로 남고 재판정에서 저장 거부된다
          }
        }
      }
      const stResult = rejudgeSentenceTransformRecords(
        Array.isArray(payload.answerRecords) ? payload.answerRecords : [],
        stFormsByCode
      );
      if (!stResult.ok) {
        return json({ ok: false, error: stResult.error, question_code: stResult.question_code || "" }, 400);
      }
      payload = {
        ...payload,
        answerRecords: stResult.records,
        score: computeSentenceTransformScore(stResult.correctCount),
        correctCount: stResult.correctCount,
        wrongCount: stResult.wrongCount,
      };
    }

    let sceneModeHandled = false;

    // word_match 서버 재판정 — 클라이언트 isCorrect/score/correctAnswer를 신뢰하지 않고
    // QuestionBank secret pair_map으로 재계산한다 (서버 권위).
    // 제출된 matched pairs는 pair_map과 일치하고 중복(left/right)이 없는 경우만 인정.
    // 점수는 pair 단위 부분점수: 정답 pair 1개 = 1점(문제당 최대 5점), 총 50쌍 = 최대 50점.
    // timeout이라도 이미 맞힌 pair는 점수로 인정. isCorrect는 5/5 완전 정답 여부만 의미.
    // 기존 게임 채점 분기는 전혀 수정하지 않는 격리 분기다.
    if (gameType === "word_match") {
      const wmCodes = Array.from(
        new Set(
          (Array.isArray(payload.answerRecords) ? payload.answerRecords : [])
            .map((r: any) => String(r?.questionCode || ""))
            .filter((c: string) => c.length > 0)
        )
      );
      const wmParsedByCode: Record<string, any> = {};
      if (wmCodes.length > 0) {
        const qbRecords = await base44.asServiceRole.entities.QuestionBank.filter(
          { question_code: { $in: wmCodes }, status: "published", game_type: "word_match" },
          "-revision",
          5000,
          0,
          ["question_code", "revision", "game_type", "difficulty", "public_payload_json", "secret_answer_payload_json"]
        );
        for (const r of (qbRecords || []) as Record<string, unknown>[]) {
          const code = String(r.question_code || "");
          if (!code || wmParsedByCode[code]) continue;
          if (String(r.game_type || "") !== "word_match") continue;
          if (String(payload.difficulty || "") && String(r.difficulty || "") !== String(payload.difficulty)) continue;
          try {
            const pub = JSON.parse(String(r.public_payload_json || "null"));
            const sec = JSON.parse(String(r.secret_answer_payload_json || "null"));
            const parsed = parseWordMatchQuestion(
              pub && typeof pub === "object" && !Array.isArray(pub) ? pub : null,
              sec && typeof sec === "object" && !Array.isArray(sec) ? sec : null
            );
            if (parsed) wmParsedByCode[code] = parsed;
          } catch {
            // malformed payload — 미등록 코드로 남고 재판정에서 오답 처리된다
          }
        }
      }
      const wmResult = rejudgeWordMatchRecords(
        Array.isArray(payload.answerRecords) ? payload.answerRecords : [],
        wmParsedByCode
      );
      if (!wmResult.ok) {
        return json({ ok: false, error: wmResult.error }, 400);
      }
      // pair 단위 집계 — totalQuestions를 총 pair 수(50)로 교체해 정확도·score_percent가
      // pair 기준(정답 pair 수 ÷ 50)으로 계산되게 한다.
      const wmMatchedPairs = Math.min(
        wmResult.totalPairs,
        Math.max(0, Number(wmResult.totalMatchedPairs) || 0)
      );
      payload = {
        ...payload,
        answerRecords: wmResult.records,
        totalQuestions: wmResult.totalPairs,
        score: wmMatchedPairs,
        correctCount: wmMatchedPairs,
        wrongCount: Math.max(0, wmResult.totalPairs - wmMatchedPairs),
      };
      sceneModeHandled = true;
    }

    // word_puzzle 서버 재판정 — 클라이언트 isCorrect/score를 신뢰하지 않고
    // QuestionBank secret answer_map으로 재계산한다 (서버 권위).
    // 1 record = 1 단어(word_no). 동일 question_code(퍼즐판 1개)에서 10개 record가 모두 제출되어야 한다.
    // 단어당 10점, 총 100점. 미응답·시간 종료 단어는 0점으로 집계된다.
    // 기존 게임 채점 분기는 전혀 수정하지 않는 격리 분기다.
    if (gameType === "word_puzzle") {
      const wpCodes = Array.from(
        new Set(
          (Array.isArray(payload.answerRecords) ? payload.answerRecords : [])
            .map((r: any) => String(r?.questionCode || ""))
            .filter((c: string) => c.length > 0)
        )
      );
      const wpParsedByCode: Record<string, any> = {};
      if (wpCodes.length > 0) {
        const qbRecords = await base44.asServiceRole.entities.QuestionBank.filter(
          { question_code: { $in: wpCodes }, status: "published", game_type: "word_puzzle" },
          "-revision",
          5000,
          0,
          ["question_code", "revision", "game_type", "difficulty", "public_payload_json", "secret_answer_payload_json"]
        );
        for (const r of (qbRecords || []) as Record<string, unknown>[]) {
          const code = String(r.question_code || "");
          if (!code || wpParsedByCode[code]) continue;
          if (String(payload.difficulty || "") && String(r.difficulty || "") !== String(payload.difficulty)) continue;
          try {
            const pub = JSON.parse(String(r.public_payload_json || "null"));
            const sec = JSON.parse(String(r.secret_answer_payload_json || "null"));
            const parsed = parseWordPuzzlePayload(
              pub && typeof pub === "object" && !Array.isArray(pub) ? pub : null,
              sec && typeof sec === "object" && !Array.isArray(sec) ? sec : null
            );
            if (parsed) wpParsedByCode[code] = parsed;
          } catch {
            // malformed payload — 미등록 코드로 남고 재판정에서 저장 거부된다
          }
        }
      }
      const wpResult = rejudgeWordPuzzleRecords(
        Array.isArray(payload.answerRecords) ? payload.answerRecords : [],
        wpParsedByCode
      );
      if (!wpResult.ok) {
        return json({ ok: false, error: wpResult.error }, 400);
      }
      payload = {
        ...payload,
        answerRecords: wpResult.records,
        totalQuestions: wpResult.records.length,
        score: wpResult.score,
        correctCount: wpResult.correctCount,
        wrongCount: wpResult.wrongCount,
      };
      sceneModeHandled = true;
    }

    // image_word_typing beginner 서버 재판정 — 클라이언트 점수 신뢰 안 함.
    // 1 이미지 = 1 AnswerRecord. userAnswer는 찾은 단어를 " / "로 join.
    // 각 단어를 QuestionBank public_payload(words + aliases + target_word_count) + Dictionary로 재검증.
    // 점수 호환성: points = min(10, unique * 10 / target_word_count). PERFECT(unique>=target)만 isCorrect.
    // 기존 4단어 문제와 신규 10단어 문제 모두 이미지당 최대 10점으로 정규화.
    // 전체 score = 각 이미지 points 합계, 최대 100.
    if (gameType === "image_word_typing" && String(payload.difficulty || "") === "beginner") {
      const begCodes = Array.from(
        new Set(
          (Array.isArray(payload.answerRecords) ? payload.answerRecords : [])
            .map((r: any) => String(r?.questionCode || ""))
            .filter((c: string) => c.length > 0)
        )
      );
      const begWordsByCode: Record<string, { words: string[]; aliases: Record<string, string[]>; targetWordCount: number; imageUrl: string; commonImageKey: string }> = {};
      if (begCodes.length > 0) {
        const qbRecords = await base44.asServiceRole.entities.QuestionBank.filter(
          { question_code: { $in: begCodes }, status: "published", game_type: "image_word_typing", difficulty: "beginner" },
          "-revision",
          5000,
          0,
          ["question_code", "revision", "difficulty", "public_payload_json", "source_batch_code"]
        );
        for (const r of (qbRecords || []) as Record<string, unknown>[]) {
          const code = String(r.question_code || "");
          if (!code || begWordsByCode[code]) continue;
          if (String(r.difficulty || "") !== "beginner") continue;
          try {
            const pub = JSON.parse(String(r.public_payload_json || "{}"));
            const words = Array.isArray(pub.words)
              ? (pub.words as unknown[]).map((w) => String(w ?? "").trim()).filter((w: string) => w.length > 0)
              : [];
            const aliasesRaw = (pub.aliases && typeof pub.aliases === "object" && !Array.isArray(pub.aliases))
              ? (pub.aliases as Record<string, unknown>)
              : {};
            const aliases: Record<string, string[]> = {};
            for (const k of Object.keys(aliasesRaw)) {
              aliases[String(k)] = Array.isArray(aliasesRaw[k])
                ? (aliasesRaw[k] as unknown[]).map((a) => String(a ?? "").trim()).filter((a: string) => a.length > 0)
                : [];
            }
            const twc = Math.min(10, Math.max(1, Number(pub.target_word_count) || words.length));
            const imageUrl = String(pub.image_url || "").trim();
            const commonImageKey = String(pub.common_image_key || "").trim();
            const sourceBatchCode = String(r.source_batch_code || "").trim();
            const isV5Beginner = isV5BeginnerLexiconEligible({
              commonImageKey,
              sourceBatchCode,
              questionCode: code,
            });
            const expanded = isV5Beginner
              ? mergeV5BeginnerLexicon(commonImageKey, words, aliases)
              : { words, aliases };
            if (expanded.words.length > 0 && imageUrl) {
              begWordsByCode[code] = { words: expanded.words, aliases: expanded.aliases, targetWordCount: twc, imageUrl, commonImageKey };
            }
          } catch {
            // skip malformed payload
          }
        }
      }

      const begReJudged: any[] = [];
      for (const r of (Array.isArray(payload.answerRecords) ? payload.answerRecords : [])) {
        const code = String(r?.questionCode || "");
        const data = begWordsByCode[code] || { words: [], aliases: {}, targetWordCount: 10, imageUrl: "", commonImageKey: "" };
        const foundRaw = String(r?.userAnswer || "")
          .split(" / ")
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
        // 런타임은 foundWords를 중복 없이 누적하므로 userAnswer 토큰은 서로 다름.
        // V5 보조 어휘집까지 합친 결정론적 pool로 재판정한다. Vision/LLM 호출은 없다.
        const jResults = await Promise.all(
          foundRaw.map((tok) =>
            judgeBeginnerWord({
              base44,
              imageUrl: data.imageUrl,
              poolWords: data.words,
              aliases: data.aliases,
              typed: tok,
              alreadyFound: [],
            })
          )
        );
        const matchedSet = new Set<string>();
        for (const j of jResults) {
          if (j.result === "correct" && j.target) matchedSet.add(j.target);
        }
        const unique = matchedSet.size;
        const twc = data.targetWordCount || 10;
        const points = Math.min(10, (unique * 10) / twc);
        const isCorrect = unique >= twc;
        begReJudged.push({
          ...r,
          isCorrect,
          points,
          maxPoints: 10,
          errorType: isCorrect ? "none" : r?.errorType === "timeout" ? "timeout" : "other",
          explanation: isCorrect
            ? `${unique}개 유효 의미 그룹 달성(PERFECT)`
            : `${unique}/${twc}개 유효 의미 그룹 달성`,
        });
      }

      const begCorrect = begReJudged.reduce((acc: number, r: any) => acc + (r.isCorrect ? 1 : 0), 0);
      const begScore = Math.min(
        MAX_GAME_SCORE,
        begReJudged.reduce((acc: number, r: any) => acc + (Number(r.points) || 0), 0)
      );
      payload = {
        ...payload,
        answerRecords: begReJudged,
        score: begScore,
        correctCount: begCorrect,
        wrongCount: begReJudged.length - begCorrect,
      };
      sceneModeHandled = true;
    }

    // V6 객관식(PILOT) 서버 재판정 — 공식 계약(officialQuestionContract.ts) 기반.
    // 클라이언트 isCorrect/score/selected_option_id 를 신뢰하지 않고
    // shared rejudgeChoiceAnswer 로 결정론적 재채점한다.
    // selected_option_id(opt_a..opt_d) → index → options[index] → correct_option 텍스트 비교.
    // choice_mode === true 인 경우에만 진입. 기존 자유문장 question은 choice_mode가 없으므로
    // 아래 scene judge 분기가 그대로 동작한다(보존).
    const choiceMode = !!(payload as any).choice_mode;
    if (
      gameType === "image_word_typing" &&
      (String(payload.difficulty || "") === "intermediate" || String(payload.difficulty || "") === "advanced") &&
      choiceMode
    ) {
      // V6 choice 서버 재판정 — PILOT(fixture) + PRODUCTION(QuestionBank) 동시 지원.
      // 클라이언트 isCorrect/score/selected_option_id 신뢰 안 함.
      // selected_option_id(opt_a..opt_d) → index → options[index] → correct_option 비교.
      const CHOICE_POS_IDS = ["opt_a", "opt_b", "opt_c", "opt_d"];
      const choiceCodes = Array.from(
        new Set(
          (Array.isArray(payload.answerRecords) ? payload.answerRecords : [])
            .map((r: any) => String(r?.questionCode || ""))
            .filter((c: string) => c.length > 0)
        )
      );
      const prodCodes = choiceCodes.filter((c) => /^image_v6_(int|adv)_\d{4}$/.test(c));
      // PRODUCTION V6: QuestionBank에서 secret correct_option 조회 (서버 권위).
      const prodCorrectByCode: Record<string, string> = {};
      const prodOptionsByCode: Record<string, string[]> = {};
      if (prodCodes.length > 0) {
        const qbRecords = await base44.asServiceRole.entities.QuestionBank.filter(
          { question_code: { $in: prodCodes }, status: "published", game_type: "image_word_typing" },
          "-revision",
          5000,
          0,
          ["question_code", "revision", "difficulty", "public_payload_json", "secret_answer_payload_json", "scoring_policy_json"]
        );
        for (const r of (qbRecords || []) as Record<string, unknown>[]) {
          const code = String(r.question_code || "");
          if (!code || prodCorrectByCode[code]) continue;
          try {
            const pub = JSON.parse(String(r.public_payload_json || "{}"));
            const sec = JSON.parse(String(r.secret_answer_payload_json || "{}"));
            const opts = Array.isArray(pub?.options) ? (pub.options as unknown[]).map((o) => String(o ?? "")) : [];
            const correct = String(sec?.correct_option ?? "");
            if (opts.length === 4 && correct && opts.filter((o) => o === correct).length === 1) {
              prodOptionsByCode[code] = opts;
              prodCorrectByCode[code] = correct;
            }
          } catch {
            // skip malformed
          }
        }
      }
      const choiceReJudged = (Array.isArray(payload.answerRecords) ? payload.answerRecords : []).map((r: any) => {
        const code = String(r?.questionCode || "");
        const selectedId = String(r?.selected_option_id || r?.userAnswer || "");
        let isCorrect = false;
        let correctText = "";
        let points = 0;
        if (/^TEST_IMAGE_V6_PILOT_/.test(code)) {
          // PILOT fixture — shared rejudgeChoiceAnswer (결정론적)
          const judge = rejudgeChoiceAnswer(code, selectedId);
          if (judge.ok) {
            isCorrect = judge.is_correct;
            correctText = judge.correct_option;
            points = isCorrect ? 10 : 0;
          }
        } else if (prodCorrectByCode[code]) {
          // PRODUCTION V6 — QuestionBank secret 기반 서버 권위 판정
          const idx = CHOICE_POS_IDS.indexOf(selectedId);
          const opts = prodOptionsByCode[code] || [];
          if (idx >= 0 && idx < opts.length) {
            const selectedText = opts[idx];
            correctText = prodCorrectByCode[code];
            isCorrect = selectedText === correctText;
            points = isCorrect ? 10 : 0;
          }
        }
        return {
          ...r,
          isCorrect,
          points,
          maxPoints: 10,
          correctAnswer: correctText,
          userAnswer: selectedId,
          errorType: isCorrect ? "none" : "wrong_choice",
          explanation: isCorrect ? "정답입니다." : `정답은 "${correctText}" 입니다.`,
        };
      });
      const choiceCorrect = choiceReJudged.reduce((acc: number, r: any) => acc + (r.isCorrect ? 1 : 0), 0);
      const choiceScore = Math.min(
        MAX_GAME_SCORE,
        choiceReJudged.reduce((acc: number, r: any) => acc + (Number(r.points) || 0), 0)
      );
      payload = {
        ...payload,
        answerRecords: choiceReJudged,
        score: choiceScore,
        correctCount: choiceCorrect,
        wrongCount: choiceReJudged.length - choiceCorrect,
      };
      sceneModeHandled = true;
    }

    // image_word_typing intermediate/advanced 서버 재판정 — 클라이언트 isCorrect/points/detailScore 신뢰 안 함.
    // 이미지 1장 = AnswerRecord 1건. userAnswer는 "문장1 / 문장2 / 문장3" 형태.
    // 3문장 모두 valid + 서로 다른 meaning_group이어야 해당 이미지 성공.
    // Intermediate: 성공 10점, 실패 0점.
    // Advanced: 3문장 detail_score 합계 3~4→3점, 5~6→6점, 7~9→10점, 실패 0점.
    // beginner image_word_typing은 이 분기에 진입하지 않고 아래 공통 보정을 그대로 통과한다.
    // V6 객관식(choice_mode=true)은 위 choice 분기에서 처리했으므로 여기서 제외한다.
    if (
      gameType === "image_word_typing" &&
      (String(payload.difficulty || "") === "intermediate" || String(payload.difficulty || "") === "advanced") &&
      !choiceMode
    ) {
      const sceneDifficulty = String(payload.difficulty || "");
      const sceneCodes = Array.from(
        new Set(
          (Array.isArray(payload.answerRecords) ? payload.answerRecords : [])
            .map((r: any) => String(r?.questionCode || ""))
            .filter((c: string) => c.length > 0)
        )
      );
      const sceneDataByCode: Record<string, { accepted: any[]; imageUrl: string; sceneFacts: any[] }> = {};
      if (sceneCodes.length > 0) {
        const qbRecords = await base44.asServiceRole.entities.QuestionBank.filter(
          { question_code: { $in: sceneCodes }, status: "published", game_type: "image_word_typing" },
          "-revision",
          5000,
          0,
          ["question_code", "revision", "difficulty", "secret_answer_payload_json", "public_payload_json"]
        );
        for (const r of (qbRecords || []) as Record<string, unknown>[]) {
          const code = String(r.question_code || "");
          if (!code || sceneDataByCode[code]) continue;
          if (String(r.difficulty || "") !== sceneDifficulty) continue;
          try {
            const parsed = JSON.parse(String(r.secret_answer_payload_json || "{}"));
            const pub = JSON.parse(String(r.public_payload_json || "{}"));
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              const raw = sceneDifficulty === "advanced" ? parsed.accepted_expressions : parsed.accepted_sentences;
              const accepted = (Array.isArray(raw) ? raw : [])
                .map((a: any) => ({
                  sentence: String(a?.sentence ?? "").trim(),
                  aliases: Array.isArray(a?.aliases) ? a.aliases.map((x: any) => String(x ?? "").trim()).filter(Boolean) : [],
                  group: String(a?.group ?? "").trim(),
                  detail_score: Number(a?.detail_score) || 1,
                }))
                .filter((a) => a.sentence);
              const sceneFacts = Array.isArray(parsed.scene_facts) ? parsed.scene_facts : [];
              sceneDataByCode[code] = { accepted, imageUrl: String(pub?.image_url || "").trim(), sceneFacts };
            }
          } catch {
            // skip malformed payload
          }
        }
      }

      const sceneReJudged = await Promise.all((Array.isArray(payload.answerRecords) ? payload.answerRecords : []).map(async (r: any) => {
        const code = String(r?.questionCode || "");
        const data = sceneDataByCode[code] || { accepted: [], imageUrl: "", sceneFacts: [] as any[] };
        const userAnswerStr = String(r?.userAnswer || "");
        // Runner는 3개 성공 문장을 " / "로 join하여 저장. 미완료 이미지는 빈 문자열.
        const sentences = userAnswerStr.split(" / ").map((s) => s.trim()).filter((s) => s.length > 0);
        let isCorrect = false;
        let points = 0;
        let detailSum = 0;
        if (sentences.length === 3 && data.imageUrl) {
          // 동일 의미판정 계약(judgeSceneSemantic)으로 3문장 일괄 재채점.
          const results = await judgeSceneSemantic({
            base44,
            imageUrl: data.imageUrl,
            acceptedRef: data.accepted,
            sentences,
            priorMeaningKeys: [],
            difficulty: sceneDifficulty as "intermediate" | "advanced",
            sceneFacts: data.sceneFacts,
          });
          const allAccepted = results.every((j) => j.accepted);
          const keys = results.map((j) => j.meaning_key).filter(Boolean) as string[];
          const allDifferent = new Set(keys).size === 3;
          if (allAccepted && allDifferent) {
            isCorrect = true;
            if (sceneDifficulty === "advanced") {
              detailSum = results.reduce((acc, j) => acc + (Number(j.detail_level) || 0), 0);
              if (detailSum >= 7) points = 10;
              else if (detailSum >= 5) points = 6;
              else points = 3;
            } else {
              points = 10;
            }
          }
        }
        return {
          ...r,
          isCorrect,
          points,
          maxPoints: 10,
          errorType: isCorrect ? "none" : (r?.errorType === "timeout" ? "timeout" : "other"),
          explanation: isCorrect
            ? `3개 유효 의미그룹 달성${sceneDifficulty === "advanced" ? ` (상세도 합 ${detailSum})` : ""}`
            : "3개 서로 다른 의미 그룹 미달성",
        };
      }));

      const sceneCorrect = sceneReJudged.reduce((acc: number, r: any) => acc + (r.isCorrect ? 1 : 0), 0);
      const sceneScore = Math.min(
        MAX_GAME_SCORE,
        sceneReJudged.reduce((acc: number, r: any) => acc + (Number(r.points) || 0), 0)
      );
      payload = {
        ...payload,
        answerRecords: sceneReJudged,
        score: sceneScore,
        correctCount: sceneCorrect,
        wrongCount: sceneReJudged.length - sceneCorrect,
      };
      sceneModeHandled = true;
    }

    // 공통 점수 규칙(v2): 모든 게임 문제당 정답 10점/오답 0점, 한 게임 최고 100점.
    // 클라이언트가 보낸 점수는 신뢰하지 않고 서버에서 재계산한다.
    // 100점 초과 제출 시에도 서버 계산값(≤100)으로 교체한다.
    // (fill_blank·tikitaka·listening은 위에서 서버 재판정된 isCorrect를 사용하고,
    //  typing·sentence_order는 클라이언트 isCorrect를 그대로 받아 점수만 서버 기준으로 보정한다.)
    // image_word_typing intermediate/advanced는 위 scene 분기에서 점수/counts를 확정했으므로 건너뛴다.
    if (!sceneModeHandled) {
      const normRecords = (Array.isArray(payload.answerRecords) ? payload.answerRecords : []).map(
        (r: any) => ({
          ...r,
          points: r?.isCorrect ? POINTS_PER_CORRECT : POINTS_PER_WRONG,
          maxPoints: POINTS_PER_CORRECT,
        })
      );
      const normCorrect = normRecords.reduce(
        (acc: number, r: any) => acc + (r.isCorrect ? 1 : 0),
        0
      );
      const normScore = Math.min(MAX_GAME_SCORE, normCorrect * POINTS_PER_CORRECT);
      payload = {
        ...payload,
        answerRecords: normRecords,
        score: normScore,
        correctCount: normCorrect,
        wrongCount: normRecords.length - normCorrect,
      };
    }

    // 4. ranking_eligible 서버 판정
    const completionStatus = payload.completionStatus || "completed";
    // word_match는 pair 단위 집계(totalQuestions=50쌍, answered=전체 pair 판정 완료)를 사용한다.
    // 다른 게임의 ranking_eligible 판정 로직은 전혀 변경하지 않는다.
    const rankingEligible = determineRankingEligible({
      userRole: user.role,
      completionStatus,
      totalQuestions: Number(payload.totalQuestions) || 0,
      correctCount: Number(payload.correctCount) || 0,
      wrongCount: Number(payload.wrongCount) || 0,
      answeredCount: isWordMatchGameType(gameType)
        ? Number(payload.totalQuestions) || 0
        : Array.isArray(payload.answerRecords)
        ? payload.answerRecords.length
        : 0,
    });

    // 5. GameSession 생성 (중복 확인)
    let gameSession = null;
    const existingSessions = await filterByOwner(
      base44.asServiceRole.entities.GameSession,
      user.id,
      { client_session_id: payload.clientSessionId },
      "-created_date",
      5
    );
    if (existingSessions && existingSessions.length > 0) {
      gameSession = existingSessions[0];
    }
    if (!gameSession) {
      const sessionPayload = buildGameSessionPayload(payload);
      // B-3A-2: owner_user_id는 서버가 auth.me().id로 고정(클라이언트 값 무시).
      // B-3B: service-role 저장 — created_by_id는 SDK 식별자(service_*),
      // 소유 식별은 owner_user_id(auth.me().id)로 고정.
      gameSession = await base44.asServiceRole.entities.GameSession.create({
        ...sessionPayload,
        owner_user_id: user.id,
      });
    }
    if (!gameSession || !gameSession.id) {
      return json({ ok: false, error: "GameSession 생성 실패" }, 500);
    }

    // 6. GameAnswer 생성 (누락 분만)
    const existingAnswers = await base44.asServiceRole.entities.GameAnswer.filter(
      { session_id: gameSession.id },
      "-created_date",
      50
    );
    const existingIndexes = new Set(
      (existingAnswers || []).map((a: any) => a.question_index)
    );
    const answerPayloads = buildGameAnswerPayloads(gameSession.id, payload);
    const missingPayloads = answerPayloads.filter(
      (p: any) => !existingIndexes.has(p.question_index)
    );
    if (missingPayloads.length > 0) {
      // B-3A-2: 누락 보완 경로에도 owner_user_id = auth.me().id.
      await base44.asServiceRole.entities.GameAnswer.bulkCreate(
        missingPayloads.map((p: any) => ({ ...p, owner_user_id: user.id }))
      );
    }

    // 7. LearningSession 생성 (ranking_eligible 서버 판정값 사용)
    const learningPayload = buildLearningSessionPayload(payload, rankingEligible);
    const learningSession = await base44.asServiceRole.entities.LearningSession.create({
      ...learningPayload,
      owner_user_id: user.id,
    });

    return json({
      ok: true,
      duplicate: false,
      gameSessionId: gameSession.id,
      learningSessionId: learningSession?.id || null,
      rankingEligible,
    });
  } catch (error) {
    return json(
      {
        ok: false,
        error: "internal_error",
        message: error instanceof Error ? error.message : "unknown",
      },
      500
    );
  }
}
import { createClientFromRequest } from "npm:@base44/sdk";
import {
  jsonResponse as json,
  parseJsonObject as parsePayload,
  parseWordPuzzlePayload,
  judgeWordPuzzleAnswerInShared,
} from "../../shared/wordPuzzleUtils.ts";

/**
 * 낱말 퍼즐(word_puzzle) 단어 판정 Backend Function (서버 권위).
 * 입력: { question_code, word_no, user_answer, level }
 * - published QuestionBank(word_puzzle)에서 question_code를 조회해 secret answer_map으로 판정한다.
 * - 응답은 최소 정보만: { ok:true, is_correct:true/false }
 * - 오답인 경우 실제 정답 텍스트를 반환하지 않는다.
 * - 로그/오류 응답에도 secret answer_map을 포함하지 않는다.
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
    const base44 = createClientFromRequest(req);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }

    const questionCode = String(body.question_code ?? "").trim();
    const wordNo = Number(body.word_no);
    const userAnswer = body.user_answer;
    if (!questionCode || !Number.isInteger(wordNo) || wordNo < 1 || wordNo > 10) {
      return json({ ok: false, error: "invalid_input" }, 400);
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_code: questionCode, status: "published", game_type: "word_puzzle" },
      "-revision",
      5,
      0,
      ["question_code", "revision", "game_type", "difficulty", "public_payload_json", "secret_answer_payload_json"]
    );
    const record = (records as Record<string, unknown>[])[0];
    if (!record) return json({ ok: false, error: "question_not_found" }, 404);

    const requestedLevel = String(body.level ?? "").trim().toLowerCase();
    if (requestedLevel && String(record.difficulty ?? "") !== requestedLevel) {
      return json({ ok: false, error: "level_mismatch" }, 400);
    }

    const parsed = parseWordPuzzlePayload(
      parsePayload(record.public_payload_json),
      parsePayload(record.secret_answer_payload_json)
    );
    if (!parsed) return json({ ok: false, error: "question_data_invalid" }, 500);

    // 패스·3회 오답 — 요청한 word_no 1개에 한해 정답 공개(전체 answer_map은 절대 반환하지 않음).
    if (body.reveal === true) {
      const answer = parsed.answerMap[String(wordNo)] || "";
      if (!answer) return json({ ok: false, error: "question_data_invalid" }, 500);
      return json({ ok: true, answer });
    }

    const isCorrect = judgeWordPuzzleAnswerInShared(parsed, wordNo, userAnswer);
    return json({ ok: true, is_correct: isCorrect });
  } catch {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}
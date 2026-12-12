// IMAGE GAME V6 — PRODUCTION 객관식 문제 발급 (random 10).
// 입력: { difficulty: "intermediate" | "advanced" }
// 동작:
//   - QuestionBank에서 image_v6_* published 레코드 풀(48) 조회
//   - choice_mode === true, options.length === 4, image_url 존재 검증
//   - random sample without replacement → 정확히 10개
//   - 표시 순서도 랜덤, 단 각 문제 내부 options(A/B/C/D) 순서는 절대 shuffle하지 않는다
//   - public 정보만 반환(정답/secret 절대 미포함)
// 보안:
//   - correct_option, correct_answer, correct_index, correct_option_id, is_correct
//     secret_answer_payload_json 파생값 절대 응답에 포함 금지
//   - 게스트도 게임 플레이 가능(문제 발급 자체는 인증 불필요). 판정은 별도 함수에서 로그인 필요.

import { createClientFromRequest } from "npm:@base44/sdk";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

const OPTION_POSITION_IDS = ["opt_a", "opt_b", "opt_c", "opt_d"] as const;

interface PublicQuestionDTO {
  question_code: string;
  image_url: string;
  options: string[];
  option_ids: string[]; // ["opt_a","opt_b","opt_c","opt_d"] — 위치 기반 비밀 없는 ID
  choice_mode: true;
  choice_variant: "text" | "audio";
  time_limit: number;
  difficulty: "intermediate" | "advanced";
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const base44 = createClientFromRequest(req);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const difficulty = String(body?.difficulty || "");
  if (difficulty !== "intermediate" && difficulty !== "advanced") {
    return json({ ok: false, error: "invalid_difficulty" }, 400);
  }

  // QuestionBank에서 V6 choice published 풀 조회 (asServiceRole — RLS admin-only)
  const pool = await base44.asServiceRole.entities.QuestionBank.filter(
    {
      game_type: "image_word_typing",
      language: "korean",
      difficulty,
      status: "published",
      question_code: { $regex: `^image_v6_${difficulty === "intermediate" ? "int" : "adv"}_` },
    },
    undefined,
    100
  );

  // V6 choice 전용 필터링 + 검증
  const valid: PublicQuestionDTO[] = [];
  for (const r of pool) {
    if (!r.question_code || !/^image_v6_(int|adv)_\d{4}$/.test(r.question_code)) continue;
    let pub: Record<string, unknown>;
    let sec: Record<string, unknown>;
    try {
      pub = JSON.parse(r.public_payload_json || "{}");
      sec = JSON.parse(r.secret_answer_payload_json || "{}");
    } catch {
      continue;
    }
    if (pub?.choice_mode !== true) continue;
    const options = pub?.options;
    if (!Array.isArray(options) || options.length !== 4) continue;
    if (new Set(options).size !== 4) continue;
    if (!pub?.image_url) continue;
    if (typeof pub?.choice_variant !== "string") continue;
    // secret 단일 정답 검증(응답에는 미포함)
    const correct = sec?.correct_option;
    if (typeof correct !== "string" || options.filter((o) => o === correct).length !== 1) continue;
    valid.push({
      question_code: r.question_code,
      image_url: String(pub.image_url),
      options: [...options],
      option_ids: [...OPTION_POSITION_IDS],
      choice_mode: true,
      choice_variant: pub.choice_variant as "text" | "audio",
      time_limit: typeof pub.time_limit === "number" ? pub.time_limit : 120,
      difficulty,
    });
  }

  if (valid.length < 10) {
    return json({ ok: false, error: "insufficient_pool", pool_size: valid.length }, 500);
  }

  // random sample without replacement → 10
  const sample = shuffle(valid).slice(0, 10);

  return json({
    ok: true,
    difficulty,
    pool_size: valid.length,
    question_count: sample.length,
    questions: sample,
  });
}
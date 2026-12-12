import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

/**
 * 이미지 단어 찾기(image_word_discovery) 관리자용 AI 이미지 분석.
 * - 관리자만 실행 가능(user.role === "admin").
 * - 이미지 URL 1개당 InvokeLLM 1회 호출(비전 모델).
 * - 학습자 플레이 중에는 호출하지 않는다(문제 제작 시 1회만).
 * - 반환: { ok, imageUrl, words: [{canonical, aliases, confidence}] }
 */

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);
    let user;
    try {
      user = await base44.auth.me();
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    if (!user) return json({ ok: false, error: "unauthenticated" }, 401);
    if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    let payload: any;
    try {
      payload = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_payload" }, 400);
    }

    const imageUrl = String(payload?.imageUrl || "").trim();
    if (!imageUrl) return json({ ok: false, error: "image_url_required" }, 400);
    if (!/^https?:\/\//i.test(imageUrl)) return json({ ok: false, error: "invalid_url" }, 400);

    const targetCount = Math.max(1, Math.min(20, Number(payload?.targetCount) || 5));
    const language = String(payload?.language || "korean");
    const difficulty = String(payload?.difficulty || "beginner");

    const prompt =
      difficulty === "beginner"
        ? [
            `이미지 안에서 직접 눈으로 확인 가능한 독립된 사물의 한국어 "대표 명사"를 모두 반환하라(최대 ${targetCount}개). 보이는 만큼만 반환하고, 보이지 않는 사물은 절대 추가하지 마라. 개수를 인위적으로 맞추지 마라.`,
            "DO NOT INFER. DO NOT GUESS. DO NOT ADD RELATED OBJECTS. ONLY RETURN OBJECTS THAT ARE DIRECTLY VISIBLE. VISIBLE OBJECTS ONLY.",
            "절대로 추론하지 마라. 절대로 관련 사물을 추가하지 마라. 절대로 숨겨진 물체를 추측하지 마라.",
            "절대로 부분 명칭(베개, 바퀴, 손잡이, 끈, 단추, 렌즈, 프로펠러 등)을 반환하지 마라. 오직 독립된 사물 전체만.",
            "절대로 상위 개념(사물, 음식, 과일, 채소, 가구, 의류, 교통수단, 전자제품, 동물, 스포츠, 사람, 장소 등)을 반환하지 마라.",
            "절대로 하위 개념을 반환하지 마라. 절대로 배경 설명을 반환하지 마라.",
            "금지 예시: 침대→베개(X), 자동차→바퀴/운전자(X), 사과→과일(X), 헬리콥터→프로펠러(X), 라면→음식(X).",
            "허용 예시: 우산, 모자, 장감, 선글라스 처럼 이미지에 직접 보이는 독립 사물명.",
            "별칭(예: 헬리콥터-헬기, 선글라스-썬글라스, 자동차-차, 휴대전화-휴대폰/핸드폰)은 별도 단어로 만들지 말고 대표 단어의 aliases에만 작성하라.",
            `반드시 JSON {"words":[{"canonical":"우산","aliases":["양산"],"confidence":99}]} 형태로 반환한다. words 배열 길이는 실제로 보이는 사물 수(1~${targetCount})여야 하며, 보이는 것이 ${targetCount}개 미만이면 그만큼만 반환하라.`,
            `confidence는 0~100 정수(이미지에서 해당 사물이 직접 보이는 정도). 난이도 ${difficulty} 기준. 대상 언어: ${language}.`,
          ].join(" ")
        : [
            `이미지에서 학습자가 타이핑으로 찾을 수 있는 한국어 "대표 단어"를 정확히 ${targetCount}개 반환하라. 사물 명사, 이미지에서 명확히 보이는 동작, 장면 이해에 필요한 상황 단어 모두 허용한다.`,
            "허용: 이미지에 직접 보이는 독립 사물(예: 우산, 자동차), 이미지에서 명확하게 확인되는 동작(예: 달리기, 요리), 장면을 이해하는 데 필요한 상황 단어(예: 식사, 쇼핑).",
            "금지: 근거 없는 추론·보이지 않는 사물·추상어·상위 개념(사물, 음식, 과일, 가구, 교통수단 등)·부분 명칭(바퀴, 손잡이, 렌즈 등)·장식(리본 등).",
            "동작·상황 단어는 이미지에서 명확히 확인 가능한 경우만 포함하고, 확신할 수 없으면 사물 명사만 반환하라.",
            "별칭(예: 헬리콥터-헬기, 선글라스-썬글라스, 자동차-차, 휴대전화-휴대폰/핸드폰)은 별도 단어로 만들지 말고 대표 단어의 aliases에만 작성하라.",
            `반드시 JSON {"words":[{"canonical":"우산","aliases":["양산"],"confidence":99}]} 형태로 반환하고, words 배열 길이는 정확히 ${targetCount}여야 한다.`,
            `confidence는 0~100 정수(이미지에서 해당 단어가 명확히 확인되는 정도). 난이도 ${difficulty} 기준. 대상 언어: ${language}.`,
          ].join(" ");

    const schema = {
      type: "object",
      properties: {
        words: {
          type: "array",
          items: {
            type: "object",
            properties: {
              canonical: { type: "string" },
              aliases: { type: "array", items: { type: "string" } },
              confidence: { type: "number" },
            },
            required: ["canonical", "aliases", "confidence"],
          },
        },
      },
      required: ["words"],
    };

    const result: any = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: [imageUrl],
      response_json_schema: schema,
      model: "gemini_3_flash",
    });

    const words = Array.isArray(result?.words)
      ? result.words
          .map((w: any) => ({
            canonical: String(w?.canonical || "").trim(),
            aliases: Array.isArray(w?.aliases)
              ? w.aliases.map((a: any) => String(a || "").trim()).filter(Boolean)
              : [],
            confidence: Math.max(0, Math.min(100, Number(w?.confidence) || 0)),
          }))
          .filter((w: { canonical: string }) => w.canonical.length > 0)
      : [];

    return json({ ok: true, imageUrl, words });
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
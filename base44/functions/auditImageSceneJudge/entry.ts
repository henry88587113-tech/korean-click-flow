/**
 * [감사 전용] image_word_typing V5 의미판정 48장 일괄 감사.
 * - testMode=true 로 draft QuestionBank 만 READ (status 변경/쓰기 없음).
 * - 실제 운용 판정 모듈(judgeSceneSemantic)을 그대로 호출해 품질 측정.
 * - 이미지당 INTERMEDIATE 5케이스(A/B/C/D/E), ADVANCED 6케이스(A/B/C/D/E/F) 자동 생성·판정.
 * - 판정 결과를 기대값과 비교해 오류 분류(false_negative/false_positive/duplicate_miss/detail_inflated).
 * - beginner 미사용, 다른 게임 미접근, QuestionBank 쓰기 없음.
 */
import { createClientFromRequest } from "npm:@base44/sdk";
import { judgeSceneSemantic } from "../../shared/imageSceneSemanticJudge.ts";

function json(data: unknown, status = 200): Response { return Response.json(data, { status }); }
function parseJson(s: unknown): any | null {
  if (typeof s !== "string") return null;
  try { const p = JSON.parse(s); if (!p || typeof p !== "object" || Array.isArray(p)) return null; return p; } catch { return null; }
}

// 저장 예문과 달라 의미(AI) 경로를 테스트하기 위한 자연스러운 의미 동등 문장 생성.
// 1) 합쇼체 → 해요체, 2) 해요체 → 합쇼체(역방향), 3) 해라체/기타 종결 → 해요체.
// 어떤 층도 적용되지 않으면 빈 문자열(semantic 경로 미테스트).
function toPolite(s: string): string {
  if (!s) return s;
  let r = s;
  r = r.replace(/있습니다/g, "있어요").replace(/합니다/g, "해요").replace(/입니다/g, "이에요").replace(/습니다/g, "어요");
  if (r !== s) return r;
  r = s.replace(/있어요/g, "있습니다").replace(/해요/g, "합니다").replace(/이에요/g, "입니다").replace(/어요$/, "습니다");
  if (r !== s) return r;
  r = s.replace(/있다$/, "있어요").replace(/한다$/, "해요").replace(/이다$/, "이에요").replace(/네요$/, "어요").replace(/지요$/, "어요").replace(/ㄴ다$/, "아요").replace(/는다$/, "어요");
  if (r !== s) return r;
  return "";
}

const OFFSCENE = [
  "비가 많이 오고 있습니다.",
  "고양이가 소파에서 자고 있습니다.",
  "사람들이 바다에서 수영하고 있습니다.",
  "남자가 사무실에서 컴퓨터를 쓰고 있습니다.",
  "여자가 공원에서 달리고 있습니다.",
  "아이들이 학교에서 공부하고 있습니다.",
  "할아버지가 정원에서 나무를 심고 있습니다.",
  "여자가 카페에서 커피를 마시고 있습니다.",
];

function firstNoun(sentence: string): string {
  if (!sentence) return "사물";
  const first = sentence.split(/\s+/)[0] || "";
  let n = first.replace(/(이|가|은|는|을|를|도|만)$/, "");
  if (!n) n = first.replace(/(에서|에|의|와|과)$/, "");
  n = (n || "").trim();
  return n || "사물";
}

// ADVANCED detail-inflation 검증용: 자연스럽지만 구체 정보가 없는 모호 문장
const VAGUE_LONG = "그림에는 다양한 것들이 보입니다.";

interface ImgRec { question_code: string; image_url: string; acceptedRef: any[]; stored: string; }

export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
    const base44 = createClientFromRequest(req);
    let body: any; try { body = await req.json(); } catch { return json({ ok: false, error: "invalid_json" }, 400); }
    const imageKeys: string[] = Array.isArray(body.imageKeys) ? body.imageKeys.map(String) : [];
    const difficulty = String(body.difficulty || "intermediate");
    if (!["intermediate", "advanced"].includes(difficulty)) return json({ ok: false, error: "invalid_difficulty" }, 400);
    if (imageKeys.length === 0) return json({ ok: false, error: "no_image_keys" }, 400);

    const batchCodes = difficulty === "intermediate"
      ? ["IMAGE_WORD_TYPING_V5_INTERMEDIATE_20260809", "IMAGE_WORD_TYPING_V5_INTERMEDIATE_B_20260809"]
      : ["IMAGE_WORD_TYPING_V5_ADVANCED_20260809", "IMAGE_WORD_TYPING_V5_ADVANCED_B_20260809"];

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      { game_type: "image_word_typing", difficulty, status: "draft", source_batch_code: { $in: batchCodes } },
      "created_date", 500, 0,
      ["question_code", "public_payload_json", "secret_answer_payload_json", "source_batch_code"]
    );

    const byImg: Record<string, ImgRec> = {};
    for (const r of records as any[]) {
      const pub = parseJson(r.public_payload_json);
      if (!pub || !pub.common_image_key) continue;
      const k = String(pub.common_image_key);
      if (byImg[k]) continue; // 첫 레코드(A) 사용
      const sec = parseJson(r.secret_answer_payload_json) || {};
      const acceptedRef = difficulty === "intermediate"
        ? (Array.isArray(sec.accepted_sentences) ? sec.accepted_sentences : [])
        : (Array.isArray(sec.accepted_expressions) ? sec.accepted_expressions : []);
      byImg[k] = {
        question_code: String(r.question_code || ""),
        image_url: String(pub.image_url || ""),
        acceptedRef,
        stored: acceptedRef[0]?.sentence || "",
      };
    }

    const isAdv = difficulty === "advanced";

    // 각 이미지 batch1 판정(A/B/D/E[/F]) 병렬 실행
    const batch1Out = await Promise.all(imageKeys.map(async (imgKey, i) => {
      const rec = byImg[imgKey];
      if (!rec) return { imgKey, status: "no_record" };
      const A = rec.stored;
      const Braw = toPolite(A);
      const B = Braw && Braw !== A ? Braw : "";
      const D = OFFSCENE[i % OFFSCENE.length];
      const E = firstNoun(A);
      // A(exact)는 B 판정을 오염시키지 않도록 배치에서 제외한다.
      // B/A/D/E/F 각각 독립 판정: priorMeaningKeys=[] 로 B가 A와 중복으로 몰리지 않게 한다.
      const sents: string[] = [];
      let bIdx = -1, dIdx = -1, eIdx = -1, fIdx = -1;
      if (B) { bIdx = sents.length; sents.push(B); }
      dIdx = sents.length; sents.push(D);
      eIdx = sents.length; sents.push(E);
      if (isAdv) { fIdx = sents.length; sents.push(VAGUE_LONG); }
      const r1 = await judgeSceneSemantic({ base44, imageUrl: rec.image_url, acceptedRef: rec.acceptedRef, sentences: sents, priorMeaningKeys: [], difficulty: difficulty as any });
      return { imgKey, rec, A, B, D, E, bIdx, dIdx, eIdx, fIdx, r1 };
    }));

    // batch2: C(duplicate of B, prior=B key) 병렬
    const batch2Out = await Promise.all(batch1Out.map(async (o: any) => {
      if (o.status === "no_record") return null;
      const bRes = o.bIdx >= 0 ? o.r1[o.bIdx] : null;
      if (!o.B || !bRes || !bRes.meaning_key) return null;
      const r2 = await judgeSceneSemantic({ base44, imageUrl: o.rec.image_url, acceptedRef: o.rec.acceptedRef, sentences: [o.B], priorMeaningKeys: [bRes.meaning_key], difficulty: difficulty as any });
      return r2[0];
    }));

    const results = batch1Out.map((o: any, i: number) => {
      if (o.status === "no_record") return { image_key: o.imgKey, status: "no_record", errors: [], needs_review: false };
      const bRes = o.bIdx >= 0 ? o.r1[o.bIdx] : null;
      const dRes = o.r1[o.dIdx];
      const eRes = o.r1[o.eIdx];
      const fRes = o.fIdx >= 0 ? o.r1[o.fIdx] : null;
      const cRes = batch2Out[i];

      const errors: string[] = [];
      // A는 exact 매칭(0 AI). 신뢰하고 별도 플래그만 기록(레코드에 stored가 있으면 exact 통과 가정).
      if (o.B) { if (!bRes) errors.push("B_no_result"); else if (!bRes.accepted) errors.push("B_false_negative"); }
      else errors.push("B_untested_exact_only");
      if (cRes) { if (cRes.accepted) errors.push("C_duplicate_miss"); else if (!cRes.duplicate) errors.push("C_not_marked_duplicate"); }
      else errors.push("C_untested");
      if (dRes) { if (dRes.accepted) errors.push("D_false_positive"); }
      else errors.push("D_no_result");
      if (eRes) { if (eRes.accepted) errors.push("E_false_positive"); }
      else errors.push("E_no_result");
      if (isAdv && fRes) {
        if (fRes.accepted && (fRes.detail_level || 0) >= 3) errors.push("F_detail_inflated");
      }

      const realErrors = errors.filter((e) => !e.includes("untested") && e !== "B_untested_exact_only");
      return {
        image_key: o.imgKey,
        question_code: o.rec.question_code,
        A: o.A ? { accepted: true, source: "exact_trusted" } : null,
        B: bRes ? { accepted: bRes.accepted, source: bRes.source, meaning_key: bRes.meaning_key, scene_match: bRes.scene_match, natural_korean: bRes.natural_korean, duplicate: bRes.duplicate } : (o.B ? null : "untested"),
        C: cRes ? { accepted: cRes.accepted, duplicate: cRes.duplicate, meaning_key: cRes.meaning_key } : null,
        D: dRes ? { accepted: dRes.accepted, scene_match: dRes.scene_match } : null,
        E: eRes ? { accepted: eRes.accepted, natural_korean: eRes.natural_korean } : null,
        F: isAdv && fRes ? { accepted: fRes.accepted, detail_level: fRes.detail_level } : undefined,
        errors,
        needs_review: realErrors.length > 0,
      };
    });

    return json({ ok: true, difficulty, count: results.length, results });
  } catch (e) {
    return json({ ok: false, error: "internal_error", message: e instanceof Error ? e.message : "unknown" }, 500);
  }
}
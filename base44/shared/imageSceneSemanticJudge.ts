/**
 * image_word_typing intermediate/advanced 의미판정 공유 단일 원본 (서버 전용).
 *
 * V5_SENTENCE_INSTANT_JUDGE: 런타임 LLM/Vision/InvokeLLM = 0회.
 * - STEP 1: deterministic exact/alias 매칭 → 의미그룹 확정(즉시).
 * - STEP 1.5: 이전 승인 문장과 핵심 동사+객체 일치 → duplicate 확정(즉시).
 * - STEP 2: deterministic 의미그룹 개념 매칭(imageSceneMeaningGroups) → 확정(즉시).
 *   한국어 활용형 정규화 + 동의어 통합 + scene_facts 어휘 주입.
 * - 미확정(ambiguous) → 오답 처리. LLM/Vision 절대 미호출.
 * - meaning_key = 그룹 id. duplicate는 priorKeys(+이미 승인 key) 기준(실시간·재채점 동일).
 *
 * - beginner image_word_typing에는 사용하지 않는다. 다른 게임에 영향 없음.
 */
import {
  judgeDeterministic,
  type PriorSentence,
  type SemanticResult,
} from "./imageSceneMeaningGroups.ts";

export type { SemanticResult } from "./imageSceneMeaningGroups.ts";

/**
 * 1개 이상 문장 의미판정. 실시간(1문장+priorKeys)·재채점(3문장) 동일 계약.
 * 전부 결정론ic으로 즉시 확정되며, ambiguous 문장은 오답 처리된다(AI 미호출).
 */
export async function judgeSceneSemantic(opts: {
  base44: any;
  imageUrl: string;
  acceptedRef: any[];
  sentences: string[];
  priorMeaningKeys: string[];
  priorSentences?: PriorSentence[];
  difficulty: "intermediate" | "advanced";
  sceneFacts?: any[];
}): Promise<SemanticResult[]> {
  const { acceptedRef, sentences, priorMeaningKeys, difficulty } = opts;
  const sceneFacts = Array.isArray(opts.sceneFacts) ? opts.sceneFacts : [];
  const results: SemanticResult[] = new Array(sentences.length);
  const accKeys: string[] = [...priorMeaningKeys];
  const accSentences: PriorSentence[] = Array.isArray(opts.priorSentences) ? [...opts.priorSentences] : [];

  // 결정론ic 판정 — 미확정(ambiguous)은 즉시 오답 처리(LLM/Vision 0회).
  sentences.forEach((s, idx) => {
    const v = judgeDeterministic({ input: s, acceptedRef, priorKeys: accKeys, priorSentences: accSentences, difficulty, sceneFacts });
    if (v.decided && v.result) {
      results[idx] = v.result;
      if (v.result.accepted && v.result.meaning_key) {
        accKeys.push(v.result.meaning_key);
        accSentences.push({ sentence: s, meaningKey: v.result.meaning_key });
      }
    } else {
      results[idx] = {
        scene_match: false,
        natural_korean: false,
        meaning_key: null,
        duplicate: false,
        detail_level: 0,
        accepted: false,
        source: "error",
        matched_fact_keys: [],
        needs_vision: false,
      };
    }
  });

  return results;
}
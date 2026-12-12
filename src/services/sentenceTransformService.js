import { base44 } from "@/api/base44Client";

/**
 * 문장 변신(sentence_transform) 출제 서비스.
 * getSentenceTransformSets Backend에서 활성 배치의 문장 세트 중 서로 다른 10개를 받아온다.
 * 실패 시에도 게임 화면이 깨지지 않도록 ok:false 객체로 반환한다.
 */
export async function fetchSentenceTransformSets({ difficulty }) {
  try {
    const response = await base44.functions.invoke("getSentenceTransformSets", { difficulty });
    return response?.data ?? response;
  } catch {
    return { ok: false, error: "load_failed" };
  }
}
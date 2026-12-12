import { base44 } from "@/api/base44Client";

/**
 * 이미지 단어 찾기 AI 분석 Backend Function 호출.
 * base44.functions.invoke는 Axios 응답을 반환하므로 data를 언래핑한다.
 */
export async function analyzeImageForWords(payload) {
  const res = await base44.functions.invoke("analyzeImageForWords", payload);
  return res?.data ?? res;
}
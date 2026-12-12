import { base44 } from "@/api/base44Client";

/**
 * 동사 타이핑 한국어 초급 샘플 Import 백엔드 함수 호출.
 * - dryRun=true: 읽기 전용 미리보기(Entity 쓰기 없음)
 * - dryRun=false: 실제 Import(관리자만, 확인 모달 후 호출)
 */
export async function importVerbTypingSample(payload) {
  return await base44.functions.invoke("importVerbTypingSample", payload);
}
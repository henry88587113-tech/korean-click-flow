/**
 * 학생증 자격 엔진 클라이언트 호환 re-export.
 * 실제 로직은 base44/shared/studentCardEligibility.ts 에 위치한다.
 * 클라이언트 훅과 Backend Function이 동일 단일 원본을 사용한다.
 */
export {
  STUDENT_CARD_CONFIG,
  computeStudentCardEligibility,
} from "../../base44/shared/studentCardEligibility";
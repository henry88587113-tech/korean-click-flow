/**
 * 수료증 공용 유틸 클라이언트 호환 re-export.
 * 실제 로직은 base44/shared/certificateUtils.ts 에 위치한다.
 */
export {
  CERTIFICATE_DESIGN_VERSION,
  generateVerificationCode,
  generateCertificateNumber,
  evaluateCertificateConditions,
  maskName,
  DEFAULT_CERTIFICATE_COORDINATES,
  resolveCoordinates,
  deriveGrade,
  isTemplateUsable,
} from "../../base44/shared/certificateUtils";
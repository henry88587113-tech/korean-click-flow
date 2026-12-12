/**
 * 학생증 사진 미세 조정값 검증·정규화 (B-5I).
 * 클라이언트가 보낸 photo_transform_json(JSON 문자열 또는 객체)을
 * parse → validate → normalize → canonical JSON 직렬화로 안전하게 변환한다.
 * 어떤 입력이든 항상 {x,y,scale,rotate} 객체를 반환한다(기본값 폴백).
 */

export const PHOTO_TRANSFORM_LIMITS = {
  X_MIN: -300,
  X_MAX: 300,
  Y_MIN: -300,
  Y_MAX: 300,
  SCALE_MIN: 0.5,
  SCALE_MAX: 3.0,
  ROTATE_MIN: -180,
  ROTATE_MAX: 180,
};

export function defaultPhotoTransform() {
  return { x: 0, y: 0, scale: 1, rotate: 0 };
}

/**
 * raw: JSON 문자열 또는 객체(또는 undefined/null/빈값).
 * 하나라도 규칙 위반하면 전체를 기본값으로 normalize한다(부분 수용 금지).
 */
export function normalizePhotoTransform(raw) {
  const DEFAULT = defaultPhotoTransform();
  let obj = raw;
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (!s) return DEFAULT;
    try {
      obj = JSON.parse(s);
    } catch {
      return DEFAULT; // invalid JSON
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return DEFAULT;

  const isOk = (v, min, max) =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  const L = PHOTO_TRANSFORM_LIMITS;
  const ok =
    isOk(obj.x, L.X_MIN, L.X_MAX) &&
    isOk(obj.y, L.Y_MIN, L.Y_MAX) &&
    isOk(obj.scale, L.SCALE_MIN, L.SCALE_MAX) &&
    isOk(obj.rotate, L.ROTATE_MIN, L.ROTATE_MAX);
  if (!ok) return DEFAULT; // NaN/Infinity/문자열 숫자/범위 초과/키 누락

  return { x: obj.x, y: obj.y, scale: obj.scale, rotate: obj.rotate };
}

/**
 * DB 저장용 canonical JSON 문자열(기본값 포함). raw가 유효하지 않으면 기본값 문자열.
 */
export function photoTransformJsonForSave(raw) {
  return JSON.stringify(normalizePhotoTransform(raw));
}
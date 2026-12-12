/**
 * 학생증 사진 미세 조정값 안전 파서(프론트엔드용).
 * StudentCard.photo_transform_json을 렌더러 photoTransform props로 변환.
 * undefined / null / "" / invalid JSON / 범위 초과 → 기본값 {x:0,y:0,scale:1,rotate:0}.
 */

const LIMITS = {
  X_MIN: -300, X_MAX: 300,
  Y_MIN: -300, Y_MAX: 300,
  SCALE_MIN: 0.5, SCALE_MAX: 3.0,
  ROTATE_MIN: -180, ROTATE_MAX: 180,
};

export function parsePhotoTransform(value) {
  const DEFAULT = { x: 0, y: 0, scale: 1, rotate: 0 };
  let obj = value;
  if (typeof value === "string") {
    const s = value.trim();
    if (!s) return DEFAULT;
    try {
      obj = JSON.parse(s);
    } catch {
      return DEFAULT;
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return DEFAULT;
  const isOk = (v, min, max) =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  const ok =
    isOk(obj.x, LIMITS.X_MIN, LIMITS.X_MAX) &&
    isOk(obj.y, LIMITS.Y_MIN, LIMITS.Y_MAX) &&
    isOk(obj.scale, LIMITS.SCALE_MIN, LIMITS.SCALE_MAX) &&
    isOk(obj.rotate, LIMITS.ROTATE_MIN, LIMITS.ROTATE_MAX);
  if (!ok) return DEFAULT;
  return { x: obj.x, y: obj.y, scale: obj.scale, rotate: obj.rotate };
}

/**
 * StudentCardTemplate.layout_json 안전 파서(프론트엔드용).
 * 유효한 객체만 반환하고, 없음/빈 값/invalid JSON/배열이면 null(렌더러 기본 레이아웃 사용).
 */
export function parseTemplateLayout(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const obj = JSON.parse(value);
    return obj && typeof obj === "object" && !Array.isArray(obj) ? obj : null;
  } catch {
    return null;
  }
}
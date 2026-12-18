/**
 * profilePhoto.js — 프로필 사진을 브라우저(Canvas)에서 가볍게 압축·리사이즈한다.
 *
 * 왜 필요한가
 *  · 말문클릭은 Firebase Storage 대신 파일을 Data URL 로 바꿔 Firestore(UserProfile)에 저장한다.
 *  · base44Client.UploadFile 은 720KB 를 넘는 파일을 거부한다(Firestore 문서 1MiB 한도 보호).
 *  · 폰 카메라 원본 사진은 3~20MB라 그대로 올리면 언제나 실패한다("프로필 사진 업로드에 실패했습니다").
 * 그래서 긴 변 최대 512px JPEG(품질 0.85)로 자동 압축한 뒤 올린다. 결과는 보통 20~120KB.
 */

export const MAX_PROFILE_PHOTO_INPUT_BYTES = 20 * 1024 * 1024; // 원본 사진 허용 최대 20MB
export const PROFILE_PHOTO_MAX_DIM = 512; // 긴 변 최대 512px
export const PROFILE_PHOTO_QUALITY = 0.85;
export const PROFILE_PHOTO_TARGET_BYTES = 450 * 1024; // 압축 결과 목표(UploadFile 720KB 한도에 여유)

/** data URL 의 원본 바이트 수(대략) */
export function dataUrlBytes(dataUrl) {
  const s = String(dataUrl || "");
  const i = s.indexOf(",");
  if (i < 0) return 0;
  return Math.floor((s.length - i - 1) * 3 / 4);
}

export function isImageFile(file) {
  if (!file) return false;
  if (file.type && /^image\//i.test(file.type)) return true;
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name || "");
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    let url = "";
    try {
      url = URL.createObjectURL(file);
    } catch {
      reject(new Error("image_decode_failed"));
      return;
    }
    const img = new Image();
    img.onload = () => {
      try { URL.revokeObjectURL(url); } catch { /* noop */ }
      resolve(img);
    };
    img.onerror = () => {
      try { URL.revokeObjectURL(url); } catch { /* noop */ }
      reject(new Error("image_decode_failed"));
    };
    img.src = url;
  });
}

/**
 * 파일 → { dataUrl, width, height, bytes, quality }
 * 긴 변을 maxDim 이하로 줄이고, 결과가 targetBytes 를 넘으면 품질·크기를 단계적으로 더 낮춘다.
 */
export async function compressProfilePhoto(
  file,
  {
    maxDim = PROFILE_PHOTO_MAX_DIM,
    quality = PROFILE_PHOTO_QUALITY,
    targetBytes = PROFILE_PHOTO_TARGET_BYTES,
  } = {}
) {
  if (!file) throw new Error("no_file");
  if (!isImageFile(file)) throw new Error("not_image");
  const img = await loadImageFromFile(file);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error("image_decode_failed");

  let dim = Math.max(1, Math.min(maxDim, Math.max(w, h)));
  let q = quality;
  let dataUrl = "";
  let cw = w;
  let ch = h;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const scale = Math.min(1, dim / Math.max(w, h));
    cw = Math.max(1, Math.round(w * scale));
    ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas_failed");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // 투명 PNG → JPEG 변환 시 배경이 검게 나오지 않도록 흰색을 깐다.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    dataUrl = canvas.toDataURL("image/jpeg", q);
    const bytes = dataUrlBytes(dataUrl);
    if (bytes <= targetBytes) {
      return { dataUrl, width: cw, height: ch, bytes, quality: q };
    }
    if (q > 0.6) q = Math.max(0.55, q - 0.12);
    else dim = Math.max(128, Math.round(dim * 0.8));
  }
  const bytes = dataUrlBytes(dataUrl);
  return { dataUrl, width: cw, height: ch, bytes, quality: q };
}

/** 압축 결과를 UploadFile 이 받는 File 객체로 돌려준다. */
export async function compressProfilePhotoFile(file, opts) {
  const { dataUrl, width, height, bytes, quality } = await compressProfilePhoto(file, opts);
  const [head, b64] = String(dataUrl).split(",");
  const mime = /data:([^;]+)/.exec(head || "")?.[1] || "image/jpeg";
  const bin = atob(b64 || "");
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  const out = new File([arr], "profile.jpg", { type: mime });
  return { file: out, width, height, bytes, quality };
}

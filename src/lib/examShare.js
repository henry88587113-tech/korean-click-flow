// 시험 공유 — 공유 대상은 항상 말문클릭 시험 소개 페이지다(Heyzine 주소 직접 공유 금지).
// 카카오 JavaScript 키가 설정되어 있으면 공식 카카오 공유, 없으면 URL 복사 / 기기 기본 공유를 사용한다.

const VISITOR_KEY = "malmoonclick_exam_visitor_key";
const KAKAO_SDK_SRC = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.2/kakao.min.js";

export function buildExamIntroPath(examId) {
  return `/korean-exams/${examId}/intro`;
}

export function buildExamIntroUrl(examId) {
  if (typeof window === "undefined") return buildExamIntroPath(examId);
  return `${window.location.origin}${buildExamIntroPath(examId)}`;
}

/** 공유 문구: 시험명·문항 수·무료 연습시험 안내 (표지는 호출부에서 실제 표지 URL 전달) */
export function buildExamSharePayload(exam, coverUrl = "", url) {
  const round = exam?.round_label ? ` ${exam.round_label}` : "";
  const count = exam?.question_count ? `${exam.question_count}문항` : "";
  const free = "말문클릭 무료 연습시험으로 실력을 확인해 보세요.";
  const description = [count, free].filter(Boolean).join(" · ");
  return {
    title: `[말문클릭] ${exam?.title || "한국어 시험"}${round}`,
    description,
    imageUrl: coverUrl || "",
    link: url || buildExamIntroUrl(exam?.id),
  };
}

/** 익명 방문 키(중복 집계 방지용, 개인정보 아님) */
export function getVisitorKey() {
  if (typeof window === "undefined") return "";
  try {
    let key = window.localStorage.getItem(VISITOR_KEY);
    if (!key) {
      key = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(VISITOR_KEY, key);
    }
    return key;
  } catch {
    return "";
  }
}

export function isNativeShareAvailable() {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

export async function copyToClipboard(text) {
  if (navigator?.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  // 클립보드 API를 쓸 수 없는 브라우저(비HTTPS 등) 대체 경로
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(area);
  return ok;
}

export async function shareNative(payload) {
  await navigator.share({
    title: payload.title,
    text: payload.description,
    url: payload.link,
  });
  return true;
}

// 카카오 SDK는 설정된 경우에만 동적으로 불러온다(미설정 시 네트워크 요청 없음).
let kakaoLoading = null;

export async function loadKakaoSdk(jsKey) {
  if (typeof window === "undefined" || !jsKey) return null;
  if (window.Kakao?.isInitialized?.()) return window.Kakao;
  if (!kakaoLoading) {
    kakaoLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = KAKAO_SDK_SRC;
      script.async = true;
      script.onload = () => resolve(window.Kakao || null);
      script.onerror = () => reject(new Error("kakao_sdk_load_failed"));
      document.head.appendChild(script);
    });
  }
  const kakao = await kakaoLoading.catch(() => null);
  if (!kakao) return null;
  try {
    if (!kakao.isInitialized()) kakao.init(jsKey);
  } catch {
    return null;
  }
  return kakao;
}

export async function shareViaKakao(payload) {
  const link = { mobileWebUrl: payload.link, webUrl: payload.link };
  window.Kakao.Share.sendDefault({
    objectType: "feed",
    content: {
      title: payload.title,
      description: payload.description,
      imageUrl: payload.imageUrl,
      link,
    },
    buttons: [{ title: "시험 보러 가기", link }],
  });
  return true;
}
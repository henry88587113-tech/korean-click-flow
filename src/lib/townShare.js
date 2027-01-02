/**
 * townShare.js — 📤 미니 서울 (Mini Seoul) 공유 버튼 도우미 (v2.3.2 · 2027-01-02 · ₩0)
 *
 * 성헌님 제보("미니서울 앱은 공유버튼이 없어") → /town 상단 바에 초간단 [📤 공유] 버튼 1개.
 *
 *  · 공유 주소는 언제나 라이브 단독 앱 주소: https://malmoonclick.com/mini-seoul/?from=town_share
 *    — /mini-seoul/ 은 첫 진입 때 ?from=town_share 를 그대로 둔 채 #/town 으로 이어 열린다(gen-mini-seoul-entry.mjs).
 *    — ?from=town_share 는 fromTag.js 가 90일 기억하고 방문·활동 문서의 from 필드에 남는다(받은 친구가 어디서 왔는지 알 수 있다).
 *  · 문구·버튼 이름·토스트는 앱 UI 언어(한국어 / 영어)를 자동으로 따른다.
 *  · 지원 기기(Android·iOS·공유 시트): navigator.share 로 OS 공유 창을 바로 연다.
 *  · 미지원(PC 등) 또는 취소가 아닌 실패: navigator.clipboard.writeText → execCommand('copy') 폴백으로 복사.
 *  · 서버 호출 0 · 유료 API 0 · 개인정보 0 · 새 전역 없음.
 */

export const TOWN_SHARE_URL = "https://malmoonclick.com/mini-seoul/?from=town_share";

/** 공유 문구 (한·영 UI 언어 자동 반영) */
export const TOWN_SHARE_TEXT = {
  ko: "귀여운 서울 마을 걸어 다니며 한국어 배우는 미니 서울! 나랑 같이 놀자 🇰🇷🍚",
  en: "Explore Mini Seoul & learn real Korean by walking around Ikseondong, Hongdae & Gyeongbokgung! 🇰🇷🍚",
};

/** 공유 시트 제목 */
export const TOWN_SHARE_TITLE = {
  ko: "미니 서울 (Mini Seoul) · 말문클릭",
  en: "Mini Seoul · MalmunClick",
};

/** 버튼 이름 (아이콘 📤 는 버튼에서 따로 그린다) */
export const TOWN_SHARE_LABEL = {
  ko: "공유",
  en: "Share",
};

/** 버튼 접근성 이름 */
export const TOWN_SHARE_ARIA = {
  ko: "미니 서울 친구에게 공유하기",
  en: "Share Mini Seoul with a friend",
};

/** 결과 토스트 — shared | copied | failed (cancelled 는 토스트 없음) */
export const TOWN_SHARE_TOAST = {
  copied: {
    ko: "링크가 복사됐어요! 친구에게 붙여넣기 하세요",
    en: "Link copied! Share it with a friend",
  },
  shared: {
    ko: "공유했어요! 💌",
    en: "Shared! 💌",
  },
  failed: {
    ko: "주소를 복사하지 못했어요. 주소창의 링크를 복사해 주세요.",
    en: "Couldn't copy the link. Please copy the address bar URL instead.",
  },
};

/** 앱 UI 언어 코드 → 'ko' | 'en' (그 밖의 언어는 한국어 문구를 쓴다) */
export function shareLangOf(lang) {
  return /^en/i.test(String(lang || "")) ? "en" : "ko";
}

/** 공유에 넘길 값 — { lang, title, text, url } */
export function townSharePayload(lang, url = TOWN_SHARE_URL) {
  const l = shareLangOf(lang);
  return {
    lang: l,
    title: TOWN_SHARE_TITLE[l],
    text: TOWN_SHARE_TEXT[l],
    url: url || TOWN_SHARE_URL,
  };
}

export function townShareLabel(lang) {
  return TOWN_SHARE_LABEL[shareLangOf(lang)];
}

export function townShareAria(lang) {
  return TOWN_SHARE_ARIA[shareLangOf(lang)];
}

export function townShareToast(kind, lang) {
  const row = TOWN_SHARE_TOAST[kind];
  return row ? row[shareLangOf(lang)] : "";
}

/** 클립보드 복사 — navigator.clipboard.writeText 실패·미지원이면 execCommand('copy') 로 한 번 더 */
async function copyText(text, nav, doc) {
  try {
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
      await nav.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 아래 예비 방법으로 넘어간다 */
  }
  try {
    if (!doc || typeof doc.createElement !== "function" || !doc.body) return false;
    const area = doc.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.left = "0";
    area.style.opacity = "0";
    doc.body.appendChild(area);
    area.focus?.();
    area.select?.();
    let ok = false;
    try {
      ok = typeof doc.execCommand === "function" ? doc.execCommand("copy") : false;
    } catch {
      ok = false;
    }
    doc.body.removeChild(area);
    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * 공유 실행 — 돌려주는 값: "shared" | "copied" | "cancelled" | "failed"
 *  · env 는 테스트용 주입구({ navigator, document }) — 없으면 브라우저 전역을 쓴다.
 */
export async function shareTown(lang, env = {}) {
  const payload = townSharePayload(lang);
  const nav = env.navigator !== undefined ? env.navigator : typeof navigator !== "undefined" ? navigator : null;
  const doc = env.document !== undefined ? env.document : typeof document !== "undefined" ? document : null;

  if (nav && typeof nav.share === "function") {
    try {
      await nav.share({ title: payload.title, text: payload.text, url: payload.url });
      return "shared";
    } catch (err) {
      // 사용자가 공유 창을 그냥 닫은 경우(취소)는 실패가 아니다 — 복사 토스트를 띄우지 않는다
      if (err && err.name === "AbortError") return "cancelled";
      /* 공유 시트를 못 열면 복사로 대체 */
    }
  }
  return (await copyText(payload.url, nav, doc)) ? "copied" : "failed";
}

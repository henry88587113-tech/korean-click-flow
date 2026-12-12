/**
 * 게임 입력창 포커스/스크롤 공용 헬퍼.
 * 각 게임 러너에서 requestAnimationFrame/scrollIntoView 임시 코드를 반복하지 않도록 한다.
 */

/**
 * 렌더 완료 후 입력창에 포커스를 안전하게 돌린다.
 * - ref가 없거나 컴포넌트가 언마운트된 경우 무시한다.
 * - 게임 종료/결과/시간초과/판정 중에는 호출하지 않는다(호출 측에서 제어).
 */
export function scheduleInputFocus(ref, options = {}) {
  if (typeof window === "undefined" || !ref) return;
  const { preventScroll = false, delayFrames = 1 } = options;

  const run = (remaining) => {
    requestAnimationFrame(() => {
      if (remaining > 1) {
        run(remaining - 1);
        return;
      }
      const el = ref && ref.current;
      if (!el || typeof el.focus !== "function") return;
      try {
        el.focus({ preventScroll });
      } catch {
        try {
          el.focus();
        } catch {
          /* 포커스 실패는 무시 */
        }
      }
    });
  };

  run(Math.max(1, Number(delayFrames) || 1));
}

/**
 * 모바일에서만 게임 콘텐츠를 화면 상단으로 스크롤한다.
 * - 데스크톱(pointer: fine)에서는 실행하지 않아 레이아웃에 영향이 없다.
 * - 매 키 입력마다가 아니라 입력창 최초 focus / 다음 문제 / 다음 이미지 이동 시에만 호출한다.
 * - scroll-margin-top은 CSS(sg-scroll-top 클래스)로 12px 확보한다.
 */
export function scrollGameContentIntoView(ref) {
  if (typeof window === "undefined" || !ref) return;
  const isCoarse =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  if (!isCoarse) return;
  requestAnimationFrame(() => {
    const el = ref && ref.current;
    if (el && typeof el.scrollIntoView === "function") {
      try {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch {
        /* 스크롤 실패는 무시 */
      }
    }
  });
}

/**
 * 모바일 키보드가 열린 상태에서도 문제 카드 상단을 visual viewport 상단에 맞춘다.
 * scrollIntoView만으로는 모바일 브라우저 주소창/키보드 보정 때문에 상단이 잘릴 수 있어
 * element.getBoundingClientRect + visualViewport.offsetTop 기반으로 window.scrollTo를 사용한다.
 */
export function scrollGameContentToVisualTop(ref, options = {}) {
  if (typeof window === "undefined" || !ref) return;
  const isCoarse =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  if (!isCoarse) return;

  const { topGap = 8, delayFrames = 1 } = options;
  const run = (remaining) => {
    requestAnimationFrame(() => {
      if (remaining > 1) {
        run(remaining - 1);
        return;
      }
      const el = ref && ref.current;
      if (!el || typeof el.getBoundingClientRect !== "function") return;
      try {
        const rect = el.getBoundingClientRect();
        const viewportOffset = Number(window.visualViewport?.offsetTop || 0);
        const targetTop = Math.max(0, window.scrollY + rect.top - viewportOffset - topGap);
        window.scrollTo({ top: targetTop, left: 0, behavior: "auto" });
      } catch {
        try {
          el.scrollIntoView({ behavior: "auto", block: "start" });
        } catch {
          /* 스크롤 실패는 무시 */
        }
      }
    });
  };

  run(Math.max(1, Number(delayFrames) || 1));
}

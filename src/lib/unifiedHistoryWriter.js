// 🌐 통합 학생 이력(student_history · playon-academy) 쓰기 보조 — ₩0 · append 전용
//
// 왜 필요한가:
//  · 말문클릭(malmoonclick.com) · 영고(younggo.kr) 커스텀 도메인에서는 playon-academy API 키의 HTTP referrer 제한 때문에
//    identitytoolkit 익명 토큰(signUp)이 403 을 돌려줘 Firestore(student_history)에 직접 쓸 수 없다.
//    (통합 이력 공통 한계 · github.io 출처에서만 직접 쓰기 성공)
//  · 같은 문서를 쓸 수 있는 github.io 출처(허용 referrer · 3D 월드가 서비스 중)의 lingo-writer.html 에
//    postMessage 로 기록을 부탁해 대신 써 달라고 한다.
//    · 우리 도메인(malmoonclick.com · younggo.kr · 로컬 테스트)에서 온 메시지만 받고, 돌려주는 건 ok(불리언) 뿐이다.
//    · 같은 sess.id 는 addToStudent 가 중복으로 넣지 않으므로, 직접 쓰기와 겹쳐도 두 번 쌓이지 않는다.
//  · 실패해도 절대 throw 하지 않는다 (게임 흐름 보호).
const WRITER_URL = "https://henry88587113-tech.github.io/malmun-3d-town/lingo-writer.html";
const WRITER_ORIGIN = "https://henry88587113-tech.github.io";

let writerFrame = null;
let writerLoaded = false;
let writerSeq = 0;
const writerWaiters = [];
let writerBound = false;

function bindWriterMessages() {
  if (writerBound || typeof window === "undefined") return;
  writerBound = true;
  window.addEventListener("message", (e) => {
    try {
      if (!writerFrame || e.source !== writerFrame.contentWindow) return;
      const d = e.data;
      if (!d || typeof d !== "object" || d.type !== "LINGO_HISTORY_WRITE_RESULT") return;
      const hit = writerWaiters.filter((w) => w.id === d.id);
      for (const w of hit) w.resolve(!!d.ok);
    } catch (_) { /* 무시 */ }
  });
}

/**
 * @param {string} key 학생 통합 이력 키 (uh_key_v1 · e_… / c_…)
 * @param {object} payload { id, site, game, at, minutes, score, total, accuracy, wrongItems }
 * @returns {Promise<boolean>} 대신 쓰기 성공 여부
 */
export function writeUnifiedViaWriter(key, payload) {
  return new Promise((resolve) => {
    try {
      if (!key || !payload || typeof window === "undefined") return resolve(false);
      bindWriterMessages();
      if (!writerFrame) {
        const f = document.createElement("iframe");
        f.src = WRITER_URL;
        f.title = "lingo-history-writer";
        f.setAttribute("aria-hidden", "true");
        f.tabIndex = -1;
        f.style.cssText = "position:fixed;left:-9999px;top:0;width:4px;height:4px;border:0;opacity:0;pointer-events:none";
        f.addEventListener("load", () => { writerLoaded = true; });
        document.body.appendChild(f);
        writerFrame = f;
      }
      const id = ++writerSeq;
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        for (let i = writerWaiters.length - 1; i >= 0; i -= 1) { if (writerWaiters[i].id === id) writerWaiters.splice(i, 1); }
        resolve(!!ok);
      };
      const timer = setTimeout(() => finish(false), 8000);
      writerWaiters.push({ id, resolve: (ok) => { clearTimeout(timer); finish(ok); } });
      const send = () => {
        try {
          writerFrame.contentWindow.postMessage({ type: "LINGO_HISTORY_WRITE", id, key, payload }, WRITER_ORIGIN);
        } catch (_) { clearTimeout(timer); finish(false); }
      };
      if (writerLoaded) send();
      else writerFrame.addEventListener("load", send, { once: true });
    } catch (_) { resolve(false); }
  });
}

export const UNIFIED_WRITER_URL = WRITER_URL;

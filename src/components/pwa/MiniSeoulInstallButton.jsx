import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// 📲 미니 서울 (Mini Seoul) 전용 [앱 설치] 버튼 (v1.3.0 · 2027-01-02 · ₩0)
//   · Android Chrome: beforeinstallprompt 를 잡아 두었다가 버튼을 누르면 네이티브 설치창을 띄운다
//     (단독 앱 매니페스트 /mini-seoul/manifest.json — start_url·scope "/mini-seoul/" · display standalone)
//   · iOS Safari: 공유(⬆️) → 홈 화면에 추가 → 추가 안내 모달
//   · 그 밖(인앱 브라우저·PC·이미 설치됨)은 같은 모달로 한 눈에 보이는 3단계 안내를 띄운다
//   · /mini-seoul/ 로 열었을 때는 그 문서의 매니페스트(미니 서울)로 설치되고,
//     malmoonclick.com/ 에서 눌렀을 때는 말문클릭 앱 설치창이 뜨며, 미니 서울만 따로 설치할 주소를 함께 알려 준다.
//   · 외부 라이브러리 0 · 서버 호출 0 · 이미지 0

const STANDALONE_QUERY = "(display-mode: standalone)";

function readStandalone() {
  try {
    if (typeof window === "undefined") return false;
    if (window.navigator && window.navigator.standalone === true) return true;
    return Boolean(window.matchMedia && window.matchMedia(STANDALONE_QUERY).matches);
  } catch {
    return false;
  }
}

function isIOS() {
  try {
    const ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  } catch {
    return false;
  }
}

function isInApp() {
  try {
    const ua = navigator.userAgent || "";
    return /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Messenger|Line\/|DaumApps|everytime|Twitter|Snapchat|TikTok|musical_ly|BAND/i.test(ua);
  } catch {
    return false;
  }
}

export function miniSeoulAppUrl() {
  try {
    if (typeof window === "undefined") return "/mini-seoul/";
    const base = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.BASE_URL) || "/";
    return new URL(`${String(base).replace(/\/$/, "")}/mini-seoul/`, window.location.origin).href;
  } catch {
    return "/mini-seoul/";
  }
}

export function miniSeoulInstallState() {
  return { standalone: readStandalone(), ios: isIOS(), inApp: isInApp() };
}

export default function MiniSeoulInstallButton({ className = "" }) {
  const [deferred, setDeferred] = useState(null);
  const [standalone, setStandalone] = useState(false);
  const [modal, setModal] = useState(null); // null | 'ios' | 'android' | 'other' | 'installed' | 'installing' | 'opened'

  useEffect(() => {
    setStandalone(readStandalone());
    const onPrompt = (e) => {
      try {
        e.preventDefault();
      } catch {
        /* noop */
      }
      setDeferred(e);
    };
    const onInstalled = () => {
      setDeferred(null);
      setModal("installed");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    let mq = null;
    try {
      mq = window.matchMedia && window.matchMedia(STANDALONE_QUERY);
    } catch {
      mq = null;
    }
    const onMq = (ev) => {
      if (ev && ev.matches) setStandalone(true);
    };
    if (mq && mq.addEventListener) mq.addEventListener("change", onMq);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (mq && mq.removeEventListener) mq.removeEventListener("change", onMq);
    };
  }, []);

  useEffect(() => {
    if (!modal) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setModal(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal]);

  const onInstall = () => {
    if (readStandalone()) {
      setModal("installed");
      return;
    }
    if (deferred) {
      const dp = deferred;
      setDeferred(null);
      try {
        dp.prompt();
        const choice = dp.userChoice;
        if (choice && choice.then) {
          choice.then((r) => {
            if (r && r.outcome === "accepted") setModal("installing");
            else setModal(isIOS() ? "ios" : "android");
          });
        } else {
          setModal("installed");
        }
      } catch {
        setModal(isIOS() ? "ios" : "android");
      }
      return;
    }
    if (isIOS()) {
      setModal("ios");
      return;
    }
    if (/Android/i.test(navigator.userAgent || "")) {
      setModal("android");
      return;
    }
    setModal("other");
  };

  const modalTitle =
    modal === "ios"
      ? "📲 아이폰 홈 화면에 미니 서울 추가하기"
      : modal === "android"
        ? "📲 미니 서울 앱 설치하기"
        : modal === "other"
          ? "📲 미니 서울 앱 설치하기"
          : modal === "installed"
            ? "✅ 설치 완료!"
            : modal === "installing"
              ? "📲 앱을 설치 중입니다..."
              : modal === "opened"
                ? "🌐 미니 서울 주소"
                : "";

  const steps =
    modal === "ios"
      ? ["Safari 아래쪽 공유 버튼을 누르세요.", "목록에서 「홈 화면에 추가」를 누르세요.", "오른쪽 위 「추가」를 누르면 홈 화면에 미니 서울 앱 아이콘이 생깁니다."]
      : modal === "android"
        ? ["Chrome 오른쪽 위 점 세 개를 누르세요.", "「앱 설치」 또는 「홈 화면에 추가」를 누르세요.", "「설치」를 누르면 홈 화면에 미니 서울 앱 아이콘이 생깁니다."]
        : modal === "other"
          ? ["주소창 오른쪽의 설치 아이콘을 누르거나 메뉴에서 「앱 설치」를 누르세요.", "또는 크롬·Safari로 주소를 열면 간단히 설치할 수 있어요.", "홈 화면에 미니 서울 앱 아이콘이 생기면 주소창 없이 열립니다."]
          : modal === "installed"
            ? ["홈 화면의 미니 서울 아이콘으로 열어 보세요.", "주소창 없는 전체 화면으로 열립니다."]
            : modal === "installing"
              ? ["5~10초 뒤 홈 화면에 미니 서울 아이콘이 생깁니다.", "아직 안 보이면 홈 화면을 한 번 새로고침한 뒤 다시 확인해 보세요."]
              : [];

  return (
    <>
      <button
        type="button"
        data-testid="mini-seoul-install-btn"
        aria-label="미니 서울 앱 설치"
        onClick={onInstall}
        className={
          "inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1 rounded-full border-2 border-emerald-300 bg-emerald-50 px-2.5 text-[11.5px] font-black text-emerald-800 shadow-[0_6px_14px_-10px_rgba(15,23,42,0.5)] active:scale-95 " +
          className
        }
      >
        <span aria-hidden="true">📲</span>
        <span className="whitespace-nowrap">앱 설치</span>
      </button>

      {modal ? createPortal(
        <div
          data-testid="mini-seoul-install-modal"
          data-kind={modal}
          role="dialog"
          aria-modal="true"
          aria-label="미니 서울 앱 설치 안내"
          className="fixed inset-0 z-[2147483200] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border-2 border-emerald-100 bg-gradient-to-b from-white to-emerald-50/60 p-4 text-slate-900 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 data-testid="mini-seoul-install-title" className="break-keep text-[16px] font-black leading-snug text-emerald-900">
                {modalTitle}
              </h2>
              <button
                type="button"
                data-testid="mini-seoul-install-close"
                aria-label="닫기"
                onClick={() => setModal(null)}
                className="grid h-10 min-w-[56px] shrink-0 place-items-center rounded-xl border-2 border-slate-200 bg-white px-2 text-[13px] font-black text-slate-600 active:scale-95"
              >
                ✕ 닫기
              </button>
            </div>
            <div className="mt-3 flex items-center gap-3 rounded-2xl border-2 border-emerald-100 bg-white/90 px-3 py-2">
              <img src={`${(import.meta.env.BASE_URL || "/")}mini-seoul/icon-192.png`} alt="" className="h-12 w-12 rounded-xl" draggable={false} />
              <div className="min-w-0">
                <p className="text-[14px] font-black leading-tight text-slate-900">미니 서울 (Mini Seoul)</p>
                <p className="break-keep text-[11px] font-bold leading-tight text-slate-500">강아지샵·소품가게가 있는 미니 서울 마을 앱</p>
              </div>
            </div>
            {steps.length ? (
              <ol data-testid="mini-seoul-install-steps" className="mt-3 space-y-2">
                {steps.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 rounded-xl bg-white/90 px-2.5 py-2 text-[13px] font-black leading-snug text-slate-700">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-500 text-[12px] text-white">{i + 1}</span>
                    <span className="break-keep">{s}</span>
                  </li>
                ))}
              </ol>
            ) : null}
            <p className="mt-2.5 break-keep text-center text-[10.5px] font-bold text-slate-500">
              미니 서울만 따로 설치하려면{" "}
              <a href={miniSeoulAppUrl()} data-testid="mini-seoul-install-link" className="font-black text-emerald-700 underline">
                /mini-seoul/
              </a>{" "}
              주소로 열어 주세요
            </p>
            <button
              type="button"
              onClick={() => setModal(null)}
              className="mt-3 min-h-[48px] w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-green-500 px-3 text-[15px] font-black text-white active:scale-[0.98]"
            >
              확인
            </button>
          </div>
        </div>,
        document.body
      ) : null}
    </>
  );
}

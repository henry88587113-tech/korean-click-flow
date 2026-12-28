import React, { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import {
  initBgm,
  setMood,
  setYield,
  subscribe,
  toggle,
  isOn,
  setOn,
} from "@/lib/bgmEngine";
import { moodForRoute, shouldYieldBgm } from "@/lib/bgmRoute";
import { useI18n } from "@/i18n/I18nContext";

const STORAGE_KEY = "kcf_bgm_v1";

let started = false;
function ensureInit() {
  if (started) return;
  started = true;
  initBgm({ storageKey: STORAGE_KEY, defaultMood: "bright" });
}

/**
 * 🎵 전 사이트 공용 배경음악 컨트롤러 (₩0 Web Audio 합성 · 3배 증폭판)
 *  · main.jsx 가 아니라 라우터 안에 두어 현재 경로를 보고 분위기·양보를 바꾼다.
 *  · TTS/원어민 MP3/음성인식 덕킹은 bgmEngine 이 자동 처리(holdTts · HTMLMediaElement 후크 · SpeechRecognition 래핑).
 */
export function BgmController() {
  const loc = useLocation();
  ensureInit();

  useEffect(() => {
    const p = loc.pathname || "/";
    setYield(shouldYieldBgm(p));
    setMood(moodForRoute(p));
  }, [loc.pathname]);

  return null;
}

/** 🎵 / 🔇 원클릭 토글 (공통 헤더용) */
export function BgmToggle({ className = "" }) {
  ensureInit();
  const { t } = useI18n();
  const on = useSyncExternalStore(subscribe, () => isOn(), () => true);
  const label = on ? t("ui.bgm.off") : t("ui.bgm.on");
  return (
    <button
      type="button"
      className={`bgm-toggle inline-flex h-8 w-8 items-center justify-center rounded-full text-base transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 xl:h-9 xl:w-9 ${on ? "text-slate-200 hover:bg-white/10 hover:text-white" : "text-slate-500 opacity-70 hover:bg-white/10"} ${className}`}
      data-testid="bgm-toggle"
      data-bgm-react="1"
      data-bgm-on={on ? "1" : "0"}
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle();
        try {
          e.currentTarget.blur();
        } catch (_) {}
      }}
    >
      {on ? "🎵" : "🔇"}
    </button>
  );
}

export function setBgmOnForTest(on) {
  ensureInit();
  setOn(on);
}

export default BgmController;

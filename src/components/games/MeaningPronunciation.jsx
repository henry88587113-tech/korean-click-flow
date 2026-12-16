import React, { useEffect, useState } from "react";
import { Lightbulb, Volume2, VolumeX } from "lucide-react";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
import { useI18n } from "@/i18n/I18nContext";

function clean(value) { return value == null ? "" : String(value).normalize("NFKC").trim(); }

export default function MeaningPronunciation({ meaning, pronunciation, pronunciationSymbol, language = "korean", className = "", compact = false, speakText = "", speakLanguage, hintText = "" }) {
  const { t } = useI18n();
  const m = clean(meaning);
  const p = clean(pronunciation);
  const ps = clean(pronunciationSymbol);
  const audioText = clean(speakText);
  const hint = clean(hintText);
  const [hintOpen, setHintOpen] = useState(false);
  // 문항이 바뀌거나 게임을 옮겨 오면 힌트를 반드시 닫는다 —
  // 열어 둔 힌트(영어 뜻)가 다음 문항·다음 게임까지 따라가 정답을 미리 보여 주던 문제(뮤즈 검수 FAIL).
  useEffect(() => { setHintOpen(false); }, [hint, m, p, ps]);
  const { state, supported, speaking, speak } = useSpeechPlayer();
  if (!m && !p && !ps && !audioText && !hint) return null;

  const meaningLabel = language === "english" ? t("p2.game.koreanMeaning") : t("p2.game.englishMeaning");
  const ttsLanguage = speakLanguage || (language === "english" ? "en-US" : "ko-KR");

  return (
    <div className={`game-learning-meta rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-600 shadow-sm ${compact ? "mt-1.5 space-y-0.5 text-xs" : "mt-2 space-y-1 text-sm"} ${className}`}>
      {(audioText || hint) && (
        <div className="mb-1 flex flex-wrap gap-2">
          {audioText && (
            <button type="button" disabled={state === "loading" || speaking} onClick={() => speak(audioText, ttsLanguage)} className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 shadow-sm disabled:opacity-50">
              <Volume2 className="mr-1 h-3.5 w-3.5" />
              {state === "loading" ? t("p2.review.playing") : speaking ? t("p2.review.playing") : t("p2.review.listenQuestion")}
            </button>
          )}
          {hint && (
            <button type="button" onClick={() => setHintOpen((v) => !v)} className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 shadow-sm">
              <Lightbulb className="mr-1 h-3.5 w-3.5" /> {t("p2.review.hint")} {hintOpen ? t("p2.review.hintClose") : t("p2.review.hintOpen")}
            </button>
          )}
        </div>
      )}
      {hintOpen && hint ? <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-800">{hint}</p> : null}
      {m ? <p className="flex min-w-0 items-start gap-2"><span className="shrink-0 font-semibold text-blue-600">{meaningLabel}</span><span className="min-w-0 break-words font-semibold text-slate-800" lang={language === "english" ? "ko" : "en"} dir="auto">{m}</span></p> : null}
      {p || ps ? <p className="flex min-w-0 items-start gap-2"><span className="shrink-0 font-semibold text-slate-500">{t("p2.review.pronunciation")}</span><span className="min-w-0 break-words font-medium text-slate-700" dir="auto">{p}{ps ? `${p ? " " : ""}${ps.startsWith("/") || ps.startsWith("[") ? ps : `[${ps}]`}` : ""}</span></p> : null}
    </div>
  );
}
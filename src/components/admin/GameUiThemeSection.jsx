import React, { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Palette, RefreshCw, ShieldCheck } from "lucide-react";
import {
  DEFAULT_GAME_UI_THEME,
  GAME_UI_THEMES,
  fetchGameUiTheme,
  getGameUiThemeMeta,
  normalizeGameUiTheme,
  saveGameUiTheme,
} from "@/lib/gameUiTheme";
import UsageGuideButton from "@/components/help/UsageGuide";

/**
 * 관리자 > 게임 UI 테마 선택.
 *
 * 시안 A(클린 화이트) · B(전자칠판 고가독성) · C(프리미엄 네이비) 중 하나를 고르면
 * Firestore `app_settings/game_ui_theme` 에 저장되고, 학생·방문자 화면의
 * 모든 학습게임 창이 즉시 그 테마로 바뀐다(실시간 구독).
 * 기본값은 A.
 */
export default function GameUiThemeSection() {
  const [saved, setSaved] = useState(DEFAULT_GAME_UI_THEME);
  const [selected, setSelected] = useState(DEFAULT_GAME_UI_THEME);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const theme = await fetchGameUiTheme();
      setSaved(theme);
      setSelected(theme);
    } catch (e) {
      setError("현재 테마를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const savedMeta = useMemo(() => getGameUiThemeMeta(saved), [saved]);
  const selectedMeta = useMemo(() => getGameUiThemeMeta(selected), [selected]);
  const dirty = normalizeGameUiTheme(selected) !== normalizeGameUiTheme(saved);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const theme = await saveGameUiTheme(selected);
      setSaved(theme);
      setSelected(theme);
      setMessage(`${getGameUiThemeMeta(theme).name} 으로 저장했어요. 학생 화면에도 바로 적용됩니다.`);
    } catch (e) {
      setError("저장하지 못했어요. 관리자 계정으로 로그인했는지 확인한 뒤 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Palette className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-800">게임 UI 테마 선택</h2>
              <p className="mt-1 text-sm text-slate-600">
                모든 학습게임(어휘·빈칸·문장배열·듣기·타이핑·모의고사)의 게임창 색·글자 크기·카드 구조가 함께
                바뀝니다. 저장하면 학생·방문자 화면에 실시간으로 적용됩니다.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                현재 적용 중: <b className="text-slate-600">{savedMeta.name}</b> · 기본값은 시안 A(클린 화이트)
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <UsageGuideButton guideId="admin-theme" testId="admin-theme-usage-guide" />
            <button
              type="button"
              onClick={load}
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              새로고침
            </button>
          </div>
        </div>

        {error && (
          <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>
        )}
        {message && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
            <Check className="h-4 w-4" /> {message}
          </p>
        )}

        <div
          role="radiogroup"
          aria-label="게임 UI 테마"
          className="mt-4 grid gap-3 md:grid-cols-3"
        >
          {GAME_UI_THEMES.map((theme) => {
            const active = normalizeGameUiTheme(selected) === theme.code;
            const isSaved = normalizeGameUiTheme(saved) === theme.code;
            return (
              <button
                key={theme.code}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setSelected(theme.code);
                  setMessage(null);
                }}
                className={`gut-card ${active ? "is-active" : ""}`}
              >
                <div className="gut-card__head">
                  <span className="gut-card__code">{theme.code}</span>
                  <span className="gut-card__name">{theme.shortName}</span>
                  {isSaved && <span className="gut-card__badge">적용 중</span>}
                  {active && <span className="gut-card__check" aria-hidden="true"><Check className="h-3.5 w-3.5" /></span>}
                </div>

                <MiniGamePreview theme={theme.code} />

                <div className="gut-card__swatch" aria-hidden="true">
                  {theme.swatch.map((color) => (
                    <span key={color} style={{ background: color }} />
                  ))}
                </div>
                <p className="gut-card__desc">{theme.description}</p>
                <p className="gut-card__use">추천: {theme.useFor}</p>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading || !dirty}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {dirty ? `${selectedMeta.shortName} 으로 저장` : "현재 테마가 저장되어 있어요"}
          </button>
          {dirty && (
            <button
              type="button"
              onClick={() => setSelected(saved)}
              className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              되돌리기
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5" /> 관리자만 저장할 수 있습니다
          </span>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-800">선택한 테마 미리보기</h3>
        <p className="mt-1 text-xs text-slate-500">
          실제 게임창과 같은 구조(브랜드 바 · 진행 · 문제 카드 · 보기 버튼 · 피드백)로 미리 봅니다.
        </p>
        <div className="mt-4">
          <StagePreview theme={selected} />
        </div>
      </section>
    </div>
  );
}

function MiniGamePreview({ theme }) {
  return (
    <div className="gut-mini" data-game-theme={theme} aria-hidden="true">
      <div className="gut-mini__bar">
        <span className="gut-mini__dot" />
        <span className="gut-mini__title">말문클릭</span>
        <span className="gut-mini__pill">7/10</span>
      </div>
      <div className="gut-mini__track"><i /></div>
      <div className="gut-mini__q">저는 아침마다 커피를 ___</div>
      <div className="gut-mini__opts">
        <span className="is-ok">마셔요</span>
        <span className="is-bad">먹어요</span>
      </div>
    </div>
  );
}

function StagePreview({ theme }) {
  const meta = getGameUiThemeMeta(theme);
  return (
    <div className="gut-stage" data-game-theme={theme}>
      <div className="gs-bar">
        <div className="gs-bar__lead">
          <span className="gs-brand" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" width="20" height="20">
              <path
                d="M4 5.6h16a1.6 1.6 0 0 1 1.6 1.6v8.4a1.6 1.6 0 0 1-1.6 1.6h-7.2L8 21v-3.8H4A1.6 1.6 0 0 1 2.4 15.6V7.2A1.6 1.6 0 0 1 4 5.6Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <div className="gs-bar__title">
            <p className="gs-bar__brand">말문클릭</p>
            <p className="gs-bar__game">
              빈칸 채우기
              <span className="gs-bar__chip">초급</span>
              <span className="gs-bar__chip gs-bar__chip--soft">3단원 · 조사</span>
            </p>
          </div>
        </div>
        <div className="gs-bar__hud">
          <span className="gs-pill gs-pill--progress">7<span className="gs-pill__dim">/ 10</span></span>
          <span className="gs-pill gs-pill--score">1,240</span>
          <span className="gs-pill gs-pill--time">00:42</span>
        </div>
      </div>
      <div className="gs-progress">
        <div className="gs-progress__track"><div className="gs-progress__fill" style={{ width: "70%" }} /></div>
        <p className="gs-progress__text">문제 7 / 10</p>
      </div>
      <div className="gut-stage__body">
        <div className="gut-stage__q">저는 아침마다 커피를 ___</div>
        <div className="gut-stage__opts">
          <span className="is-ok">1 · 마셔요</span>
          <span className="is-bad">2 · 먹어요</span>
          <span>3 · 만나요</span>
          <span>4 · 배워요</span>
        </div>
        <p className="gut-stage__fb">아쉬워요! 정답은 ‘마셔요’예요. 이 문제는 오답노트에 자동 저장했어요.</p>
      </div>
      <p className="gut-stage__cap">{meta.name} 미리보기</p>
    </div>
  );
}

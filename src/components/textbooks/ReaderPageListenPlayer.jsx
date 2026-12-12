import React, { useEffect, useMemo, useState } from "react";
import { Headphones, Play } from "lucide-react";
import PlaybackControls from "@/components/listen-repeat/PlaybackControls";
import useListenRepeatTts from "@/hooks/useListenRepeatTts";
import useListenRepeatSessionTracker, {
  sourceConfigSignature,
} from "@/hooks/useListenRepeatSessionTracker";
import { buildPlaylistPages, pageLabel } from "@/lib/listenRepeatPlaylist";

// 🎧 일반교재 Reader 우측 패널에서 직접 듣는 컴포넌트(팝업 내 재생 — 학습 페이지 이동 없음).
// 기존 학습 페이지(/listen-and-repeat)와 동일한 TTS 훅(useListenRepeatTts)과
// 학습이력 트래커(useListenRepeatSessionTracker)를 재사용한다 — 새 TTS/저장 엔진 없음.
// - PAGE는 학생이 직접 선택(자동 동기화 없음). 미선택 시 전체 재생 가능 PAGE.
// - 1~blockedPageLimit(표지/목차) PAGE는 회색 비활성(기존 차단 규칙 동일).
// - 문장은 서버 권한(getListenRepeatOfficialContent)을 통과한 ListenRepeatStep.sentences만.
// - 학습이력: sourceType=official_book, ref="stepNumber:문장인덱스" — 공식 학습 페이지와 동일 형식.
export default function ReaderPageListenPlayer({
  bookId,
  bookTitle = "",
  steps,
  blockedPageLimit = 0,
}) {
  const [selectedPages, setSelectedPages] = useState([]);
  const [settings, setSettings] = useState({ repeat: 1, rate: 1, gapSeconds: 3 });
  const tts = useListenRepeatTts();
  const tracker = useListenRepeatSessionTracker();

  const isPageBlocked = (n) => blockedPageLimit > 0 && Number(n) <= blockedPageLimit;

  const sortedSteps = useMemo(
    () =>
      [...(steps || [])].sort(
        (a, b) => (Number(a.step_number) || 0) - (Number(b.step_number) || 0)
      ),
    [steps]
  );
  const playableNumbers = useMemo(
    () =>
      sortedSteps
        .map((s) => Number(s.step_number) || 0)
        .filter((n) => n > 0 && !isPageBlocked(n)),
    [sortedSteps, blockedPageLimit]
  );

  // 재생 playlist: 선택 PAGE(미선택 시 전체 재생 가능 PAGE).
  const playlist = useMemo(
    () =>
      buildPlaylistPages(
        sortedSteps,
        selectedPages.length ? selectedPages.filter((n) => !isPageBlocked(n)) : playableNumbers
      ),
    [sortedSteps, selectedPages, playableNumbers, blockedPageLimit]
  );
  const flat = useMemo(() => playlist.flatMap((p) => p.sentences), [playlist]);
  // 발음 언어: 영어 원문 교재(영고)만 en-US. 번역/언어가 없는 기존 교재는 ko-KR 그대로.
  const speakLang = playlist[0]?.language === "en" ? "en-US" : "ko-KR";
  // 학습이력 ref: 공식 학습 페이지와 동일한 "stepNumber:문장인덱스" 형식.
  const flatRefs = useMemo(
    () => playlist.flatMap((p) => p.sentences.map((_, j) => `${p.stepNumber}:${j}`)),
    [playlist]
  );

  const listenConfig = useMemo(
    () => ({
      sourceType: "official_book",
      bookId,
      bookTitle,
      pageNumbers: playlist.map((p) => p.stepNumber),
      setNumbers: [...new Set(playlist.map((p) => p.setNumber))].filter((n) => n > 0),
      sourceCount: flat.length,
      refForIndex: (i) => flatRefs[i] || null,
    }),
    [bookId, bookTitle, playlist, flat.length, flatRefs]
  );

  // ── 학습이력 연결(공식 학습 페이지와 동일한 wiring) ──
  const listenConfigSig = sourceConfigSignature(listenConfig);
  useEffect(() => {
    tracker.setSource(listenConfig);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenConfigSig]);
  useEffect(() => {
    tracker.setSettings({ repeatSetting: String(settings.repeat), playbackRate: settings.rate });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.repeat, settings.rate]);
  useEffect(() => {
    tracker.onTtsStatus(tts.status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tts.status]);

  const togglePage = (n) => {
    if (isPageBlocked(n)) return;
    tts.stop(); // PAGE 변경 시 재생 중단(요청 8: 선택 변경·이탈 시 정지)
    setSelectedPages((prev) =>
      prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n]
    );
  };

  const handlePlayAll = () => {
    if (!flat.length) return;
    tracker.begin(); // 첫 재생 시작 시점에만 세션 생성(중복 없음)
    tts.playAll(flat, {
      repeat: settings.repeat,
      rate: settings.rate,
      gapSeconds: settings.gapSeconds,
      lang: speakLang,
      onSentenceDone: (index) => tracker.recordSentenceFinish(index),
    });
  };

  const handlePlayOne = (index) => {
    if (index < 0 || index >= flat.length) return;
    tracker.begin();
    tts.speakOne(flat[index], settings.rate, {
      lang: speakLang,
      onSentenceDone: () => tracker.recordSentenceFinish(index),
    });
  };

  const handleSettingsChange = (key, value) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  const isActive = tts.status === "playing" || tts.status === "paused";

  let offset = 0;
  return (
    <div className="flex flex-col gap-4">
      {/* PAGE 직접 선택(자동 동기화 없음) */}
      <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Headphones className="h-4 w-4 text-blue-600" aria-hidden="true" />
          원하는 페이지 선택
        </h3>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {sortedSteps.map((step) => {
            const n = Number(step.step_number) || 0;
            const isSelected = selectedPages.includes(n);
            const isBlocked = isPageBlocked(n);
            return (
              <button
                key={step.id}
                type="button"
                aria-pressed={isSelected}
                disabled={isBlocked}
                aria-disabled={isBlocked || undefined}
                onClick={() => togglePage(n)}
                className={
                  "rounded-xl border px-1 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                  (isBlocked
                    ? "cursor-not-allowed border-slate-100 bg-slate-100 text-slate-300"
                    : isSelected
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-blue-300")
                }
              >
                {isSelected && "✓ "}
                {pageLabel(step)}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs font-medium text-slate-500">
          {selectedPages.length
            ? `${[...selectedPages].sort((a, b) => a - b).join(", ")}페이지 문장만 재생돼요.`
            : "선택 없이 누르면 전체 페이지를 재생해요."}
        </p>
      </section>

      {/* 전체/선택 재생 + 반복·속도·쉬는 시간(기존 PlaybackControls 재사용) */}
      <PlaybackControls
        status={tts.status}
        settings={settings}
        onSettingsChange={handleSettingsChange}
        onPlay={handlePlayAll}
        onPause={tts.pause}
        onResume={tts.resume}
        onStop={tts.stop}
        disabled={!flat.length}
      />

      {/* 선택 PAGE 문장 목록 — 문장별 듣기 버튼 */}
      {flat.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
          재생 가능한 페이지가 없어요.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {playlist.map((page) => {
            const startIndex = offset;
            offset += page.sentences.length;
            return (
              <div
                key={page.stepNumber}
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <p className="text-xs font-bold tracking-widest text-blue-500">
                  {page.label}
                </p>
                <ol className="mt-2 flex flex-col gap-1.5">
                  {page.sentences.map((text, j) => {
                    const flatIndex = startIndex + j;
                    const isCurrent =
                      tts.currentIndex === flatIndex && tts.status === "playing";
                    return (
                      <li
                        key={flatIndex}
                        className={
                          "flex items-start justify-between gap-3 rounded-xl px-3 py-2 transition-colors " +
                          (isCurrent ? "bg-blue-50" : "bg-white")
                        }
                      >
                        <span className="break-keep text-sm leading-relaxed text-slate-700">
                          <span className="me-2 font-bold tabular-nums text-slate-400">
                            {j + 1}.
                          </span>
                          {text}
                          {page.translations?.[j] ? (
                            <span className="mt-0.5 block break-keep text-xs leading-relaxed text-slate-500">
                              {page.translations[j]}
                            </span>
                          ) : null}
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePlayOne(flatIndex)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                          aria-label={`${text} 듣기`}
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          듣기
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>
      )}

      {isActive && (
        <p className="text-center text-xs font-medium text-blue-600">
          재생 중 — 이 페이지를 벗어나면 음성이 자동으로 정지돼요.
        </p>
      )}
    </div>
  );
}
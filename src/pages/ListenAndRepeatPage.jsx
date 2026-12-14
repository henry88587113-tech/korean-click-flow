import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import FilePicker from "@/components/listen-repeat/FilePicker";
import TextEditor from "@/components/listen-repeat/TextEditor";
import SentenceList from "@/components/listen-repeat/SentenceList";
import OfficialPlaylistGroupedList from "@/components/listen-repeat/OfficialPlaylistGroupedList";
import PlaybackControls from "@/components/listen-repeat/PlaybackControls";
import { buildPlaylistPages, rangeLabelFromNumbers, resolveSetNumber } from "@/lib/listenRepeatPlaylist";
import { fetchListenRepeatOfficialContent } from "@/services/listenRepeatLearningService";
import useListenRepeatTts from "@/hooks/useListenRepeatTts";
import useListenRepeatSessionTracker, {
  sourceConfigSignature,
} from "@/hooks/useListenRepeatSessionTracker";
import { hasHangul, MAX_IMAGES as MAX_FILES } from "@/lib/listenRepeatUtils";
import { resplitEditedText } from "@/lib/listenRepeatFilter";
import {
  extractLearningUnitsFromImages,
  extractLearningUnitsFromPdf,
  cancelActiveExtraction,
} from "@/lib/listenRepeatExtract";
import { dedupeExactSentences } from "@/lib/finalCanonicalDedupe";

// F-1 🎧 듣고 따라 말하기 V1 — 완전 독립 학습도구.
// 파일 서버 저장 0건, OCR 서버 호출 0건, DB 기록 0건, AI API 호출 0건.
// 게임/TTS 기존 코드와 무관(useSpeechPlayer 미사용).

const SUPPORTED_IMAGE_RE = /\.(jpe?g|png)$/i;
const SUPPORTED_PDF_RE = /\.pdf$/i;

// 일반교재(교재 연결 듣기세트) 전용 규칙: 1~2페이지(표지/목차)는 음성 재생 차단.
// 듣고 따라 말하기 전용 교재(book.textbook_id 없음)와 개인 업로드는 기존 동작 그대로.
const REGULAR_TEXTBOOK_BLOCKED_PAGE_LIMIT = 2;

export default function ListenAndRepeatPage() {
  // HashRouter 환경에서는 ?mode=official 쿼리가 location.search(hash 안)로 들어온다.
  // window.location.search 는 비어 있어 공식 교재 진입이 업로드 화면으로 떨어지던 문제를 막는다.
  const location = useLocation();
  const [text, setText] = useState("");
  const [sentences, setSentences] = useState([]);
  const [extractState, setExtractState] = useState("idle"); // idle | working | done | error
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("이미지 읽는 중");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [settings, setSettings] = useState({ repeat: 3, rate: 1, gapSeconds: 3 });
  const tts = useListenRepeatTts();
  const tracker = useListenRepeatSessionTracker();
  const cancelledRef = useRef(false);

  // 언마운트 시 OCR worker 정리(terminate) + 진행 중 작업 무시
  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      cancelActiveExtraction();
    };
  }, []);

  // ── 공식 교재 모드(/listen-repeat-books → ?mode=official&stepId=...) ──
  // 파일 OCR을 다시 하지 않고 관리자가 저장한 sentences를 바로 로딩한다.
  // 학생 직접 업로드 모드(파라미터 없음)는 기존 동작 그대로 유지된다.
  const [official, setOfficial] = useState(null); // { bookId, bookTitle, stepTitle, playlist? }
  const [officialPages, setOfficialPages] = useState(null); // 공식 playlist 모드: [{ label, sentences }]
  // 공식 단일 페이지 모드의 번역(sentences와 같은 인덱스). 개인 업로드는 번역 없음.
  const [officialTranslations, setOfficialTranslations] = useState([]);
  const [officialState, setOfficialState] = useState("idle"); // idle | loading | done | error
  // official 모드에서는 로딩/실패 시에도 개인 업로드 UI로 fallback하지 않는다.
  const [isOfficialMode] = useState(
    () => new URLSearchParams(location.search).get("mode") === "official"
  );
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(location.search);
    if (params.get("mode") !== "official") return undefined;
    const stepId = params.get("stepId");
    const officialBookId = params.get("bookId");
    const officialPagesParam = params.get("pages");
    if (!stepId && !(officialBookId && officialPagesParam)) {
      setOfficialState("error");
      setError("잘못된 공식 교재 링크예요.");
      return undefined;
    }
    setOfficialState("loading");
    (async () => {
      try {
        const authed = await base44.auth.isAuthenticated();
        if (cancelled) return;
        if (!authed) {
          base44.auth.redirectToLogin(window.location.href);
          return;
        }
        // 공식 다중 페이지 playlist 모드: bookId+pages — 관리자가 저장한 문장만
        // 페이지 순서대로 병합 로딩한다(OCR 재실행 없음, 문장은 DB에서만 읽음).
        if (officialBookId && officialPagesParam) {
          const wanted = officialPagesParam
            .split(",")
            .map((n) => Number(n))
            .filter((n) => n > 0);
          if (!wanted.length) {
            setOfficialState("error");
            setError("잘못된 공식 교재 링크예요.");
            return;
          }
          // 서버 권위 경로(getListenRepeatOfficialContent): 학생은 ListenRepeatStep을
          // 직접 읽을 수 없고(RLS admin 전용), 연결 교재 접근권한도 서버가 재판정한다.
          const resp = await fetchListenRepeatOfficialContent({
            bookId: officialBookId,
            pages: wanted.join(","),
          });
          if (cancelled) return;
          if (!resp || !resp.ok) {
            setOfficialState("error");
            setError("공식 교재를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
            return;
          }
          if (!resp.allowed) {
            setOfficialState("error");
            setError(
              resp.reason === "PREMIUM_REQUIRED"
                ? "이 교재의 듣기 학습은 Premium 회원 전용이에요."
                : "선택한 페이지를 찾을 수 없어요. 훈련세트 목록에서 다시 선택해 주세요."
            );
            return;
          }
          const playlistPages = buildPlaylistPages(resp.pages || [], wanted);
          if (!playlistPages.length) {
            setOfficialState("error");
            setError("선택한 페이지를 찾을 수 없어요. 훈련세트 목록에서 다시 선택해 주세요.");
            return;
          }
          const flat = playlistPages.flatMap((p) => p.sentences);
          tts.stop();
          setOfficialPages(playlistPages);
          setOfficial({
            bookId: (resp.book && resp.book.id) || officialBookId,
            bookTitle: (resp.book && resp.book.title) || "",
            textbookLinked: Boolean(resp.book && String(resp.book.textbook_id || "").trim()),
            stepTitle: "",
            playlist: true,
            language: (playlistPages[0] && playlistPages[0].language) || "ko",
            rangeLabel: rangeLabelFromNumbers(wanted),
            totalSentences: flat.length,
          });
          setExtractState("done");
          setOfficialState("done");
          return;
        }
        // 공식 단일 페이지 모드 (기존 stepId 방식 유지) — 서버 권위 경로로 로딩.
        setOfficialPages(null);
        const resp = await fetchListenRepeatOfficialContent({ stepId });
        if (cancelled) return;
        if (!resp || !resp.ok || !resp.allowed || !(resp.pages || []).length) {
          setOfficialState("error");
          setError(
            resp && !resp.allowed && resp.reason === "PREMIUM_REQUIRED"
              ? "이 교재의 듣기 학습은 Premium 회원 전용이에요."
              : "훈련 단계를 찾을 수 없어요. 관리자에게 문의해 주세요."
          );
          return;
        }
        const officialStep = resp.pages[0];
        const list = Array.isArray(officialStep.sentences) ? officialStep.sentences : [];
        tts.stop();
        setText(list.join("\n"));
        setSentences(list);
        setOfficialTranslations(
          Array.isArray(officialStep.sentence_translations) ? officialStep.sentence_translations : []
        );
        setOfficial({
          bookId: (resp.book && resp.book.id) || "",
          bookTitle: (resp.book && resp.book.title) || "",
          textbookLinked: Boolean(resp.book && String(resp.book.textbook_id || "").trim()),
          stepTitle: officialStep.title || "",
          stepNumber: Number(officialStep.step_number) || 0,
          setNumber: resolveSetNumber(officialStep),
          language: officialStep.language === "en" ? "en" : "ko",
        });
        setExtractState("done");
        setOfficialState("done");
      } catch {
        if (cancelled) return;
        setOfficialState("error");
        setError(
          "공식 교재를 불러오지 못했어요. 로그인 상태를 확인하고 다시 시도해 주세요."
        );
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  // F-1C: 파일(이미지/PDF) 최대 2개 — 각 파일을 독립적으로 분석하고
  // 업로드 순서대로 예문을 합친다. 한 파일 실패가 다른 파일을 막지 않는다.
  const handleFiles = useCallback(
    async (files) => {
      if (extractState === "working") return;
      tts.stop();
      setError("");
      setNotice("");

      const supported = files.filter(
        (f) =>
          SUPPORTED_IMAGE_RE.test(f.name || "") ||
          SUPPORTED_PDF_RE.test(f.name || "") ||
          f.type === "application/pdf"
      );
      if (supported.length < files.length) {
        setError("지원하지 않는 파일이 있어요. JPG, JPEG, PNG, PDF만 사용할 수 있어요.");
        return;
      }
      if (!supported.length) {
        setError("파일을 선택하지 않았어요. 다시 시도해 주세요.");
        return;
      }
      if (supported.length > MAX_FILES) {
        setError(`파일은 최대 ${MAX_FILES}개까지 사용할 수 있어요.`);
        return;
      }

      setExtractState("working");
      setProgress(0);
      setStage("이미지 읽는 중");
      const allSentences = [];
      const allTexts = [];
      const problems = [];
      try {
        for (let i = 0; i < supported.length; i++) {
          const file = supported[i];
          const fileIndex = i + 1;
          const label = `${fileIndex}번 파일`;
          const fileProgress = (p, s) => {
            setProgress(Math.round(((i + Math.min(1, Math.max(0, p))) / supported.length) * 100));
            if (s) setStage(s);
          };
          const isPdf =
            SUPPORTED_PDF_RE.test(file.name || "") || file.type === "application/pdf";
          let res;
          try {
            // 공통 범용 엔진: 관리자 공식 교재 등록과 동일한 추출 규칙
            res = isPdf
              ? await extractLearningUnitsFromPdf(file, fileProgress)
              : await extractLearningUnitsFromImages([file], fileProgress);
          } catch (e) {
            if (cancelledRef.current) return;
            problems.push(
              e && e.code === "TOO_MANY_PAGES"
                ? `${label}은 2페이지를 초과했어요.`
                : `${label}을 읽지 못했어요.`
            );
            continue;
          }
          if (cancelledRef.current) return;
          const raw = res?.rawText || "";
          if (!raw.trim() || !hasHangul(raw)) {
            problems.push(`${label}에서 한국어를 찾지 못했어요.`);
            continue;
          }
          allTexts.push(raw);
          const fileSentences = res.sentences || [];
          if (fileSentences.length) {
            allSentences.push(...fileSentences);
          } else {
            problems.push(`${label}에서 한국어 예문을 찾지 못했어요.`);
          }
        }
        if (cancelledRef.current) return;
        setText(allTexts.join("\n\n"));
        setExtractState("done");
        if (!allSentences.length) {
          setSentences([]);
          setNotice("이 페이지에서 한국어 예문을 찾지 못했어요.");
          return;
        }
        // FINAL CANONICAL DEDUPE — 최종 배열 확정 직전 1회 적용.
        // EXACT/CANONICAL 동일 문장만 제거(첫 등장 유지), 화면·TTS 동일 배열.
        setSentences(dedupeExactSentences(allSentences));
        setNotice(
          problems.length
            ? `${problems.join(" ")} 다른 파일의 예문은 정상 처리됐어요.`
            : ""
        );
      } catch (e) {
        if (cancelledRef.current) return;
        setExtractState("error");
        setError(
          e && e.code === "TOO_MANY_PAGES"
            ? "한 번에 최대 2페이지까지 사용할 수 있어요."
            : "글자를 읽지 못했어요. 잠시 후 다시 시도해 주세요."
        );
      }
    },
    [extractState, tts]
  );

  const handleTextChange = useCallback(
    (next) => {
      tts.stop(); // 텍스트 수정 시 현재 재생 안전 정지
      setText(next);
    },
    [tts]
  );

  const handleResplit = useCallback(() => {
    tts.stop();
    setSentences(resplitEditedText(text));
  }, [text, tts]);

  // 공식 playlist 모드에서는 officialPages가 재생 데이터 원본, 그 외에는 sentences.
  const isWorking = extractState === "working";
  const hasResult = extractState === "done";

  const officialFlat = useMemo(
    () => (officialPages ? officialPages.flatMap((p) => p.sentences) : sentences),
    [officialPages, sentences]
  );

  // 발음 언어: 영어 원문 교재(영고)만 en-US로 읽는다. 번역/언어가 없는 기존 교재·개인 업로드는 ko-KR 그대로.
  const speakLang = useMemo(() => {
    if (officialPages && officialPages.length) {
      return officialPages[0].language === "en" ? "en-US" : "ko-KR";
    }
    return official && official.language === "en" ? "en-US" : "ko-KR";
  }, [officialPages, official]);

  // ── 일반교재(교재 연결 듣기세트) 1~2페이지 음성 재생 차단 ──
  // 차단 문장은 TTS 큐에 들어가지 않는다(재생/자동재생/반복 모두 차단, 데이터는 유지).
  const isRegularTextbookLinked = Boolean(official && official.textbookLinked);
  const blockedIndexSet = useMemo(() => {
    if (!isRegularTextbookLinked) return new Set();
    if (!officialPages) {
      const stepNumber = Number(official && official.stepNumber) || 0;
      return stepNumber > 0 && stepNumber <= REGULAR_TEXTBOOK_BLOCKED_PAGE_LIMIT
        ? new Set(sentences.map((_, i) => i))
        : new Set();
    }
    const set = new Set();
    let fi = 0;
    for (const p of officialPages) {
      const stepNumber = Number(p.stepNumber) || 0;
      const blocked =
        stepNumber > 0 && stepNumber <= REGULAR_TEXTBOOK_BLOCKED_PAGE_LIMIT;
      for (const s of p.sentences) {
        if (blocked) set.add(fi);
        fi += 1;
      }
    }
    return set;
  }, [isRegularTextbookLinked, officialPages, official, sentences]);
  // 재생 가능 문장(원본 flat 인덱스 매핑 유지 — 학습이력 ref 계산 무변경).
  const playableFlat = useMemo(
    () => officialFlat.filter((_, i) => !blockedIndexSet.has(i)),
    [officialFlat, blockedIndexSet]
  );
  const playableOriginalIndices = useMemo(
    () => officialFlat.map((_, i) => i).filter((i) => !blockedIndexSet.has(i)),
    [officialFlat, blockedIndexSet]
  );
  const blockedPageNumberSet = useMemo(
    () =>
      isRegularTextbookLinked
        ? new Set(
            Array.from({ length: REGULAR_TEXTBOOK_BLOCKED_PAGE_LIMIT }, (_, i) => i + 1)
          )
        : new Set(),
    [isRegularTextbookLinked]
  );

  // ── 학습이력 연결(기존 재생 로직 무변경) ──
  // 공식 교재: 문장 인덱스 → "stepNumber:문장인덱스" 고유 참조(진도 계산용).
  // 개인 업로드: 문장 원문은 저장하지 않고 통계 카운터만 기록한다.
  const officialFlatRefs = useMemo(
    () =>
      officialPages
        ? officialPages.flatMap((p) => p.sentences.map((_, j) => `${p.stepNumber}:${j}`))
        : official && official.stepNumber
          ? sentences.map((_, j) => `${official.stepNumber}:${j}`)
          : [],
    [officialPages, official, sentences]
  );
  const personalFlowKey = useRef(0);
  const listenConfig = useMemo(() => {
    if (official) {
      const pageNumbers = officialPages
        ? officialPages.map((p) => p.stepNumber)
        : official.stepNumber
          ? [official.stepNumber]
          : [];
      const setNumbers = officialPages
        ? [...new Set(officialPages.map((p) => p.setNumber))]
        : official.setNumber
          ? [official.setNumber]
          : [];
      return {
        sourceType: "official_book",
        bookId: official.bookId,
        bookTitle: official.bookTitle,
        pageNumbers,
        setNumbers,
        sourceCount: officialFlat.length,
        refForIndex: (i) => officialFlatRefs[i] || null,
      };
    }
    if (hasResult) {
      return { sourceType: "personal_upload", flowKey: personalFlowKey.current, sourceCount: sentences.length };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [official, officialPages, officialFlat.length, officialFlatRefs, sentences.length]);

  const listenConfigSig = sourceConfigSignature(listenConfig);
  useEffect(() => {
    tracker.setSource(listenConfig);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenConfigSig]);
  useEffect(() => {
    tracker.setSettings({ repeatSetting: String(settings.repeat), playbackRate: settings.rate });
  }, [settings.repeat, settings.rate, tracker]);
  useEffect(() => {
    tracker.onTtsStatus(tts.status);
  }, [tts.status, tracker]);

  // 공식 playlist 편집(학생 세션 한정 — 공식 DB 원본은 절대 갱신하지 않는다)
  const patchPlaylistPage = (gi, fn) =>
    setOfficialPages((prev) =>
      prev ? prev.map((p, i) => (i === gi ? { ...p, sentences: fn(p.sentences) } : p)) : prev
    );
  const editPlaylistSentence = useCallback(
    (gi, si, value) => {
      tts.stop();
      patchPlaylistPage(gi, (arr) => arr.map((s, i) => (i === si ? value : s)));
    },
    [tts]
  );
  const removePlaylistSentence = useCallback(
    (gi, si) => {
      tts.stop();
      patchPlaylistPage(gi, (arr) => arr.filter((_, i) => i !== si));
    },
    [tts]
  );
  const addPlaylistSentence = useCallback(
    (gi) => {
      tts.stop();
      patchPlaylistPage(gi, (arr) => [...arr, ""]);
    },
    [tts]
  );

  const handlePlayAll = useCallback(() => {
    if (!playableFlat.length) return;
    tracker.begin(); // 첫 재생 시작 시점에만 세션 생성(페이지 진입만으론 기록 없음)
    // 일반교재 1~2페이지 문장은 큐에서 제외 — 3페이지부터 기존 방식 그대로 재생.
    tts.playAll(playableFlat, {
      repeat: settings.repeat,
      rate: settings.rate,
      gapSeconds: settings.gapSeconds,
      lang: speakLang,
      onSentenceDone: (index) => tracker.recordSentenceFinish(playableOriginalIndices[index]),
    });
  }, [playableFlat, playableOriginalIndices, settings, speakLang, tts, tracker]);

  const handlePlayOne = useCallback(
    (index) => {
      if (index < 0 || index >= officialFlat.length) return;
      if (blockedIndexSet.has(index)) return; // 일반교재 1~2페이지 재생 차단
      tracker.begin();
      tts.speakOne(officialFlat[index], settings.rate, {
        lang: speakLang,
        onSentenceDone: () => tracker.recordSentenceFinish(index),
      });
    },
    [officialFlat, blockedIndexSet, settings.rate, speakLang, tts, tracker]
  );

  const handleSettingsChange = useCallback((key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  const playbackActive = tts.status === "playing" || tts.status === "paused";

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">🎧 듣고 따라 말하기</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500 sm:text-base">
            사진이나 PDF를 올리고, 한국어 문장을 반복해서 들으며 따라 말해 보세요.
          </p>
        </header>

        <div className="flex flex-col gap-4">
          {official && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
              <p className="text-xs font-semibold text-blue-500">🎧 공식 말문클릭 교재 학습</p>
              <p className="mt-1 break-keep text-sm font-bold text-blue-800">
                {official.playlist
                  ? official.bookTitle
                  : [official.bookTitle, official.stepTitle].filter(Boolean).join(" · ")}
              </p>
              {official.playlist && (
                <p className="mt-0.5 text-xs font-medium text-blue-700">
                  학습 범위: {official.rangeLabel} · 문장 듣기 {official.totalSentences}개 문장
                </p>
              )}
              <Link
                to={
                  official.bookId
                    ? `/listen-repeat-books/${official.bookId}`
                    : "/listen-repeat-books"
                }
                className="mt-1 inline-block text-xs font-medium text-blue-600 underline"
              >
                ← 훈련세트로 돌아가기
              </Link>
            </div>
          )}

          {isRegularTextbookLinked && blockedIndexSet.size > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-700">
              일반교재는 1~2페이지(표지·목차)의 음성 재생이 불가해요. 3페이지부터 들을 수 있어요.
            </div>
          )}

          {officialState === "loading" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm font-medium text-slate-600">
              공식 교재 문장을 불러오고 있어요...
            </div>
          )}

          {!isOfficialMode && <FilePicker onFiles={handleFiles} disabled={isWorking} />}

          {isWorking && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
              <p className="text-sm font-semibold text-blue-700">한국어 문장을 읽고 있어요...</p>
              <div
                className="mt-3 h-2 w-full overflow-hidden rounded-full bg-blue-100"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div
                  className="h-full rounded-full bg-blue-500 transition-all duration-200"
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-blue-500">{progress}% · {stage || "브라우저에서 처리 중"}</p>
            </div>
          )}

          {error && officialState === "error" ? (
            /* 공식 모드 실패 UX — 개인 업로드(FilePicker)로 fallback하지 않는다 */
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4" role="alert">
              <p className="text-sm font-semibold text-red-700">
                공식 교재 학습 정보를 불러오지 못했습니다.
              </p>
              <p className="mt-1 text-xs text-red-600">{error}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                >
                  다시 시도
                </button>
                <Link
                  to={official?.bookId ? `/listen-repeat-books/${official.bookId}` : "/listen-repeat-books"}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                >
                  교재로 돌아가기
                </Link>
              </div>
            </div>
          ) : (
            error && (
              <div
                className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
                role="alert"
              >
                {error}
              </div>
            )
          )}

          {notice && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-700">
              {notice}
            </div>
          )}

          {hasResult && (
            <>
              <PlaybackControls
                status={tts.status}
                settings={settings}
                onSettingsChange={handleSettingsChange}
                onPlay={handlePlayAll}
                onPause={tts.pause}
                onResume={tts.resume}
                onStop={tts.stop}
                disabled={playableFlat.length === 0}
              />
              {tts.hasTtsSupport &&
                !(speakLang === "en-US" ? tts.hasEnglishVoice : tts.hasKoreanVoice) && (
                  <p className="text-xs text-slate-500">
                    {speakLang === "en-US"
                      ? "이 브라우저에 영어 음성이 없어 기본 음성으로 들려줘요."
                      : "이 브라우저에 한국어 음성이 없어 기본 음성으로 들려줘요."}
                  </p>
                )}
              {!tts.hasTtsSupport && (
                <p className="text-xs text-slate-500">
                  이 브라우저는 음성 재생을 지원하지 않아요. 문장 읽기는 다른 브라우저에서
                  이용해 주세요.
                </p>
              )}
              {!officialPages && (
                <TextEditor
                  value={text}
                  onChange={handleTextChange}
                  onResplit={handleResplit}
                  disabled={playbackActive ? false : isWorking}
                />
              )}
              {officialPages ? (
                <OfficialPlaylistGroupedList
                  pages={officialPages}
                  activeIndex={
                    playbackActive
                      ? (playableOriginalIndices[tts.currentIndex] ?? -1)
                      : -1
                  }
                  onPlayOne={handlePlayOne}
                  onEditSentence={editPlaylistSentence}
                  onRemoveSentence={removePlaylistSentence}
                  onAddSentence={addPlaylistSentence}
                  disabled={!tts.hasTtsSupport}
                  blockedPageNumbers={blockedPageNumberSet}
                />
              ) : (
                <SentenceList
                  sentences={sentences}
                  translations={officialTranslations}
                  activeIndex={playbackActive ? tts.currentIndex : -1}
                  onPlayOne={handlePlayOne}
                  disabled={!tts.hasTtsSupport || blockedIndexSet.size > 0}
                />
              )}
            </>
          )}

          {official ? (
            <p className="text-xs leading-relaxed text-slate-400">
              공식 교재 문장은 말문클릭에 저장되어 제공돼요. 이 화면에서 수정한 내용은 서버에
              저장되지 않아요.
            </p>
          ) : (
            <p className="text-xs leading-relaxed text-slate-400">
              선택한 파일은 서버에 저장되지 않고 현재 기기의 브라우저에서만 처리됩니다.
              페이지를 벗어나면 파일과 추출 내용은 사라져요.
            </p>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
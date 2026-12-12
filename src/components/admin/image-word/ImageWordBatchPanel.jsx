import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Images, FlaskRound, Target, CheckCheck, WandSparkles, Filter, BookMarked, Save } from "lucide-react";
import UrlBatchInput from "./UrlBatchInput";
import ImageAnalysisProgress from "./ImageAnalysisProgress";
import ImageCandidateCard from "./ImageCandidateCard";
import ImageWordDryRunDialog from "./ImageWordDryRunDialog";
import ImageWordDictionaryPanel from "./ImageWordDictionaryPanel";
import { analyzeImageForWords } from "@/services/imageWordDiscoveryService";
import { importQuestionMaterial, manageQuestionMaterial } from "@/services/questionMaterialService";
import { runWithConcurrency, autoSelectCandidates, bulkCleanCandidates, applyDictionary, getUnknownWords } from "@/lib/imageWordBatchUtils";
import { toast } from "sonner";

const MAX_URLS = 100;

const DEFAULT_SETTINGS = {
  setName: "",
  language: "korean",
  difficulty: "beginner",
  targetCount: 5,
  timeLimitSeconds: 60,
  category: "사물",
  displayInstruction: "이미지를 보고 한국어 단어를 한 개씩 입력하세요.",
};

export default function ImageWordBatchPanel({ onImported } = {}) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [reachableUrls, setReachableUrls] = useState([]);
  const [analyzed, setAnalyzed] = useState([]); // [{ url, status, candidates, category, reviewCompleted, error }]
  const [analyzing, setAnalyzing] = useState(false);
  const [dryRunOpen, setDryRunOpen] = useState(false);
  const [reviewFilterOnly, setReviewFilterOnly] = useState(false);
  const [dictVersion, setDictVersion] = useState(0);
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setSettings((p) => ({ ...p, [key]: e?.target ? e.target.value : e }));

  // 초급은 AI가 실제로 보이는 독립 사물 개수만큼 target_word_count를 자동 산정한다(고정값 미사용).
  // 중·고급은 기존처럼 설정값(targetCount)을 그대로 사용한다.
  const isBeginner = settings.difficulty === "beginner";
  const aiTargetCount = isBeginner ? 12 : settings.targetCount;
  const cleanupTargetCount = isBeginner ? 12 : settings.targetCount;

  const handleReachable = (urls) => {
    const safeUrls = Array.isArray(urls) ? urls.filter((url) => typeof url === "string" && url.trim()).slice(0, MAX_URLS) : [];
    setReachableUrls(safeUrls);
    // 새 URL 목록에 없는 분석 항목 제거, 새 URL은 pending 추가
    setAnalyzed((prev) => {
      const previous = Array.isArray(prev) ? prev : [];
      const next = previous.filter((it) => it?.url && safeUrls.includes(it.url));
      const existing = new Set(next.map((it) => it.url));
      for (const u of safeUrls) {
        if (!existing.has(u)) {
          next.push({ url: u, status: "pending", candidates: [], category: settings.category, reviewCompleted: false, error: null });
        }
      }
      return next.slice(0, MAX_URLS);
    });
  };

  const updateItem = (index, patch) => {
    setAnalyzed((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  };

  const candidateUpdate = (index, ci, patch) => {
    setAnalyzed((prev) =>
      prev.map((it, i) => {
        if (i !== index) return it;
        const candidates = (Array.isArray(it?.candidates) ? it.candidates : []).map((c, j) => (j === ci ? { ...c, ...patch } : c));
        return { ...it, candidates };
      })
    );
  };
  const toggleCandidate = (index, ci, v) => candidateUpdate(index, ci, { selected: v });
  const addCandidate = (index) => {
    setAnalyzed((prev) =>
      prev.map((it, i) =>
        i === index ? { ...it, candidates: [...(Array.isArray(it?.candidates) ? it.candidates : []), { word: "", category: it?.category || settings.category || "사물", aliases: [], confidence: 100, selected: true }] } : it
      )
    );
  };
  const removeCandidate = (index, ci) => {
    setAnalyzed((prev) =>
      prev.map((it, i) => {
        if (i !== index) return it;
        return { ...it, candidates: (Array.isArray(it?.candidates) ? it.candidates : []).filter((_, j) => j !== ci) };
      })
    );
  };
  const addAlias = (index, ci, alias) => {
    setAnalyzed((prev) =>
      prev.map((it, i) => {
        if (i !== index) return it;
        return { ...it, candidates: (Array.isArray(it?.candidates) ? it.candidates : []).map((c, j) => (j === ci ? { ...c, aliases: [...(Array.isArray(c?.aliases) ? c.aliases : []), alias] } : c)) };
      })
    );
  };
  const removeAlias = (index, ci, ai) => {
    setAnalyzed((prev) =>
      prev.map((it, i) => {
        if (i !== index) return it;
        return { ...it, candidates: (Array.isArray(it?.candidates) ? it.candidates : []).map((c, j) => (j === ci ? { ...c, aliases: (Array.isArray(c?.aliases) ? c.aliases : []).filter((_, k) => k !== ai) } : c)) };
      })
    );
  };
  const toggleReview = (index, v) => updateItem(index, { reviewCompleted: v });

  const autoSelectCard = (index) => {
    setAnalyzed((prev) => prev.map((it, i) => {
      if (i !== index || it.status !== "success") return it;
      return { ...it, candidates: autoSelectCandidates(it.candidates, cleanupTargetCount) };
    }));
  };
  const autoSelectAll = () => {
    setAnalyzed((prev) => prev.map((it) => (it.status === "success" ? { ...it, candidates: autoSelectCandidates(it.candidates, cleanupTargetCount) } : it)));
  };
  const selectAllAll = () => {
    setAnalyzed((prev) => prev.map((it) => (it.status === "success" ? { ...it, candidates: (Array.isArray(it?.candidates) ? it.candidates : []).map((c) => ({ ...c, selected: true })) } : it)));
  };
  const cleanupAll = () => {
    setAnalyzed((prev) => prev.map((it) => {
      if (it.status !== "success") return it;
      const { candidates, selectedCount, reviewNeeded, reviewReasons } = bulkCleanCandidates(Array.isArray(it?.candidates) ? it.candidates : [], cleanupTargetCount, settings.difficulty, isBeginner);
      return { ...it, candidates, cleanupStatus: { cleaned: true, reviewNeeded, reviewReasons, selectedCount } };
    }));
  };
  const applyDictionaryAll = () => {
    setAnalyzed((prev) => prev.map((it) => {
      if (it.status !== "success") return it;
      const withDict = applyDictionary(Array.isArray(it?.candidates) ? it.candidates : []);
      const { candidates, selectedCount, reviewNeeded, reviewReasons } = bulkCleanCandidates(withDict, cleanupTargetCount, settings.difficulty, isBeginner);
      return { ...it, candidates, cleanupStatus: { cleaned: true, reviewNeeded, reviewReasons, selectedCount } };
    }));
  };
  const prepareForSave = () => {
    setAnalyzed((prev) => prev.map((it) => {
      if (it.status !== "success") return it;
      const withDict = applyDictionary(Array.isArray(it?.candidates) ? it.candidates : []);
      const { candidates, selectedCount, reviewNeeded, reviewReasons } = bulkCleanCandidates(withDict, cleanupTargetCount, settings.difficulty, isBeginner);
      return { ...it, candidates, cleanupStatus: { cleaned: true, reviewNeeded, reviewReasons, selectedCount } };
    }));
    setDryRunOpen(true);
  };

  const handleSaveToQuestionBank = async () => {
    if (saving) return;
    const items = reviewedItems;
    if (items.length === 0) {
      toast.error("검수 완료된 항목이 없습니다.");
      return;
    }
    const materialCode = (settings.setName || `image_word_typing_${settings.language}_${settings.difficulty}_${Date.now()}`)
      .toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "").slice(0, 120);
    const rows = items.map((item) => {
      const selected = (item.candidates || []).filter((c) => c.selected && c.word);
      const words = selected.map((c) => c.word);
      const aliases = {};
      selected.forEach((c) => {
        if (Array.isArray(c.aliases) && c.aliases.length > 0) aliases[c.word] = c.aliases;
      });
      return {
        language_type: settings.language,
        level: settings.difficulty,
        game_type: "image_word_typing",
        usage_type: "practice",
        question: item.url,
        answer: words.join(","),
        meaning: "",
        pronunciation: "",
        is_active: "true",
        image_url: item.url,
        target_word_count: isBeginner ? String(words.length) : String(settings.targetCount || words.length),
        time_limit: String(settings.timeLimitSeconds || 60),
        aliases: JSON.stringify(aliases),
      };
    });
    setSaving(true);
    try {
      const result = await importQuestionMaterial({
        fileName: `${materialCode}.csv`,
        materialCode,
        gameType: "image_word_typing",
        language: settings.language,
        difficulty: settings.difficulty,
        rows,
        adminNote: `이미지 단어 찾기 일괄 제작 (${items.length}건)`,
      });
      if (!result?.ok) {
        throw new Error(result?.error || "import_failed");
      }
      const batchCode = result?.batch?.batch_code;
      let activated = false;
      if (batchCode) {
        try {
          const act = await manageQuestionMaterial("activate", batchCode);
          activated = Boolean(act?.ok);
        } catch {
          activated = false;
        }
      }
      toast.success(activated
        ? `${items.length}건 저장 후 즉시 게임에 적용했습니다.`
        : `${items.length}건 저장 완료(초안). 관리자 문제은행에서 승인·활성화해 주세요.`);
      if (typeof onImported === "function") onImported();
    } catch (e) {
      toast.error(`저장 실패: ${e?.message || "오류"}`);
    } finally {
      setSaving(false);
    }
  };

  const analyzeAll = async (onlyFailed = false) => {
    if (analyzing) return;
    const targets = analyzed
      .map((it, i) => ({ it, i }))
      .filter(({ it }) => (onlyFailed ? it.status === "failed" : it.status === "pending"));
    if (targets.length === 0) return;
    setAnalyzing(true);
    try {
      const tasks = targets.map(({ it, i }) => async () => {
        updateItem(i, { status: "analyzing", error: null });
        try {
          const res = await analyzeImageForWords({ imageUrl: it.url, targetCount: aiTargetCount, language: settings.language, difficulty: settings.difficulty });
          if (!res?.ok) throw new Error(res?.error || "analyze_failed");
          const raw = (res.words || []).map((w) => ({ word: w.canonical, aliases: w.aliases || [], confidence: w.confidence ?? 100, category: "사물", selected: false }));
          const withDict = applyDictionary(raw);
          const { candidates, selectedCount, reviewNeeded, reviewReasons } = bulkCleanCandidates(withDict, cleanupTargetCount, settings.difficulty, isBeginner);
          updateItem(i, { status: "success", candidates, cleanupStatus: { cleaned: true, reviewNeeded, reviewReasons, selectedCount }, error: null });
        } catch (e) {
          updateItem(i, { status: "failed", error: e?.message || "error" });
        }
      });
      await runWithConcurrency(tasks, 3);
    } finally {
      setAnalyzing(false);
    }
  };

  const unknownWords = useMemo(() => getUnknownWords(analyzed.flatMap((it) => it.candidates || [])), [analyzed, dictVersion]);

  const progress = useMemo(() => {
    const total = analyzed.length;
    const completed = analyzed.filter((it) => it.status === "success" || it.status === "failed").length;
    const success = analyzed.filter((it) => it.status === "success").length;
    const failed = analyzed.filter((it) => it.status === "failed").length;
    const remaining = total - completed;
    return { total, completed, success, failed, remaining };
  }, [analyzed]);

  const reviewedItems = useMemo(() => analyzed.filter((it) => it.reviewCompleted && it.status === "success" && (it.candidates || []).some((c) => c.selected && c.word)), [analyzed]);

  const canAnalyze = analyzed.some((it) => it.status === "pending");
  const canRetry = analyzed.some((it) => it.status === "failed");
  const reviewNeededCount = analyzed.filter((it) => it.cleanupStatus?.reviewNeeded).length;

  return (
    <Card className="notranslate border-violet-200" translate="no">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <Images className="h-5 w-5 text-violet-600" />
          이미지 단어 찾기 일괄 제작
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-xl border border-violet-200 bg-violet-50 p-3">
          <p className="text-xs font-medium text-violet-700">
            game_type=<b>image_word_typing</b> · 검수 완료 데이터를 기존 QuestionBank Import 파이프라인으로 저장합니다. AI 분석은 문제 제작 시 1회만 실행하며, 플레이 중 AI 호출은 없습니다.
          </p>
        </div>

        {/* 공통 설정 */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-slate-800">공통 설정</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-1">
              <Label className="text-xs text-slate-500">세트 이름</Label>
              <Input value={settings.setName} onChange={set("setName")} placeholder="예: image_word_typing_korean_beginner_set_001" className="mt-1" />
            </div>
            <div>
              <Label className="text-xs text-slate-500">언어</Label>
              <select value={settings.language} onChange={set("language")} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm">
                <option value="korean">korean</option>
                <option value="english">english</option>
              </select>
            </div>
            <div>
              <Label className="text-xs text-slate-500">문제 레벨</Label>
              <select value={settings.difficulty} onChange={set("difficulty")} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm">
                <option value="beginner">초급자</option>
                <option value="intermediate_advanced">중급·고급자</option>
              </select>
            </div>
            <div>
              <Label className="text-xs text-slate-500">이미지당 목표 정답 수</Label>
              {isBeginner ? (
                <div className="mt-1 flex h-9 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-medium text-emerald-700">
                  자동 · 이미지에 실제 보이는 사물 수
                </div>
              ) : (
                <Input type="number" min={1} max={20} value={settings.targetCount} onChange={(e) => setSettings((p) => ({ ...p, targetCount: Number(e.target.value) || 0 }))} className="mt-1" />
              )}
            </div>
            <div>
              <Label className="text-xs text-slate-500">이미지당 제한시간(초)</Label>
              <Input type="number" min={10} max={300} value={settings.timeLimitSeconds} onChange={(e) => setSettings((p) => ({ ...p, timeLimitSeconds: Number(e.target.value) || 0 }))} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs text-slate-500">카테고리(이미지 기본)</Label>
              <select value={settings.category} onChange={set("category")} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm">
                {["사람", "사물", "음식", "동물", "장소", "행동", "상태"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Label className="text-xs text-slate-500">안내 문구</Label>
              <Textarea value={settings.displayInstruction} onChange={set("displayInstruction")} className="mt-1 min-h-[60px]" />
            </div>
          </div>
        </div>

        <ImageWordDictionaryPanel unknownWords={unknownWords} onDictionaryChanged={() => setDictVersion((v) => v + 1)} />

        <UrlBatchInput onReachableUrlsChange={handleReachable} />

        <ImageAnalysisProgress
          analyzing={analyzing}
          total={progress.total}
          completed={progress.completed}
          success={progress.success}
          failed={progress.failed}
          remaining={progress.remaining}
          canAnalyze={canAnalyze}
          canRetry={canRetry}
          onAnalyze={() => analyzeAll(false)}
          onRetryFailed={() => analyzeAll(true)}
        />

        {analyzed.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-800">이미지별 검수 카드 ({reviewFilterOnly ? reviewNeededCount : analyzed.length})</h3>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={applyDictionaryAll} className="rounded-lg bg-indigo-600 hover:bg-indigo-700">
                  <BookMarked className="mr-1.5 h-4 w-4" /> Dictionary 적용
                </Button>
                <Button type="button" size="sm" onClick={cleanupAll} className="rounded-lg bg-violet-600 hover:bg-violet-700">
                  <WandSparkles className="mr-1.5 h-4 w-4" /> 전체 AI 후보 자동 정리
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={autoSelectAll} className="rounded-lg">
                  <Target className="mr-1.5 h-4 w-4" /> 전체 카드 목표 개수 자동 맞춤
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={selectAllAll} className="rounded-lg">
                  <CheckCheck className="mr-1.5 h-4 w-4" /> 전체 후보 다시 선택
                </Button>
                <Button type="button" variant={reviewFilterOnly ? "default" : "outline"} size="sm" onClick={() => setReviewFilterOnly((v) => !v)} className="rounded-lg">
                  <Filter className="mr-1.5 h-4 w-4" /> 검토 필요만 보기 ({reviewNeededCount})
                </Button>
              </div>
            </div>
            {analyzed.map((item, i) => {
              if (reviewFilterOnly && !item.cleanupStatus?.reviewNeeded) return null;
              return (
                <ImageCandidateCard
                  key={`${item?.url || "missing"}-${i}`}
                  index={i}
                  item={item}
                  settings={settings}
                  onUpdateItem={updateItem}
                  onCandidateUpdate={candidateUpdate}
                  onToggleCandidate={toggleCandidate}
                  onAddCandidate={addCandidate}
                  onRemoveCandidate={removeCandidate}
                  onAddAlias={addAlias}
                  onRemoveAlias={removeAlias}
                  onToggleReview={toggleReview}
                  targetCount={settings.targetCount}
                  autoTargetCount={isBeginner}
                  onAutoSelect={autoSelectCard}
                  cleanupStatus={item.cleanupStatus}
                />
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-sm text-slate-600">
            검수 완료 항목: <b className="text-slate-800">{reviewedItems.length}</b>건
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={handleSaveToQuestionBank} disabled={saving || reviewedItems.length === 0} className="rounded-xl bg-emerald-600 hover:bg-emerald-700">
              <Save className="mr-2 h-4 w-4" /> {saving ? "저장 중..." : "문제은행 저장"}
            </Button>
            <Button onClick={prepareForSave} disabled={reviewedItems.length === 0} className="rounded-xl bg-violet-600 hover:bg-violet-700">
              <FlaskRound className="mr-2 h-4 w-4" /> Dry Run
            </Button>
          </div>
        </div>

        <ImageWordDryRunDialog
          open={dryRunOpen}
          onOpenChange={setDryRunOpen}
          reviewedItems={reviewedItems}
          settings={settings}
        />
      </CardContent>
    </Card>
  );
}
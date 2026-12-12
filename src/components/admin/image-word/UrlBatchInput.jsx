import React, { useMemo, useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Link2, Upload, CheckCircle2, AlertTriangle } from "lucide-react";
import SafeRemoteImage from "./SafeRemoteImage";
import {
  parseUrlLines,
  extractUrlsFromText,
  checkImageReachable,
  summarizeUrlItems,
} from "@/lib/imageWordBatchUtils";

const STATUS_META = {
  valid: { label: "형식 통과", tone: "bg-blue-50 text-blue-700" },
  duplicate: { label: "중복", tone: "bg-slate-100 text-slate-500" },
  invalid: { label: "형식 오류", tone: "bg-red-50 text-red-700" },
  reachable: { label: "정상", tone: "bg-emerald-50 text-emerald-700" },
  unreachable: { label: "접근 실패", tone: "bg-amber-50 text-amber-700" },
};

const itemKey = (item, index) => `${item.url || item.raw || "empty"}::${index}`;

export default function UrlBatchInput({ onReachableUrlsChange }) {
  const [rawText, setRawText] = useState("");
  const [items, setItems] = useState([]);
  const [checking, setChecking] = useState(false);
  const fileRef = useRef(null);

  const summary = useMemo(() => summarizeUrlItems(items), [items]);

  const publishReachable = (nextItems) => {
    const reachable = (nextItems || [])
      .filter((item) => item?.status === "reachable" && item?.url)
      .map((item) => item.url);
    onReachableUrlsChange?.(reachable);
  };

  const applyText = (text) => {
    const parsed = parseUrlLines(text);
    setRawText(text);
    setItems(parsed);
    // Typing/editing invalidates previous reachability. The parent should not
    // retain stale cards after the URL list changes.
    publishReachable([]);
  };

  const handleChange = (event) => {
    applyText(event.target.value);
  };

  const handleTxtFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const urls = extractUrlsFromText(text);
      if (urls.length === 0) return;
      applyText(`${rawText ? `${rawText}\n` : ""}${urls.join("\n")}`);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleCheck = async () => {
    if (checking) return;

    // Reparse from the textarea so the check never relies on stale state.
    const baseItems = parseUrlLines(rawText);
    const targets = baseItems
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.status === "valid");

    if (targets.length === 0) {
      setItems(baseItems);
      publishReachable([]);
      return;
    }

    setChecking(true);
    try {
      const checks = await Promise.all(
        targets.map(async ({ item, index }) => ({
          index,
          ok: await checkImageReachable(item.url),
        }))
      );

      const byIndex = new Map(checks.map((result) => [result.index, result.ok]));
      const nextItems = baseItems.map((item, index) => {
        if (!byIndex.has(index)) return item;
        return { ...item, status: byIndex.get(index) ? "reachable" : "unreachable" };
      });

      // One immutable update, then one parent notification. This avoids a
      // partially rendered list while React is reconciling dynamic cards.
      setItems(nextItems);
      publishReachable(nextItems);
    } catch (error) {
      console.error("[UrlBatchInput] link check failed", error);
      setItems(baseItems);
      publishReachable([]);
    } finally {
      setChecking(false);
    }
  };

  const cards = [
    { label: "전체 URL", value: summary.total, tone: "text-slate-800" },
    { label: "정상(접근OK)", value: summary.reachable, tone: "text-emerald-600" },
    { label: "중복", value: summary.duplicate, tone: "text-slate-500" },
    { label: "형식 오류", value: summary.invalid, tone: "text-red-600" },
    { label: "접근 실패", value: summary.unreachable, tone: "text-amber-600" },
  ];

  return (
    <div className="notranslate rounded-2xl border border-slate-200 bg-white p-5" translate="no">
      <div className="flex items-center gap-2">
        <Link2 className="h-5 w-5 text-blue-600" />
        <h3 className="text-sm font-bold text-slate-800">이미지 URL 일괄 입력</h3>
      </div>
      <p className="mt-1 text-xs text-slate-500">한 줄에 URL 하나. 최소 1개·최대 100개. http/https만 허용. 빈 줄·중복은 자동 제거.</p>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <Label className="text-xs text-slate-500">URL 목록 (textarea)</Label>
          <Textarea
            value={rawText}
            onChange={handleChange}
            placeholder={"https://images.unsplash.com/photo-...\nhttps://media.base44.com/..."}
            className="mt-2 min-h-[180px] font-mono text-xs"
          />
          <div className="mt-2 flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} className="rounded-lg">
              <Upload className="mr-1.5 h-4 w-4" /> TXT 파일에서 URL 추출
            </Button>
            <input ref={fileRef} type="file" accept=".txt,text/plain" onChange={handleTxtFile} className="hidden" />
            <Button type="button" size="sm" onClick={handleCheck} disabled={checking || summary.valid === 0} className="rounded-lg bg-blue-600 hover:bg-blue-700">
              {checking ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-4 w-4" />}
              링크 검사
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {cards.map((card) => (
              <div key={card.label} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-500">{card.label}</p>
                <p className={`mt-1 text-xl font-bold ${card.tone}`}>{card.value}</p>
              </div>
            ))}
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <p className="text-xs text-blue-700">링크 검사 후 <b>정상(접근 OK)</b> 항목만 AI 분석 대상이 됩니다.</p>
          </div>
        </div>
      </div>

      {items.length > 0 && (
        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-3">
          {items.map((item, index) => {
            const meta = STATUS_META[item.status] || STATUS_META.invalid;
            return (
              <div key={itemKey(item, index)} className="flex items-center gap-3 rounded-lg border border-slate-100 bg-white p-2">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <SafeRemoteImage src={item.url} alt="" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-slate-600">{item.url || item.raw}</p>
                  <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.tone}`}>{meta.label}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

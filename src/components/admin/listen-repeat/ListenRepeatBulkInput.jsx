import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SaveAll, Split } from "lucide-react";
import { parseBulkPages, parseRawSentenceLines } from "@/lib/listenRepeatRawText";

// 🎧 관리자 전체 원문 일괄 입력 — [PAGE n] 블록을 페이지별 textarea로 분리하고
// 분리 결과를 한 번에 저장한다([전체 저장]).
// [페이지별 분리]는 자동 저장 없음 — [전체 저장]이 실제 DB 저장을 담당한다.
export default function ListenRepeatBulkInput({
  steps,
  onApply,
  onSaveAll,
  savingAll,
  saveAllMessage,
}) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");

  const handleSplit = () => {
    const pages = parseBulkPages(text);
    if (!pages.length) {
      setMessage("[PAGE 1] 형식 마커와 문장이 없어요. 형식을 확인해 주세요.");
      return;
    }
    const applied = onApply(pages) || [];
    if (!applied.length) {
      setMessage("분리할 내용이 없어요.");
      return;
    }
    setMessage(
      `페이지 ${applied.join(", ")}에 분리했어요. 아직 저장되지 않았어요. 내용을 확인한 뒤 [전체 저장]을 눌러주세요.`
    );
  };

  const sortedSteps = (Array.isArray(steps) ? steps : [])
    .slice()
    .sort((a, b) => (Number(a.step_number) || 0) - (Number(b.step_number) || 0));

  return (
    <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor="listen-repeat-bulk-input" className="text-blue-800">
          전체 원문 일괄 입력
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={handleSplit}
            className="rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <Split className="mr-1 h-4 w-4" />
            페이지별 분리
          </Button>
          {onSaveAll && (
            <Button
              size="sm"
              onClick={onSaveAll}
              disabled={savingAll}
              className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <SaveAll className="mr-1 h-4 w-4" />
              {savingAll ? "저장 중..." : "전체 저장"}
            </Button>
          )}
        </div>
      </div>
      <Textarea
        id="listen-repeat-bulk-input"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setMessage("");
        }}
        rows={10}
        className="mt-2 bg-white font-medium leading-relaxed"
        placeholder={"[PAGE 1]\n문장1\n문장2\n\n[PAGE 2]\n문장1\n문장2"}
        aria-label="전체 원문 일괄 입력"
      />
      <p className="mt-1.5 text-xs text-slate-500">
        [PAGE 1], [PAGE 2] ... 마커 다음 줄부터 한 줄 1문장으로 입력하세요. [페이지별 분리]는
        각 페이지의 원문 textarea에만 반영되고, [전체 저장]을 눌러야 저장돼요.
      </p>
      {message && (
        <p className="mt-2 text-xs font-medium text-blue-700" role="status">
          {message}
        </p>
      )}
      {saveAllMessage && (
        <p className="mt-2 text-xs font-semibold text-emerald-700" role="status">
          {saveAllMessage}
        </p>
      )}
      {sortedSteps.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
          {sortedSteps.map((s) => {
            const n = Number(s.step_number) || 0;
            return (
              <span key={s.id || `draft-${n}`}>
                PAGE {n}: {parseRawSentenceLines(s.rawText).length}문장
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
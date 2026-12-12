import { useState } from "react";
import { Plus, Trash2, ChevronUp, ChevronDown, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isAllowedImageUrl, findDuplicateImageUrls } from "@/lib/validationUtils";

/**
 * 공지사항 이미지 링크 목록 에디터. 최대 10개, 추가/삭제/이동/미리보기/중복·형식 검증.
 */
export default function ImageUrlListEditor({ value = [], onChange, max = 10 }) {
  const [previewOpen, setPreviewOpen] = useState({});
  const [failed, setFailed] = useState(() => new Set());
  const urls = Array.isArray(value) ? value.filter((u) => u !== undefined).map((u) => u || "") : [];
  const dups = findDuplicateImageUrls(urls);

  const update = (i, v) => onChange(urls.map((u, idx) => (idx === i ? v : u)));
  const add = () => { if (urls.length < max) onChange([...urls, ""]); };
  const remove = (i) => onChange(urls.filter((_, idx) => idx !== i));
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= urls.length) return;
    const next = [...urls];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500" aria-live="polite">이미지 {urls.length} / {max}</span>
        <Button type="button" variant="outline" size="sm" onClick={add} disabled={urls.length >= max}>
          <Plus className="mr-1 h-4 w-4" /> 이미지 링크 추가
        </Button>
      </div>
      {urls.map((url, i) => {
        const trimmed = (url || "").trim();
        const valid = !trimmed || isAllowedImageUrl(trimmed);
        const isDup = trimmed && dups.has(trimmed);
        const open = !!previewOpen[i];
        return (
          <div key={i} className="rounded-xl border border-slate-200 p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                value={url}
                onChange={(e) => update(i, e.target.value)}
                placeholder="https:// 이미지 URL"
                aria-label={`이미지 ${i + 1} URL`}
                aria-invalid={!!(trimmed && !valid)}
              />
              <div className="flex items-center gap-1">
                <Button type="button" variant="ghost" size="icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label="순서 위로 이동"><ChevronUp className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon" onClick={() => move(i, 1)} disabled={i === urls.length - 1} aria-label="순서 아래로 이동"><ChevronDown className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)} aria-label="이미지 링크 삭제"><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
            {trimmed && !valid && <p className="mt-2 text-xs text-red-600">이미지를 불러올 수 있는 올바른 링크를 입력해 주세요.</p>}
            {trimmed && isDup && valid && <p className="mt-1 text-xs text-amber-600">중복된 이미지 링크입니다.</p>}
            {trimmed && valid && (
              <div className="mt-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setPreviewOpen((s) => ({ ...s, [i]: !open }))}>
                  <ImageIcon className="mr-1 h-3.5 w-3.5" /> {open ? "미리보기 닫기" : "미리보기"}
                </Button>
                {open && (
                  <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
                    {failed.has(i) ? (
                      <p className="py-6 text-center text-xs text-red-600">이미지를 불러올 수 있는 올바른 링크를 입력해 주세요.</p>
                    ) : (
                      <img
                        src={trimmed}
                        alt={`이미지 ${i + 1} 미리보기`}
                        className="max-h-48 w-auto max-w-full rounded"
                        onError={() => setFailed((s) => { const n = new Set(s); n.add(i); return n; })}
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
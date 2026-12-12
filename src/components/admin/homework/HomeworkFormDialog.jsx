import React, { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GAME_CATALOG } from "@/lib/gameCatalog";
import { GAME_START_CONFIG } from "@/lib/gameStartConfig";
import { validateHomeworkDraft, HOMEWORK_KIND_LABELS, gameLevelsOf } from "@/lib/homework";
import { ESCAPE_COURSES } from "@/lib/escapeMaze";

const LEVEL_LABEL = { beginner: "초급", intermediate: "중급", advanced: "고급", intermediate_advanced: "중·고급" };

function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const GAME_OPTIONS = GAME_CATALOG.filter((g) => GAME_START_CONFIG[g.code] && g.status !== "comingSoon");

export default function HomeworkFormDialog({ open, onOpenChange, editing, students, textbooks, busy, onSave }) {
  const [draft, setDraft] = useState({
    title: "",
    kind: "game",
    instructions: "",
    game_code: "fill_blank",
    difficulty: "any",
    min_score: 0,
    escape_course: "any",
    textbook_id: "",
    textbook_target_percent: 100,
    due_at: "",
    target_type: "all",
    target_user_ids: [],
  });
  const [errors, setErrors] = useState({});
  const [studentQuery, setStudentQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setStudentQuery("");
    if (editing) {
      setDraft({
        title: editing.title || "",
        kind: editing.kind || "game",
        instructions: editing.instructions || "",
        game_code: editing.game_code || "fill_blank",
        difficulty: editing.difficulty || "any",
        min_score: editing.min_score || 0,
        escape_course: editing.escape_course || "any",
        textbook_id: editing.textbook_id || "",
        textbook_target_percent: editing.textbook_target_percent || 100,
        due_at: toLocalInput(editing.due_at),
        target_type: editing.target_type || "all",
        target_user_ids: Array.isArray(editing.target_user_ids) ? editing.target_user_ids : [],
      });
    } else {
      const now = new Date();
      const due = new Date(now.getTime() + 7 * 24 * 3600000);
      setDraft({
        title: "",
        kind: "game",
        instructions: "",
        game_code: "fill_blank",
        difficulty: "any",
        min_score: 0,
        escape_course: "any",
        textbook_id: textbooks[0]?.id || "",
        textbook_target_percent: 100,
        due_at: toLocalInput(due.toISOString()),
        target_type: "all",
        target_user_ids: [],
      });
    }
  }, [open, editing, textbooks]);

  const levels = useMemo(() => gameLevelsOf(draft.game_code), [draft.game_code]);
  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => `${s.name} ${s.email}`.toLowerCase().includes(q));
  }, [students, studentQuery]);

  const set = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

  const submit = async () => {
    const payload = {
      ...draft,
      due_at: draft.due_at ? new Date(draft.due_at).toISOString() : "",
      min_score: Number(draft.min_score) || 0,
      textbook_target_percent: Number(draft.textbook_target_percent) || 100,
    };
    const check = validateHomeworkDraft(payload);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    const textbook = textbooks.find((b) => b.id === draft.textbook_id);
    const res = await onSave({
      ...payload,
      textbook_slug: textbook?.slug || "",
      textbook_title: textbook?.title || "",
    });
    if (!res.ok) setErrors({ ...(res.errors || {}), _global: res.errors?._global || "저장에 실패했습니다." });
  };

  const field = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400";
  const label = "text-xs font-bold text-slate-600";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "숙제 수정" : "숙제 만들기"}</DialogTitle>
          <DialogDescription>
            학생 알림 벨에 미완료 숙제로 표시되고, 관리자 화면에서 완료·미완료가 자동 계산됩니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label className={label}>숙제 이름</label>
            <input value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="예: 이번 주 빈칸 채우기 3판" className={field} />
            {errors.title && <p className="mt-1 text-xs font-medium text-red-600">{errors.title}</p>}
          </div>

          <div>
            <label className={label}>숙제 종류</label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {Object.entries(HOMEWORK_KIND_LABELS).map(([key, text]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => set({ kind: key })}
                  className={
                    "rounded-full px-3.5 py-1.5 text-xs font-bold transition " +
                    (draft.kind === key ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300")
                  }
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          {draft.kind === "game" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className={label}>게임</label>
                <select value={draft.game_code} onChange={(e) => set({ game_code: e.target.value, difficulty: "any" })} className={field}>
                  {GAME_OPTIONS.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label}>난이도</label>
                <select value={draft.difficulty} onChange={(e) => set({ difficulty: e.target.value })} className={field}>
                  <option value="any">무관 (아무 난이도)</option>
                  {levels.map((l) => (
                    <option key={l} value={l}>
                      {LEVEL_LABEL[l] || l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label}>최소 점수(선택)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draft.min_score}
                  onChange={(e) => set({ min_score: e.target.value })}
                  className={field}
                />
                {errors.min_score && <p className="mt-1 text-xs font-medium text-red-600">{errors.min_score}</p>}
                <p className="mt-1 text-[11px] text-slate-400">0이면 완료만 해도 숙제 완료</p>
              </div>
            </div>
          )}

          {draft.kind === "escape" && (
            <div>
              <label className={label}>미로 코스</label>
              <select value={draft.escape_course} onChange={(e) => set({ escape_course: e.target.value })} className={field}>
                <option value="any">무관 (아무 코스)</option>
                {ESCAPE_COURSES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} 코스
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-400">방탈출을 끝까지 탈출한 기록으로 완료를 판정합니다(로그인 필요).</p>
            </div>
          )}

          {draft.kind === "textbook" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className={label}>교재</label>
                <select value={draft.textbook_id} onChange={(e) => set({ textbook_id: e.target.value })} className={field}>
                  <option value="">교재 선택</option>
                  {textbooks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
                {errors.textbook_id && <p className="mt-1 text-xs font-medium text-red-600">{errors.textbook_id}</p>}
              </div>
              <div>
                <label className={label}>완료 기준</label>
                <div className="mt-1 flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={draft.textbook_target_percent}
                    onChange={(e) => set({ textbook_target_percent: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
                  />
                  <span className="text-sm text-slate-500">%</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">100%면 '학습 완료' 처리 기준</p>
                {errors.textbook_target_percent && <p className="mt-1 text-xs font-medium text-red-600">{errors.textbook_target_percent}</p>}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={label}>마감일</label>
              <input type="datetime-local" value={draft.due_at} onChange={(e) => set({ due_at: e.target.value })} className={field} />
              {errors.due_at && <p className="mt-1 text-xs font-medium text-red-600">{errors.due_at}</p>}
            </div>
            <div>
              <label className={label}>대상</label>
              <select value={draft.target_type} onChange={(e) => set({ target_type: e.target.value })} className={field}>
                <option value="all">전체 학습자</option>
                <option value="selected">선택한 학생</option>
              </select>
            </div>
          </div>

          {draft.target_type === "selected" && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2">
                <input
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="학생 이름 검색"
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-blue-400"
                />
                <span className="shrink-0 text-xs text-slate-500">{draft.target_user_ids.length}명 선택</span>
              </div>
              <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                {filteredStudents.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={draft.target_user_ids.includes(s.id)}
                      onChange={() =>
                        set({
                          target_user_ids: draft.target_user_ids.includes(s.id)
                            ? draft.target_user_ids.filter((x) => x !== s.id)
                            : [...draft.target_user_ids, s.id],
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    {s.name}
                  </label>
                ))}
                {filteredStudents.length === 0 && <p className="px-1 py-2 text-xs text-slate-400">검색 결과가 없습니다.</p>}
              </div>
              {draft.target_user_ids.length === 0 && <p className="mt-1 text-[11px] text-red-500">대상 학생을 1명 이상 선택해 주세요.</p>}
            </div>
          )}

          <div>
            <label className={label}>안내 문구(선택)</label>
            <textarea
              value={draft.instructions}
              onChange={(e) => set({ instructions: e.target.value })}
              rows={2}
              placeholder="예: 3판까지 해 오세요. 모르는 단어는 적어서 질문해 주세요."
              className={field}
            />
          </div>

          {errors._global && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{errors._global}</p>}
          {errors.target_user_ids && <p className="text-xs font-medium text-red-600">{errors.target_user_ids}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy} className="rounded-xl">
            취소
          </Button>
          <Button onClick={submit} disabled={busy} className="rounded-xl bg-blue-600 hover:bg-blue-700">
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
            {editing ? "수정 저장" : "숙제 내기"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

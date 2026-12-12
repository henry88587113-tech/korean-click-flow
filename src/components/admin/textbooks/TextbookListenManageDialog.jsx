import React, { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Headphones, Link2, Plus, Trash2 } from "lucide-react";
import ListenRepeatStepEditor from "@/components/admin/listen-repeat/ListenRepeatStepEditor";
import ListenRepeatCsvUpload from "@/components/admin/listen-repeat/ListenRepeatCsvUpload";

// 🎧 교재별 듣고 따라 말하기 설정/관리 다이얼로그.
// - 미연결 교재: ListenRepeatBook 신규 생성(textbook_id·제목·표지·Webzine URL은 현재
//   Textbook에서 자동 주입 — 관리자가 다시 입력하지 않는다).
// - 연결 교재: 기존 관리 UI(공개 스위치 + ListenRepeatStepEditor STEP/SET/PAGE/문장 전체
//   저장 + 삭제)를 그대로 재사용한다. 새 Entity/새 시스템은 만들지 않는다.
// - 이 다이얼로그는 Textbook 레코드를 절대 수정·삭제하지 않는다.
export default function TextbookListenManageDialog({
  open,
  onOpenChange,
  textbook,
  connectedBooks = [],
  onChanged,
}) {
  const [books, setBooks] = useState([]);
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    sort_order: 0,
    active: true,
    show_in_listen_library: false, // 노출 위치 기본: 일반교재만
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [openStepBookId, setOpenStepBookId] = useState(null);
  // 입력 방식: ① 페이지별 직접 입력 ② CSV 일괄 업로드 (기존 STEP 편집 UI 유지)
  const [inputMode, setInputMode] = useState("manual");
  const [reloadKey, setReloadKey] = useState(0); // CSV 저장 후 직접 입력 편집기 재로딩

  const loadLinkedBooks = useCallback(async (ids) => {
    if (!ids.length) {
      setBooks([]);
      return;
    }
    setLoadingBooks(true);
    try {
      const fetched = [];
      for (const id of ids) {
        try {
          const book = await base44.entities.ListenRepeatBook.get(id);
          if (book) fetched.push(book);
        } catch {
          // 삭제된 연결은 무시
        }
      }
      fetched.sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
      setBooks(fetched);
    } finally {
      setLoadingBooks(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !textbook) return undefined;
    setError("");
    setOpenStepBookId(null);
    setInputMode("manual");
    const ids = (connectedBooks || []).map((b) => b.id).filter(Boolean);
    if (ids.length) {
      setBooks([]);
      loadLinkedBooks(ids);
    } else {
      setBooks([]);
      setForm({
        title: textbook.title || "",
        description: "",
        sort_order: 0,
        active: true,
        show_in_listen_library: false, // 노출 위치 기본: 일반교재만
      });
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, textbook?.id]);

  const handleSetupSave = async () => {
    if (!form.title.trim()) {
      setError("듣기 제목을 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      // 생성 직전 서버에서 동일 textbook_id의 active 연결을 다시 확인한다.
      // 이미 있으면 새로 만들지 않고 기존 세트 관리로 이동한다(자동 삭제 금지).
      const activeBooks = await base44.entities.ListenRepeatBook.filter(
        { textbook_id: textbook.id, active: true }
      );
      const activeList = (Array.isArray(activeBooks) ? activeBooks : activeBooks.items || []).filter(
        (b) => b && String(b.textbook_id || "") === String(textbook.id)
      );
      if (activeList.length) {
        await loadLinkedBooks(activeList.map((b) => b.id));
        setError(
          "이미 이 교재에 연결된 듣기 세트가 있어요. 새로 만들지 않고 기존 세트 관리로 이동했어요. (중복 세트는 자동으로 삭제하지 않습니다)"
        );
        if (onChanged) await onChanged();
        return;
      }
      const created = await base44.entities.ListenRepeatBook.create({
        title: form.title.trim(),
        description: form.description.trim(),
        textbook_id: textbook.id,
        textbook_title: textbook.title || "",
        textbook_cover_url: textbook.cover_image_url || "",
        english_title: "",
        webzine_url: textbook.external_embed_url || "",
        step_count: 0,
        sort_order: Number(form.sort_order) || 0,
        active: !!form.active,
        show_in_listen_library: !!form.show_in_listen_library,
        schema_version: 1,
      });
      await loadLinkedBooks([created.id]);
      setOpenStepBookId(created.id); // 바로 STEP 등록으로 이어지도록 펼침
      if (onChanged) await onChanged();
    } catch {
      setError("듣기 세트를 저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  const toggleBookActive = async (book, next) => {
    await base44.entities.ListenRepeatBook.update(book.id, { active: next });
    await loadLinkedBooks(books.map((b) => b.id));
    if (onChanged) await onChanged();
  };

  // 노출 위치 전환: true면 듣고 따라 말하기 전용 목록에도 표시, false면 일반교재만.
  const toggleListenExposure = async (book, next) => {
    await base44.entities.ListenRepeatBook.update(book.id, {
      show_in_listen_library: next,
    });
    await loadLinkedBooks(books.map((b) => b.id));
    if (onChanged) await onChanged();
  };

  // 교재별 예외: 1페이지부터 음성 허용. 기본 false = 기존 1~2페이지 차단 정책 유지.
  const toggleFromFirstPage = async (book, next) => {
    await base44.entities.ListenRepeatBook.update(book.id, {
      enable_from_first_page: next,
    });
    await loadLinkedBooks(books.map((b) => b.id));
    if (onChanged) await onChanged();
  };

  const deleteBook = async (book) => {
    if (!window.confirm(`"${book.title}" 듣기 세트와 모든 단계를 삭제할까요?`)) return;
    await base44.entities.ListenRepeatStep.deleteMany({ book_id: book.id });
    await base44.entities.ListenRepeatBook.delete(book.id);
    await loadLinkedBooks(books.map((b) => b.id).filter((id) => id !== book.id));
    if (onChanged) await onChanged();
  };

  const refreshBookCounts = useCallback(
    async (bookId) => {
      try {
        const count = await base44.entities.ListenRepeatStep.count({ book_id: bookId });
        await base44.entities.ListenRepeatBook.update(bookId, { step_count: count });
      } catch {
        // 개수 스냅샷 갱신 실패는 치명적이지 않다
      }
      await loadLinkedBooks(books.map((b) => b.id));
      if (onChanged) await onChanged();
    },
    [books, loadLinkedBooks, onChanged]
  );

  if (!textbook) return null;
  const isLinked = (connectedBooks || []).length > 0 || books.length > 0;
  const webzineUrl = textbook.external_embed_url || "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-800">
            <Headphones className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            {isLinked ? "🎧 듣기 관리" : "🎧 듣기 설정"}
          </DialogTitle>
          <DialogDescription>
            {textbook.title}
            {isLinked
              ? " — 연결된 듣기 세트의 단계(SET·PAGE·문장)를 관리합니다."
              : " — 이 교재에 듣고 따라 말하기 세트를 연결합니다."}
          </DialogDescription>
        </DialogHeader>

        {!isLinked ? (
          <div className="flex flex-col gap-4">
            {/* 자동 주입 정보 — 관리자 재입력 금지(readonly) */}
            <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-xs text-indigo-800">
              <p className="font-semibold">현재 교재 정보가 자동 연결됩니다</p>
              <ul className="mt-2 space-y-1">
                <li>
                  <span className="font-medium">교재:</span> {textbook.title}
                </li>
                <li>
                  <span className="font-medium">표지:</span> {textbook.cover_image_url ? "연결 교재 표지 사용" : "placeholder 카드"}
                </li>
                <li className="flex items-center gap-1">
                  <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="font-medium">Webzine:</span>{" "}
                  <span>
                    {webzineUrl ? "Webzine 연결됨" : "(없음 — placeholder 카드)"}
                  </span>
                </li>
              </ul>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="lr-dialog-title">듣기 제목</Label>
                <Input
                  id="lr-dialog-title"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder={`예: ${textbook.title} 듣기`}
                />
              </div>
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="lr-dialog-desc">설명</Label>
                <Input
                  id="lr-dialog-desc"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="학생에게 보일 간단한 설명 (선택)"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="lr-dialog-sort">정렬순서</Label>
                <Input
                  id="lr-dialog-sort"
                  type="number"
                  value={form.sort_order}
                  onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
                />
              </div>
              <div className="flex items-center gap-2 pt-6">
                <Switch
                  id="lr-dialog-active"
                  checked={form.active}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, active: v }))}
                />
                <Label htmlFor="lr-dialog-active">공개</Label>
              </div>
              {/* 노출 위치 — 일반교재만(기본) / 일반교재 + 듣고 따라 말하기 둘 다 */}
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label>노출 위치</Label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { value: false, label: "일반교재만" },
                    { value: true, label: "일반교재 + 듣고 따라 말하기" },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      aria-pressed={form.show_in_listen_library === opt.value}
                      onClick={() =>
                        setForm((f) => ({ ...f, show_in_listen_library: opt.value }))
                      }
                      className={
                        "rounded-xl px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 " +
                        (form.show_in_listen_library === opt.value
                          ? "bg-indigo-600 text-white shadow"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50")
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-400">
                  일반교재만: 교재 라이브러리에서 듣기 학습 가능, 별도 듣기교재 목록에는 표시되지
                  않아요.
                </p>
              </div>
            </div>

            {error && <p className="text-sm font-medium text-red-600">{error}</p>}
            <Button
              onClick={handleSetupSave}
              disabled={saving}
              className="rounded-xl bg-indigo-600 text-white hover:bg-indigo-700"
            >
              <Plus className="mr-1 h-4 w-4" />
              {saving ? "저장 중..." : "듣기 세트 연결 후 단계 등록"}
            </Button>
          </div>
        ) : loadingBooks ? (
          <p className="py-6 text-center text-sm text-slate-500">불러오는 중…</p>
        ) : (
          <div className="flex flex-col gap-3">
            {books.map((book) => (
              <div key={book.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-bold text-slate-800">
                      <Headphones className="h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
                      <span className="break-keep">{book.title}</span>
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>
                        {Number(book.step_count || 0)}단계 · 정렬 {Number(book.sort_order || 0)}
                      </span>
                      {book.webzine_url && (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-600">
                          Webzine 연결됨
                        </span>
                      )}
                      <span
                        className={
                          "rounded-full px-2 py-0.5 font-medium " +
                          (book.show_in_listen_library === true
                            ? "bg-blue-50 text-blue-700"
                            : "bg-slate-100 text-slate-500")
                        }
                      >
                        {book.show_in_listen_library === true
                          ? "듣기 목록 노출"
                          : "일반교재만 노출"}
                      </span>
                      <span
                        className={
                          "rounded-full px-2 py-0.5 font-medium " +
                          (book.enable_from_first_page === true
                            ? "bg-emerald-50 text-emerald-600"
                            : "bg-slate-100 text-slate-500")
                        }
                      >
                        {book.enable_from_first_page === true
                          ? "1페이지부터 음성"
                          : "1~2페이지 음성 차단"}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Switch
                      checked={!!book.active}
                      onCheckedChange={(v) => toggleBookActive(book, v)}
                      aria-label={`${book.title} 공개 전환`}
                    />
                    <span className="text-xs text-slate-500">{book.active ? "공개" : "비공개"}</span>
                    <Switch
                      checked={book.show_in_listen_library === true}
                      onCheckedChange={(v) => toggleListenExposure(book, v)}
                      aria-label={`${book.title} 듣고 따라 말하기 목록 노출 전환`}
                    />
                    <span className="text-xs text-slate-500">듣기목록</span>
                    <Switch
                      checked={book.enable_from_first_page === true}
                      onCheckedChange={(v) => toggleFromFirstPage(book, v)}
                      aria-label={`${book.title} 1페이지부터 음성 사용`}
                    />
                    <span className="text-xs text-slate-500">1페이지부터</span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-lg border-slate-200"
                      onClick={() => setOpenStepBookId(openStepBookId === book.id ? null : book.id)}
                    >
                      {openStepBookId === book.id ? "단계 관리 닫기" : "단계 관리"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-lg border-red-200 text-red-600 hover:bg-red-50"
                      onClick={() => deleteBook(book)}
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="sr-only">삭제</span>
                    </Button>
                  </div>
                </div>
                {openStepBookId === book.id && (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    {/* 입력 방식 탭 — ① 페이지별 직접 입력 ② CSV 일괄 업로드 */}
                    <div
                      className="mb-4 flex flex-wrap gap-2"
                      role="tablist"
                      aria-label="입력 방식"
                    >
                      {[
                        { key: "manual", label: "① 페이지별 직접 입력" },
                        { key: "csv", label: "② CSV 일괄 업로드" },
                      ].map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          role="tab"
                          aria-selected={inputMode === tab.key}
                          onClick={() => setInputMode(tab.key)}
                          className={
                            "rounded-xl px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                            (inputMode === tab.key
                              ? "bg-indigo-600 text-white shadow"
                              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50")
                          }
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    {/* 두 패널 모두 유지 — 탭 전환 시 미저장 입력이 사라지지 않는다 */}
                    <div className={inputMode === "manual" ? "" : "hidden"}>
                      <ListenRepeatStepEditor
                        key={`${book.id}-${reloadKey}`}
                        book={book}
                        onSaved={() => refreshBookCounts(book.id)}
                      />
                    </div>
                    <div className={inputMode === "csv" ? "" : "hidden"}>
                      <ListenRepeatCsvUpload
                        book={book}
                        onSaved={() => {
                          setReloadKey((k) => k + 1); // 직접 입력 편집기 새로고침
                          return refreshBookCounts(book.id);
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
import React, { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { fetchTextbookCatalog } from "@/services/textbookService";
import ListenRepeatStepEditor from "@/components/admin/listen-repeat/ListenRepeatStepEditor";

// 🎧 듣고 따라 말하기 교재 관리 (관리자 전용)
// - 훈련세트 생성/공개전환/삭제, 기존 교재(Textbook) reference 연결
// - 단계(STEP) 등록은 ListenRepeatStepEditor에서 브라우저 OCR로 진행
// - 원본 이미지/PDF는 저장하지 않는다(문장 데이터만 저장)
export default function ListenRepeatBookManagementSection() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState([]);
  const [form, setForm] = useState({
    link_mode: "textbook", // textbook | webzine | none
    textbook_id: "",
    title: "",
    english_title: "",
    webzine_url: "",
    description: "",
    sort_order: 0,
    active: true,
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [openBookId, setOpenBookId] = useState(null);

  const loadBooks = useCallback(async () => {
    setLoading(true);
    try {
      const page = await base44.entities.ListenRepeatBook.filter(
        {},
        { sort: "sort_order", limit: 200 }
      );
      setBooks(page.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  // 기존 말문클릭 교재 카탈로그(published만, 공개 DTO) — 드롭다운용
  useEffect(() => {
    (async () => {
      try {
        const resp = await fetchTextbookCatalog();
        if (resp && resp.ok) setCatalog(resp.items || []);
      } catch {
        // 카탈로그 실패 시에도 연결 없이 훈련세트 생성 가능
      }
    })();
  }, []);

  const handleCreate = async () => {
    if (!form.title.trim()) {
      setFormError("훈련세트 제목을 입력해 주세요.");
      return;
    }
    const linkMode = form.link_mode || "textbook";
    const webzineUrl = linkMode === "webzine" ? form.webzine_url.trim() : "";
    if (linkMode === "webzine" && !/^https:\/\/.+/i.test(webzineUrl)) {
      setFormError("Webzine URL은 https:// 로 시작하는 주소를 입력해 주세요.");
      return;
    }
    setSaving(true);
    setFormError("");
    const selected =
      linkMode === "textbook"
        ? catalog.find((t) => t.id === form.textbook_id) || null
        : null;
    try {
      await base44.entities.ListenRepeatBook.create({
        title: form.title.trim(),
        description: form.description.trim(),
        textbook_id: selected ? selected.id : "",
        textbook_title: selected ? selected.title : "",
        textbook_cover_url: selected ? selected.cover_image_url || "" : "",
        english_title: form.english_title.trim(),
        webzine_url: webzineUrl,
        step_count: 0,
        sort_order: Number(form.sort_order) || 0,
        active: !!form.active,
        show_in_listen_library: true, // 독립 듣기교재 기본 노출 위치: 듣고 따라 말하기 교재
        schema_version: 1,
      });
      setForm({
        link_mode: "textbook",
        textbook_id: "",
        title: "",
        english_title: "",
        webzine_url: "",
        description: "",
        sort_order: 0,
        active: true,
      });
      await loadBooks();
    } catch {
      setFormError("훈련세트를 저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (book, next) => {
    await base44.entities.ListenRepeatBook.update(book.id, { active: next });
    await loadBooks();
  };

  const deleteBook = async (book) => {
    if (!window.confirm(`"${book.title}" 훈련세트와 모든 단계를 삭제할까요?`)) return;
    await base44.entities.ListenRepeatStep.deleteMany({ book_id: book.id });
    await base44.entities.ListenRepeatBook.delete(book.id);
    await loadBooks();
  };

  const refreshBookCounts = useCallback(
    async (bookId) => {
      try {
        const count = await base44.entities.ListenRepeatStep.count({ book_id: bookId });
        await base44.entities.ListenRepeatBook.update(bookId, { step_count: count });
      } catch {
        // 개수 스냅샷 갱신 실패는 치명적이지 않다
      }
      await loadBooks();
    },
    [loadBooks]
  );

  return (
    <div className="flex flex-col gap-6">
      {/* 새 훈련세트 만들기 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-bold text-slate-800">새 훈련세트 만들기</h3>
        <p className="mt-1 text-xs text-slate-500">
          기존 말문클릭 교재를 선택하면 표지와 제목이 자동으로 연결됩니다(기존 교재는 수정되지
          않아요). Webzine URL 직접 입력도 가능해요.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lr-book-link-mode">교재 연결 방식</Label>
            <select
              id="lr-book-link-mode"
              value={form.link_mode}
              onChange={(e) => setForm((f) => ({ ...f, link_mode: e.target.value }))}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <option value="textbook">기존 Webzine 교재 선택</option>
              <option value="webzine">Webzine URL 직접 입력</option>
              <option value="none">연결 없음 (placeholder 카드)</option>
            </select>
          </div>
          {form.link_mode === "textbook" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lr-book-textbook">기존 교재 선택</Label>
              <select
                id="lr-book-textbook"
                value={form.textbook_id}
                onChange={(e) => setForm((f) => ({ ...f, textbook_id: e.target.value }))}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <option value="">연결 없음 (placeholder 카드)</option>
                {catalog.map((t) => (
                  <option key={t.id} value={t.id}>
                    말문클릭 {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          {form.link_mode === "webzine" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lr-book-webzine">Webzine URL</Label>
              <Input
                id="lr-book-webzine"
                value={form.webzine_url}
                onChange={(e) => setForm((f) => ({ ...f, webzine_url: e.target.value }))}
                placeholder="https://heyzine.com/flip-book/..."
              />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lr-book-title">훈련세트 제목</Label>
            <Input
              id="lr-book-title"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="예: 말문클릭 듣기교재 1"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lr-book-english-title">영문 제목 (선택)</Label>
            <Input
              id="lr-book-english-title"
              value={form.english_title}
              onChange={(e) => setForm((f) => ({ ...f, english_title: e.target.value }))}
              placeholder="예: Korean Listening Practice 1"
            />
          </div>
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <Label htmlFor="lr-book-desc">설명</Label>
            <Input
              id="lr-book-desc"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="학생에게 보일 간단한 설명"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lr-book-sort">정렬순서</Label>
            <Input
              id="lr-book-sort"
              type="number"
              value={form.sort_order}
              onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
            />
          </div>
          <div className="flex items-center gap-2 pt-6">
            <Switch
              id="lr-book-active"
              checked={form.active}
              onCheckedChange={(v) => setForm((f) => ({ ...f, active: v }))}
            />
            <Label htmlFor="lr-book-active">공개</Label>
          </div>
        </div>
        {formError && <p className="mt-3 text-sm font-medium text-red-600">{formError}</p>}
        <Button
          onClick={handleCreate}
          disabled={saving}
          className="mt-4 rounded-xl bg-blue-600 text-white hover:bg-blue-700"
        >
          <Plus className="mr-1 h-4 w-4" />
          {saving ? "저장 중..." : "새 훈련세트 만들기"}
        </Button>
      </section>

      {/* 훈련세트 목록 */}
      <section className="flex flex-col gap-3">
        <h3 className="text-base font-bold text-slate-800">등록된 훈련세트</h3>
        {loading && <p className="text-sm text-slate-500">불러오는 중...</p>}
        {!loading && books.length === 0 && (
          <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
            아직 훈련세트가 없어요. 위에서 새로 만들어 주세요.
          </p>
        )}
        {books.map((book) => (
          <div key={book.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <BookOpen className="h-4 w-4 shrink-0 text-blue-500" aria-hidden="true" />
                  <span className="break-keep">{book.title}</span>
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {book.textbook_title
                    ? `연결 교재: ${book.textbook_title}`
                    : book.webzine_url
                      ? "연결: Webzine URL"
                      : "연결 교재 없음"}
                  {" · "}
                  {Number(book.step_count || 0)}단계
                  {" · "}
                  정렬 {Number(book.sort_order || 0)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Switch
                  checked={!!book.active}
                  onCheckedChange={(v) => toggleActive(book, v)}
                  aria-label={`${book.title} 공개 전환`}
                />
                <span className="text-xs text-slate-500">{book.active ? "공개" : "비공개"}</span>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-lg border-slate-200"
                  onClick={() => setOpenBookId(openBookId === book.id ? null : book.id)}
                >
                  {openBookId === book.id ? "단계 관리 닫기" : "단계 관리"}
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
            {openBookId === book.id && (
              <div className="mt-4 border-t border-slate-100 pt-4">
                <ListenRepeatStepEditor book={book} onSaved={() => refreshBookCounts(book.id)} />
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
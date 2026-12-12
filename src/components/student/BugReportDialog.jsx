import { useState, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { submitBugReport } from "@/services/bugReportService";
import { useToast } from "@/components/ui/use-toast";
import { BUG_CATEGORIES, BUG_SEVERITY_OPTIONS } from "@/lib/faqLanguages";
import { useI18n } from "@/i18n/I18nContext";

const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_TOTAL_SIZE = 15 * 1024 * 1024;

function isAllowed(file) {
  const type = (file.type || "").toLowerCase();
  const name = (file.name || "").toLowerCase();
  return ALLOWED_TYPES.includes(type) || /\.(jpe?g|png|webp)$/.test(name);
}

export default function BugReportDialog({ open, onOpenChange, currentPath = "", languageCode = "", recentQuestion = "" }) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    category: "other",
    severity: "medium",
    title: recentQuestion || "",
    description: "",
    reproductionSteps: "",
    extraNote: "",
  });
  const [images, setImages] = useState([]);
  const [uploadingIdx, setUploadingIdx] = useState(-1);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const { toast } = useToast();

  const update = useCallback((key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const totalSize = images.reduce((s, i) => s + (i.size || 0), 0);

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const remaining = 3 - images.length;
    if (remaining <= 0) {
      toast({ variant: "destructive", title: t("bugReport.maxImages") });
      return;
    }
    const picked = files.slice(0, remaining);
    for (const file of picked) {
      if (!isAllowed(file)) {
        toast({ variant: "destructive", title: t("bugReport.unsupportedFormat"), description: t("bugReport.unsupportedFormatDesc") });
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast({ variant: "destructive", title: t("bugReport.fileTooLarge"), description: t("bugReport.fileTooLargeDesc", { name: file.name }) });
        continue;
      }
      if (totalSize + file.size > MAX_TOTAL_SIZE) {
        toast({ variant: "destructive", title: t("bugReport.totalTooLarge"), description: t("bugReport.totalTooLargeDesc") });
        break;
      }
      const idx = images.length;
      setUploadingIdx(idx);
      try {
        const res = await base44.integrations.Core.UploadFile({ file });
        const url = res?.file_url || res?.data?.file_url;
        if (url) {
          setImages((prev) => [...prev, { url, filename: file.name, size: file.size, mime: file.type }].slice(0, 3));
        } else {
          toast({ variant: "destructive", title: t("bugReport.uploadFail"), description: file.name });
        }
      } catch {
        toast({ variant: "destructive", title: t("bugReport.imageUploadFail"), description: t("bugReport.imageUploadFailDesc") });
      } finally {
        setUploadingIdx(-1);
      }
    }
  };

  const retryImage = async (i) => {
    setImages((prev) => prev.filter((_, idx) => idx !== i));
    toast({ description: t("bugReport.retryImage") });
  };

  const removeImage = (index) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const submit = async () => {
    if (submittingRef.current) return;
    if (form.title.trim().length < 2) {
      toast({ variant: "destructive", title: t("bugReport.titleRequired") });
      return;
    }
    if (form.description.trim().length < 5) {
      toast({ variant: "destructive", title: t("bugReport.descRequired") });
      return;
    }
    if (!form.reproductionSteps.trim()) {
      toast({ variant: "destructive", title: t("bugReport.reproRequired") });
      return;
    }
    submittingRef.current = true;
    setSaving(true);
    try {
      const description = form.extraNote.trim()
        ? `${form.description.trim()}\n\n[추가 메모]\n${form.extraNote.trim()}`
        : form.description.trim();
      const res = await submitBugReport({
        category: form.category,
        severity: form.severity,
        title: form.title.trim(),
        description,
        reproduction_steps: form.reproductionSteps.trim(),
        image_urls: images.map((i) => i.url),
        image_meta: images.map((i) => ({ url: i.url, filename: i.filename, size: i.size, mime: i.mime })),
        current_path: currentPath || window.location.pathname,
        language_code: languageCode || "",
        source: "support_center",
      });
      if (!res?.ok) throw new Error(res?.error || "failed");
      toast({ title: t("bugReport.submitSuccess"), description: t("bugReport.submitSuccessDesc") });
      setForm({ category: "other", severity: "medium", title: "", description: "", reproductionSteps: "", extraNote: "" });
      setImages([]);
      onOpenChange?.(false);
    } catch (err) {
      const code = err?.message || err?.error || "";
      const msg = code === "validation_error"
        ? t("bugReport.validationError")
        : t("bugReport.retryLater");
      toast({ variant: "destructive", title: t("bugReport.submitFail"), description: msg });
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={() => onOpenChange?.(false)}>
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">{t("bugReport.title")}</h2>
          <button onClick={() => onOpenChange?.(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label={t("bugReport.close")}>✕</button>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">
              {t("bugReport.categoryLabel")} <span className="text-red-500">*</span>
              <select
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                value={form.category}
                onChange={(e) => update("category", e.target.value)}
              >
                {BUG_CATEGORIES.filter((c) => !["screen", "account", "tournament"].includes(c.value)).map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              {t("bugReport.severityLabel")}
              <select
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                value={form.severity}
                onChange={(e) => update("severity", e.target.value)}
              >
                {BUG_SEVERITY_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
          </div>

          <label className="block text-sm font-medium text-slate-700">
            {t("bugReport.titleLabel")} <span className="text-red-500">*</span>
            <input
              type="text"
              maxLength={120}
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              placeholder={t("bugReport.titlePlaceholder")}
              value={form.title}
              onChange={(e) => update("title", e.target.value)}
            />
          </label>

          <label className="block text-sm font-medium text-slate-700">
            {t("bugReport.descLabel")} <span className="text-red-500">*</span>
            <textarea
              rows={5}
              maxLength={3000}
              className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm"
              placeholder={t("bugReport.descPlaceholder")}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
            />
          </label>

          <label className="block text-sm font-medium text-slate-700">
            {t("bugReport.locationLabel")} <span className="text-red-500">*</span>
            <input
              type="text"
              maxLength={200}
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              placeholder={t("bugReport.locationPlaceholder")}
              value={currentPath || (typeof window !== "undefined" ? window.location.pathname : "")}
              disabled
            />
            <span className="mt-0.5 block text-xs text-slate-400">{t("bugReport.locationAuto")}</span>
          </label>

          <label className="block text-sm font-medium text-slate-700">
            {t("bugReport.reproLabel")} <span className="text-red-500">*</span>
            <textarea
              rows={3}
              maxLength={2000}
              className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm"
              placeholder={t("bugReport.reproPlaceholder")}
              value={form.reproductionSteps}
              onChange={(e) => update("reproductionSteps", e.target.value)}
            />
          </label>

          <label className="block text-sm font-medium text-slate-700">
            {t("bugReport.extraNoteLabel")}
            <textarea
              rows={2}
              maxLength={1000}
              className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm"
              placeholder={t("bugReport.extraNotePlaceholder")}
              value={form.extraNote}
              onChange={(e) => update("extraNote", e.target.value)}
            />
          </label>

          <div>
            <p className="text-sm font-medium text-slate-700">{t("bugReport.imagesLabel")}</p>
            <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
              {images.map((img, i) => (
                <div key={i} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200">
                  <img src={img.url} alt={t("bugReport.imageAlt", { n: i + 1 })} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    className="absolute end-0 top-0 rounded-bl-lg bg-black/60 px-1.5 py-0.5 text-xs text-white"
                  >✕</button>
                  <span className="absolute bottom-0 start-0 end-0 truncate bg-black/50 px-1 text-[10px] text-white">{img.filename}</span>
                </div>
              ))}
              {images.length < 3 && (
                <label className="flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-slate-400 hover:border-blue-400 hover:text-blue-500">
                  {uploadingIdx >= 0 ? <span className="text-xs">{t("bugReport.uploading")}</span> : <span className="text-2xl">+</span>}
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={handleFileChange} disabled={uploadingIdx >= 0} />
                </label>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400">{t("bugReport.imageGuide")}</p>
          </div>

          <button
            type="button"
            disabled={saving || uploadingIdx >= 0 || form.title.trim().length < 2 || form.description.trim().length < 5 || !form.reproductionSteps.trim()}
            className="h-12 w-full rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            onClick={submit}
          >
            {saving ? t("bugReport.submitting") : t("bugReport.submit")}
          </button>
        </div>
      </div>
    </div>
  );
}
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/I18nContext";

export default function NoticeImageGallery({ images = [], alt }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(null);
  const displayAlt = alt || t("p2.notice.imageAlt");
  const valid = (images || []).filter(Boolean);
  if (!valid.length) return null;
  return (
    <>
      <div className="mx-auto w-full max-w-[700px] space-y-4">
        {valid.map((src, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setOpen(src)}
            className="block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            aria-label={t("p2.notice.imageZoomAria", { alt: displayAlt, n: i + 1 })}
          >
            <img src={src} alt={`${displayAlt} ${i + 1}`} className="mx-auto block h-auto w-full max-w-full object-contain" loading="lazy" />
          </button>
        ))}
      </div>
      <Dialog open={!!open} onOpenChange={(v) => { if (!v) setOpen(null); }}>
        <DialogContent className="max-w-3xl">
          <DialogTitle className="sr-only">{t("p2.notice.imageGallery")}</DialogTitle>
          {open && <img src={open} alt={displayAlt} className="h-auto w-full rounded-lg" />}
        </DialogContent>
      </Dialog>
    </>
  );
}
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Reveal from "@/components/home/Reveal";
import NoticeCard from "@/components/notices/NoticeCard";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";

export default function HomeNoticePreview() {
  const { user } = useAuth();
  const { t } = useI18n();
  const isAdmin = user?.role === "admin";
  const [items, setItems] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await base44.functions.invoke("getPublicNotices", { limit: 4 });
        setItems(res.data?.notices || []);
      } catch {
        setItems([]);
      }
    })();
  }, []);

  return (
    <section id="notices" className="scroll-mt-20 bg-slate-50 py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <h2 className="break-keep text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.home.noticePreviewTitle")}</h2>
          <p className="mt-4 break-keep text-base text-slate-600">{t("p2.home.noticePreviewDesc")}</p>
        </Reveal>

        {items === null ? (
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-white/60" />)}
          </div>
        ) : items.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center">
            <p className="text-sm text-slate-500">{t("p2.home.noticePreviewEmpty")}</p>
            {isAdmin && (
              <Link to="/admin/notices/new" className="mt-3 inline-block text-xs font-semibold text-blue-600 hover:underline">{t("p2.home.noticePreviewAdminWrite")}</Link>
            )}
          </div>
        ) : (
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((n) => <NoticeCard key={n.id} notice={n} />)}
          </div>
        )}

        <Reveal className="mt-10 text-center">
          <Link to="/notices">
            <Button variant="outline" className="rounded-xl border-blue-200 px-6 py-3 text-base text-blue-700 hover:bg-blue-50">
              {t("p2.home.noticePreviewViewAll")} <ArrowRight className="ms-2 h-4 w-4" />
            </Button>
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
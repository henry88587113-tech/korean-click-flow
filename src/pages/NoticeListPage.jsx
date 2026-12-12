import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Input } from "@/components/ui/input";
import NoticeCard from "@/components/notices/NoticeCard";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { markNewsNotificationsReadApi } from "@/services/notificationService";
import { broadcastNotificationsChanged } from "@/lib/notificationEvents";

const CATEGORY_KEYS = ["catAll", "catNotice", "catContest", "catEvent", "catUpdate", "catMaintenance", "catOther"];

export default function NoticeListPage() {
  const { toast } = useToast();
  const { isAuthenticated, user } = useAuth();
  const { t } = useI18n();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catKey, setCatKey] = useState("catAll");
  const [query, setQuery] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await base44.functions.invoke("getPublicNotices", { limit: 100 });
        const list = res.data?.notices || [];
        setItems(list);
      } catch (e) {
        toast({ title: t("p2.notice.loadFail"), description: e.message });
      } finally { setLoading(false); }
    })();
  }, [t]);

  // 공지사항 메뉴 진입 시 '새 소식' 배지 확인 처리(본인만).
  useEffect(() => {
    if (!isAuthenticated || user?.role === "admin") return;
    let cancelled = false;
    (async () => {
      try {
        await markNewsNotificationsReadApi();
        if (!cancelled) broadcastNotificationsChanged();
      } catch {
        // 실패해도 페이지 이용에 영향 없음
      }
    })();
    return () => { cancelled = true; };
  }, [isAuthenticated, user?.id]);

  const filtered = useMemo(() => {
    let arr = items;
    if (catKey !== "catAll") {
      const label = t(`p2.notice.${catKey}`);
      arr = arr.filter((n) => n.category === label);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      arr = arr.filter((n) => (n.title || "").toLowerCase().includes(q));
    }
    return arr;
  }, [items, catKey, query, t]);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main>
        <section className="bg-gradient-to-b from-blue-50 to-white">
          <div className="mx-auto max-w-6xl px-4 py-16 md:py-20">
            <h1 className="break-keep text-3xl font-bold text-slate-800 md:text-4xl">{t("p2.home.newsTitle")}</h1>
            <p className="mt-4 max-w-2xl break-keep text-base leading-relaxed text-slate-600 md:text-lg">
              {t("p2.home.newsDesc")}
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12">
          <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative md:w-64">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("p2.notice.searchTitle")} className="ps-9" aria-label={t("p2.notice.searchTitle")} />
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("p2.notice.categoryFilter")}>
              {CATEGORY_KEYS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatKey(c)}
                  aria-pressed={catKey === c}
                  className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
                    catKey === c ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                  }`}
                >
                  {t(`p2.notice.${c}`)}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-slate-100" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-12 text-center text-sm text-slate-500">
              {t("p2.notice.emptyList")}
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((n) => <NoticeCard key={n.id} notice={n} />)}
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
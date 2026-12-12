import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Wrench } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";

export default function WordRushDormantScreen() {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-20 text-center md:py-28">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><Wrench className="h-8 w-8" /></span>
        <h1 className="mt-6 break-keep text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.wordRush.maintenanceTitle")}</h1>
        <p className="mt-4 break-keep text-base leading-relaxed text-slate-600">{t("p2.wordRush.maintenanceDesc")}</p>
        <div className="mt-8 flex justify-center">
          <Link to="/games"><Button className="rounded-xl bg-blue-600 px-6 py-3 text-base hover:bg-blue-700"><ArrowLeft className="mr-2 h-5 w-5" />{t("p2.result.backToGameList")}</Button></Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
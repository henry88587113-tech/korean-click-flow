import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

export default function TopikEstimateSection() {
  const { t } = useI18n();
  const slots = [
    t("p4.topik.slotLevel"),
    t("p4.topik.slotVocab"),
    t("p4.topik.slotGrammar"),
    t("p4.topik.slotListening"),
    t("p4.topik.slotWriting"),
    t("p4.growth.recommended"),
  ];

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="text-slate-800">{t("p4.topik.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-sm font-medium text-amber-700">
            {t("p4.topik.warning")}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {slots.map((slot) => (
            <div
              key={slot}
              className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4"
            >
              <p className="text-xs font-medium text-slate-500">{slot}</p>
              <p className="mt-2 text-sm text-slate-400">—</p>
            </div>
          ))}
        </div>

        <p className="rounded-xl bg-slate-50 px-4 py-3 text-center text-sm font-medium text-slate-500">
          {t("p4.topik.insufficient")}
        </p>
      </CardContent>
    </Card>
  );
}
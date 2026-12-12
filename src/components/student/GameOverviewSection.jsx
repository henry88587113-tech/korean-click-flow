import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Keyboard, FormInput, AlignLeft, Layers, SpellCheck, MousePointerClick, Repeat, Zap, Headphones, FileQuestion, Ear, Languages, Puzzle } from "lucide-react";
import {
  GAME_OVERVIEW_LABELS,
  DIFFICULTY_LABELS,
  formatNumberWithCommas,
  formatDateTime,
} from "@/lib/learningStatsUtils";
import { useI18n } from "@/i18n/I18nContext";

// 말문클릭 공식 한국어 게임만 표시 (영어 게임 미포함).
// gameType: 공식 game_type 값. 카드는 이 값으로 gameOverview에서 기록을 찾는다.
// 새 게임은 GAME_OVERVIEW_LABELS와 이 목록에만 등록하면 자동으로 카드에 표시된다.
const games = [
  { gameType: "typing", icon: Keyboard },
  { gameType: "verb_typing", icon: Languages },
  { gameType: "fill_blank", icon: FormInput },
  { gameType: "sentence_order", icon: AlignLeft },
  { gameType: "card_flip", icon: Layers },
  { gameType: "spelling", icon: SpellCheck },
  { gameType: "image_click", icon: MousePointerClick },
  { gameType: "tikitaka", icon: Repeat },
  { gameType: "word_burst", icon: Zap },
  { gameType: "listening", icon: Headphones },
  { gameType: "wrong_sentence", icon: FileQuestion },
  { gameType: "dictation", icon: Ear },
  { gameType: "word_match", icon: Puzzle },
];

export default function GameOverviewSection({ gameOverview = {}, loading = false }) {
  const { t } = useI18n();
  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="text-slate-800">{t("p4.gameOverview.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((g) => {
            const Icon = g.icon;
            const gameName = GAME_OVERVIEW_LABELS[g.gameType] || g.gameType;
            const data = gameOverview?.[g.gameType];
            const hasRecord = !!data;
            return (
              <div
                key={g.gameType}
                className="rounded-xl border border-slate-100 bg-slate-50 p-4"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-blue-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h3 className="truncate text-sm font-bold text-slate-800">{gameName}</h3>
                </div>
                {loading && !hasRecord ? (
                  <div className="mt-4 flex items-center justify-center py-3">
                    <Loader2 className="h-4 w-4 animate-spin text-slate-300" />
                  </div>
                ) : hasRecord ? (
                  <div className="mt-3 space-y-1 text-xs text-slate-500">
                    <p>
                      {t("p4.gameOverview.recentScore")}:{" "}
                      <span className="font-bold text-slate-700">
                        {formatNumberWithCommas(data.recentScore)}{t("p4.summary.points")}
                      </span>
                    </p>
                    <p>
                      {t("p4.gameOverview.accuracy")}:{" "}
                      <span className="font-bold text-slate-700">{data.recentAccuracy}%</span>
                    </p>
                    <p>
                      {t("p4.gameOverview.playCount")}:{" "}
                      <span className="font-bold text-slate-700">{data.playCount}{t("p4.studentCard.times")}</span>
                    </p>
                    {data.latestLevel && (
                      <p>
                        {t("p4.gameOverview.recentDifficulty")}:{" "}
                        <span className="font-bold text-slate-700">
                          {DIFFICULTY_LABELS[data.latestLevel] || data.latestLevel}
                        </span>
                      </p>
                    )}
                    <p>
                      {t("p4.gameOverview.recentCompletedAt")}:{" "}
                      <span className="font-bold text-slate-700">
                        {formatDateTime(data.latestCompletedAt)}
                      </span>
                    </p>
                    <p>
                      {t("p4.gameOverview.growthStatus")}:{" "}
                      <span className="font-bold text-slate-700">{data.growthStatus}</span>
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 rounded-lg bg-white px-3 py-2 text-center text-xs text-slate-400">
                    {t("p4.gameOverview.noRecord")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Compass, ChevronRight, Info } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { useI18n } from "@/i18n/I18nContext";
import { loadAssessmentQuestions } from "@/services/levelAssessmentQuestionSource";
import { LEVEL_CODES, START_LEVEL_CODE } from "@/lib/levelAssessmentConfig";



export default function LevelAssessmentIntro() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const GUIDE_ITEMS = [
    t("p2.levelTest.guide1"),
    t("p2.levelTest.guide2"),
    t("p2.levelTest.guide3"),
    t("p2.levelTest.guide4"),
    t("p2.levelTest.guide5"),
    t("p2.levelTest.guide6"),
  ];
  const [configured, setConfigured] = useState(null);

  useEffect(() => {
    let active = true;
    loadAssessmentQuestions({
      probeLevelCode: START_LEVEL_CODE,
      gameTypes: [],
      count: 1,
    }).then((result) => {
      if (active) {
        setConfigured(result.configured);
      }
    });
    return () => { active = false; };
  }, []);

  const handleStart = () => {
    navigate("/level-test/run");
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />

      <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
        {/* 헤더 */}
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white">
            <Compass className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">
            {t("p2.levelTest.title")}
          </h1>
          <p className="mt-3 text-sm text-slate-600 md:text-base">
            {t("p2.levelTest.desc")}
          </p>
        </div>

        {/* 안내 항목 */}
        <Card className="mt-8 border-blue-100">
          <CardContent className="p-5 md:p-6">
            <div className="mb-3 flex items-center gap-2">
              <Info className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-700">{t("p2.levelTest.guideTitle")}</h2>
            </div>
            <ul className="space-y-2">
              {GUIDE_ITEMS.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm text-slate-600">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                  {item}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* 9단계 표시 */}
        <div className="mt-6">
          <h2 className="mb-3 text-center text-sm font-bold text-slate-700">
            {t("p2.levelTest.levelSystem")}
          </h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-3">
            {LEVEL_CODES.map((level) => (
              <div
                key={level.code}
                className="flex items-center justify-center rounded-lg border border-slate-200 bg-white px-2 py-3 text-center text-xs font-medium text-slate-600 sm:text-sm"
              >
                {level.label}
              </div>
            ))}
          </div>
        </div>

        {/* 시작 버튼 또는 미등록 안내 */}
        <div className="mt-8">
          {configured === false ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center">
              <p className="text-sm font-medium text-amber-800">
                {t("p2.levelTest.notReady")}
              </p>
              <p className="mt-1 text-xs text-amber-600">
                {t("p2.levelTest.notReadySub")}
              </p>
              <Button
                disabled
                className="mt-4 h-11 w-full bg-slate-300 text-slate-500 sm:w-auto"
              >
                {t("p2.levelTest.startBtn")}
              </Button>
            </div>
          ) : (
            <Button
              onClick={handleStart}
              className="h-11 w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white sm:w-auto sm:px-8"
            >
              {t("p2.levelTest.startBtn")}
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          )}
        </div>

        {/* 나의 학습으로 돌아가기 */}
        <div className="mt-4 text-center">
          <Link
            to="/my-learning"
            className="inline-flex h-11 items-center rounded-xl px-4 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            {t("p2.levelTest.backToLearning")}
          </Link>
        </div>
      </div>
    </div>
  );
}
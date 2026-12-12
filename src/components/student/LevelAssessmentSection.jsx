import React from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Compass, ChevronRight } from "lucide-react";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useI18n } from "@/i18n/I18nContext";

export default function LevelAssessmentSection() {
  const { t } = useI18n();
  const { accountStatus, accountStatusCount, accountStatusLoading } = useUserProfile();

  const LEVEL_GROUP_LABELS = {
    beginner: t("p4.level.beginner"),
    intermediate: t("p4.level.intermediate"),
    advanced: t("p4.level.advanced"),
  };

  const isLoading = accountStatusLoading;
  const hasNoStatus = accountStatusCount === 0;
  const hasLevel = accountStatusCount >= 1 && accountStatus?.current_level;

  const currentLevelLabel = hasLevel
    ? LEVEL_GROUP_LABELS[accountStatus.current_level] || accountStatus.current_level
    : null;

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <Compass className="h-4 w-4 text-blue-600" />
          {t("p4.level.myTest")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-slate-400">{t("p4.level.checking")}</p>
        ) : hasNoStatus ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {t("p4.level.noPlacement")}
            </p>
            <Link to="/level-test">
              <Button className="h-11 w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white sm:w-auto">
                {t("p4.level.checkLevel")}
                <ChevronRight className="ms-1 h-4 w-4" />
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {t("p4.level.currentRegistered")}:{" "}
              <span className="font-semibold text-slate-800">
                {currentLevelLabel || t("p4.profile.beforeCheck")}
              </span>
            </p>
            <p className="text-xs text-slate-500">
              {t("p4.level.checkingNote")}
            </p>
            <Link to="/level-test">
              <Button
                variant="outline"
                className="h-11 w-full rounded-xl border-blue-200 text-blue-700 hover:bg-blue-50 sm:w-auto"
              >
                {t("p4.level.checkLevel")}
                <ChevronRight className="ms-1 h-4 w-4" />
              </Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
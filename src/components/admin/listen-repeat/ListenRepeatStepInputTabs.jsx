import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ListenRepeatBulkInput from "@/components/admin/listen-repeat/ListenRepeatBulkInput";
import ListenRepeatCsvUpload from "@/components/admin/listen-repeat/ListenRepeatCsvUpload";

// 🎧 훈련세트 단계 관리 입력 방식 탭.
// ① 전체 원문 일괄 입력(기존 기능 그대로) / ② CSV 일괄 업로드(교재 듣기 관리와
// 동일한 ListenRepeatCsvUpload 컴포넌트·CSV 파서 재사용 — 새 저장 로직 없음).
// CSV 저장은 이 훈련세트(book.id)에만 반영되며, inactive 탭은 렌더되지 않는다.
export default function ListenRepeatStepInputTabs({
  book,
  steps,
  onApply,
  onSaveAll,
  savingAll,
  saveAllMessage,
  onCsvSaved,
}) {
  return (
    <Tabs defaultValue="bulk">
      <TabsList className="h-auto flex-wrap gap-1">
        <TabsTrigger value="bulk" className="text-sm font-semibold">
          ① 전체 원문 일괄 입력
        </TabsTrigger>
        <TabsTrigger value="csv" className="text-sm font-semibold">
          ② CSV 일괄 업로드
        </TabsTrigger>
      </TabsList>
      <TabsContent value="bulk" className="mt-3">
        <ListenRepeatBulkInput
          steps={steps}
          onApply={onApply}
          onSaveAll={onSaveAll}
          savingAll={savingAll}
          saveAllMessage={saveAllMessage}
        />
      </TabsContent>
      <TabsContent value="csv" className="mt-3">
        <ListenRepeatCsvUpload book={book} onSaved={onCsvSaved} />
      </TabsContent>
    </Tabs>
  );
}
import { base44 } from "@/api/base44Client";
import { importQuestionMaterial } from "@/services/questionMaterialService";

function unwrap(response) {
  return response?.data ?? response;
}

export async function fileToBase64(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function inspectSentenceOrderZip(file) {
  const zipBase64 = await fileToBase64(file);
  const response = await base44.functions.invoke("inspectSentenceOrderZip", {
    fileName: file.name,
    zipBase64,
  });
  return unwrap(response);
}

export function materialCodeForFile(file) {
  return `sentence_order_korean_${file.level}_set${file.setNo}`;
}

export async function importInspectedSentenceOrderFile(file) {
  return importQuestionMaterial({
    fileName: file.fileName,
    materialCode: materialCodeForFile(file),
    gameType: "sentence_order",
    language: "korean",
    difficulty: file.level,
    rows: file.rows,
    adminNote: `한국어 문장나열 ZIP 일괄 업로드 / ${file.level} / set${file.setNo}`,
  });
}

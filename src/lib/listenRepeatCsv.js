// 🎧 듣고 따라 말하기 관리자 — 듣기 원문 CSV 검증/그룹화 유틸.
// CSV 파싱은 공용 parseCsvText(RFC 4180, BOM/따옴표 처리)를 재사용한다.
// 검증 규칙:
//  - 필수 컬럼: 페이지번호, 문장번호, 한국어문장 (페이지제목/SET번호/SET제목은 선택)
//  - 행 단위: 빈 한국어문장, 잘못된 페이지번호/문장번호, 같은 PAGE 내 중복 문장번호
//  - 구조: 같은 PAGE 번호의 행은 반드시 연속 — 중간에 다른 PAGE가 끼면 구조 오류
// 오류가 하나라도 있으면 ok=false (전체 저장 금지). 오류는 행 번호와 함께 반환한다.
import { parseCsvText, normalizeCsvValue } from "@/lib/questionCsvUtils";

const REQUIRED_HEADERS = ["페이지번호", "문장번호", "한국어문장"];

// 선택 번역 컬럼 — 한국어 원문 교재(말문클릭)는 "영어뜻", 영어 원문 교재(영고)는 "한국어뜻".
// 컬럼이 없으면 기존 CSV와 완전히 동일하게 동작한다(하위 호환).
const TRANSLATION_HEADER = { ko: "영어뜻", en: "한국어뜻" };

// sentences와 같은 인덱스로 번역 배열을 맞춘다(부족분은 빈 문자열).
export function alignTranslations(list, length) {
  const source = Array.isArray(list) ? list.map((v) => String(v ?? "")) : [];
  const out = [];
  for (let i = 0; i < length; i += 1) out.push(source[i] ?? "");
  return out;
}

// 헤더 정규화: NFKC + 모든 공백 제거 ("페이지 번호" → "페이지번호")
const normHeader = (value) => normalizeCsvValue(value).replace(/\s+/g, "");

// 양의 정수만 허용 (0, 음수, 소수, 비숫자 전부 오류)
const parsePositiveInt = (value) => {
  const normalized = normalizeCsvValue(value);
  if (!/^\d+$/.test(normalized)) return null;
  const num = Number(normalized);
  return num >= 1 ? num : null;
};

export function parseListenRepeatCsv(text) {
  const parsed = parseCsvText(text);
  if (!parsed.ok) {
    return { ok: false, errors: parsed.errors || [], pages: [] };
  }

  // 헤더 → 정규화 이름 매핑 (필수/선택 컬럼 누락 검사)
  const headerMap = {};
  for (const header of parsed.headers) {
    const key = normHeader(header);
    if (key && !headerMap[key]) headerMap[key] = header;
  }
  const missing = REQUIRED_HEADERS.filter((key) => !headerMap[key]);
  if (missing.length) {
    return {
      ok: false,
      errors: [{ row: 1, message: `필수 컬럼이 누락됐어요: ${missing.join(", ")}` }],
      pages: [],
    };
  }

  // 번역 컬럼(선택) 판별. 둘 다 있으면 원문 언어를 확정할 수 없어 저장을 막는다.
  const englishMeaningHeader = headerMap["영어뜻"];
  const koreanMeaningHeader = headerMap["한국어뜻"];
  if (englishMeaningHeader && koreanMeaningHeader) {
    return {
      ok: false,
      errors: [
        {
          row: 1,
          message: "영어뜻과 한국어뜻 컬럼은 함께 쓸 수 없어요. 번역 컬럼은 하나만 넣어 주세요.",
        },
      ],
      pages: [],
    };
  }
  const translationHeader = englishMeaningHeader || koreanMeaningHeader || null;
  const translationLanguage = koreanMeaningHeader ? "en" : "ko";

  const col = {
    page: headerMap["페이지번호"],
    pageTitle: headerMap["페이지제목"],
    setNumber: headerMap["SET번호"],
    setTitle: headerMap["SET제목"],
    sentenceNo: headerMap["문장번호"],
    sentence: headerMap["한국어문장"],
    translation: translationHeader,
  };

  const errors = [];
  const pages = []; // { page, pageTitle, setNumber, setTitle, sentences: [{no, text}], rows }
  const pageByNumber = new Map();
  const seenPages = new Set();
  let current = null;

  for (const row of parsed.rows) {
    const rowNumber = row.__rowNumber;
    const pageNumber = parsePositiveInt(row[col.page]);
    if (pageNumber === null) {
      errors.push({ row: rowNumber, message: "페이지번호는 1 이상의 정수여야 해요." });
      continue;
    }

    const sentenceNo = parsePositiveInt(row[col.sentenceNo]);
    if (sentenceNo === null) {
      errors.push({ row: rowNumber, message: "문장번호는 1 이상의 정수여야 해요." });
      continue;
    }

    const sentenceText = normalizeCsvValue(row[col.sentence]);
    if (!sentenceText) {
      errors.push({ row: rowNumber, message: "한국어문장이 비어 있어요." });
      continue;
    }

    // 구조 오류: 같은 PAGE가 다른 PAGE 뒤에 다시 나타나면 행 연속성 위반
    if (seenPages.has(pageNumber) && (!current || current.page !== pageNumber)) {
      errors.push({
        row: rowNumber,
        message: `페이지 ${pageNumber}가 다른 페이지 사이에 다시 나타났어요. 같은 페이지의 행은 연속으로 작성해 주세요.`,
      });
      continue;
    }

    if (!current || current.page !== pageNumber) {
      current = {
        page: pageNumber,
        pageTitle: "",
        setNumber: null,
        setTitle: "",
        // 번역 컬럼이 없으면 null — 저장 시 기존 번역/언어를 그대로 보존한다.
        translation_language: translationHeader ? translationLanguage : null,
        sentences: [],
        rows: [],
      };
      pages.push(current);
      pageByNumber.set(pageNumber, current);
      seenPages.add(pageNumber);
    }

    // 페이지제목/SET 정보는 해당 PAGE의 첫 비어있지 않은 값을 사용
    const pageTitle = normalizeCsvValue(row[col.pageTitle] ?? "");
    if (pageTitle && !current.pageTitle) current.pageTitle = pageTitle;
    const setTitle = normalizeCsvValue(row[col.setTitle] ?? "");
    if (setTitle && !current.setTitle) current.setTitle = setTitle;
    if (current.setNumber === null) {
      const setNumber = parsePositiveInt(row[col.setNumber] ?? "");
      if (setNumber !== null) current.setNumber = setNumber;
    }

    // 같은 PAGE 내 중복 문장번호 검사
    if (current.sentences.some((s) => s.no === sentenceNo)) {
      errors.push({
        row: rowNumber,
        message: `페이지 ${pageNumber}에서 문장번호 ${sentenceNo}가 중복됐어요.`,
      });
      continue;
    }

    current.sentences.push({
      no: sentenceNo,
      text: sentenceText,
      translation: translationHeader ? normalizeCsvValue(row[translationHeader] ?? "") : "",
    });
    current.rows.push(rowNumber);
  }

  if (errors.length) {
    return { ok: false, errors, pages: [] };
  }

  // 문장 순서는 문장번호 오름차순으로 확정
  for (const page of pages) {
    page.sentences.sort((a, b) => a.no - b.no);
  }

  return { ok: true, errors: [], pages };
}

// CSV → ListenRepeatStep 저장 payload (문장번호 오름차순).
// 번역 컬럼이 없는 CSV는 기존 번역/언어를 보존한다(하위 호환 — 기존 교재 데이터 유지).
export function buildListenRepeatCsvPayload(page, existingStep) {
  const existing = existingStep || null;
  const ordered = [...page.sentences].sort((a, b) => a.no - b.no);
  const sentences = ordered.map((s) => s.text);
  const hasTranslationColumn = page.translation_language === "ko" || page.translation_language === "en";
  const aligned = hasTranslationColumn
    ? alignTranslations(ordered.map((s) => s.translation), sentences.length)
    : alignTranslations(existing?.sentence_translations, sentences.length);
  const translations = aligned.some((t) => t.trim()) ? aligned : [];
  return {
    book_id: existing ? existing.book_id : undefined,
    step_number: page.page,
    title:
      page.pageTitle ||
      (existing && existing.title) ||
      `PAGE ${page.page}`,
    description: existing ? existing.description || "" : "",
    set_number: Math.max(0, Math.floor(Number(page.setNumber ?? existing?.set_number ?? 0) || 0)),
    set_title: page.setTitle || (existing ? existing.set_title || "" : ""),
    sentences,
    sentence_translations: translations,
    language: hasTranslationColumn
      ? page.translation_language
      : existing?.language === "en"
        ? "en"
        : "ko",
    active: existing ? existing.active !== false : true,
    schema_version: 1,
  };
}

/**
 * 전체 PAGE 교체 모드에서 삭제될 기존 STEP 계산(순수 함수, DB 변경 없음).
 * - 대상은 이 CSV가 속한 book의 STEP 목록만이다(호출자가 book_id로 필터해서 넘긴다).
 * - CSV에 없는 PAGE(step_number>0)만 삭제 대상, CSV에 있는 PAGE는 upsert로 교체.
 */
export function computeReplaceDeletes(existingSteps, csvPages) {
  const csvPageNums = new Set((csvPages || []).map((p) => Number(p.page)));
  return (existingSteps || [])
    .filter((s) => {
      const n = Number(s.step_number) || 0;
      return n > 0 && !csvPageNums.has(n);
    })
    .sort((a, b) => (Number(a.step_number) || 0) - (Number(b.step_number) || 0))
    .map((s) => ({
      id: s.id,
      step_number: Number(s.step_number) || 0,
      title: s.title || "",
      sentence_count: Array.isArray(s.sentences) ? s.sentences.length : 0,
    }));
}

/**
 * 삭제 전 기존 STEP 백업 CSV 생성. parseListenRepeatCsv가 읽는 동일 형식이므로
 * 백업 파일을 다시 업로드하면 내용을 그대로 복원할 수 있다(문장번호는 1부터 재부여).
 */
export function buildListenRepeatBackupCsv(existingSteps) {
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // 번역이 저장된 교재만 번역 컬럼을 추가한다(없으면 기존 6컬럼 형식 그대로).
  const steps = existingSteps || [];
  const hasTranslations = steps.some(
    (s) => Array.isArray(s.sentence_translations) && s.sentence_translations.some((t) => String(t || "").trim())
  );
  const translationHeader = TRANSLATION_HEADER[steps.some((s) => s.language === "en") ? "en" : "ko"];
  const rows = [
    hasTranslations
      ? ["페이지번호", "페이지제목", "SET번호", "SET제목", "문장번호", "한국어문장", translationHeader]
      : ["페이지번호", "페이지제목", "SET번호", "SET제목", "문장번호", "한국어문장"],
  ];
  for (const s of steps) {
    const sentences = Array.isArray(s.sentences) ? s.sentences : [];
    const translations = hasTranslations ? alignTranslations(s.sentence_translations, sentences.length) : null;
    sentences.forEach((text, i) => {
      const row = [
        s.step_number,
        s.title || "",
        s.set_number || "",
        s.set_title || "",
        i + 1,
        text,
      ];
      if (translations) row.push(translations[i] || "");
      rows.push(row.map(esc));
    });
  }
  return rows.map((r) => r.join(",")).join("\n");
}
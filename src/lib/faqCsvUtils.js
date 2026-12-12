import { FAQ_CSV_HEADERS, SUPPORTED_LANGUAGE_CODES, FAQ_CATEGORIES } from "./faqLanguages";
import { splitFaqTerms } from "./faqTextUtils";

/**
 * FAQ CSV 파싱·검증 유틸.
 * RFC 4180 형식 CSV 파서(questionCsvUtils의 파서와 동일 규칙)를 재사용한다.
 */

export function parseFaqCsvText(text) {
  const input = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    return { ok: false, headers: [], rows: [], errors: [{ row: 0, message: "닫히지 않은 따옴표가 있습니다." }] };
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }

  const nonEmptyRows = rows.filter((cells) => cells.some((cell) => String(cell ?? "").trim() !== ""));
  if (nonEmptyRows.length === 0) {
    return { ok: false, headers: [], rows: [], errors: [{ row: 0, message: "CSV가 비어 있습니다." }] };
  }

  const headers = nonEmptyRows[0].map((header) => String(header ?? "").trim());
  const dataRows = nonEmptyRows.slice(1).map((cells, index) => {
    const record = {};
    headers.forEach((header, headerIndex) => {
      record[header] = cells[headerIndex] ?? "";
    });
    return { ...record, __rowNumber: index + 2, __columnCount: cells.length };
  });

  return { ok: true, headers, rows: dataRows, errors: [] };
}

const VALID_CATEGORY_VALUES = FAQ_CATEGORIES.map((c) => c.value);
const VALID_STATUS_VALUES = ["active", "draft", "archived"];

export function validateFaqCsvRows(parsed) {
  const errors = [];
  const warnings = [];
  const headerSet = new Set(parsed.headers);

  // 필수 헤더 검사
  FAQ_CSV_HEADERS.forEach((header) => {
    if (!headerSet.has(header)) {
      errors.push({ row: 1, field: header, message: `필수 헤더 ${header}이(가) 없습니다.` });
    }
  });

  const unknownHeaders = parsed.headers.filter((h) => !FAQ_CSV_HEADERS.includes(h));
  if (unknownHeaders.length > 0) {
    warnings.push(`알 수 없는 헤더: ${unknownHeaders.join(", ")}`);
  }

  const seenGroupLang = new Map();
  const validRows = [];

  parsed.rows.forEach((rawRow) => {
    const rowNumber = rawRow.__rowNumber;
    if (rawRow.__columnCount !== parsed.headers.length) {
      errors.push({ row: rowNumber, field: "", message: `열 개수가 헤더(${parsed.headers.length})와 다릅니다.` });
    }

    const faqGroupId = String(rawRow.faq_group_id ?? "").trim();
    const languageCode = String(rawRow.language_code ?? "").trim();
    const category = String(rawRow.category ?? "").trim();
    const question = String(rawRow.question ?? "").trim();
    const answer = String(rawRow.answer ?? "").trim();
    const status = String(rawRow.status ?? "").trim() || "draft";
    const priorityRaw = String(rawRow.priority ?? "").trim();
    const priority = priorityRaw === "" ? 100 : Number(priorityRaw);

    if (!faqGroupId) {
      errors.push({ row: rowNumber, field: "faq_group_id", message: "faq_group_id가 비어 있습니다." });
    }
    if (!languageCode) {
      errors.push({ row: rowNumber, field: "language_code", message: "language_code가 비어 있습니다." });
    } else if (!SUPPORTED_LANGUAGE_CODES.includes(languageCode)) {
      errors.push({ row: rowNumber, field: "language_code", message: `지원하지 않는 언어 코드: ${languageCode}` });
    }
    if (!category) {
      errors.push({ row: rowNumber, field: "category", message: "category가 비어 있습니다." });
    } else if (!VALID_CATEGORY_VALUES.includes(category)) {
      errors.push({ row: rowNumber, field: "category", message: `잘못된 category: ${category}` });
    }
    if (!question) {
      errors.push({ row: rowNumber, field: "question", message: "question이 비어 있습니다." });
    }
    if (!answer) {
      errors.push({ row: rowNumber, field: "answer", message: "answer가 비어 있습니다." });
    }
    if (!VALID_STATUS_VALUES.includes(status)) {
      errors.push({ row: rowNumber, field: "status", message: `잘못된 status: ${status}` });
    }
    if (priorityRaw !== "" && (isNaN(Number(priorityRaw)) || Number(priorityRaw) < 1 || Number(priorityRaw) > 100)) {
      errors.push({ row: rowNumber, field: "priority", message: `priority는 1~100 사이여야 합니다.` });
    }
    if (question.length > 500) {
      errors.push({ row: rowNumber, field: "question", message: `question이 500자를 초과합니다. (현재 ${question.length}자)` });
    }
    if (answer.length > 4000) {
      errors.push({ row: rowNumber, field: "answer", message: `answer가 4000자를 초과합니다. (현재 ${answer.length}자)` });
    }

    // action_label / action_path 페어 검사 (둘 다 있거나 둘 다 없어야 함)
    const actionLabelRaw = String(rawRow.action_label ?? "").trim();
    const actionPathRaw = String(rawRow.action_path ?? "").trim();
    if ((actionLabelRaw && !actionPathRaw) || (!actionLabelRaw && actionPathRaw)) {
      errors.push({ row: rowNumber, field: "action_label", message: "action_label과 action_path는 둘 다 있거나 둘 다 없어야 합니다." });
    }

    // HTML/스크립트 위험 문자열 검사
    const htmlPattern = /<script|<iframe|javascript:|onerror=|onload=|onclick=/i;
    if (htmlPattern.test(question)) {
      errors.push({ row: rowNumber, field: "question", message: "question에 HTML/스크립트 위험 문자열이 포함되어 있습니다." });
    }
    if (htmlPattern.test(answer)) {
      errors.push({ row: rowNumber, field: "answer", message: "answer에 HTML/스크립트 위험 문자열이 포함되어 있습니다." });
    }

    // UTF-8 깨진 문자 검사 (제어 문자 및 대체 문자)
    if (/[\uFFFD\u0000-\u0008\u000B-\u000C\u000E-\u001F]/.test(question + answer)) {
      warnings.push(`${rowNumber}행: 깨진 문자(또는 제어 문자)가 감지되었습니다.`);
    }

    // faq_group_id + language_code 중복 검사 (CSV 내부)
    if (faqGroupId && languageCode) {
      const key = `${faqGroupId}|${languageCode}`;
      if (seenGroupLang.has(key)) {
        errors.push({ row: rowNumber, field: "faq_group_id", message: `${seenGroupLang.get(key)}행과 faq_group_id + language_code 중복` });
      } else {
        seenGroupLang.set(key, rowNumber);
      }
    }

    // keyword 중복 제거 (| , ; 구분자 지원)
    const rawKeywords = String(rawRow.keywords ?? "").trim();
    const dedupKeywords = rawKeywords
      ? Array.from(new Set(splitFaqTerms(rawKeywords))).join(",")
      : "";

    const versionRaw = String(rawRow.version ?? "").trim();
    const versionNum = Number(versionRaw);
    const version = versionRaw !== "" && !isNaN(versionNum) && versionNum >= 1 ? Math.round(versionNum) : 1;

    const lastUpdatedRaw = String(rawRow.last_updated ?? "").trim();
    const lastUpdated = lastUpdatedRaw ? new Date(lastUpdatedRaw).toISOString() : "";

    validRows.push({
      faq_group_id: faqGroupId,
      language_code: languageCode,
      category,
      subcategory: String(rawRow.subcategory ?? "").trim(),
      question,
      keywords: dedupKeywords,
      synonyms: String(rawRow.synonyms ?? "").trim(),
      answer,
      action_label: String(rawRow.action_label ?? "").trim(),
      action_path: String(rawRow.action_path ?? "").trim(),
      priority: isNaN(priority) ? 100 : Math.max(1, Math.min(100, priority)),
      status,
      version,
      last_updated: lastUpdated,
      admin_note: String(rawRow.admin_note ?? "").trim(),
      __rowNumber: rowNumber,
    });
  });

  // 그룹별 검증: 11개 언어 존재, category/subcategory 일치
  const groupMap = new Map();
  validRows.forEach((row) => {
    if (!groupMap.has(row.faq_group_id)) groupMap.set(row.faq_group_id, []);
    groupMap.get(row.faq_group_id).push(row);
  });

  const groupCount = groupMap.size;
  const languageSet = new Set(validRows.map((r) => r.language_code));
  const languageCount = languageSet.size;
  const categorySet = new Set(validRows.map((r) => r.category));
  const categoryCount = categorySet.size;
  const translationMissingGroups = [];

  groupMap.forEach((rows, groupId) => {
    const langs = new Set(rows.map((r) => r.language_code));
    const missing = SUPPORTED_LANGUAGE_CODES.filter((l) => !langs.has(l));
    if (missing.length > 0) {
      translationMissingGroups.push({ groupId, missing });
      warnings.push(`그룹 ${groupId}: 번역 누락 ${missing.join(", ")}`);
    }
    const firstCat = rows[0]?.category;
    const firstSub = rows[0]?.subcategory;
    rows.forEach((r) => {
      if (r.category !== firstCat) {
        errors.push({ row: r.__rowNumber, field: "category", message: `같은 faq_group_id(${groupId}) 내 category 불일치` });
      }
      if (r.subcategory !== firstSub) {
        errors.push({ row: r.__rowNumber, field: "subcategory", message: `같은 faq_group_id(${groupId}) 내 subcategory 불일치` });
      }
    });
  });

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    rows: validRows,
    stats: {
      totalRows: parsed.rows.length,
      validRows: validRows.length,
      errorCount: errors.length,
      warningCount: warnings.length,
      groupCount,
      languageCount,
      categoryCount,
      translationMissing: translationMissingGroups,
    },
  };
}

export async function inspectFaqCsvFile(file) {
  const text = await file.text();
  const parsed = parseFaqCsvText(text);
  if (!parsed.ok) {
    return {
      fileName: file.name,
      ok: false,
      errors: parsed.errors,
      warnings: [],
      rows: [],
      stats: { totalRows: 0, validRows: 0, errorCount: parsed.errors.length, warningCount: 0 },
    };
  }
  const validation = validateFaqCsvRows(parsed);
  return {
    fileName: file.name,
    ok: validation.ok,
    errors: validation.errors,
    warnings: validation.warnings,
    rows: validation.rows,
    stats: validation.stats,
  };
}

function escapeCsvCell(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * 빈 CSV 템플릿 생성 (헤더 + 1행 예시).
 */
export function createFaqCsvTemplate() {
  const exampleRow = [
    "SC-000001",
    "ko",
    "student_card",
    "certificate",
    "학생증은 어떻게 발급하나요?",
    "학생증,발급,id,카드",
    "학생카드,id카드,학생아이디",
    "학생증 발급은 학습 자격 조건을 충족하면 마이페이지에서 신청할 수 있어요.",
    "학생증 신청",
    "/my-learning",
    "100",
    "active",
    "1",
    "",
    "내부 메모 (학생 비공개)",
  ];
  return `\uFEFF${FAQ_CSV_HEADERS.map(escapeCsvCell).join(",")}\n${exampleRow.map(escapeCsvCell).join(",")}\n`;
}

/**
 * 테스트용 샘플 데이터 10행 (5개 그룹 × 2개 언어).
 * 학생증·게임·결제·랭킹·대회 카테고리를 포함한다.
 */
export function createFaqCsvSampleData() {
  const rows = [
    ["SC-000001","ko","student_card","certificate","학생증은 어떻게 발급하나요?","학생증,발급,id,카드","학생카드,id카드","학습 자격 조건을 충족하면 마이페이지에서 신청할 수 있어요.","학생증 신청","/my-learning","100","active","1","",""],
    ["SC-000001","en","student_card","certificate","How can I get a student ID?","student card,issue,id","student id card","You can apply from My Page once you meet the learning eligibility.","Apply for student ID","/my-learning","100","active","1","",""],
    ["SC-000002","ko","game","typing","타이핑 게임은 어떻게 하나요?","타이핑,게임,방법","타자게임","문장을 보고 정확하게 입력하면 점수를 받아요.","게임하러 가기","/games","95","active","1","",""],
    ["SC-000002","ja","game","typing","タイピングゲームのやり方は？","タイピング,ゲーム,方法","タイピングゲーム","文章を見て正確に入力すると点数がもらえます。","ゲームをする","/games","95","active","1","",""],
    ["SC-000003","ko","payment","premium","결제 방법은 어떻게 되나요?","결제,결제방법,프리미엄","결제수단,결제하기","신용카드로 결제할 수 있어요.","결제하기","/pricing","90","active","1","",""],
    ["SC-000003","en","payment","premium","What payment methods are available?","payment,method,premium","pay,billing","You can pay with a credit card.","Go to payment","/pricing","90","active","1","",""],
    ["SC-000004","ko","ranking","leaderboard","랭킹은 어떻게 산정되나요?","랭킹,순위,산정","랭킹기준,점수순위","게임 점수 합산으로 산정돼요.","랭킹 보기","/rankings","85","active","1","",""],
    ["SC-000004","zh-CN","ranking","leaderboard","排名是怎么计算的？","排名,计算,积分","名次,分数","根据游戏得分综合计算。","查看排名","/rankings","85","active","1","",""],
    ["SC-000005","ko","tournament","battle","대회는 어떻게 참가하나요?","대회,참가,배틀링고","대회신청,참여하기","대회 일정에서 신청할 수 있어요.","대회 보기","/notices","80","active","1","",""],
    ["SC-000005","en","tournament","battle","How do I join a tournament?","tournament,join,battlelingo","contest,participate","You can apply from the tournament schedule.","View tournaments","/notices","80","active","1","",""],
  ];
  const headerLine = FAQ_CSV_HEADERS.map(escapeCsvCell).join(",");
  const dataLines = rows.map((r) => r.map(escapeCsvCell).join(","));
  return `\uFEFF${headerLine}\n${dataLines.join("\n")}\n`;
}

/**
 * 기존 FAQ 레코드 배열을 CSV 문자열로 내보내기 (재내보내기).
 */
export function exportFaqToCsv(faqs) {
  const headerLine = FAQ_CSV_HEADERS.map(escapeCsvCell).join(",");
  const dataLines = (Array.isArray(faqs) ? faqs : []).map((f) => {
    const row = [
      f.faq_group_id || "",
      f.language_code || "",
      f.category || "",
      f.subcategory || "",
      f.question || "",
      f.keywords || "",
      f.synonyms || "",
      f.answer || "",
      f.action_label || "",
      f.action_path || "",
      String(f.priority ?? 100),
      f.status || "draft",
      String(f.version ?? 1),
      f.updated_at ? new Date(f.updated_at).toISOString() : "",
      f.admin_note || "",
    ];
    return row.map(escapeCsvCell).join(",");
  });
  return `\uFEFF${headerLine}\n${dataLines.join("\n")}\n`;
}

/**
 * 업로드 미리보기 분류: 신규/업데이트/변경없음.
 * DB 기존 FAQ과 비교하여 분류한다. 삭제하지 않고 archived만 사용한다.
 */
export function classifyFaqPreviewRows(validRows, existingFaqs) {
  const existingMap = new Map();
  (Array.isArray(existingFaqs) ? existingFaqs : []).forEach((f) => {
    const key = `${f.faq_group_id}|${f.language_code}`;
    existingMap.set(key, f);
  });

  const newRows = [];
  const updateRows = [];
  const unchangedRows = [];

  for (const row of validRows) {
    const key = `${row.faq_group_id}|${row.language_code}`;
    const existing = existingMap.get(key);
    if (!existing) {
      newRows.push(row);
    } else if (hasFaqChanged(row, existing)) {
      updateRows.push({ ...row, existingId: existing.id });
    } else {
      unchangedRows.push(row);
    }
  }

  return { newRows, updateRows, unchangedRows };
}

function hasFaqChanged(csvRow, dbRecord) {
  const fields = ["question", "answer", "keywords", "synonyms", "category", "subcategory", "action_label", "action_path", "status", "admin_note"];
  for (const f of fields) {
    if (String(csvRow[f] ?? "").trim() !== String(dbRecord[f] ?? "").trim()) return true;
  }
  if (Number(csvRow.priority) !== Number(dbRecord.priority)) return true;
  if (Number(csvRow.version) !== Number(dbRecord.version || 1)) return true;
  return false;
}
// =============================================================================
// 초성 AI 게임 — CSV-FIRST 공식 단어 사전 헬퍼. v1 (2026-08-13).
// =============================================================================
// - InitialConsonantWord 엔티티(초성 게임 전용 isolated storage)에서 데이터 공급.
// - 표준국어대사전(STDICT) / LLM word validation 호출 금지.
// - 정답 판정: level + normalized_word + initials 일치 여부만으로 결정.
// - ONE INITIAL GROUP → MULTIPLE VALID ANSWERS.
// - Start: level별 active 단어 → unique initials 그룹 → RANDOM 10(중복 0).
// - Judge: question_code(대표 단어) → (level, initials) → 정답 조회.
// - Ask: question_code(대표 단어) → answer + facts(hints/theme) + leak targets(그룹 전체 단어).
// - 다른 게임 공통 파일/Entity 의존 없음.
// =============================================================================

import { extractInitials, isValidHangulSyllables } from "./hangulInitials.ts";
import { lookupExactWord } from "../stdDictionaryClient.ts";

export const CSV_JUDGE_VERSION = "csv-v3-20260815-strict-validation";

export type CsvDifficulty = "BEGINNER" | "ADVANCED_COMBINED";

export interface CsvWordRow {
  id?: string;
  question_code: string;
  level: string;
  source_level?: string;
  word: string;
  normalized_word: string;
  initials: string;
  english_meaning?: string;
  pronunciation?: string;
  hint1: string;
  hint2: string;
  hint3: string;
  theme: string;
  word_length: number;
  is_active: boolean;
  source_batch_code: string;
}

export interface CsvServiceRole {
  entities: {
    InitialConsonantWord: {
      filter: (
        query: Record<string, unknown>,
        sort?: string,
        limit?: number
      ) => Promise<CsvWordRow[]>;
      list: (sort?: string, limit?: number) => Promise<CsvWordRow[]>;
    };
  };
}

// 정답 판정용 정규화: NFKC 정규화 + 모든 공백 제거.
export function normalizeWordForCsv(word: string): string {
  return String(word || "").normalize("NFKC").replace(/\s+/g, "").trim();
}

export function mapCsvLevelToDifficulty(level: string): CsvDifficulty {
  const v = String(level || "").trim().toUpperCase();
  return v === "ADVANCED_COMBINED" ? "ADVANCED_COMBINED" : "BEGINNER";
}

export async function getActiveWordsByLevel(
  svc: CsvServiceRole,
  level: CsvDifficulty
): Promise<CsvWordRow[]> {
  const rows = await svc.entities.InitialConsonantWord.filter(
    { level, is_active: true },
    undefined,
    2000
  );
  return (rows || []).filter((r) => r && r.is_active === true);
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

export interface CsvSessionQuestion {
  question_code: string;
  initial_consonants: string;
  category: string;
  difficulty: CsvDifficulty;
  index: number;
  theme: string;
  hint1: string;
  hint2: string;
  hint3: string;
  english_meaning?: string;
  pronunciation?: string;
  word_length: number;
  source_level?: string;
}

// level별 active 단어 → unique initials 그룹 → RANDOM count(초성 중복 0).
// 각 initials 그룹에서 대표 hint word 1개를 무작위 선택(정답을 대표 1개로 제한하지 않음).
export function buildSessionQuestions(rows: CsvWordRow[], count: number): CsvSessionQuestion[] {
  const groups = new Map<string, CsvWordRow[]>();
  for (const r of rows) {
    const key = r.initials;
    if (!key) continue;
    const arr = groups.get(key);
    if (arr) arr.push(r);
    else groups.set(key, [r]);
  }
  const uniqueInitials = shuffle([...groups.keys()]);
  const picked = uniqueInitials.slice(0, count);
  return picked.map((initials, i) => {
    const group = groups.get(initials) || [];
    const rep = group[Math.floor(Math.random() * group.length)] || group[0];
    if (!rep) return null;
    return {
      question_code: rep.question_code,
      initial_consonants: rep.initials,
      category: rep.theme,
      difficulty: mapCsvLevelToDifficulty(rep.level),
      index: i,
      theme: rep.theme,
      hint1: rep.hint1,
      hint2: rep.hint2,
      hint3: rep.hint3,
      english_meaning: rep.english_meaning,
      pronunciation: rep.pronunciation,
      word_length: rep.word_length,
      source_level: rep.source_level,
    } as CsvSessionQuestion;
  }).filter((q): q is CsvSessionQuestion => q !== null);
}

export async function getRepresentativeByCode(
  svc: CsvServiceRole,
  code: string
): Promise<CsvWordRow | undefined> {
  const rows = await svc.entities.InitialConsonantWord.filter(
    { question_code: code, is_active: true },
    undefined,
    5
  );
  return (rows || []).find((r) => r.is_active === true);
}

export async function getInitialsGroup(
  svc: CsvServiceRole,
  level: string,
  initials: string
): Promise<CsvWordRow[]> {
  const rows = await svc.entities.InitialConsonantWord.filter(
    { level, initials, is_active: true },
    undefined,
    200
  );
  return (rows || []).filter((r) => r.is_active === true);
}

export async function findCsvAnswer(
  svc: CsvServiceRole,
  level: string,
  normalizedWord: string
): Promise<CsvWordRow | undefined> {
  const rows = await svc.entities.InitialConsonantWord.filter(
    { level, normalized_word: normalizedWord, is_active: true },
    undefined,
    5
  );
  return (rows || []).find((r) => r.is_active === true);
}

// level/category/theme 무관 — 전체 active 단어에서 normalized_word 일치 여부만 확인.
// 정답 검증 source-of-truth는 "단어 존재 여부"이며 difficulty 일치를 요구하지 않는다.
export async function findCsvAnswerAnyLevel(
  svc: CsvServiceRole,
  normalizedWord: string
): Promise<CsvWordRow | undefined> {
  const rows = await svc.entities.InitialConsonantWord.filter(
    { normalized_word: normalizedWord, is_active: true },
    undefined,
    10
  );
  return (rows || []).find((r) => r.is_active === true);
}

// 정답 판정용 정규화: NFKC 정규화 + 앞뒤 공백 trim(내부 공백은 유지).
// 내부 공백/숫자/특수문자는 STEP 4(isValidHangulSyllables)에서 오답 처리된다.
export function normalizeAnswerForJudge(word: string): string {
  return String(word || "").normalize("NFKC").trim();
}

export type CsvJudgeReason =
  | "empty"
  | "invalid_chars"
  | "not_in_dictionary"
  | "initial_mismatch"
  | "correct";

export interface CsvJudgeSuccess {
  ok: true;
  is_correct: boolean;
  reason: CsvJudgeReason;
}

// 정답 판정(서버 권위, 엄격 3단계). level/category/theme 일치 검사 없음.
// STEP 1-2: NFKC 정규화 + 앞뒤 공백 trim(내부 공백 유지).
// STEP 3: 빈 문자열 → WRONG.
// STEP 4: /^[가-힣]+$/ — 한글 완성형 음절만 아니면 WRONG(나팔4/나팔!/ㄴㅍ/나 팔 등).
// STEP 5: 승인 사전 존재 — CSV fast-path(전체 active, level 무관) → STDICT fallback.
//          STDICT not_found → WRONG. STDICT error → JUDGE_ERROR(오답과 분리).
// STEP 6-7: extractInitials(answer) === questionInitials → CORRECT, 아니면 WRONG.
// 최종: isValidHangulWord AND existsInApprovedDictionary AND initialsMatch 일 때만 CORRECT.
// 정답 단어는 절대 응답에 포함하지 않는다(정답 미노출 정책).
export async function judgeWithCsv(
  svc: CsvServiceRole,
  code: string,
  studentAnswer: string
): Promise<{ ok: false; error: string } | CsvJudgeSuccess> {
  const rep = await getRepresentativeByCode(svc, code);
  if (!rep) return { ok: false, error: "question_not_found" };
  const questionInitials = String(rep.initials || "").trim();
  if (!questionInitials) return { ok: false, error: "question_initials_missing" };

  // STEP 1-2: NFKC + 앞뒤 trim (내부 공백 유지)
  const norm = normalizeAnswerForJudge(studentAnswer);
  // STEP 3: 빈 문자열 → WRONG
  if (!norm) return { ok: true, is_correct: false, reason: "empty" };
  // STEP 4: 한글 완성형 음절만 — 숫자/영문/구두점/자모/내부공백 전부 WRONG
  if (!isValidHangulSyllables(norm)) {
    return { ok: true, is_correct: false, reason: "invalid_chars" };
  }
  // STEP 5: 승인 사전 존재 (CSV fast-path → STDICT fallback). level/category/theme 무관.
  const csvHit = await findCsvAnswerAnyLevel(svc, normalizeWordForCsv(norm));
  if (!csvHit) {
    const dict = await lookupExactWord(norm);
    if (dict.status === "not_found") {
      return { ok: true, is_correct: false, reason: "not_in_dictionary" };
    }
    if (dict.status === "error") {
      // 사전 API 자체 실패 — 오답으로 처리하지 않고 JUDGE_ERROR로 분리(기존 정책 유지).
      return { ok: false, error: "judge_error" };
    }
    // status === "found" → 사전 통과
  }
  // STEP 6: 초성 추출
  const studentInitials = extractInitials(norm);
  if (!studentInitials) return { ok: true, is_correct: false, reason: "initial_mismatch" };
  // STEP 7: 출제 초성과 정확 비교
  if (studentInitials !== questionInitials) {
    return { ok: true, is_correct: false, reason: "initial_mismatch" };
  }
  return { ok: true, is_correct: true, reason: "correct" };
}

export interface CsvAskContext {
  answer: string;
  difficulty: string;
  facts: string[];
  leakTargets: string[];
  // 구조화된 힌트 — AI가 학생 질문 유형별로 정답을 노출하지 않는 도움 답변을 생성할 때 사용.
  // hint_stage(0,1,2)에 따라 hint1/hint2/hint3 중심으로 회전하며 같은 힌트 반복을 방지한다.
  hint1: string;
  hint2: string;
  hint3: string;
  theme: string;
  englishMeaning: string;
  wordLength: number;
}

// AI 질문용 컨텍스트: 대표 단어 + 구조화된 힌트(hint1/2/3, theme, 영어뜻, 글자수) + leak targets(그룹 전체 단어).
// leakTargets는 AI 답변이 그룹 내 어떤 정답 단어도 누출하지 않도록 한다.
export async function getAskContext(
  svc: CsvServiceRole,
  code: string
): Promise<CsvAskContext | undefined> {
  const rep = await getRepresentativeByCode(svc, code);
  if (!rep) return undefined;
  const group = await getInitialsGroup(svc, rep.level, rep.initials);
  const facts = [rep.hint1, rep.hint2, rep.hint3, rep.theme, rep.english_meaning]
    .filter((s) => !!s && String(s).trim().length > 0)
    .map((s) => String(s));
  const leakTargets = group
    .map((r) => r.word)
    .filter((w) => !!w && String(w).length > 0);
  return {
    answer: rep.word,
    difficulty: rep.level,
    facts,
    leakTargets,
    hint1: String(rep.hint1 || ""),
    hint2: String(rep.hint2 || ""),
    hint3: String(rep.hint3 || ""),
    theme: String(rep.theme || ""),
    englishMeaning: String(rep.english_meaning || ""),
    wordLength: Number(rep.word_length) || 0,
  };
}

// AI 답변 누출 검사: 답변에 leakTargets 중 어떤 단어도 포함되면 누출.
export function replyLeaksAnyWord(reply: string, targets: string[]): boolean {
  const r = String(reply || "").replace(/\s+/g, "");
  if (!r) return false;
  return targets.some((t) => {
    const tt = String(t || "").replace(/\s+/g, "");
    return tt.length > 0 && r.includes(tt);
  });
}
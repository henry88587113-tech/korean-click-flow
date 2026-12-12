/**
 * 이미지 단어 찾기 대표단어 사전 (V1: CSV 원본 → 메모리 Map).
 *
 * - 공식 원본: base44/shared/imageWordDictionary.csv
 * - 앱 시작(모듈 로드) 시 CSV를 파싱하여 메모리 Map을 구성한다.
 * - Entity 생성·DB 저장·Publish·Migration 금지. Dictionary가 충분히 커질 경우에만 Entity로 이전.
 * - AI가 aliases를 반환하면 canonical로 자동 변경하고, aliases는 그대로 유지(병합)한다.
 * - Dictionary에 없는 단어는 Unknown Words 리스트에만 표시하며 자동 등록하지 않는다.
 * - 관리자 Import/Export CSV를 지원한다(Import는 메모리 Map을 갱신, 영속화는 CSV 파일 편집).
 */

// CSV 원본(base44/shared/imageWordDictionary.csv)을 앱 시작 시 메모리 Map으로 로드.
// 참고: Vite의 ?raw 해석이 base44/shared 경로에서 불안정하여 CSV가 JS로 파싱되는
// SyntaxError(Unexpected identifier)가 발생할 수 있으므로, 원본 CSV 내용을 인라인
// 문자열로 보관한다. 원본 CSV를 편집한 경우 이 상수도 함께 갱신해야 한다.
// 형식: canonical,aliases (aliases는 '|' 구분, 헤더 1행).
const dictCsvSource = `canonical,aliases
키보드,자판|컴퓨터 자판
헬리콥터,헬기
자동차,차|승용차
휴대전화,휴대폰|핸드폰
선글라스,안경|썬글라스
`;

export interface ImageWordDictionaryEntry {
  canonical_word: string;
  aliases: string[];
  category: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  enabled: boolean;
  priority: number;
}

// 메모리 Map: 정규화된 canonical -> entry
const dictionaryMap = new Map<string, ImageWordDictionaryEntry>();

function norm(s: string): string {
  return (s || "").trim().toLowerCase();
}

function parseAliases(raw: string): string[] {
  return raw.split("|").map((s) => s.trim()).filter(Boolean);
}

/**
 * CSV 문자열을 파싱하여 메모리 Map을 갱신한다.
 * 구조: canonical,aliases  (aliases는 '|' 로 구분, 헤더 1행 필수)
 */
export function loadDictionaryFromCsv(csvText: string): { count: number } {
  dictionaryMap.clear();
  const lines = String(csvText || "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (i === 0 && /canonical/i.test(line) && /aliases/i.test(line)) continue; // 헤더 스킵
    const comma = line.indexOf(",");
    if (comma < 0) continue;
    const canonical = line.slice(0, comma).trim();
    const aliasesRaw = line.slice(comma + 1).trim();
    if (!canonical) continue;
    const aliases = parseAliases(aliasesRaw);
    dictionaryMap.set(norm(canonical), {
      canonical_word: canonical,
      aliases,
      category: "사물",
      difficulty: "beginner",
      enabled: true,
      priority: 10,
    });
  }
  return { count: dictionaryMap.size };
}

// 앱 시작 시 CSV 원본을 메모리 Map으로 로드
loadDictionaryFromCsv(dictCsvSource);

export function getDictionary(): ImageWordDictionaryEntry[] {
  return Array.from(dictionaryMap.values());
}

export function findDictionaryEntry(word: string): ImageWordDictionaryEntry | undefined {
  const w = norm(word);
  if (!w) return undefined;
  const direct = dictionaryMap.get(w);
  if (direct) return direct;
  for (const e of dictionaryMap.values()) {
    if ((e.aliases || []).some((a) => norm(a) === w)) return e;
  }
  return undefined;
}

/**
 * Dictionary 자동 적용: AI 단어/별칭이 Dictionary에 있으면 canonical로 변경하고 aliases 병합(유지).
 */
export function applyDictionary<T extends { word: string; aliases?: string[]; category?: string; priority?: number }>(
  candidates: T[]
): T[] {
  return (candidates || []).map((c) => {
    const entry = findDictionaryEntry(c.word);
    if (!entry) return c;
    const merged = new Set([...(c.aliases || []), ...(entry.aliases || [])].map(norm));
    merged.delete(norm(entry.canonical_word));
    return {
      ...c,
      word: entry.canonical_word,
      aliases: Array.from(merged),
      category: entry.category || c.category,
      priority: entry.priority ?? c.priority,
      dictApplied: true,
    };
  });
}

/**
 * Dictionary에 없는 단어 목록(중복 제거). 자동 등록하지 않고 Unknown Words 리스트용.
 */
export function getUnknownWords<T extends { word: string }>(candidates: T[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of candidates || []) {
    const w = String(c.word || "").trim();
    if (!w) continue;
    if (findDictionaryEntry(w)) continue;
    const wn = norm(w);
    if (seen.has(wn)) continue;
    seen.add(wn);
    out.push(w);
  }
  return out;
}

/**
 * 현재 메모리 Map을 CSV 문자열로 내보낸다(Export).
 */
export function exportDictionaryCsv(): string {
  const rows = ["canonical,aliases"];
  for (const e of getDictionary()) {
    rows.push(`${e.canonical_word},${(e.aliases || []).join("|")}`);
  }
  return rows.join("\n");
}

/**
 * 중복 검사: canonical 또는 별칭이 이미 Dictionary에 있으면 duplicate.
 * 중복 시 다시 등록하지 않는다.
 */
export function isDictionaryDuplicate(
  canonical: string,
  aliases: string[]
): { duplicate: boolean; reason?: string } {
  const c = (canonical || "").trim();
  if (!c) return { duplicate: true, reason: "empty_canonical" };
  if (dictionaryMap.has(norm(c))) return { duplicate: true, reason: "canonical_exists" };
  for (const a of (aliases || [])) {
    if (findDictionaryEntry(a)) return { duplicate: true, reason: "alias_exists" };
  }
  return { duplicate: false };
}

/**
 * Dictionary Learning: 관리자 승인 시 메모리 Map에 신규 항목을 추가한다.
 * - 중복이면 추가하지 않고 duplicate:true 반환.
 * - 추가 성공 시 Memory Map이 즉시 갱신되어 앱 재시작 없이 AI 자동 적용에 반영된다.
 * - 영속화는 CSV 파일(imageWordDictionary.csv) 편집 또는 Export/Import로 관리한다.
 */
export function addDictionaryEntry(
  canonical: string,
  aliases: string[]
): { duplicate: boolean; reason?: string } {
  const c = (canonical || "").trim();
  const aliasList = (aliases || []).map((a) => a.trim()).filter(Boolean);
  const dup = isDictionaryDuplicate(c, aliasList);
  if (dup.duplicate) return dup;
  dictionaryMap.set(norm(c), {
    canonical_word: c,
    aliases: aliasList,
    category: "사물",
    difficulty: "beginner",
    enabled: true,
    priority: 10,
  });
  return { duplicate: false };
}
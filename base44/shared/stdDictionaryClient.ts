// 표준국어대사전 Open API 공유 서버 유틸.
// - STDICT_API_KEY는 서버(secrets)에서만 읽는다. 응답/로그/클라이언트에 키·원본 전체 응답을 노출하지 않는다.
// - 정확 일치 검색(method=exact, target=1, advanced=y).
// - NFKC 정규화, 표제어 표시용 하이픈·동형어 번호·표시 기호 제거.
// - 모든 exact match와 모든 sense를 보존(첫 번째 뜻 자동 선택 금지).
// - ambiguous 판정(정확 일치 표제어 2개 이상 또는 서로 다른 뜻풀이 2개 이상).
// - 5초 timeout(AbortController).
import { secrets } from "base44:runtime";

const STDICT_ENDPOINT = "https://stdict.korean.go.kr/api/search.do";
const STDICT_TIMEOUT_MS = 5000;

export interface DictSense {
  definition: string;
  sense_order: number;
  type: string;
  category: string;
  examples: string[];
}

export interface DictMatch {
  target_code: string;
  word: string;
  normalized_word: string;
  pos: string;
  origin: string;
  type: string;
  category: string;
  senses: DictSense[];
}

export interface DictLookupFound {
  status: "found";
  exact_match_count: number;
  sense_count: number;
  ambiguous: boolean;
  matches: DictMatch[];
}

export interface DictLookupNotFound {
  status: "not_found";
  exact_match_count: 0;
  sense_count: 0;
  ambiguous: false;
  matches: [];
}

export interface DictLookupError {
  status: "error";
  error: string;
}

export type DictLookupResult = DictLookupFound | DictLookupNotFound | DictLookupError;

// query 검증: 1~30자, 한글/알파벳 최소 1자 포함(숫자만·기호만 거부)
function validateQuery(raw: unknown): string | null {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed || trimmed.length < 1 || trimmed.length > 30) return null;
  if (!/[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z]/.test(trimmed)) return null;
  return trimmed;
}

// 표제어/검색어 정규화 — Unicode NFKC · 공백 제거 · 표제어 표시용 하이픈 제거 ·
// 동형어 번호·표시 기호(^, 상첨자·일반 숫자) 제거. 한글 자체가 다르면 불일치.
export function normalizeHeadword(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/\s+/g, "")
    .replace(/[-‐－—]/g, "")
    .replace(/\^/g, "")
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹0-9]/g, "");
}

function mapStdictErrorCode(code: string): string {
  const c = String(code ?? "").trim();
  if (c === "020" || c === "021" || c === "022" || c === "023" || c === "024" || c === "025") {
    return "stdict_invalid_key";
  }
  if (c === "030" || c === "031") return "stdict_temporarily_unavailable";
  if (c === "040" || c === "041" || c === "042") return "stdict_invalid_query";
  return "stdict_invalid_response";
}

function normalizeItems(items: unknown): unknown[] {
  if (Array.isArray(items)) return items;
  if (items && typeof items === "object") return [items];
  return [];
}

function extractExamples(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((e) => {
        if (typeof e === "string") return e.trim();
        if (e && typeof e === "object") {
          const o = e as Record<string, unknown>;
          return String(o.content ?? o.example ?? "").trim();
        }
        return "";
      })
      .filter(Boolean)
      .slice(0, 3);
  }
  if (typeof raw === "string") {
    const t = raw.trim();
    return t ? [t] : [];
  }
  if (typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    const t = String(o.content ?? o.example ?? "").trim();
    return t ? [t] : [];
  }
  return [];
}

function mapSense(sense: unknown): DictSense {
  const s = (sense ?? {}) as Record<string, unknown>;
  const no = Number(s.no);
  return {
    definition: String(s.definition ?? "").trim(),
    sense_order: Number.isFinite(no) ? no : 0,
    type: String(s.type ?? "").trim(),
    category: String(s.category ?? "").trim(),
    examples: extractExamples(s.example),
  };
}

// 한 항목의 모든 sense 보존(첫 sense 자동 선택 금지). sense가 없으면 flat definition 폴백.
function collectSenses(obj: Record<string, unknown>): DictSense[] {
  const senseRaw = obj.sense;
  if (Array.isArray(senseRaw)) return senseRaw.map(mapSense);
  if (senseRaw && typeof senseRaw === "object") return [mapSense(senseRaw)];
  const def = String(obj.definition ?? "").trim();
  if (def) {
    return [
      {
        definition: def,
        sense_order: 0,
        type: String(obj.type ?? "").trim(),
        category: String(obj.category ?? "").trim(),
        examples: extractExamples(obj.example),
      },
    ];
  }
  return [];
}

function mapMatch(item: unknown): DictMatch {
  const obj = (item ?? {}) as Record<string, unknown>;
  const word = String(obj.word ?? "");
  return {
    target_code: String(obj.target_code ?? ""),
    word,
    normalized_word: normalizeHeadword(word),
    pos: String(obj.pos ?? "").trim(),
    origin: String(obj.origin ?? "").trim(),
    type: String(obj.type ?? "").trim(),
    category: String(obj.category ?? "").trim(),
    senses: collectSenses(obj),
  };
}

/**
 * 표준국어대사전 정확 일치 검색.
 * 반환:
 *   { status: "found", exact_match_count, sense_count, ambiguous, matches }
 *   { status: "not_found", ... }  — 사전에 정확 일치 표제어 없음
 *   { status: "error", error }    — timeout/network/인증/파싱 오류(미확정)
 * 키·원본 전체 응답은 절대 반환/저장하지 않는다.
 */
export async function lookupExactWord(query: unknown): Promise<DictLookupResult> {
  const valid = validateQuery(query);
  if (!valid) return { status: "error", error: "stdict_invalid_query" };

  const apiKey = secrets.get("STDICT_API_KEY");
  if (!apiKey || String(apiKey).trim() === "") {
    return { status: "error", error: "stdict_api_key_missing" };
  }

  const params = new URLSearchParams();
  params.set("key", String(apiKey));
  params.set("q", valid);
  params.set("req_type", "json");
  params.set("advanced", "y");
  params.set("target", "1");
  params.set("method", "exact");
  params.set("num", "50");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), STDICT_TIMEOUT_MS);

  let resp: Response;
  try {
    resp = await fetch(`${STDICT_ENDPOINT}?${params.toString()}`, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
  } catch (fetchErr) {
    clearTimeout(timer);
    if (fetchErr instanceof Error && fetchErr.name === "AbortError") {
      return { status: "error", error: "stdict_timeout" };
    }
    return { status: "error", error: "stdict_network_error" };
  }
  clearTimeout(timer);

  if (!resp.ok) {
    if (resp.status === 401 || resp.status === 403) return { status: "error", error: "stdict_invalid_key" };
    return { status: "error", error: "stdict_temporarily_unavailable" };
  }

  const text = await resp.text();
  const trimmed = text.trim();
  if (!trimmed) {
    return { status: "not_found", exact_match_count: 0, sense_count: 0, ambiguous: false, matches: [] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { status: "error", error: "stdict_invalid_response" };
  }

  const channel = (parsed as Record<string, unknown>)?.channel;
  if (!channel || typeof channel !== "object") {
    return { status: "not_found", exact_match_count: 0, sense_count: 0, ambiguous: false, matches: [] };
  }

  const ch = channel as Record<string, unknown>;
  const errCode = String(ch.error_code ?? "").trim();
  const mappedError = errCode ? mapStdictErrorCode(errCode) : "";
  if (mappedError === "stdict_invalid_key") return { status: "error", error: "stdict_invalid_key" };
  if (mappedError === "stdict_temporarily_unavailable") return { status: "error", error: "stdict_temporarily_unavailable" };

  const normalizedQuery = normalizeHeadword(valid);
  const items = normalizeItems(ch.item);
  const all = items.map(mapMatch);
  const exact = all.filter((m) => m.normalized_word === normalizedQuery);

  const exactMatchCount = exact.length;
  if (exactMatchCount === 0) {
    return { status: "not_found", exact_match_count: 0, sense_count: 0, ambiguous: false, matches: [] };
  }

  const senseCount = exact.reduce((acc, m) => acc + m.senses.length, 0);
  const distinctDefinitions = new Set<string>();
  for (const m of exact) {
    for (const s of m.senses) {
      const d = s.definition.trim();
      if (d) distinctDefinitions.add(d);
    }
  }
  const ambiguous = exactMatchCount >= 2 || distinctDefinitions.size >= 2;

  return { status: "found", exact_match_count: exactMatchCount, sense_count: senseCount, ambiguous, matches: exact };
}

// finishWordRushSession 저장용 최소 정보로 매치를 다듬는다(원본 응답·examples 미저장).
export interface DictConfirmedMinimal {
  original_word: string;
  normalized_word: string;
  ambiguous: boolean;
  senses: { definition: string; sense_order: number }[];
}

export function toConfirmedMinimal(originalWord: string, result: DictLookupFound): DictConfirmedMinimal {
  const senses: { definition: string; sense_order: number }[] = [];
  for (const m of result.matches) {
    for (const s of m.senses) {
      if (s.definition) senses.push({ definition: s.definition, sense_order: s.sense_order });
    }
  }
  const normalized = result.matches[0]?.normalized_word ?? normalizeHeadword(originalWord);
  return { original_word: originalWord, normalized_word: normalized, ambiguous: result.ambiguous, senses };
}
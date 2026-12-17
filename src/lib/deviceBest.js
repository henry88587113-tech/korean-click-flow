/**
 * deviceBest.js — 게임별 '이 기기 최고 기록' 저장/비교.
 *
 * 서버로 보내지 않는다(개인정보 없음). 결과 화면이 뜰 때마다 호출되어
 *  ① 정답률 90% 이상인지(고득점)
 *  ② 이 기기의 이전 최고 기록을 넘었는지(신기록)
 * 를 돌려주고, 넘었을 때만 최고 기록을 갱신한다.
 */
export const DEVICE_BEST_KEY = "kcf.device_best.v1";

function safeParse(raw) {
  try {
    const parsed = JSON.parse(raw || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** 저장된 기기 최고 기록 전체(게임 key → { bestScore, bestAccuracy, plays, updatedAt }). */
export function loadDeviceBest() {
  try {
    return safeParse(localStorage.getItem(DEVICE_BEST_KEY));
  } catch {
    return {};
  }
}

/** 한 게임의 이 기기 최고 기록. 없으면 null. */
export function readDeviceBest(gameKey) {
  if (!gameKey) return null;
  const row = loadDeviceBest()[gameKey];
  if (!row || typeof row !== "object") return null;
  return {
    bestScore: Number(row.bestScore) || 0,
    bestAccuracy: Number(row.bestAccuracy) || 0,
    plays: Number(row.plays) || 0,
    updatedAt: row.updatedAt || null,
  };
}

/**
 * 결과를 기록하고 축하 여부를 판정한다.
 * @returns {{isHighScore:boolean,isNewRecord:boolean,best:object,firstPlay:boolean,accuracy:number,score:number|null}}
 */
export function noteResult(gameKey, { accuracy = 0, score = null } = {}) {
  const key = String(gameKey || "").trim();
  const acc = Math.max(0, Math.min(100, Math.round(Number(accuracy) || 0)));
  const hasScore = score != null && Number.isFinite(Number(score));
  const sc = hasScore ? Number(score) : null;
  const all = loadDeviceBest();
  const prev = all[key] && typeof all[key] === "object" ? all[key] : null;
  const prevScore = prev ? Number(prev.bestScore) || 0 : 0;
  const prevAccuracy = prev ? Number(prev.bestAccuracy) || 0 : 0;
  const plays = prev ? Number(prev.plays) || 0 : 0;

  const isHighScore = acc >= 90;
  // 첫 판은 '신기록'이라 부르지 않는다(비교 대상이 없으므로). 두 번째 판부터 비교.
  const isNewRecord = plays > 0 && (hasScore ? sc > prevScore : acc > prevAccuracy);

  const bestScore = Math.max(prevScore, sc == null ? 0 : sc);
  const bestAccuracy = Math.max(prevAccuracy, acc);

  if (key) {
    all[key] = {
      bestScore,
      bestAccuracy,
      plays: plays + 1,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(DEVICE_BEST_KEY, JSON.stringify(all));
    } catch {
      /* 저장 실패(용량·프라이빗 모드) — 축하 판정만 하고 넘어간다 */
    }
  }

  return {
    isHighScore,
    isNewRecord,
    firstPlay: plays === 0,
    accuracy: acc,
    score: sc,
    best: { bestScore, bestAccuracy, plays: plays + 1 },
  };
}

/** 기기 최고 기록을 지운다(테스트·초기화용). */
export function clearDeviceBest() {
  try {
    localStorage.removeItem(DEVICE_BEST_KEY);
  } catch {
    /* ignore */
  }
  return {};
}

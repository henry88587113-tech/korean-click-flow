// 🔍 v1.3.2 미니 서울 자유 탐험 — 순수 함수(브라우저·React 없이 노드 테스트에서 그대로 검증)
//
//   · 그림(9:16 · 720×1280) 위 물건 좌표(%)를 화면에 정확히 얹기 위한 cover 상자 계산
//   · 핫스팟 하나를 기존 judgeReply(75% 일치율) 채점에 그대로 넣기 위한 상황 객체 변환
//   · 무료(₩0) · 서버 0 · 좌표는 townData.js 의 building.hotspots 가 유일한 출처

export const EXPLORE_REF_W = 720;
export const EXPLORE_REF_H = 1280;

// background:cover 로 9:16 그림을 깔았을 때 실제로 그려지는 상자(px) — 화면 비율이 달라도 물건 위치가 맞는다
//   예) 390×844 화면: 그림이 세로에 맞춰 커지고 좌우가 잘린다 → left 는 음수, width 는 390 보다 크다
export function coverBox(w, h, refW = EXPLORE_REF_W, refH = EXPLORE_REF_H) {
  const W = Number(w) > 0 ? Number(w) : 0;
  const H = Number(h) > 0 ? Number(h) : 0;
  if (!W || !H) return { left: 0, top: 0, width: 0, height: 0, scale: 0 };
  const scale = Math.max(W / refW, H / refH);
  const width = refW * scale;
  const height = refH * scale;
  return { left: (W - width) / 2, top: (H - height) / 2, width, height, scale };
}

// 그림 기준 % 좌표 → 화면 px 좌표 (cover 상자 안에서)
export function spotScreenPos(spot, box) {
  const b = box || { left: 0, top: 0, width: 0, height: 0 };
  return {
    x: b.left + (b.width * (Number(spot && spot.x) || 0)) / 100,
    y: b.top + (b.height * (Number(spot && spot.y) || 0)) / 100,
  };
}

// 핫스팟 → judgeReply 가 이해하는 상황(모범 문장 · 대체 정상 표현 · 핵심 표현) — 보기(choices)는 쓰지 않는다
export function spotScenario(spot) {
  const s = spot || {};
  return {
    id: `spot-${s.id || ""}`,
    title: s.name || "",
    model: s.line || "",
    altModels: Array.isArray(s.alts) ? s.alts : [],
    rules: Array.isArray(s.keywords) ? [s.keywords] : [],
    choices: [],
  };
}

// 그림 위 두 핫스팟이 너무 가까워 손가락으로 구분하기 어려운지 (그림 % 기준 거리)
export function spotTooClose(a, b, minDist = 5) {
  if (!a || !b) return false;
  const dx = (Number(a.x) || 0) - (Number(b.x) || 0);
  const dy = (Number(a.y) || 0) - (Number(b.y) || 0);
  return Math.hypot(dx, dy) < minDist;
}

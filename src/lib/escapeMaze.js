/**
 * escapeMaze.js — 말문클릭 한국어 미로 방탈출의 미로 생성기 (순수 함수 · 서버 비용 0원)
 *
 * · 시드(seed) 하나로 누구나 똑같은 미로가 나온다. (같은 방 참가자 = 같은 미로 = 공정한 레이스)
 * · 재귀 백트래커로 미로를 만들고, 갈림길(순환로)을 일부 뚫어 지름길/우회로를 만든다.
 * · 출발 → 탈출구 최단 경로 위에 잠긴 문(🔒)을 일정 간격으로 세운다.
 *   문에 닿으면 한국어 퀴즈가 열리고, 맞히면 문이 열린다. (틀리면 5초 잠금)
 *
 * 좌표계: cells[y * cols + x], 각 칸은 동서남북 벽 여부(n/e/s/w)를 가진다.
 */

/** 시드 고정 난수 (mulberry32) — 같은 시드 → 같은 미로 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 코스(난이도) — 화면·방 설정에서 그대로 쓰는 단일 출처.
 *  입문: 밝은 미로 · 문 3개 (첫 도전)
 *  초급: 갈림길 많은 미로 · 문 5개
 *  중급: 손전등 시야(내 주변만 보임) · 문 7개
 *  TOPIK: 손전등 + 가장 큰 미로 · 문 9개
 */
export const ESCAPE_COURSES = [
  {
    id: '입문', label: '입문', cols: 9, rows: 9, doors: 3, fog: false, braid: 0.3, quizSeconds: 30,
    levels: ['초급'], tagline: '밝은 미로 · 잠긴 문 3개', desc: '초급 어휘·기초 문법으로 문을 열어요',
  },
  {
    id: '초급', label: '초급', cols: 11, rows: 11, doors: 5, fog: false, braid: 0.5, quizSeconds: 35,
    levels: ['초급', '중급'], tagline: '갈림길 미로 · 잠긴 문 5개', desc: '초급·중급 문제로 문 5개를 열어요',
  },
  {
    id: '중급', label: '중급', cols: 13, rows: 13, doors: 7, fog: true, braid: 0.55, quizSeconds: 40,
    levels: ['중급', '고급'], tagline: '손전등 시야 · 잠긴 문 7개', desc: '내 주변만 보이는 손전등 미로 · 중급·고급 문제',
  },
  {
    id: 'TOPIK', label: 'TOPIK', cols: 15, rows: 15, doors: 9, fog: true, braid: 0.6, quizSeconds: 45,
    levels: ['중급', '고급'], tagline: '손전등 · 잠긴 문 9개 · TOPIK 문제', desc: 'TOPIK 유형으로 문 9개를 뚫는 최고 난도',
  },
];

export function escapeCourse(id) {
  return ESCAPE_COURSES.find((c) => c.id === id) || ESCAPE_COURSES[1];
}

const DIRS = {
  n: { dx: 0, dy: -1, opp: 's' },
  e: { dx: 1, dy: 0, opp: 'w' },
  s: { dx: 0, dy: 1, opp: 'n' },
  w: { dx: -1, dy: 0, opp: 'e' },
};

/**
 * 미로 한 판을 만든다.
 * @param {string} courseId 입문 | 초급 | 중급 | TOPIK
 * @param {number} seed 정수 시드 (같은 값이면 같은 미로)
 */
export function buildEscapeLevel(courseId, seed) {
  const meta = escapeCourse(courseId);
  const { cols, rows } = meta;
  const s = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : Math.floor(Math.random() * 1e9);
  const rand = mulberry32(s);

  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) cells.push({ x, y, n: true, e: true, s: true, w: true });
  }
  const start = { x: 0, y: 0 };
  const exit = { x: cols - 1, y: rows - 1 };

  /** 1)+2) 미로 파기 — braid 확률만큼 지름길(순환로)을 뚫는다 */
  const carve = (braidP) => {
    for (const c of cells) {
      c.n = true;
      c.e = true;
      c.s = true;
      c.w = true;
    }
    const rnd = mulberry32(s + Math.round(braidP * 1000));
    const visited = new Uint8Array(cols * rows);
    const stack = [0];
    visited[0] = 1;
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const cx = cur % cols;
      const cy = (cur - cx) / cols;
      const options = [];
      if (cy > 0 && !visited[cur - cols]) options.push([cur - cols, 'n']);
      if (cx < cols - 1 && !visited[cur + 1]) options.push([cur + 1, 'e']);
      if (cy < rows - 1 && !visited[cur + cols]) options.push([cur + cols, 's']);
      if (cx > 0 && !visited[cur - 1]) options.push([cur - 1, 'w']);
      if (!options.length) {
        stack.pop();
        continue;
      }
      const [ni, dir] = options[Math.floor(rnd() * options.length)];
      cells[cur][dir] = false;
      cells[ni][DIRS[dir].opp] = false;
      visited[ni] = 1;
      stack.push(ni);
    }
    // 갈림길: 막다른 길의 벽 하나를 뚫어 순환로(지름길)를 만든다.
    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i];
      const walls = ['n', 'e', 's', 'w'].filter((d) => c[d]);
      if (walls.length !== 3) continue;
      if (rnd() > braidP) continue;
      const openable = walls.filter((d) => {
        const nx = c.x + DIRS[d].dx;
        const ny = c.y + DIRS[d].dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows;
      });
      if (!openable.length) continue;
      const d = openable[Math.floor(rnd() * openable.length)];
      const ni = (c.y + DIRS[d].dy) * cols + (c.x + DIRS[d].dx);
      c[d] = false;
      cells[ni][DIRS[d].opp] = false;
    }
    return shortestPath(cells, cols, rows, start, exit) || [start];
  };

  const isMandatory = (cell) =>
    shortestPath(cells, cols, rows, start, exit, (x, y) => x === cell.x && y === cell.y) === null;

  // 3) 지름길을 뚫을수록 문 세울 길목이 줄어든다 → 문 수를 채울 때까지 지름길을 줄여 다시 판다.
  let path = carve(meta.braid);
  let mandatory = path.slice(1, -1).filter(isMandatory);
  for (const braidP of [meta.braid * 0.5, meta.braid * 0.2, 0]) {
    if (mandatory.length >= meta.doors) break;
    path = carve(braidP);
    mandatory = path.slice(1, -1).filter(isMandatory);
  }

  // 4) 잠긴 문 위치 — 필수 관문에 고르게 배치 (부족하면 경로 전체를 후보로)
  const pool = mandatory.length >= meta.doors ? mandatory : path.slice(1, -1);
  const want = Math.min(meta.doors, pool.length);
  const picked = new Set();
  if (want > 0) {
    // 경로를 want+1 등분한 지점부터 고르고, 빈 자리는 가장 멀리 떨어진 칸으로 메운다.
    for (let k = 1; k <= want; k += 1) {
      const idx = Math.min(pool.length - 1, Math.max(0, Math.round((k * (pool.length + 1)) / (want + 1)) - 1));
      picked.add(idx);
    }
    while (picked.size < want) {
      let best = -1;
      let bestGap = -1;
      for (let i = 0; i < pool.length; i += 1) {
        if (picked.has(i)) continue;
        let gap = Infinity;
        for (const j of picked) gap = Math.min(gap, Math.abs(i - j));
        if (gap > bestGap) {
          bestGap = gap;
          best = i;
        }
      }
      if (best < 0) break;
      picked.add(best);
    }
  }
  const doors = [...picked]
    .sort((a, b) => a - b)
    .map((idx, n) => ({ id: `d${n + 1}`, x: pool[idx].x, y: pool[idx].y }));

  const result = {
    course: meta.id,
    seed: s,
    cols,
    rows,
    cells,
    path,
    doors,
    doorTotal: doors.length,
    start,
    exit,
    fog: meta.fog,
    meta,
  };

  // ── 반드시 길이 뚫려 있는지 BFS 로 검증하고, 막힌 곳이 있으면 즉시 뚫는다.
  //    (시작점 → 모든 문 → 탈출구 도달 가능 보장 — '벽에 막혀 못 깨는 판' 원천 차단)
  const before = verifyEscapeReachability(result);
  const reach = before.ok ? before : repairEscapeReachability(result);
  result.repaired = !before.ok; // 만들자마자 막힌 칸이 있어 길을 뚫었는지(검수·통계용)
  result.reachability = reach;
  if (!reach.ok && typeof console !== 'undefined') {
    console.warn('[escapeMaze] 도달성 검증 실패 — 길을 뚫었지만 여전히 막힌 칸이 있습니다:', reach);
  }
  return result;
}

/**
 * 미로 도달성 검사 — 시작점에서 모든 칸(문·탈출구 포함)에 길이 뚫려 있는지 BFS 로 확인한다.
 * 잠긴 문은 "열 수 있는 문"이므로 통과 가능으로 본다(문 자체에 도달만 하면 된다).
 *
 * @returns {{ ok:boolean, unreachable:string[], exitReachable:boolean, doorReachable:boolean[], pathLength:number }}
 */
export function verifyEscapeReachability(level) {
  const { cells, cols, rows, start, exit } = level;
  const idx = (x, y) => y * cols + x;
  const seen = new Uint8Array(cols * rows);
  const queue = [idx(start.x, start.y)];
  seen[queue[0]] = 1;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    const cx = cur % cols;
    const cy = (cur - cx) / cols;
    for (const d of ['n', 'e', 's', 'w']) {
      if (cells[cur][d]) continue; // 벽
      const info = DIRS[d];
      const nx = cx + info.dx;
      const ny = cy + info.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = idx(nx, ny);
      if (seen[ni]) continue;
      seen[ni] = 1;
      queue.push(ni);
    }
  }

  const unreachable = [];
  for (let i = 0; i < seen.length; i += 1) {
    if (!seen[i]) unreachable.push(`${i % cols},${Math.floor(i / cols)}`);
  }
  const doorReachable = (level.doors || []).map((d) => !!seen[idx(d.x, d.y)]);
  const exitReachable = !!seen[idx(exit.x, exit.y)];
  const pathLength = (shortestPath(cells, cols, rows, start, exit) || []).length;
  return {
    ok: unreachable.length === 0 && exitReachable && doorReachable.every(Boolean),
    unreachable,
    exitReachable,
    doorReachable,
    pathLength,
  };
}

/**
 * 벽이 막혀 갈 수 없는 칸이 있으면 그 칸까지 일직선으로 벽을 뚫어 길을 만든다.
 * (문이 사방 벽에 갇혀 열 수 없는 판 = '못 깨는 판'을 원천 차단)
 */
export function repairEscapeReachability(level) {
  const { cells, cols } = level;
  const bad = verifyEscapeReachability(level);
  if (bad.ok) return bad;

  const carveTo = (tx, ty) => {
    const sx = level.start.x;
    const sy = level.start.y;
    const path = shortestPath(cells, cols, level.rows, { x: sx, y: sy }, { x: tx, y: ty });
    if (path) return; // 이미 길이 있음
    let x = sx;
    let y = sy;
    while (x !== tx) {
      const dir = tx > x ? 'e' : 'w';
      cells[y * cols + x][dir] = false;
      x += tx > x ? 1 : -1;
      cells[y * cols + x][{ e: 'w', w: 'e' }[dir]] = false;
    }
    while (y !== ty) {
      const dir = ty > y ? 's' : 'n';
      cells[y * cols + x][dir] = false;
      y += ty > y ? 1 : -1;
      cells[y * cols + x][{ s: 'n', n: 's' }[dir]] = false;
    }
  };

  for (const door of level.doors || []) carveTo(door.x, door.y);
  carveTo(level.exit.x, level.exit.y);
  for (const cell of bad.unreachable) {
    const [x, y] = cell.split(',').map(Number);
    carveTo(x, y);
  }
  return verifyEscapeReachability(level);
}



/** 벽 확인 — 해당 방향으로 갈 수 있는가 (미로 밖이면 false) */
export function canWalk(level, x, y, dir) {
  const d = DIRS[dir];
  if (!d) return false;
  const nx = x + d.dx;
  const ny = y + d.dy;
  if (nx < 0 || ny < 0 || nx >= level.cols || ny >= level.rows) return false;
  const cell = level.cells[y * level.cols + x];
  return !cell[dir];
}

export function stepOf(x, y, dir) {
  const d = DIRS[dir];
  if (!d) return { x, y };
  return { x: x + d.dx, y: y + d.dy };
}

const KEY_TO_DIR = {
  ArrowUp: 'n', ArrowDown: 's', ArrowLeft: 'w', ArrowRight: 'e',
  w: 'n', W: 'n', s: 's', S: 's', a: 'w', A: 'w', d: 'e', D: 'e',
  ㅈ: 'w', ㄴ: 's', ㅁ: 'e', ㅇ: 'n', // 한글 두벌식(ㄴ=ㅅ 자리) 대비
};

export function dirFromKey(key) {
  return KEY_TO_DIR[key] || null;
}

/**
 * BFS 최단 경로 (막힌 문은 통과 불가로 볼 수 있다)
 * @returns {{x:number,y:number}[]|null}
 */
export function shortestPath(cells, cols, rows, from, to, isBlocked) {
  const blocked = (x, y) => (typeof isBlocked === 'function' ? !!isBlocked(x, y) : false);
  const key = (x, y) => y * cols + x;
  const prev = new Int32Array(cols * rows).fill(-1);
  const seen = new Uint8Array(cols * rows);
  const q = [key(from.x, from.y)];
  seen[q[0]] = 1;
  let head = 0;
  while (head < q.length) {
    const cur = q[head];
    head += 1;
    const cx = cur % cols;
    const cy = (cur - cx) / cols;
    if (cx === to.x && cy === to.y) break;
    for (const d of ['n', 'e', 's', 'w']) {
      const info = DIRS[d];
      const nx = cx + info.dx;
      const ny = cy + info.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (cells[cur][d]) continue; // 벽
      const ni = ny * cols + nx;
      if (seen[ni]) continue;
      if (blocked(nx, ny) && !(nx === to.x && ny === to.y)) continue;
      seen[ni] = 1;
      prev[ni] = cur;
      q.push(ni);
    }
  }
  const target = key(to.x, to.y);
  if (!seen[target]) return null;
  const out = [];
  let cur = target;
  while (cur !== -1) {
    out.push({ x: cur % cols, y: Math.floor(cur / cols) });
    if (cur === key(from.x, from.y)) break;
    cur = prev[cur];
  }
  return out.reverse();
}

/** 현재 위치에서 목표까지 한 걸음 (디버그·힌트용) */
export function nextStepToward(level, from, to, isBlocked) {
  const path = shortestPath(level.cells, level.cols, level.rows, from, to, isBlocked);
  if (!path || path.length < 2) return null;
  const a = path[0];
  const b = path[1];
  if (b.x > a.x) return 'e';
  if (b.x < a.x) return 'w';
  if (b.y > a.y) return 's';
  if (b.y < a.y) return 'n';
  return null;
}

export function doorAt(level, x, y) {
  return level.doors.find((d) => d.x === x && d.y === y) || null;
}

/** mm:ss */
export function formatEscapeClock(ms) {
  const total = Math.max(0, Math.floor((ms || 0) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** "1분 24초" — 순위표/결과 문구 (시계 표시와 같은 기준으로 내림) */
export function formatEscapeKorean(ms) {
  const total = Math.max(0, Math.floor((ms || 0) / 100) / 10);
  const m = Math.floor(total / 60);
  const s = Math.round((total - m * 60) * 10) / 10;
  if (m <= 0) return `${s.toFixed(1)}초`;
  return `${m}분 ${s.toFixed(1)}초`;
}

/** 순위표 정렬 — 탈출 완료(빠른 순) → 미탈출(문 많이 연 순) → 먼저 들어온 순 */
export function sortEscapePlayers(players) {
  return [...(players || [])].sort((a, b) => {
    const aDone = Number.isFinite(a.escaped_ms) && a.escaped_ms > 0;
    const bDone = Number.isFinite(b.escaped_ms) && b.escaped_ms > 0;
    if (aDone && bDone) return a.escaped_ms - b.escaped_ms;
    if (aDone) return -1;
    if (bDone) return 1;
    if ((b.doors || 0) !== (a.doors || 0)) return (b.doors || 0) - (a.doors || 0);
    return (a.joined_ms || 0) - (b.joined_ms || 0);
  });
}

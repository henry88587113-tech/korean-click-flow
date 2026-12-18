import React, { useEffect, useRef } from 'react';
import { shortestPath } from '@/lib/escapeMaze';

/**
 * EscapeMazeCanvas — 한국어 미로 방탈출의 미로 화면 (Canvas 2D)
 *
 * · 내 아바타가 칸 단위로 움직이고, 화면은 그 칸을 천천히 따라간다.
 * · 중급·TOPIK 코스는 손전등 시야(내 주변만 밝음) + 다녀간 길이 희미하게 남는다.
 * · 잠긴 문은 금색, 열린 문은 초록, 탈출구는 초록 불빛으로 표시한다.
 * · HUD(문 개수·시간·점수)는 이 캔버스 바깥에 있다 — 모바일에서 아바타를 가리지 않는다.
 */
export default function EscapeMazeCanvas({
  level, pos, openedDoors, cooldownUntil, frozen, size = 360, wrongFlash = 0, noFog = false,
  peers = [],
}) {
  const canvasRef = useRef(null);
  const viewRef = useRef({ x: pos.x, y: pos.y });
  const visitedRef = useRef(new Set());
  const stateRef = useRef({ pos, openedDoors, cooldownUntil, frozen, wrongFlash });
  const guideRef = useRef([]);

  // 다른 참가자 위치는 몇 초 늦게 들어온다 — 캔버스 효과를 다시 걸지 않도록 ref 로만 건넨다.
  const peersRef = useRef([]);
  peersRef.current = Array.isArray(peers) ? peers : [];

  /** 다른 참가자 마커 색 — pid 해시로 사람마다 고정 */
  const peerColor = (pid) => {
    const palette = ['#f472b6', '#38bdf8', '#facc15', '#a78bfa', '#fb923c', '#4ade80', '#22d3ee', '#f87171', '#e879f9'];
    let h = 0;
    const s = String(pid || '');
    for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 100003;
    return palette[h % palette.length];
  };

  // 미로는 (course, seed) 두 값으로 완전히 정해진다. 부모가 같은 미로를 새 객체로 다시 넘겨도
  // 캔버스를 다시 잡지 않도록, 효과의존성은 객체가 아니라 이 두 값만 본다(깜박임 방지).
  const levelSeed = level?.seed ?? null;
  const levelCourse = level?.course ?? null;

  useEffect(() => {
    stateRef.current = { pos, openedDoors, cooldownUntil, frozen, wrongFlash };
  }, [pos, openedDoors, cooldownUntil, frozen, wrongFlash]);

  useEffect(() => {
    visitedRef.current = new Set();
    viewRef.current = { x: pos.x, y: pos.y };
  }, [levelSeed, levelCourse]);

  // 탈출구까지 가는 다음 칸들(빛나는 점 + 작은 화살표) — 벽에 막혀 헤매지 않게 길을 보여 준다.
  // 잠긴 문은 문제를 풀면 열리므로 길로 본다(문에 닿으면 문제가 열린다).
  // 단, 문 칸·탈출구 칸에는 마커를 그리지 않는다 — 자물쇠·열린 문·남은 시간 배지·탈출구 그림과 겹치지 않게.
  // 화살 방향은 마커 사이가 아니라 실제 경로의 이전 칸(path[j - 1])을 기준으로 구한다.
  useEffect(() => {
    if (!level) { guideRef.current = []; return; }
    const path = shortestPath(level.cells, level.cols, level.rows, pos, level.exit) || [];
    const skip = new Set();
    for (const d of level.doors || []) skip.add(`${d.x},${d.y}`);
    skip.add(`${level.exit.x},${level.exit.y}`);
    const out = [];
    for (let j = 1; j < path.length && out.length < 6; j += 1) {
      const c = path[j];
      if (skip.has(`${c.x},${c.y}`)) continue;
      const p = path[j - 1];
      out.push({ x: c.x, y: c.y, ang: Math.atan2(c.y - p.y, c.x - p.x) });
    }
    guideRef.current = out;
  }, [levelSeed, levelCourse, pos]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !level) return undefined;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    // 같은 크기면 canvas.width 를 다시 대입하지 않는다 — 대입하는 순간 캔버스가 지워져 깜박인다.
    const wantPx = Math.round(size * dpr);
    if (canvas.width !== wantPx || canvas.height !== wantPx) {
      canvas.width = wantPx;
      canvas.height = wantPx;
    }
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    // 폰에서는 칸이 커야 아바타·길이 잘 보인다 → 아바타를 따라가는 확대 카메라.
    let viewCells;
    if (noFog) viewCells = Math.max(level.cols, level.rows);
    else if (level.cols >= 13) viewCells = size < 420 ? 9 : 11;
    else viewCells = size < 420 ? Math.max(7, level.cols - 2) : level.cols;
    const cell = size / viewCells;
    canvas.dataset.viewCells = String(viewCells);
    canvas.dataset.cell = String(Math.round(cell * 10) / 10);
    let raf = 0;
    let last = performance.now();

    const draw = (now) => {
      const dt = Math.min(64, now - last);
      last = now;
      const st = stateRef.current;
      const target = st.pos;
      const view = viewRef.current;
      const ease = Math.min(1, (dt / 1000) * 13);
      view.x += (target.x - view.x) * ease;
      view.y += (target.y - view.y) * ease;
      if (Math.abs(target.x - view.x) < 0.004) view.x = target.x;
      if (Math.abs(target.y - view.y) < 0.004) view.y = target.y;
      visitedRef.current.add(`${target.x},${target.y}`);

      const clampCam = (v, maxV) => Math.max(0, Math.min(maxV, v));
      const camX = viewCells < level.cols ? clampCam(view.x + 0.5 - viewCells / 2, level.cols - viewCells) : (level.cols - viewCells) / 2;
      const camY = viewCells < level.rows ? clampCam(view.y + 0.5 - viewCells / 2, level.rows - viewCells) : (level.rows - viewCells) / 2;
      const ox = -camX * cell;
      const oy = -camY * cell;
      const px = (cx) => ox + cx * cell;
      const py = (cy) => oy + cy * cell;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      // 바닥
      const bg = ctx.createLinearGradient(0, 0, size, size);
      bg.addColorStop(0, '#0b1226');
      bg.addColorStop(1, '#151a38');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      // 다녀간 길
      ctx.fillStyle = 'rgba(129,140,248,0.10)';
      for (const key of visitedRef.current) {
        const [vx, vy] = key.split(',').map(Number);
        ctx.fillRect(px(vx) + cell * 0.18, py(vy) + cell * 0.18, cell * 0.64, cell * 0.64);
      }

      // 탈출구 불빛
      const exitPulse = 0.45 + Math.sin(now / 500) * 0.15;
      const ex = px(level.exit.x) + cell / 2;
      const ey = py(level.exit.y) + cell / 2;
      const glow = ctx.createRadialGradient(ex, ey, 0, ex, ey, cell * 2.4);
      glow.addColorStop(0, `rgba(34,197,94,${exitPulse})`);
      glow.addColorStop(1, 'rgba(34,197,94,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(ex - cell * 2.4, ey - cell * 2.4, cell * 4.8, cell * 4.8);

      // 잠긴 문 / 열린 문
      for (const d of level.doors) {
        // openedDoors 는 Set 또는 id 배열(openIds)로 들어온다 — 배열에서 .has() 가 없어
        // 열린 문도 계속 자물쇠로 그려지던 문제를 고쳤다.
        const opened = st.openedDoors;
        const open = opened instanceof Set
          ? opened.has(d.id)
          : Array.isArray(opened)
            ? opened.includes(d.id)
            : !!(opened && opened[d.id]);
        const cx = px(d.x) + cell / 2;
        const cy = py(d.y) + cell / 2;
        const r = cell * 0.36;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.beginPath();
        ctx.roundRect(-r, -r, r * 2, r * 2, cell * 0.16);
        if (open) {
          ctx.fillStyle = 'rgba(16,185,129,0.22)';
          ctx.strokeStyle = 'rgba(52,211,153,0.85)';
        } else {
          ctx.fillStyle = 'rgba(250,204,21,0.18)';
          ctx.strokeStyle = 'rgba(250,204,21,0.95)';
          ctx.shadowColor = 'rgba(250,204,21,0.55)';
          ctx.shadowBlur = cell * 0.5;
        }
        ctx.lineWidth = Math.max(1.4, cell * 0.07);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        // 자물쇠 모양 직접 그리기 (기기별 이모지 차이 없이 또렷하게)
        const lw = cell * 0.1;
        ctx.strokeStyle = open ? '#6ee7b7' : '#fde68a';
        ctx.fillStyle = open ? '#6ee7b7' : '#fde68a';
        ctx.lineWidth = Math.max(1.2, lw);
        const bw = cell * 0.34;
        const bh = cell * 0.26;
        if (!open) {
          // 잠긴 문: 자물쇠 몸통 + 고리 + 열쇠 구멍
          ctx.beginPath();
          ctx.roundRect(-bw / 2, -bh * 0.15, bw, bh, cell * 0.05);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, -bh * 0.2, cell * 0.12, Math.PI, 0);
          ctx.stroke();
          ctx.fillStyle = 'rgba(12,18,38,0.85)';
          ctx.beginPath();
          ctx.arc(0, bh * 0.0, cell * 0.045, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 열린 문: 자물쇠 대신 체크 표시 (열렸는데 자물쇠가 남아 보이던 문제 수정)
          ctx.strokeStyle = '#6ee7b7';
          ctx.lineWidth = Math.max(1.6, cell * 0.1);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-cell * 0.16, 0);
          ctx.lineTo(-cell * 0.03, cell * 0.13);
          ctx.lineTo(cell * 0.18, -cell * 0.12);
          ctx.stroke();
        }
        // 오답 재도전 대기(1.5초 잠금): 숫자만 떠 있던 모습 대신 'N초' 배지로 표시한다.
        // cooldownUntil 은 Date.now() 기준인데 draw 의 now 는 performance.now() 라서
        // 그 차이를 그대로 쓰면 1797205953 같은 거대한 숫자가 찍혔다(디버그 숫자 노출).
        const cd = st.cooldownUntil?.[d.id] || 0;
        const wallNow = Date.now();
        if (!open && cd > wallNow) {
          const left = Math.max(1, Math.ceil((cd - wallNow) / 1000));
          const label = `${left}초`;
          const fs = Math.max(8, Math.round(cell * 0.26));
          ctx.font = `800 ${fs}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const w = ctx.measureText(label).width + cell * 0.24;
          const h = fs + cell * 0.16;
          const by = r + h * 0.35;
          // 미로 가장자리에서도 문 아래 가운데에 오도록 그린다.
          const bx = 0;
          ctx.fillStyle = '#e11d48';
          ctx.beginPath();
          ctx.roundRect(bx - w / 2, by, w, h, h / 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillText(label, bx, by + h / 2 + 0.5);
        }
        ctx.restore();
      }

      // 탈출구 문
      ctx.save();
      ctx.fillStyle = 'rgba(16,185,129,0.22)';
      ctx.strokeStyle = 'rgba(52,211,153,0.9)';
      ctx.lineWidth = Math.max(1.4, cell * 0.07);
      ctx.beginPath();
      ctx.roundRect(px(level.exit.x) + cell * 0.14, py(level.exit.y) + cell * 0.1, cell * 0.72, cell * 0.8, cell * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(167,243,208,0.95)';
      const dx = px(level.exit.x) + cell * 0.2;
      const dy = py(level.exit.y) + cell * 0.16;
      const dw = cell * 0.6;
      const dh = cell * 0.7;
      ctx.beginPath();
      ctx.roundRect(dx, dy, dw, dh, cell * 0.08);
      ctx.fill();
      ctx.fillStyle = 'rgba(6,40,26,0.85)';
      ctx.beginPath();
      ctx.arc(dx + dw * 0.78, dy + dh * 0.55, cell * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 벽
      ctx.strokeStyle = '#5b6b8c';
      ctx.lineWidth = Math.max(1.8, cell * 0.13);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const c of level.cells) {
        const x0 = px(c.x);
        const y0 = py(c.y);
        if (c.n) {
          ctx.moveTo(x0 + cell * 0.06, y0);
          ctx.lineTo(x0 + cell * 0.94, y0);
        }
        if (c.s) {
          ctx.moveTo(x0 + cell * 0.06, y0 + cell);
          ctx.lineTo(x0 + cell * 0.94, y0 + cell);
        }
        if (c.w) {
          ctx.moveTo(x0, y0 + cell * 0.06);
          ctx.lineTo(x0, y0 + cell * 0.94);
        }
        if (c.e) {
          ctx.moveTo(x0 + cell, y0 + cell * 0.06);
          ctx.lineTo(x0 + cell, y0 + cell * 0.94);
        }
      }
      ctx.stroke();

      // 탈출구까지 가는 길 안내 — 다음 몇 칸에 부드럽게 빛나는 점(•)과 작은 화살촉(▶)을 그린다.
      // (예전에는 ∨ 꺾쇠를 세로로 쌓아 초록 체크표시(✔️)처럼 보였다 — 모양을 바꾸고 문 칸에는 그리지 않는다)
      const guide = guideRef.current;
      if (guide.length) {
        ctx.save();
        for (let i = 0; i < guide.length; i += 1) {
          const g = guide[i];
          const gx = px(g.x) + cell / 2;
          const gy = py(g.y) + cell / 2;
          const alpha = Math.max(0.3, 0.95 - i * 0.13) * (0.82 + 0.18 * Math.sin(now / 320 + i * 0.7));

          // 부드럽게 퍼지는 초록빛 점
          const halo = ctx.createRadialGradient(gx, gy, 0, gx, gy, cell * 0.3);
          halo.addColorStop(0, `rgba(167,243,208,${0.9 * alpha})`);
          halo.addColorStop(0.4, `rgba(52,211,153,${0.5 * alpha})`);
          halo.addColorStop(1, 'rgba(52,211,153,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(gx, gy, cell * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(209,250,229,${0.95 * alpha})`;
          ctx.beginPath();
          ctx.arc(gx, gy, cell * 0.075, 0, Math.PI * 2);
          ctx.fill();

          // 진행 방향을 분명히 가리키는 작은 화살촉
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(g.ang);
          ctx.fillStyle = `rgba(110,231,183,${alpha})`;
          ctx.shadowColor = 'rgba(52,211,153,0.75)';
          ctx.shadowBlur = cell * 0.2;
          ctx.beginPath();
          ctx.moveTo(cell * 0.32, 0);
          ctx.lineTo(cell * 0.1, -cell * 0.12);
          ctx.lineTo(cell * 0.1, cell * 0.12);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 다른 참가자 — 각자 다른 색 마커 + 닉네임 말풍선 (내 위치·열린 문과는 별개 값)
      for (const peer of peersRef.current) {
        const gx = Number(peer?.px);
        const gy = Number(peer?.py);
        if (!Number.isFinite(gx) || !Number.isFinite(gy)) continue;
        if (gx < 0 || gy < 0 || gx >= level.cols || gy >= level.rows) continue;
        const cx = px(gx) + cell / 2;
        const cy = py(gy) + cell / 2;
        if (cx < -cell || cy < -cell || cx > size + cell || cy > size + cell) continue;
        const col = peerColor(peer.pid);
        ctx.save();
        ctx.globalAlpha = peer.escaped ? 0.55 : 1;
        ctx.beginPath();
        ctx.arc(cx, cy + cell * 0.18, cell * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.25, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = Math.max(1.1, cell * 0.045);
        ctx.stroke();
        const label = String(peer.name || '참가자').slice(0, 10);
        ctx.font = `800 ${Math.max(9, Math.round(cell * 0.28))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(label).width;
        const bw = tw + cell * 0.34;
        const bh = Math.max(11, cell * 0.38);
        const bx = Math.max(1, Math.min(size - bw - 1, cx - bw / 2));
        const by = Math.max(1, cy - cell * 0.72 - bh / 2);
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, bh * 0.35);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = 'rgba(8,15,28,0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#08111f';
        ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
        ctx.restore();
      }

      // 아바타
      const ax = ox + (view.x + 0.5) * cell;
      const ay = oy + (view.y + 0.5) * cell;
      const torch = ctx.createRadialGradient(ax, ay, 0, ax, ay, cell * 2.1);
      torch.addColorStop(0, 'rgba(253,224,71,0.28)');
      torch.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = torch;
      ctx.fillRect(ax - cell * 2.1, ay - cell * 2.1, cell * 4.2, cell * 4.2);

      const dirX = target.x - view.x;
      const dirY = target.y - view.y;
      const lookX = Math.max(-1, Math.min(1, dirX * 4));
      const lookY = Math.max(-1, Math.min(1, dirY * 4));

      // 그림자
      ctx.beginPath();
      ctx.ellipse(ax, ay + cell * 0.3, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();

      // 몸통(후드)
      ctx.beginPath();
      ctx.arc(ax, ay + cell * 0.12, cell * 0.29, 0, Math.PI * 2);
      ctx.fillStyle = '#4f46e5';
      ctx.fill();
      ctx.strokeStyle = 'rgba(199,210,254,0.85)';
      ctx.lineWidth = Math.max(1, cell * 0.035);
      ctx.stroke();

      // 얼굴
      const faceR = cell * 0.3;
      const faceX = ax;
      const faceY = ay - cell * 0.04;
      const face = ctx.createRadialGradient(faceX - faceR * 0.3, faceY - faceR * 0.35, faceR * 0.2, faceX, faceY, faceR);
      face.addColorStop(0, '#fff7ed');
      face.addColorStop(1, '#fed7aa');
      ctx.beginPath();
      ctx.arc(faceX, faceY, faceR, 0, Math.PI * 2);
      ctx.fillStyle = face;
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,53,15,0.25)';
      ctx.lineWidth = Math.max(0.8, cell * 0.02);
      ctx.stroke();

      // 앞머리
      ctx.beginPath();
      ctx.arc(faceX, faceY - faceR * 0.18, faceR * 0.98, Math.PI * 1.02, Math.PI * 1.98);
      ctx.fillStyle = '#312e81';
      ctx.fill();

      // 눈
      const eyeDX = faceR * 0.38;
      const eyeY = faceY + faceR * 0.1 + lookY * faceR * 0.08;
      const eyeRr = Math.max(1.2, faceR * 0.19);
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(faceX + sgn * eyeDX + lookX * faceR * 0.08, eyeY, eyeRr, 0, Math.PI * 2);
        ctx.fillStyle = '#1e1b4b';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(faceX + sgn * eyeDX + lookX * faceR * 0.08 - eyeRr * 0.3, eyeY - eyeRr * 0.35, eyeRr * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }

      // 입 + 볼
      ctx.beginPath();
      ctx.arc(faceX + lookX * faceR * 0.05, faceY + faceR * 0.42, faceR * 0.22, Math.PI * 0.15, Math.PI * 0.85);
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = Math.max(0.9, cell * 0.03);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(faceX - faceR * 0.62, faceY + faceR * 0.3, faceR * 0.16, 0, Math.PI * 2);
      ctx.arc(faceX + faceR * 0.62, faceY + faceR * 0.3, faceR * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(248,113,113,0.45)';
      ctx.fill();

      // 확대 화면에서 탈출구가 화면 밖이면 가장자리에 초록 화살표로 방향을 알려 준다
      if (viewCells < level.cols || viewCells < level.rows) {
        const exitCx = px(level.exit.x) + cell / 2;
        const exitCy = py(level.exit.y) + cell / 2;
        if (exitCx < 0 || exitCx > size || exitCy < 0 || exitCy > size) {
          const cxp = Math.max(cell * 0.6, Math.min(size - cell * 0.6, exitCx));
          const cyp = Math.max(cell * 0.6, Math.min(size - cell * 0.6, exitCy));
          ctx.save();
          ctx.translate(cxp, cyp);
          ctx.rotate(Math.atan2(exitCy - cyp || exitCy - size / 2, exitCx - cxp || exitCx - size / 2));
          ctx.fillStyle = 'rgba(52,211,153,0.9)';
          ctx.beginPath();
          ctx.moveTo(cell * 0.26, 0);
          ctx.lineTo(-cell * 0.14, cell * 0.18);
          ctx.lineTo(-cell * 0.14, -cell * 0.18);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // 손전등 시야 (중급·TOPIK)
      if (level.fog && !noFog) {
        const fog = ctx.createRadialGradient(ax, ay, cell * 2.0, ax, ay, cell * 4.8);
        fog.addColorStop(0, 'rgba(4,7,18,0)');
        fog.addColorStop(0.45, 'rgba(4,7,18,0.3)');
        fog.addColorStop(1, 'rgba(4,7,18,0.86)');
        ctx.fillStyle = fog;
        ctx.fillRect(0, 0, size, size);
      }

      // 오답 흔들림
      if (st.wrongFlash && now - st.wrongFlash < 320) {
        ctx.fillStyle = 'rgba(248,113,113,0.16)';
        ctx.fillRect(0, 0, size, size);
      }
      if (st.frozen) {
        ctx.fillStyle = 'rgba(8,12,24,0.35)';
        ctx.fillRect(0, 0, size, size);
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [levelSeed, levelCourse, size, noFog]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="escape-canvas"
      role="img"
      aria-label="한국어 미로 — 아바타를 움직여 잠긴 문을 열고 탈출구로 가세요"
      className="block touch-none rounded-2xl ring-1 ring-white/10"
      style={{ width: size, height: size }}
    />
  );
}

/**
 * qrEncode.js — 인쇄용 QR 코드 생성기 (외부 라이브러리 0개).
 *
 * 왜 직접 만들었나
 *  · 시험지 PDF 는 인터넷이 없어도 인쇄돼야 한다. (QR 생성 API 를 부르면 오프라인에서 빈칸이 된다)
 *  · npm 패키지를 넣으면 설치·번들 크기가 늘고, 이 저장소는 배포 전 검사(qa-gate)에서
 *    의존성 없이 도는 것을 원칙으로 한다.
 *
 * 방식: QR Code Model 2 · 바이트 모드(UTF-8) · 오류정정 L/M/Q/H · 버전 1~40 자동 선택.
 * 규격(ISO/IEC 18004) 표를 그대로 옮겨 계산한다. 마스크는 8가지를 모두 만들어 벌점이 가장 낮은 것을 쓴다.
 *
 * 사용법
 *   const svg = qrSvg('https://example.com/#/quiz-qr?d=...', { size: 96 });
 *   <div dangerouslySetInnerHTML={{ __html: svg }} />
 */

const EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

/** 버전(1~40) × 오류정정(L,M,Q,H) 블록 구조: [블록 수, 블록 전체 코드워드, 블록 데이터 코드워드] */
const RS_BLOCKS = {
  L: [[[1, 26, 19]], [[1, 44, 34]], [[1, 70, 55]], [[1, 100, 80]], [[1, 134, 108]], [[2, 86, 68]], [[2, 98, 78]], [[2, 121, 97]], [[2, 146, 116]], [[2, 86, 68], [2, 87, 69]], [[4, 101, 81]], [[2, 116, 92], [2, 117, 93]], [[4, 133, 107]], [[3, 145, 115], [1, 146, 116]], [[5, 109, 87], [1, 110, 88]], [[5, 122, 98], [1, 123, 99]], [[1, 135, 107], [5, 136, 108]], [[5, 150, 120], [1, 151, 121]], [[3, 141, 113], [4, 142, 114]], [[3, 135, 107], [5, 136, 108]], [[4, 144, 116], [4, 145, 117]], [[2, 139, 111], [7, 140, 112]], [[4, 151, 121], [5, 152, 122]], [[6, 147, 117], [4, 148, 118]], [[8, 132, 106], [4, 133, 107]], [[10, 142, 114], [2, 143, 115]], [[8, 152, 122], [4, 153, 123]], [[3, 147, 117], [10, 148, 118]], [[7, 146, 116], [7, 147, 117]], [[5, 145, 115], [10, 146, 116]], [[13, 145, 115], [3, 146, 116]], [[17, 145, 115]], [[17, 145, 115], [1, 146, 116]], [[13, 145, 115], [6, 146, 116]], [[12, 151, 121], [7, 152, 122]], [[6, 151, 121], [14, 152, 122]], [[17, 152, 122], [4, 153, 123]], [[4, 152, 122], [18, 153, 123]], [[20, 147, 117], [4, 148, 118]], [[19, 148, 118], [6, 149, 119]]],
  M: [[[1, 26, 16]], [[1, 44, 28]], [[1, 70, 44]], [[2, 50, 32]], [[2, 67, 43]], [[4, 43, 27]], [[4, 49, 31]], [[2, 60, 38], [2, 61, 39]], [[3, 58, 36], [2, 59, 37]], [[4, 69, 43], [1, 70, 44]], [[1, 80, 50], [4, 81, 51]], [[6, 58, 36], [2, 59, 37]], [[8, 59, 37], [1, 60, 38]], [[4, 64, 40], [5, 65, 41]], [[5, 65, 41], [5, 66, 42]], [[7, 73, 45], [3, 74, 46]], [[10, 74, 46], [1, 75, 47]], [[9, 69, 43], [4, 70, 44]], [[3, 70, 44], [11, 71, 45]], [[3, 67, 41], [13, 68, 42]], [[17, 68, 42]], [[17, 74, 46]], [[4, 75, 47], [14, 76, 48]], [[6, 73, 45], [14, 74, 46]], [[8, 75, 47], [13, 76, 48]], [[19, 74, 46], [4, 75, 47]], [[22, 73, 45], [3, 74, 46]], [[3, 73, 45], [23, 74, 46]], [[21, 73, 45], [7, 74, 46]], [[19, 75, 47], [10, 76, 48]], [[2, 74, 46], [29, 75, 47]], [[10, 74, 46], [23, 75, 47]], [[14, 74, 46], [21, 75, 47]], [[14, 74, 46], [23, 75, 47]], [[12, 75, 47], [26, 76, 48]], [[6, 75, 47], [34, 76, 48]], [[29, 74, 46], [14, 75, 47]], [[13, 74, 46], [32, 75, 47]], [[40, 75, 47], [7, 76, 48]], [[18, 75, 47], [31, 76, 48]]],
  Q: [[[1, 26, 13]], [[1, 44, 22]], [[2, 35, 17]], [[2, 50, 24]], [[2, 33, 15], [2, 34, 16]], [[4, 43, 19]], [[2, 32, 14], [4, 33, 15]], [[4, 40, 18], [2, 41, 19]], [[4, 36, 16], [4, 37, 17]], [[6, 43, 19], [2, 44, 20]], [[4, 50, 22], [4, 51, 23]], [[4, 46, 20], [6, 47, 21]], [[8, 44, 20], [4, 45, 21]], [[11, 36, 16], [5, 37, 17]], [[5, 54, 24], [7, 55, 25]], [[15, 43, 19], [2, 44, 20]], [[1, 50, 22], [15, 51, 23]], [[17, 50, 22], [1, 51, 23]], [[17, 47, 21], [4, 48, 22]], [[15, 54, 24], [5, 55, 25]], [[17, 50, 22], [6, 51, 23]], [[7, 54, 24], [16, 55, 25]], [[11, 54, 24], [14, 55, 25]], [[11, 54, 24], [16, 55, 25]], [[7, 54, 24], [22, 55, 25]], [[28, 50, 22], [6, 51, 23]], [[8, 53, 23], [26, 54, 24]], [[4, 54, 24], [31, 55, 25]], [[1, 53, 23], [37, 54, 24]], [[15, 54, 24], [25, 55, 25]], [[42, 54, 24], [1, 55, 25]], [[10, 54, 24], [35, 55, 25]], [[29, 54, 24], [19, 55, 25]], [[44, 54, 24], [7, 55, 25]], [[39, 54, 24], [14, 55, 25]], [[46, 54, 24], [10, 55, 25]], [[49, 54, 24], [10, 55, 25]], [[48, 54, 24], [14, 55, 25]], [[43, 54, 24], [22, 55, 25]], [[34, 54, 24], [34, 55, 25]]],
  H: [[[1, 26, 9]], [[1, 44, 16]], [[2, 35, 13]], [[4, 25, 9]], [[2, 33, 11], [2, 34, 12]], [[4, 43, 15]], [[4, 39, 13], [1, 40, 14]], [[4, 40, 14], [2, 41, 15]], [[4, 36, 12], [4, 37, 13]], [[6, 43, 15], [2, 44, 16]], [[3, 36, 12], [8, 37, 13]], [[7, 42, 14], [4, 43, 15]], [[12, 33, 11], [4, 34, 12]], [[11, 36, 12], [5, 37, 13]], [[11, 36, 12], [7, 37, 13]], [[3, 45, 15], [13, 46, 16]], [[2, 42, 14], [17, 43, 15]], [[2, 42, 14], [19, 43, 15]], [[9, 39, 13], [16, 40, 14]], [[15, 43, 15], [10, 44, 16]], [[19, 46, 16], [6, 47, 17]], [[34, 37, 13]], [[16, 45, 15], [14, 46, 16]], [[30, 46, 16], [2, 47, 17]], [[22, 45, 15], [13, 46, 16]], [[33, 46, 16], [4, 47, 17]], [[12, 45, 15], [28, 46, 16]], [[11, 45, 15], [31, 46, 16]], [[19, 45, 15], [26, 46, 16]], [[23, 45, 15], [25, 46, 16]], [[23, 45, 15], [28, 46, 16]], [[19, 45, 15], [35, 46, 16]], [[11, 45, 15], [46, 46, 16]], [[59, 46, 16], [1, 47, 17]], [[22, 45, 15], [41, 46, 16]], [[2, 45, 15], [64, 46, 16]], [[24, 45, 15], [46, 46, 16]], [[42, 45, 15], [32, 46, 16]], [[10, 45, 15], [67, 46, 16]], [[20, 45, 15], [61, 46, 16]]],
};

// ── GF(256) ────────────────────────────────────────────────────────────────
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

/** 오류정정 코드워드 개수(ecCount)에 맞는 생성 다항식 */
function rsGeneratorPoly(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Array(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift();
    res.push(0);
    for (let i = 0; i < ecCount; i += 1) res[i] ^= gfMul(gen[i + 1], factor);
  }
  return res;
}

// ── 버전·용량 계산 ─────────────────────────────────────────────────────────
function blockGroups(version, ec) {
  return RS_BLOCKS[ec][version - 1];
}
function dataCodewords(version, ec) {
  return blockGroups(version, ec).reduce((sum, [count, , data]) => sum + count * data, 0);
}
function ecCodewordsPerBlock(version, ec) {
  const [count, total, data] = blockGroups(version, ec)[0];
  return total - data;
}
/** 바이트 모드로 담을 수 있는 최대 바이트 수 */
export function byteCapacity(version, ec) {
  const bits = dataCodewords(version, ec) * 8;
  const cci = version < 10 ? 8 : 16;
  return Math.floor((bits - 4 - cci) / 8);
}
function pickVersion(length, ec) {
  for (let v = 1; v <= 40; v += 1) {
    if (byteCapacity(v, ec) >= length) return v;
  }
  return null;
}
function sizeOf(version) {
  return version * 4 + 17;
}

function alignmentPositions(version) {
  if (version === 1) return [];
  const size = sizeOf(version);
  const num = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((size - 13) / (num * 2 - 2)) * 2;
  const result = [];
  for (let pos = size - 7; result.length < num - 1; pos -= step) result.unshift(pos);
  result.unshift(6);
  return result;
}

function utf8Bytes(text) {
  return Array.from(new TextEncoder().encode(String(text)));
}

// ── 데이터 비트 → 코드워드 ─────────────────────────────────────────────────
function buildCodewords(bytes, version, ec) {
  const capBits = dataCodewords(version, ec) * 8;
  const bits = [];
  const push = (value, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4); // 바이트 모드
  push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);

  // 종료자 + 0 패딩
  const term = Math.min(4, capBits - bits.length);
  for (let i = 0; i < term; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    data.push(byte);
  }
  for (let pad = 0xec; data.length < dataCodewords(version, ec); pad ^= 0xec ^ 0x11) data.push(pad);

  // 블록 분할 · 오류정정 · 인터리브
  const groups = blockGroups(version, ec);
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [count, , blockData] of groups) {
    for (let i = 0; i < count; i += 1) {
      const chunk = data.slice(offset, offset + blockData);
      offset += blockData;
      dataBlocks.push(chunk);
      ecBlocks.push(rsRemainder(chunk, ecCodewordsPerBlock(version, ec)));
    }
  }

  const out = [];
  const maxLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxLen; i += 1) {
    for (const block of dataBlocks) if (i < block.length) out.push(block[i]);
  }
  const maxEc = Math.max(...ecBlocks.map((b) => b.length));
  for (let i = 0; i < maxEc; i += 1) {
    for (const block of ecBlocks) if (i < block.length) out.push(block[i]);
  }
  return out;
}

// ── 행렬 ──────────────────────────────────────────────────────────────────
function createMatrix(version, ec, codewords, maskOverride) {
  const size = sizeOf(version);
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  const set = (x, y, dark) => {
    modules[y][x] = dark;
    reserved[y][x] = true;
  };

  const drawFinder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);

  // 타이밍 패턴
  for (let i = 8; i < size - 8; i += 1) {
    if (!reserved[6][i]) set(i, 6, i % 2 === 0);
    if (!reserved[i][6]) set(6, i, i % 2 === 0);
  }

  // 정렬 패턴
  const align = alignmentPositions(version);
  for (let i = 0; i < align.length; i += 1) {
    for (let j = 0; j < align.length; j += 1) {
      const cx = align[i];
      const cy = align[j];
      const corner = (i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0);
      // 파인더 세 모서리만 건너뛴다. 타이밍 줄 위에 걸치는 정렬 패턴은 덮어쓴다(규격).
      if (corner) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          set(cx + dx, cy + dy, dist !== 1);
        }
      }
    }
  }

  // 포맷 정보 자리 미리 예약
  for (let i = 0; i < 9; i += 1) {
    if (!reserved[8][i]) set(i, 8, false);
    if (!reserved[i][8]) set(8, i, false);
  }
  for (let i = 0; i < 8; i += 1) {
    if (!reserved[8][size - 1 - i]) set(size - 1 - i, 8, false);
    if (!reserved[size - 1 - i][8]) set(8, size - 1 - i, false);
  }
  set(8, size - 8, true); // 항상 검은 점

  // 버전 정보 자리 예약 (버전 7 이상)
  if (version >= 7) {
    for (let i = 0; i < 18; i += 1) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, false);
      set(b, a, false);
    }
  }

  // 데이터 배치 (오른쪽 아래에서 위로 지그재그)
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (reserved[y][x]) continue;
        if (bitIndex < totalBits) {
          modules[y][x] = ((codewords[bitIndex >> 3] >>> (7 - (bitIndex & 7))) & 1) !== 0;
          bitIndex += 1;
        }
      }
    }
  }

  const maskBit = (mask, x, y) => {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
  };

  const applyMask = (mask) => {
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (!reserved[y][x] && maskBit(mask, x, y)) modules[y][x] = !modules[y][x];
      }
    }
  };

  const drawFormat = (mask) => {
    const data = (EC_FORMAT_BITS[ec] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i) => ((bits >>> i) & 1) !== 0;

    for (let i = 0; i <= 5; i += 1) modules[i][8] = bit(i);
    modules[7][8] = bit(6);
    modules[8][8] = bit(7);
    modules[8][7] = bit(8);
    for (let i = 9; i < 15; i += 1) modules[8][14 - i] = bit(i);

    for (let i = 0; i < 8; i += 1) modules[8][size - 1 - i] = bit(i);
    for (let i = 8; i < 15; i += 1) modules[size - 15 + i][8] = bit(i);
    modules[size - 8][8] = true;
  };

  const drawVersion = () => {
    if (version < 7) return;
    let rem = version;
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const on = ((bits >>> i) & 1) !== 0;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      modules[b][a] = on;
      modules[a][b] = on;
    }
  };

  const penalty = () => {
    let score = 0;
    const lines = [];
    for (let y = 0; y < size; y += 1) lines.push(Array.from({ length: size }, (_, x) => modules[y][x]));
    for (let x = 0; x < size; x += 1) lines.push(Array.from({ length: size }, (_, y) => modules[y][x]));

    for (const line of lines) {
      // N1 같은 색 연속 5칸 이상
      let run = 1;
      for (let i = 1; i < line.length; i += 1) {
        if (line[i] === line[i - 1]) {
          run += 1;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);

      // N3 파인더 모양(1:1:3:1:1) 앞뒤 4칸 흰색
      const text = line.map((v) => (v ? '1' : '0')).join('');
      for (const pat of ['10111010000', '00001011101']) {
        let idx = text.indexOf(pat);
        while (idx !== -1) {
          score += 40;
          idx = text.indexOf(pat, idx + 1);
        }
      }
    }

    // N2 2x2 같은 색
    for (let y = 0; y < size - 1; y += 1) {
      for (let x = 0; x < size - 1; x += 1) {
        const v = modules[y][x];
        if (v === modules[y][x + 1] && v === modules[y + 1][x] && v === modules[y + 1][x + 1]) score += 3;
      }
    }

    // N4 검은 칸 비율
    let dark = 0;
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (modules[y][x]) dark += 1;
    const percent = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(percent - 50) / 5) * 10;
    return score;
  };

  const snapshot = () => modules.map((row) => row.slice());
  const restore = (snap) => {
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) modules[y][x] = snap[y][x];
  };

  const base = snapshot();
  let bestMask = 0;
  let bestScore = Infinity;
  let bestSnapshot = null;
  const masks = maskOverride == null ? [0, 1, 2, 3, 4, 5, 6, 7] : [maskOverride];
  for (const mask of masks) {
    restore(base);
    applyMask(mask);
    drawFormat(mask);
    drawVersion();
    const score = penalty();
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestSnapshot = snapshot();
    }
  }
  restore(bestSnapshot);
  drawFormat(bestMask);

  return { size, modules, version, ec, mask: bestMask };
}

/**
 * 텍스트 → QR 행렬.
 * @param {string} text
 * @param {{ ec?: 'L'|'M'|'Q'|'H', mask?: number }} [options]
 * @returns {{ size:number, modules:boolean[][], version:number, ec:string, mask:number }}
 */
export function qrMatrix(text, options = {}) {
  const ec = options.ec || 'M';
  const bytes = utf8Bytes(text);
  const version = pickVersion(bytes.length, ec);
  if (!version) throw new Error('QR로 담기에 너무 긴 내용입니다 (최대 2,953바이트).');
  const codewords = buildCodewords(bytes, version, ec);
  return createMatrix(version, ec, codewords, options.mask);
}

/** QR 행렬 → SVG 문자열 (인쇄해도 깨지지 않는 벡터) */
export function qrSvg(text, options = {}) {
  const { margin = 2, size, dark = '#0f172a', light = '#ffffff', ec = 'M' } = options;
  let matrix;
  try {
    matrix = qrMatrix(text, { ec });
  } catch {
    return '';
  }
  const dim = matrix.size + margin * 2;
  const parts = [];
  for (let y = 0; y < matrix.size; y += 1) {
    let runStart = -1;
    for (let x = 0; x <= matrix.size; x += 1) {
      const on = x < matrix.size && matrix.modules[y][x];
      if (on && runStart < 0) runStart = x;
      if (!on && runStart >= 0) {
        parts.push(`M${runStart + margin} ${y + margin}h${x - runStart}v1h-${x - runStart}z`);
        runStart = -1;
      }
    }
  }
  const sizeAttr = size ? ` width="${size}" height="${size}"` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}"${sizeAttr} shape-rendering="crispEdges" role="img" aria-label="QR 코드">` +
    `<rect width="${dim}" height="${dim}" fill="${light}"/>` +
    `<path d="${parts.join('')}" fill="${dark}"/>` +
    '</svg>'
  );
}

/** QR 정보(버전·모듈 수) — 화면 안내·검사용 */
export function qrInfo(text, ec = 'M') {
  const bytes = utf8Bytes(text).length;
  const version = pickVersion(bytes, ec);
  return { bytes, version, size: version ? sizeOf(version) : null, ec };
}

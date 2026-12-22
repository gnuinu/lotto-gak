/**
 * PWA 아이콘(PNG) 생성기.
 *
 * 외부 이미지 라이브러리 없이 zlib 만으로 PNG 를 직접 쓴다.
 * 아이콘을 바꾸고 싶을 때만 실행하면 된다: `node scripts/gen-icons.mjs`
 * 산출물(public/icon-*.png)은 저장소에 커밋한다 — 빌드 단계에 의존하지 않게.
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/** public/favicon.svg 와 같은 그림. 로고를 바꾸면 둘 다 고친다. 좌표는 64 x 64 기준. */
const BG = [0x5b, 0x4c, 0xe0];
const WHITE = [255, 255, 255];
const GLASS = [0xe9, 0xec, 0xfa];
const BALL_R = 6.1;
const BALLS = [
  [22, 43, [0xfb, 0xc4, 0x00]],
  [32.5, 46, [0xff, 0x72, 0x72]],
  [42.5, 42.5, [0x69, 0xc8, 0xf2]],
  [27, 33.5, [0xb0, 0xd8, 0x40]],
  [37.5, 33, [0xfb, 0xc4, 0x00]],
];

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

/** 로고 위 한 점의 색. 위에 그려지는 것부터 확인한다. */
function colorAt(x, y) {
  const fromCenter = Math.hypot(x - 32, y - 32);
  // 유리 반사광: 왼쪽 위의 짧은 호
  const angle = Math.atan2(32 - y, 32 - x);
  if (Math.abs(fromCenter - 16.8) < 1.75 && angle > 0.44 && angle < 1.33) return WHITE;
  for (let i = BALLS.length - 1; i >= 0; i -= 1) {
    const [cx, cy, color] = BALLS[i];
    if (Math.hypot(x - cx, y - cy) > BALL_R) continue;
    const shine = Math.hypot(x - cx + 1.9, y - cy + 2.1) <= 1.7;
    return shine ? mix(color, WHITE, 0.75) : color;
  }
  if (fromCenter <= 20.5) return GLASS;
  if (fromCenter <= 23.5) return WHITE;
  const slope = (y - 53) / 6;
  if (slope >= 0 && slope <= 1 && x >= 24 - slope * 3 && x <= 40 + slope * 3) return WHITE;
  return BG;
}

function mix(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t);
}

function renderIcon(size) {
  const rows = [];
  const SUB = 4; // 픽셀마다 4 x 4 점을 찍어 평균 내면 가장자리가 매끈하다

  for (let y = 0; y < size; y += 1) {
    const row = Buffer.alloc(1 + size * 3); // filter byte + RGB
    for (let x = 0; x < size; x += 1) {
      const total = [0, 0, 0];
      for (let k = 0; k < SUB * SUB; k += 1) {
        const px = ((x + ((k % SUB) + 0.5) / SUB) / size) * 64;
        const py = ((y + (Math.floor(k / SUB) + 0.5) / SUB) / size) * 64;
        colorAt(px, py).forEach((v, c) => {
          total[c] += v;
        });
      }
      total.forEach((v, c) => {
        row[1 + x * 3 + c] = Math.round(v / (SUB * SUB));
      });
    }
    rows.push(row);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) {
  const file = join(OUT_DIR, `icon-${size}.png`);
  writeFileSync(file, renderIcon(size));
  console.log(`wrote ${file}`);
}

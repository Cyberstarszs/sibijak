import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { env } from "./env";
import { ValidationError } from "./errors";

const CAPTCHA_TTL_MS = 10 * 60 * 1000;
const CAPTCHA_MIN_SOLVE_MS = 1200;
const CAPTCHA_CHARSET = "abcdefghjkmnpqrstuvwxyz23456789";

export type CaptchaMode = "math" | "image";

export interface CaptchaChallenge {
  question: string;
  imageDataUrl?: string;
  challengeToken: string;
  expiresInSeconds: number;
}

export interface VerifyCaptchaOptions {
  requiredMode?: CaptchaMode | "any";
  minSolveMs?: number;
}

/**
 * Vector path glyphs (20x28 grid) rendered solely as randomized SVG Bezier paths
 * so plaintext characters never appear inside the SVG markup and template matching fails.
 */
const GLYPH_PATHS: Record<string, string[]> = {
  "2": ["M 3 7 C 3 2, 16 2, 16 8 C 16 14, 4 19, 3 25 L 17 25"],
  "3": ["M 4 6 C 7 2, 16 3, 16 8 C 16 12, 10 13, 8 13 C 11 13, 17 15, 17 20 C 17 25, 7 26, 3 22"],
  "4": ["M 14 25 L 14 3 L 3 18 L 18 18"],
  "5": ["M 16 4 L 5 4 L 4 13 C 8 11, 17 12, 17 19 C 17 25, 7 26, 3 23"],
  "6": ["M 15 4 C 8 4, 4 11, 4 18 C 4 24, 9 26, 13 25 C 17 24, 17 16, 12 14 C 8 13, 5 15, 4 18"],
  "7": ["M 3 4 L 17 4 L 8 25"],
  "8": ["M 10 13 C 5 13, 4 4, 10 4 C 16 4, 15 13, 10 13 C 3 14, 3 25, 10 25 C 17 25, 17 14, 10 13"],
  "9": ["M 16 12 C 15 15, 11 16, 8 15 C 3 14, 3 4, 10 4 C 16 4, 17 10, 16 16 C 15 23, 9 26, 4 24"],
  a: ["M 5 12 C 7 9, 15 9, 15 14 L 15 24", "M 15 17 C 11 15, 4 16, 4 21 C 4 25, 12 25, 15 21"],
  b: ["M 4 3 L 4 24", "M 4 14 C 7 9, 16 10, 16 17 C 16 24, 7 26, 4 21"],
  c: ["M 16 13 C 13 9, 4 10, 4 17 C 4 24, 13 25, 16 21"],
  d: ["M 16 3 L 16 24", "M 16 14 C 13 9, 4 10, 4 17 C 4 24, 13 26, 16 21"],
  e: ["M 4 17 L 16 17 C 16 11, 11 9, 7 11 C 3 13, 3 22, 8 24 C 12 25, 15 24, 16 22"],
  f: ["M 15 5 C 12 3, 9 4, 9 8 L 9 25", "M 4 13 L 14 13"],
  g: ["M 15 13 C 12 9, 4 10, 4 16 C 4 22, 12 23, 15 19", "M 15 11 L 15 23 C 15 27, 8 28, 5 26"],
  h: ["M 4 3 L 4 24", "M 4 15 C 6 10, 15 10, 15 15 L 15 24"],
  j: ["M 12 10 L 12 22 C 12 26, 8 28, 5 26", "M 12 3 L 12 5"],
  k: ["M 4 3 L 4 24", "M 15 10 L 5 17 L 16 24"],
  m: ["M 2 24 L 2 11", "M 2 14 C 4 9, 10 10, 10 15 L 10 24", "M 10 14 C 12 9, 18 10, 18 15 L 18 24"],
  n: ["M 4 24 L 4 11", "M 4 15 C 6 10, 16 10, 16 15 L 16 24"],
  p: ["M 4 10 L 4 28", "M 4 14 C 7 9, 16 10, 16 16 C 16 22, 7 23, 4 19"],
  q: ["M 16 10 L 16 28", "M 16 14 C 13 9, 4 10, 4 16 C 4 22, 13 23, 16 19"],
  r: ["M 5 24 L 5 11", "M 5 15 C 7 10, 12 10, 15 12"],
  s: ["M 15 12 C 13 9, 5 9, 5 13 C 5 17, 16 16, 16 21 C 16 25, 6 25, 4 22"],
  t: ["M 9 5 L 9 21 C 9 24, 12 25, 15 24", "M 4 11 L 14 11"],
  u: ["M 4 11 L 4 20 C 4 25, 15 25, 15 19 L 15 11"],
  v: ["M 3 11 L 10 24 L 17 11"],
  w: ["M 2 11 L 6 24 L 10 14 L 14 24 L 18 11"],
  x: ["M 4 11 L 16 24", "M 16 11 L 4 24"],
  y: ["M 4 11 L 10 21", "M 16 11 L 9 24 C 8 27, 6 28, 4 27"],
  z: ["M 4 11 L 16 11 L 4 24 L 16 24"],
};

const INK_PALETTE = [
  "#7e22ce",
  "#1d4ed8",
  "#15803d",
  "#c2410c",
  "#be123c",
  "#0f766e",
  "#4338ca",
];

const LINE_PALETTE = ["#dc2626", "#16a34a", "#db2777", "#0284c7", "#d97706", "#7c3aed"];

/** Perturbs every (x, y) pair in M/L/C commands so no two renders produce matching SVG paths. */
function warpSvgPath(pathStr: string): string {
  const tokens = pathStr.replace(/,/g, " ").trim().split(/\s+/);
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === "M" || tok === "L" || tok === "C") {
      out.push(tok);
      i += 1;
      const pairs = tok === "C" ? 3 : 1;
      for (let p = 0; p < pairs && i + 1 < tokens.length; p++) {
        const x = Number(tokens[i]) + crypto.randomInt(-9, 10) / 10;
        const y = Number(tokens[i + 1]) + crypto.randomInt(-9, 10) / 10;
        out.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
        i += 2;
      }
    } else {
      out.push(tok);
      i += 1;
    }
  }
  return out.join(" ");
}

function renderCaptchaSvgDataUrl(code: string): string {
  const width = 186;
  const height = 48;
  const seed = crypto.randomInt(100, 99999);

  // Subtle multi-hue background ellipses to defeat pure grayscale thresholding
  const blotches: string[] = [];
  for (let i = 0; i < 16; i++) {
    const cx = crypto.randomInt(4, width - 4);
    const cy = crypto.randomInt(4, height - 4);
    const rx = crypto.randomInt(5, 16);
    const ry = crypto.randomInt(4, 12);
    const r = crypto.randomInt(188, 232);
    const g = crypto.randomInt(192, 234);
    const b = crypto.randomInt(198, 240);
    const op = (crypto.randomInt(20, 42) / 100).toFixed(2);
    blotches.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="rgb(${r},${g},${b})" opacity="${op}" />`);
  }

  // Decoy colored micro-arcs & specks sharing ink hues to disrupt segmentation
  const decoys: string[] = [];
  for (let i = 0; i < 10; i++) {
    const x1 = crypto.randomInt(8, width - 22);
    const y1 = crypto.randomInt(6, height - 6);
    const cx = x1 + crypto.randomInt(-10, 15);
    const cy = y1 + crypto.randomInt(-10, 12);
    const x2 = x1 + crypto.randomInt(8, 22);
    const y2 = y1 + crypto.randomInt(-8, 9);
    const color = INK_PALETTE[crypto.randomInt(0, INK_PALETTE.length)];
    decoys.push(
      `<path d="M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="1.0" opacity="0.28" />`
    );
  }
  for (let i = 0; i < 32; i++) {
    const x = crypto.randomInt(2, width - 2);
    const y = crypto.randomInt(2, height - 2);
    const r = (crypto.randomInt(6, 16) / 10).toFixed(1);
    const color = INK_PALETTE[crypto.randomInt(0, INK_PALETTE.length)];
    decoys.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="0.22" />`);
  }

  // Colored vector letter paths with variable kerning, skew, tilt, scale, and coordinate jitter
  const glyphs: string[] = [];
  let cursorX = crypto.randomInt(10, 17);
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const strokes = GLYPH_PATHS[ch] ?? GLYPH_PATHS.x;
    const tx = cursorX;
    const ty = 9 + Math.round(Math.sin(i * 1.15 + seed) * 3) + crypto.randomInt(-2, 3);
    const rot = crypto.randomInt(-16, 17);
    const skew = crypto.randomInt(-11, 12);
    const scaleX = (crypto.randomInt(92, 112) / 100).toFixed(2);
    const scaleY = (crypto.randomInt(94, 114) / 100).toFixed(2);
    const color = INK_PALETTE[crypto.randomInt(0, INK_PALETTE.length)];
    const sw = (crypto.randomInt(25, 31) / 10).toFixed(1);
    const dStr = strokes
      .map(
        (d) =>
          `<path d="${warpSvgPath(d)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`
      )
      .join("");
    glyphs.push(
      `<g transform="translate(${tx},${ty}) rotate(${rot} 10 14) skewX(${skew}) scale(${scaleX},${scaleY})">${dStr}</g>`
    );
    cursorX += crypto.randomInt(23, 29);
  }

  // Crossing interference curves over the letters
  const lines: string[] = [];
  for (let i = 0; i < 4; i++) {
    const x1 = crypto.randomInt(4, 42);
    const y1 = crypto.randomInt(5, height - 5);
    const cx = crypto.randomInt(46, 140);
    const cy = crypto.randomInt(3, height - 3);
    const x2 = crypto.randomInt(width - 48, width - 4);
    const y2 = crypto.randomInt(5, height - 5);
    const color = LINE_PALETTE[(i + crypto.randomInt(0, LINE_PALETTE.length)) % LINE_PALETTE.length];
    const sw = (crypto.randomInt(10, 15) / 10).toFixed(1);
    lines.push(
      `<path d="M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${sw}" opacity="0.72" />`
    );
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs>`,
    `<linearGradient id="bg${seed}" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `<stop offset="0%" stop-color="#f0f4f8" />`,
    `<stop offset="50%" stop-color="#e2e7ef" />`,
    `<stop offset="100%" stop-color="#edf1f7" />`,
    `</linearGradient>`,
    `<filter id="noise${seed}"><feTurbulence type="fractalNoise" baseFrequency="0.18" numOctaves="2" seed="${seed}" result="n" /><feColorMatrix type="saturate" values="0.2" in="n" result="g" /><feBlend mode="multiply" in="SourceGraphic" in2="g" /></filter>`,
    `<filter id="warp${seed}" x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="turbulence" baseFrequency="0.035 0.08" numOctaves="2" seed="${seed + 7}" result="turb" /><feDisplacementMap in="SourceGraphic" in2="turb" scale="2.2" xChannelSelector="R" yChannelSelector="G" /></filter>`,
    `</defs>`,
    `<rect width="${width}" height="${height}" rx="6" fill="url(#bg${seed})" />`,
    `<g filter="url(#noise${seed})" opacity="0.58"><rect width="${width}" height="${height}" fill="#f4f6f9" />${blotches.join("")}</g>`,
    decoys.join(""),
    `<g filter="url(#warp${seed})">${glyphs.join("")}</g>`,
    lines.join(""),
    `</svg>`,
  ].join("");

  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

function signCaptchaPayload(
  modeCode: "i" | "m",
  nonce: string,
  answer: string,
  iatMs: number,
  expMs: number
): string {
  return crypto
    .createHmac("sha256", env.sessionSecret)
    .update(`captcha:${modeCode}:${nonce}:${answer.trim().toLowerCase()}:${iatMs}:${expMs}`)
    .digest("hex");
}

export function generateCaptchaChallenge(mode: CaptchaMode = "math"): CaptchaChallenge {
  const nonce = crypto.randomUUID();
  const iatMs = Date.now();
  const expMs = iatMs + CAPTCHA_TTL_MS;
  const expiresInSeconds = Math.floor(CAPTCHA_TTL_MS / 1000);

  if (mode === "image") {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += CAPTCHA_CHARSET[crypto.randomInt(0, CAPTCHA_CHARSET.length)];
    }
    const sig = signCaptchaPayload("i", nonce, code, iatMs, expMs);
    return {
      question: "Masukkan kode pada gambar",
      imageDataUrl: renderCaptchaSvgDataUrl(code),
      challengeToken: `i.${nonce}.${iatMs}.${expMs}.${sig}`,
      expiresInSeconds,
    };
  }

  const a = crypto.randomInt(2, 20);
  const b = crypto.randomInt(2, 20);
  const answer = String(a + b);
  const sig = signCaptchaPayload("m", nonce, answer, iatMs, expMs);
  return {
    question: `Berapa hasil ${a} + ${b}?`,
    challengeToken: `m.${nonce}.${iatMs}.${expMs}.${sig}`,
    expiresInSeconds,
  };
}

/**
 * Verifikasi tantangan CAPTCHA bertanda tangan HMAC dengan penegakan mode, minimal waktu isi manusia,
 * dan kunci sekali pakai di DB (captcha_nonces).
 * Format token dari klien: "<mode>.<nonce>.<iatMs>.<expMs>.<hmac>:<jawaban>".
 */
export async function verifyAndConsumeCaptcha(
  client: PoolClient,
  rawToken: string | undefined,
  bypassDev: boolean,
  options: VerifyCaptchaOptions = {}
): Promise<void> {
  if (bypassDev && (!rawToken || !rawToken.trim())) return;

  if (!rawToken || typeof rawToken !== "string") {
    throw new ValidationError("Kode keamanan wajib diisi dengan benar");
  }

  const colonIdx = rawToken.lastIndexOf(":");
  if (colonIdx <= 0) {
    throw new ValidationError("Format verifikasi kode keamanan tidak valid");
  }

  const challengePart = rawToken.slice(0, colonIdx).trim();
  const answerPart = rawToken.slice(colonIdx + 1).trim().toLowerCase();
  if (!/^-?[a-z0-9]{1,8}$/i.test(answerPart)) {
    throw new ValidationError("Kode keamanan tidak valid");
  }

  const segments = challengePart.split(".");
  if (segments.length !== 5) {
    throw new ValidationError("Token tantangan kode keamanan tidak valid");
  }
  const [modeCode, nonce, iatStr, expStr, providedSig] = segments;
  if (
    (modeCode !== "i" && modeCode !== "m") ||
    !nonce ||
    !/^\d+$/.test(iatStr) ||
    !/^\d+$/.test(expStr) ||
    !/^[a-f0-9]{64}$/i.test(providedSig)
  ) {
    throw new ValidationError("Token tantangan kode keamanan tidak valid");
  }

  const requiredMode = options.requiredMode ?? "any";
  if (requiredMode === "image" && modeCode !== "i") {
    throw new ValidationError("Jenis verifikasi keamanan tidak sesuai; muat ulang kode gambar");
  }
  if (requiredMode === "math" && modeCode !== "m") {
    throw new ValidationError("Jenis verifikasi keamanan tidak sesuai");
  }

  const iatMs = Number(iatStr);
  const expMs = Number(expStr);
  const now = Date.now();
  if (!Number.isFinite(iatMs) || !Number.isFinite(expMs) || now > expMs) {
    throw new ValidationError("Kode keamanan kedaluwarsa, silakan muat ulang");
  }

  const minSolveMs =
    options.minSolveMs ?? (process.env.NODE_ENV === "test" ? 0 : CAPTCHA_MIN_SOLVE_MS);
  if (minSolveMs > 0 && now - iatMs < minSolveMs) {
    throw new ValidationError("Pengiriman terlalu cepat; periksa kembali kode keamanan lalu coba lagi");
  }

  const expectedSig = signCaptchaPayload(modeCode, nonce, answerPart, iatMs, expMs);
  const providedBuf = Buffer.from(providedSig, "hex");
  const expectedBuf = Buffer.from(expectedSig, "hex");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new ValidationError("Kode keamanan salah, silakan periksa kembali");
  }

  const nonceHash = crypto
    .createHash("sha256")
    .update(`nonce:${nonce}`)
    .digest("hex");

  await client.query("DELETE FROM captcha_nonces WHERE expires_at < NOW()");
  const consumed = await client.query<{ nonce_hash: string }>(
    `INSERT INTO captcha_nonces (nonce_hash, expires_at)
     VALUES ($1, to_timestamp($2 / 1000.0))
     ON CONFLICT (nonce_hash) DO NOTHING
     RETURNING nonce_hash`,
    [nonceHash, expMs]
  );

  if (consumed.rowCount === 0) {
    throw new ValidationError(
      "Kode keamanan sudah pernah digunakan, silakan muat ulang"
    );
  }
}

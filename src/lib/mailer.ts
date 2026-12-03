import dns from "node:dns/promises";
import nodemailer from "nodemailer";
import { env } from "./env";

export interface EmailSendResult {
  sent: boolean;
  reason?: string;
}

interface SmtpAttemptConfig {
  port: number;
  secure: boolean;
  requireTLS?: boolean;
}

const RETRYABLE_NETWORK_CODES = new Set([
  "ETIMEDOUT",
  "ECONNREFUSED",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ESOCKET",
  "ECONNRESET",
  "EAI_AGAIN",
]);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // fallback di bawah
  }
  return "http://localhost:3000";
}

function hasSmtpConfig(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}

function normalizeSmtpPassword(): string {
  return env.smtpHost.toLowerCase().includes("gmail.com")
    ? env.smtpPass.replace(/\s+/g, "")
    : env.smtpPass;
}

async function resolveIpv4Host(hostname: string): Promise<string> {
  try {
    const res = await dns.lookup(hostname, { family: 4 });
    return res.address || hostname;
  } catch {
    return hostname;
  }
}

function isRetryableNetworkError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = String((err as { code?: unknown }).code ?? "").toUpperCase();
  if (RETRYABLE_NETWORK_CODES.has(code)) return true;
  const msg = String((err as { message?: unknown }).message ?? "").toLowerCase();
  return (
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("etimedout") ||
    msg.includes("econnrefused") ||
    msg.includes("enetunreach") ||
    msg.includes("socket")
  );
}

async function sendSmtpMail(options: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailSendResult> {
  if (process.env.NODE_ENV === "test") {
    return {
      sent: false,
      reason: "Mode pengujian (test) tidak mengirim email eksternal",
    };
  }

  if (!hasSmtpConfig()) {
    return {
      sent: false,
      reason: "SMTP belum dikonfigurasi di environment (.env)",
    };
  }

  const hostIp = await resolveIpv4Host(env.smtpHost);
  const pass = normalizeSmtpPassword();

  const attempts: SmtpAttemptConfig[] = [
    {
      port: env.smtpPort,
      secure: env.smtpSecure,
      requireTLS: !env.smtpSecure && env.smtpPort === 587,
    },
  ];

  // Fallback otomatis antar port 465 (SSL) dan 587 (STARTTLS) bila firewall VPS memblokir salah satu
  if (env.smtpPort === 465) {
    attempts.push({ port: 587, secure: false, requireTLS: true });
  } else if (env.smtpPort === 587) {
    attempts.push({ port: 465, secure: true });
  }

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i += 1) {
    const attempt = attempts[i];
    const transporter = nodemailer.createTransport({
      host: hostIp,
      port: attempt.port,
      secure: attempt.secure,
      requireTLS: attempt.requireTLS,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      tls: {
        servername: env.smtpHost,
        minVersion: "TLSv1.2",
      },
      auth: {
        user: env.smtpUser,
        pass,
      },
    });

    try {
      await transporter.sendMail({
        from: env.smtpFrom,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
      });
      return { sent: true };
    } catch (err) {
      lastError = err;
      const canRetry = i < attempts.length - 1 && isRetryableNetworkError(err);
      if (!canRetry) {
        throw err;
      }
      console.warn(
        `[mailer] Koneksi SMTP port ${attempt.port} gagal, mencoba fallback port ${attempts[i + 1].port}:`,
        (err as Error).message
      );
    }
  }

  throw lastError;
}

type BadgeTone = "ok" | "info" | "danger";

const BADGE_STYLES: Record<BadgeTone, { bg: string; border: string; text: string }> = {
  ok: { bg: "#ECFDF5", border: "#A7F3D0", text: "#065F46" },
  info: { bg: "#EFF6FF", border: "#BFDBFE", text: "#1E40AF" },
  danger: { bg: "#FEF2F2", border: "#FECACA", text: "#991B1B" },
};

function renderInstitutionalEmail(params: {
  preheader: string;
  badgeLabel: string;
  badgeTone: BadgeTone;
  title: string;
  greeting: string;
  introParagraphs: string[];
  detailBoxHtml?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  securityNoteTitle?: string;
  securityNoteText?: string;
}): string {
  const badge = BADGE_STYLES[params.badgeTone];
  const safeCtaUrl = params.ctaUrl ? safeHttpUrl(params.ctaUrl) : null;

  const introHtml = params.introParagraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:14.5px;line-height:1.65;color:#334155;">${p}</p>`
    )
    .join("");

  const ctaHtml =
    params.ctaLabel && safeCtaUrl
      ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 14px;">
        <tr>
          <td style="border-radius:7px;background-color:#0F2744;">
            <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer"
               style="display:inline-block;padding:12px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:7px;">
              ${escapeHtml(params.ctaLabel)}
            </a>
          </td>
        </tr>
      </table>
      <p style="margin:0 0 18px;font-size:12px;line-height:1.55;color:#64748B;word-break:break-all;">
        Jika tombol di atas tidak dapat diklik, salin dan buka tautan berikut di peramban Anda:<br />
        <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0F2744;text-decoration:underline;">${escapeHtml(safeCtaUrl)}</a>
      </p>`
      : "";

  const securityHtml =
    params.securityNoteTitle && params.securityNoteText
      ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 4px;">
        <tr>
          <td style="background-color:#FFFBEB;border:1px solid #FDE68A;border-left:4px solid #D97706;border-radius:7px;padding:14px 16px;">
            <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#92400E;">
              ${escapeHtml(params.securityNoteTitle)}
            </p>
            <p style="margin:0;font-size:12.5px;line-height:1.6;color:#78350F;">
              ${escapeHtml(params.securityNoteText)}
            </p>
          </td>
        </tr>
      </table>`
      : "";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F3F5F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F3F5F8;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #DDE3EC;border-radius:10px;overflow:hidden;">
          <!-- Garis Aksen Instansi -->
          <tr>
            <td style="padding:0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="78%" height="4" style="background-color:#0F2744;font-size:0;line-height:0;">&nbsp;</td>
                  <td width="22%" height="4" style="background-color:#C99A3A;font-size:0;line-height:0;">&nbsp;</td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Header Identitas -->
          <tr>
            <td style="padding:24px 32px 18px;border-bottom:1px solid #E8EDF4;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td>
                    <p style="margin:0;font-size:18px;font-weight:700;letter-spacing:-0.01em;color:#0F2744;">
                      SIBIJAK <span style="font-weight:500;color:#64748B;">· Kabupaten Pamekasan</span>
                    </p>
                    <p style="margin:4px 0 0;font-size:12px;color:#64748B;">
                      Dinas Perumahan Rakyat dan Kawasan Permukiman (DPRKP)
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Konten Utama -->
          <tr>
            <td style="padding:26px 32px 24px;">
              <div style="margin:0 0 14px;">
                <span style="display:inline-block;padding:4px 10px;font-size:11.5px;font-weight:600;border-radius:999px;background-color:${badge.bg};border:1px solid ${badge.border};color:${badge.text};">
                  ${escapeHtml(params.badgeLabel)}
                </span>
              </div>
              <h1 style="margin:0 0 16px;font-size:20px;line-height:1.35;font-weight:700;color:#0F172A;">
                ${escapeHtml(params.title)}
              </h1>
              <p style="margin:0 0 12px;font-size:14.5px;font-weight:600;color:#1E293B;">
                ${escapeHtml(params.greeting)}
              </p>
              ${introHtml}
              ${params.detailBoxHtml ?? ""}
              ${ctaHtml}
              ${securityHtml}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:18px 32px 22px;background-color:#F8FAFC;border-top:1px solid #E8EDF4;">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.55;color:#475569;font-weight:600;">
                Tim Pembina Jasa Konstruksi — DPRKP Kabupaten Pamekasan
              </p>
              <p style="margin:0;font-size:11.5px;line-height:1.55;color:#64748B;">
                Email ini dikirim secara otomatis oleh sistem SIBIJAK. Mohon tidak membalas langsung ke alamat pengirim ini.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendAccountApprovedEmail(params: {
  to: string;
  namaPerusahaan: string;
  namaPemilik?: string | null;
  passwordSementara?: string | null;
}): Promise<EmailSendResult> {
  const loginUrl = safeHttpUrl(`${env.appBaseUrl}/login`);
  const sapaan = params.namaPemilik?.trim() || params.namaPerusahaan;

  const lines = [
    `Yth. Bapak/Ibu ${sapaan},`,
    "",
    `Pendaftaran akun rekanan atas nama ${params.namaPerusahaan} pada SIBIJAK DPRKP Kabupaten Pamekasan telah DISETUJUI dan kini AKTIF.`,
    "",
    "Detail Akses Masuk:",
    `- Tautan Masuk : ${loginUrl}`,
    `- Email        : ${params.to}`,
    ...(params.passwordSementara
      ? [
          `- Kata Sandi Sementara : ${params.passwordSementara}`,
          "",
          "Demi keamanan, silakan segera ubah kata sandi Anda melalui menu Profil Akun setelah berhasil masuk.",
        ]
      : ["- Kata Sandi   : Gunakan kata sandi yang telah Anda daftarkan sebelumnya."]),
    "",
    "Hormat kami,",
    "Tim Pembina Jasa Konstruksi — DPRKP Kabupaten Pamekasan",
  ];

  const detailRows = [
    { label: "Perusahaan / Pemohon", value: escapeHtml(params.namaPerusahaan), mono: false },
    { label: "Email Terdaftar", value: escapeHtml(params.to), mono: true },
    params.passwordSementara
      ? { label: "Kata Sandi Sementara", value: escapeHtml(params.passwordSementara), mono: true, highlight: true }
      : {
          label: "Kata Sandi",
          value: "Gunakan kata sandi yang Anda daftarkan sebelumnya",
          mono: false,
        },
  ];

  const detailBoxHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 4px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
      <tr>
        <td style="padding:14px 18px;border-bottom:1px solid #E2E8F0;">
          <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.03em;text-transform:uppercase;color:#475569;">
            Informasi Akun Login Anda
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:12px 18px 14px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            ${detailRows
              .map(
                (row) => `
              <tr>
                <td style="padding:7px 0;font-size:12.5px;color:#64748B;width:40%;vertical-align:top;">
                  ${row.label}
                </td>
                <td style="padding:7px 0;font-size:${row.highlight ? "14.5px" : "13.5px"};font-weight:${row.highlight ? "700" : "600"};color:${row.highlight ? "#0F2744" : "#0F172A"};font-family:${row.mono ? "Consolas,'Courier New',monospace" : "inherit"};word-break:break-word;">
                  ${row.highlight ? `<span style="display:inline-block;padding:3px 8px;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:5px;">${row.value}</span>` : row.value}
                </td>
              </tr>`
              )
              .join("")}
          </table>
        </td>
      </tr>
    </table>`;

  const html = renderInstitutionalEmail({
    preheader: `Akun rekanan ${params.namaPerusahaan} telah disetujui. Informasi akses login tersedia di dalam email ini.`,
    badgeLabel: "Akun Disetujui & Aktif",
    badgeTone: "ok",
    title: "Pendaftaran Akun Rekanan Disetujui",
    greeting: `Yth. Bapak/Ibu ${sapaan},`,
    introParagraphs: [
      `Kami informasikan bahwa permohonan akun penyedia jasa atas nama <strong>${escapeHtml(params.namaPerusahaan)}</strong> pada portal <strong>SIBIJAK Kabupaten Pamekasan</strong> telah diverifikasi dan disetujui oleh Admin Dinas.`,
      `Anda kini dapat masuk ke portal menggunakan detail akun berikut untuk mengelola data badan usaha, SDM/sertifikat, serta pelaporan pekerjaan konstruksi.`,
    ],
    detailBoxHtml,
    ctaLabel: "Masuk ke Portal SIBIJAK",
    ctaUrl: loginUrl,
    securityNoteTitle: "Catatan Keamanan Akun",
    securityNoteText: params.passwordSementara
      ? "Demi keamanan data perusahaan Anda, segera ubah kata sandi sementara di atas melalui menu Profil Akun setelah login pertama, dan jangan pernah membagikan kata sandi kepada pihak lain."
      : "Jaga kerahasiaan akun Anda dan jangan bagikan kata sandi kepada siapa pun, termasuk pihak yang mengaku sebagai petugas.",
  });

  return sendSmtpMail({
    to: params.to,
    subject: `[SIBIJAK Pamekasan] Akun Rekanan Disetujui - ${params.namaPerusahaan}`,
    text: lines.join("\n"),
    html,
  });
}

export async function sendAccountRejectedEmail(params: {
  to: string;
  namaPerusahaan: string;
  alasan: string;
}): Promise<EmailSendResult> {
  const regUrl = safeHttpUrl(`${env.appBaseUrl}/registrasi-rekanan`);

  const lines = [
    `Yth. Pimpinan / Pengelola ${params.namaPerusahaan},`,
    "",
    `Terima kasih telah mengajukan pendaftaran akun rekanan atas nama ${params.namaPerusahaan} pada SIBIJAK DPRKP Kabupaten Pamekasan.`,
    "",
    "Saat ini permohonan Anda belum dapat disetujui dengan catatan berikut:",
    params.alasan,
    "",
    "Silakan lakukan perbaikan data dan ajukan ulang pendaftaran melalui portal atau hubungi Admin DPRKP Kabupaten Pamekasan untuk bantuan lebih lanjut.",
    "",
    "Hormat kami,",
    "Tim Pembina Jasa Konstruksi — DPRKP Kabupaten Pamekasan",
  ];

  const detailBoxHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 4px;background-color:#FEF2F2;border:1px solid #FECACA;border-radius:8px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.03em;text-transform:uppercase;color:#991B1B;">
            Catatan Pemeriksaan Admin
          </p>
          <p style="margin:0;font-size:13.5px;line-height:1.6;color:#7F1D1D;white-space:pre-line;">
            ${escapeHtml(params.alasan)}
          </p>
        </td>
      </tr>
    </table>`;

  const html = renderInstitutionalEmail({
    preheader: `Pembaruan status pendaftaran rekanan ${params.namaPerusahaan} di SIBIJAK Pamekasan.`,
    badgeLabel: "Perlu Perbaikan Data",
    badgeTone: "danger",
    title: "Status Pendaftaran Akun Rekanan",
    greeting: `Yth. Pimpinan / Pengelola ${params.namaPerusahaan},`,
    introParagraphs: [
      `Terima kasih telah mendaftarkan akun perusahaan <strong>${escapeHtml(params.namaPerusahaan)}</strong> di portal <strong>SIBIJAK Kabupaten Pamekasan</strong>.`,
      `Setelah pemeriksaan oleh Admin Dinas, permohonan Anda belum dapat disetujui karena alasan berikut:`,
    ],
    detailBoxHtml,
    ctaLabel: "Buka Halaman Pendaftaran",
    ctaUrl: regUrl,
    securityNoteTitle: "Langkah Selanjutnya",
    securityNoteText:
      "Anda dapat melengkapi atau memperbaiki data perusahaan sesuai catatan di atas, atau menghubungi Admin DPRKP Kabupaten Pamekasan apabila memerlukan klarifikasi.",
  });

  return sendSmtpMail({
    to: params.to,
    subject: `[SIBIJAK Pamekasan] Status Pendaftaran Rekanan - ${params.namaPerusahaan}`,
    text: lines.join("\n"),
    html,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetToken: string;
}): Promise<EmailSendResult> {
  const resetUrl = safeHttpUrl(
    `${env.appBaseUrl}/lupa-sandi?token=${encodeURIComponent(params.resetToken)}`
  );

  const lines = [
    "Yth. Pengguna SIBIJAK Kabupaten Pamekasan,",
    "",
    "Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda.",
    "Silakan buka tautan berikut (berlaku 1 jam dan hanya untuk satu kali pemakaian):",
    resetUrl,
    "",
    "Atau salin kode token berikut pada halaman Lupa Kata Sandi:",
    params.resetToken,
    "",
    "Jika Anda tidak pernah mengajukan permintaan ini, abaikan email ini dan akun Anda tetap aman.",
    "",
    "Hormat kami,",
    "Tim Pembina Jasa Konstruksi — DPRKP Kabupaten Pamekasan",
  ];

  const detailBoxHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 4px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.03em;text-transform:uppercase;color:#475569;">
            Kode Token Pemulihan (Berlaku 1 Jam)
          </p>
          <p style="margin:0;font-family:Consolas,'Courier New',monospace;font-size:14px;font-weight:700;color:#0F2744;word-break:break-all;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:6px;padding:10px 12px;">
            ${escapeHtml(params.resetToken)}
          </p>
        </td>
      </tr>
    </table>`;

  const html = renderInstitutionalEmail({
    preheader: "Permintaan pengaturan ulang kata sandi akun SIBIJAK Pamekasan (berlaku 1 jam).",
    badgeLabel: "Pemulihan Kata Sandi",
    badgeTone: "info",
    title: "Pengaturan Ulang Kata Sandi",
    greeting: "Yth. Pengguna SIBIJAK Kabupaten Pamekasan,",
    introParagraphs: [
      `Kami menerima permintaan untuk mengatur ulang kata sandi akun yang terdaftar dengan email <strong>${escapeHtml(params.to)}</strong>.`,
      `Klik tombol di bawah ini atau gunakan kode token pemulihan yang berlaku selama <strong>1 jam</strong> (sekali pakai):`,
    ],
    detailBoxHtml,
    ctaLabel: "Atur Ulang Kata Sandi",
    ctaUrl: resetUrl,
    securityNoteTitle: "Keamanan Permintaan",
    securityNoteText:
      "Jika Anda tidak merasa mengajukan permintaan pengaturan ulang kata sandi, abaikan saja email ini. Kata sandi Anda tidak akan berubah dan jangan bagikan kode token di atas kepada siapa pun.",
  });

  return sendSmtpMail({
    to: params.to,
    subject: "[SIBIJAK Pamekasan] Pengaturan Ulang Kata Sandi",
    text: lines.join("\n"),
    html,
  });
}

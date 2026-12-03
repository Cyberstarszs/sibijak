import dns from "node:dns/promises";
import fs from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import type Mail from "nodemailer/lib/mailer";
import { generateAccountApprovalPdf } from "./documents";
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

const LOGO_CID = "sibijak-logo@sibijak.pamekasan";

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

async function loadInlineLogoAttachment(): Promise<Mail.Attachment | null> {
  try {
    const logoBuf = await fs.readFile(path.join(process.cwd(), "public", "images", "sibijak-logo.png"));
    return {
      filename: "sibijak-logo.png",
      content: logoBuf,
      cid: LOGO_CID,
      contentType: "image/png",
      contentDisposition: "inline",
    };
  } catch {
    return null;
  }
}

function toSafePdfFilename(namaPerusahaan: string): string {
  const slug = namaPerusahaan
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return `Surat_Keterangan_Akun_SIBIJAK_${slug || "Rekanan"}.pdf`;
}

function formatTanggalWib(date = new Date()): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: env.timezone,
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

async function sendSmtpMail(options: {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: Mail.Attachment[];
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
        attachments: options.attachments,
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

function renderLetterEmail(params: {
  preheader: string;
  hasLogo: boolean;
  subjectLabel: string;
  title: string;
  greeting: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footnote?: string;
}): string {
  const safeCtaUrl = params.ctaUrl ? safeHttpUrl(params.ctaUrl) : null;

  const brandBlock = params.hasLogo
    ? `<img src="cid:${LOGO_CID}" alt="SIBIJAK Kabupaten Pamekasan" height="32" style="display:block;height:32px;width:auto;border:0;" />`
    : `<span style="font-size:17px;font-weight:700;letter-spacing:-0.01em;color:#0F2744;">SIBIJAK Kabupaten Pamekasan</span>`;

  const ctaBlock =
    params.ctaLabel && safeCtaUrl
      ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 10px;">
        <tr>
          <td style="background-color:#0F2744;border-radius:4px;">
            <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer"
               style="display:inline-block;padding:11px 22px;font-family:'Segoe UI',Arial,sans-serif;font-size:13.5px;font-weight:600;color:#FFFFFF;text-decoration:none;">
              ${escapeHtml(params.ctaLabel)}
            </a>
          </td>
        </tr>
      </table>
      <p style="margin:0 0 18px;font-size:12px;line-height:1.5;color:#64748B;word-break:break-all;">
        Tautan langsung: <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0F2744;">${escapeHtml(safeCtaUrl)}</a>
      </p>`
      : "";

  const footnoteBlock = params.footnote
    ? `<p style="margin:14px 0 0;padding-top:14px;border-top:1px solid #E5E7EB;font-size:12.5px;line-height:1.6;color:#475569;">${escapeHtml(params.footnote)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F2F4F7;font-family:'Segoe UI',Roboto,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F2F4F7;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;background-color:#FFFFFF;border:1px solid #D9E0E8;">
          <tr>
            <td style="height:3px;background-color:#0F2744;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:20px 28px;border-bottom:1px solid #E5E7EB;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">${brandBlock}</td>
                  <td align="right" style="vertical-align:middle;font-size:11.5px;line-height:1.4;color:#64748B;">
                    Dinas Perumahan Rakyat dan<br />Kawasan Permukiman Pamekasan
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px 24px;">
              <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#8A6418;">
                ${escapeHtml(params.subjectLabel)}
              </p>
              <h1 style="margin:0 0 18px;font-size:19px;line-height:1.35;font-weight:700;color:#0F2744;">
                ${escapeHtml(params.title)}
              </h1>
              <p style="margin:0 0 12px;font-size:14px;font-weight:600;color:#111827;">
                ${escapeHtml(params.greeting)}
              </p>
              ${params.bodyHtml}
              ${ctaBlock}
              ${footnoteBlock}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background-color:#F8FAFC;border-top:1px solid #E5E7EB;">
              <p style="margin:0;font-size:12px;line-height:1.55;color:#475569;">
                <strong>Bidang Pembinaan Jasa Konstruksi</strong> — DPRKP Kabupaten Pamekasan<br />
                <span style="color:#64748B;">Pesan layanan otomatis SIBIJAK. Mohon tidak membalas email ini.</span>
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
  pemohonId?: string;
  namaPerusahaan: string;
  namaPemilik?: string | null;
  nib?: string | null;
  npwpMasked?: string | null;
  kualifikasi?: string | null;
  klasifikasi?: string | null;
  asosiasi?: string | null;
  kontak?: string | null;
  alamat?: string | null;
  passwordSementara?: string | null;
  opdAlamat?: string | null;
  opdTelepon?: string | null;
  opdEmail?: string | null;
}): Promise<EmailSendResult> {
  const loginUrl = safeHttpUrl(`${env.appBaseUrl}/login`);
  const sapaan = params.namaPemilik?.trim() || params.namaPerusahaan;
  const pdfFilename = toSafePdfFilename(params.namaPerusahaan);

  const logoAttachment = await loadInlineLogoAttachment();
  const pdfBuffer = await generateAccountApprovalPdf({
    referensiId: params.pemohonId ?? params.nib ?? params.to,
    namaPerusahaan: params.namaPerusahaan,
    namaPemilik: params.namaPemilik,
    nib: params.nib,
    npwpMasked: params.npwpMasked,
    kualifikasi: params.kualifikasi,
    klasifikasi: params.klasifikasi,
    asosiasi: params.asosiasi,
    kontak: params.kontak,
    alamat: params.alamat,
    emailLogin: params.to,
    passwordSementara: params.passwordSementara,
    loginUrl,
    tanggalTerbit: formatTanggalWib(),
    opdAlamat: params.opdAlamat,
    opdTelepon: params.opdTelepon,
    opdEmail: params.opdEmail,
  });

  const attachments: Mail.Attachment[] = [
    {
      filename: pdfFilename,
      content: pdfBuffer,
      contentType: "application/pdf",
    },
    ...(logoAttachment ? [logoAttachment] : []),
  ];

  const lines = [
    `Yth. Bapak/Ibu ${sapaan},`,
    "",
    `Pendaftaran akun penyedia jasa atas nama ${params.namaPerusahaan} di portal SIBIJAK Kabupaten Pamekasan telah disetujui dan diaktifkan.`,
    `Surat keterangan resmi berisi data perusahaan dan detail akses login terlampir pada dokumen PDF (${pdfFilename}).`,
    "",
    `Tautan Masuk : ${loginUrl}`,
    `Email Login  : ${params.to}`,
    ...(params.passwordSementara
      ? [`Kata Sandi   : ${params.passwordSementara}`, "", "Segera ganti kata sandi sementara Anda melalui menu Profil Akun setelah login pertama."]
      : ["Kata Sandi   : Gunakan kata sandi yang telah Anda daftarkan."]),
    "",
    "Hormat kami,",
    "Bidang Pembinaan Jasa Konstruksi — DPRKP Kabupaten Pamekasan",
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#334155;">
      Pendaftaran akun penyedia jasa atas nama <strong>${escapeHtml(params.namaPerusahaan)}</strong> pada portal SIBIJAK Kabupaten Pamekasan telah diverifikasi dan <strong>disetujui</strong>.
    </p>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#334155;">
      Dokumen resmi berisi data perusahaan beserta informasi login telah kami sertakan sebagai lampiran PDF (<strong>${escapeHtml(pdfFilename)}</strong>) pada email ini.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px;border-top:1px solid #E5E7EB;border-bottom:1px solid #E5E7EB;">
      <tr>
        <td style="padding:10px 0;font-size:13px;color:#64748B;width:36%;">Email Login</td>
        <td style="padding:10px 0;font-size:13.5px;font-weight:600;color:#0F172A;font-family:Consolas,'Courier New',monospace;">${escapeHtml(params.to)}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-top:1px solid #F1F5F9;font-size:13px;color:#64748B;">Kata Sandi</td>
        <td style="padding:10px 0;border-top:1px solid #F1F5F9;font-size:14px;font-weight:700;color:#0F2744;font-family:Consolas,'Courier New',monospace;">
          ${params.passwordSementara ? escapeHtml(params.passwordSementara) : "Sesuai kata sandi saat pendaftaran"}
        </td>
      </tr>
    </table>`;

  const html = renderLetterEmail({
    preheader: `Akun ${params.namaPerusahaan} aktif. Lampiran PDF resmi berisi profil perusahaan dan akses login.`,
    hasLogo: Boolean(logoAttachment),
    subjectLabel: "Aktivasi Akun Rekanan",
    title: "Persetujuan Akun Penyedia Jasa",
    greeting: `Yth. Bapak/Ibu ${sapaan},`,
    bodyHtml,
    ctaLabel: "Masuk ke Portal SIBIJAK",
    ctaUrl: loginUrl,
    footnote: params.passwordSementara
      ? "Demi keamanan, segera ubah kata sandi sementara di menu Profil Akun setelah login pertama dan simpan lampiran PDF secara aman."
      : "Simpan lampiran PDF secara aman dan jangan bagikan kredensial login kepada pihak lain.",
  });

  return sendSmtpMail({
    to: params.to,
    subject: `[SIBIJAK Pamekasan] Akun Rekanan Disetujui - ${params.namaPerusahaan}`,
    text: lines.join("\n"),
    html,
    attachments,
  });
}

export async function sendAccountRejectedEmail(params: {
  to: string;
  namaPerusahaan: string;
  alasan: string;
}): Promise<EmailSendResult> {
  const regUrl = safeHttpUrl(`${env.appBaseUrl}/registrasi-rekanan`);
  const logoAttachment = await loadInlineLogoAttachment();

  const lines = [
    `Yth. Pimpinan / Pengelola ${params.namaPerusahaan},`,
    "",
    `Terima kasih telah mengajukan pendaftaran akun rekanan atas nama ${params.namaPerusahaan} pada SIBIJAK DPRKP Kabupaten Pamekasan.`,
    "",
    "Permohonan Anda belum dapat disetujui dengan catatan:",
    params.alasan,
    "",
    `Silakan perbaiki data dan ajukan ulang melalui ${regUrl}.`,
    "",
    "Hormat kami,",
    "Bidang Pembinaan Jasa Konstruksi — DPRKP Kabupaten Pamekasan",
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#334155;">
      Terima kasih telah mendaftarkan <strong>${escapeHtml(params.namaPerusahaan)}</strong> pada portal SIBIJAK Kabupaten Pamekasan.
    </p>
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">
      Setelah pemeriksaan berkas, permohonan Anda belum dapat disetujui dengan catatan sebagai berikut:
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px;border-left:3px solid #B91C1C;background-color:#FAFAFA;">
      <tr>
        <td style="padding:12px 16px;font-size:13.5px;line-height:1.6;color:#1F2937;white-space:pre-line;">
          ${escapeHtml(params.alasan)}
        </td>
      </tr>
    </table>`;

  const html = renderLetterEmail({
    preheader: `Catatan pemeriksaan pendaftaran rekanan ${params.namaPerusahaan}.`,
    hasLogo: Boolean(logoAttachment),
    subjectLabel: "Status Pendaftaran",
    title: "Perbaikan Data Pendaftaran Rekanan",
    greeting: `Yth. Pimpinan / Pengelola ${params.namaPerusahaan},`,
    bodyHtml,
    ctaLabel: "Ajukan Ulang Pendaftaran",
    ctaUrl: regUrl,
    footnote: "Apabila memerlukan klarifikasi lebih lanjut, silakan hubungi Admin DPRKP Kabupaten Pamekasan.",
  });

  return sendSmtpMail({
    to: params.to,
    subject: `[SIBIJAK Pamekasan] Status Pendaftaran Rekanan - ${params.namaPerusahaan}`,
    text: lines.join("\n"),
    html,
    attachments: logoAttachment ? [logoAttachment] : undefined,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetToken: string;
}): Promise<EmailSendResult> {
  const resetUrl = safeHttpUrl(
    `${env.appBaseUrl}/lupa-sandi?token=${encodeURIComponent(params.resetToken)}`
  );
  const logoAttachment = await loadInlineLogoAttachment();

  const lines = [
    "Yth. Pengguna SIBIJAK Kabupaten Pamekasan,",
    "",
    "Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda.",
    "Silakan buka tautan berikut (berlaku 1 jam, sekali pakai):",
    resetUrl,
    "",
    `Kode Token: ${params.resetToken}`,
    "",
    "Jika Anda tidak mengajukan permintaan ini, abaikan email ini.",
    "",
    "Hormat kami,",
    "Bidang Pembinaan Jasa Konstruksi — DPRKP Kabupaten Pamekasan",
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#334155;">
      Kami menerima permintaan pengaturan ulang kata sandi untuk akun <strong>${escapeHtml(params.to)}</strong>.
    </p>
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">
      Gunakan tombol di bawah ini atau masukkan kode token pemulihan (berlaku <strong>1 jam</strong>, sekali pakai):
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px;border-top:1px solid #E5E7EB;border-bottom:1px solid #E5E7EB;">
      <tr>
        <td style="padding:10px 0;font-size:13px;color:#64748B;width:32%;">Kode Token</td>
        <td style="padding:10px 0;font-size:13.5px;font-weight:700;color:#0F2744;font-family:Consolas,'Courier New',monospace;word-break:break-all;">${escapeHtml(params.resetToken)}</td>
      </tr>
    </table>`;

  const html = renderLetterEmail({
    preheader: "Tautan dan token pengaturan ulang kata sandi akun SIBIJAK Pamekasan.",
    hasLogo: Boolean(logoAttachment),
    subjectLabel: "Pemulihan Akses",
    title: "Pengaturan Ulang Kata Sandi",
    greeting: "Yth. Pengguna SIBIJAK Kabupaten Pamekasan,",
    bodyHtml,
    ctaLabel: "Atur Ulang Kata Sandi",
    ctaUrl: resetUrl,
    footnote: "Jika Anda tidak pernah mengajukan permintaan ini, abaikan email ini dan jangan bagikan kode token kepada siapa pun.",
  });

  return sendSmtpMail({
    to: params.to,
    subject: "[SIBIJAK Pamekasan] Pengaturan Ulang Kata Sandi",
    text: lines.join("\n"),
    html,
    attachments: logoAttachment ? [logoAttachment] : undefined,
  });
}

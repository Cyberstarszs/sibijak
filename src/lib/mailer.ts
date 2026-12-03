import nodemailer from "nodemailer";
import { env } from "./env";

export interface EmailSendResult {
  sent: boolean;
  reason?: string;
}

function createSmtpTransporter() {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass) {
    return null;
  }
  const pass = env.smtpHost.toLowerCase().includes("gmail.com")
    ? env.smtpPass.replace(/\s+/g, "")
    : env.smtpPass;
  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: {
      user: env.smtpUser,
      pass,
    },
  });
}

export async function sendAccountApprovedEmail(params: {
  to: string;
  namaPerusahaan: string;
  namaPemilik?: string | null;
  passwordSementara?: string | null;
}): Promise<EmailSendResult> {
  const transporter = createSmtpTransporter();
  const loginUrl = `${env.appBaseUrl}/login`;
  if (!transporter) {
    return {
      sent: false,
      reason: "SMTP belum dikonfigurasi di environment (.env)",
    };
  }

  const lines = [
    `Yth. ${params.namaPemilik || params.namaPerusahaan},`,
    "",
    `Pendaftaran akun rekanan atas nama ${params.namaPerusahaan} pada SIBIJAK DPRKP Kabupaten Pamekasan telah DISETUJUI oleh Admin Dinas.`,
    "",
    `Tautan Masuk: ${loginUrl}`,
    `Email: ${params.to}`,
    ...(params.passwordSementara
      ? [`Kata Sandi Sementara: ${params.passwordSementara}`, "Silakan segera ubah kata sandi Anda di menu Akun Profil setelah masuk."]
      : ["Silakan masuk menggunakan kata sandi yang telah Anda daftarkan."]),
    "",
    "Hormat kami,",
    "Admin SIBIJAK DPRKP Kabupaten Pamekasan",
  ];

  await transporter.sendMail({
    from: env.smtpFrom,
    to: params.to,
    subject: `[SIBIJAK Pamekasan] Akun Rekanan Disetujui - ${params.namaPerusahaan}`,
    text: lines.join("\n"),
  });

  return { sent: true };
}

export async function sendAccountRejectedEmail(params: {
  to: string;
  namaPerusahaan: string;
  alasan: string;
}): Promise<EmailSendResult> {
  const transporter = createSmtpTransporter();
  if (!transporter) {
    return {
      sent: false,
      reason: "SMTP belum dikonfigurasi di environment (.env)",
    };
  }

  const lines = [
    `Yth. ${params.namaPerusahaan},`,
    "",
    `Mohon maaf, pendaftaran akun rekanan atas nama ${params.namaPerusahaan} belum dapat disetujui dengan alasan:`,
    params.alasan,
    "",
    "Silakan hubungi Admin DPRKP Kabupaten Pamekasan untuk informasi lebih lanjut.",
  ];

  await transporter.sendMail({
    from: env.smtpFrom,
    to: params.to,
    subject: `[SIBIJAK Pamekasan] Status Pendaftaran Rekanan - ${params.namaPerusahaan}`,
    text: lines.join("\n"),
  });

  return { sent: true };
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetToken: string;
}): Promise<EmailSendResult> {
  const transporter = createSmtpTransporter();
  if (!transporter) {
    return {
      sent: false,
      reason: "SMTP belum dikonfigurasi di environment (.env)",
    };
  }

  const resetUrl = `${env.appBaseUrl}/lupa-sandi?token=${encodeURIComponent(params.resetToken)}`;
  const lines = [
    "Yth. Pengguna SIBIJAK Kabupaten Pamekasan,",
    "",
    "Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda.",
    `Silakan buka tautan berikut (berlaku 1 jam, sekali pakai):`,
    resetUrl,
    "",
    "Atau masukkan kode token berikut pada halaman Lupa Kata Sandi:",
    params.resetToken,
    "",
    "Jika Anda tidak mengajukan permintaan ini, abaikan email ini.",
    "",
    "Hormat kami,",
    "Admin SIBIJAK DPRKP Kabupaten Pamekasan",
  ];

  await transporter.sendMail({
    from: env.smtpFrom,
    to: params.to,
    subject: "[SIBIJAK Pamekasan] Pengaturan Ulang Kata Sandi",
    text: lines.join("\n"),
  });

  return { sent: true };
}

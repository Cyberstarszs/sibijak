import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { PoolClient } from "pg";
import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import {
  blindIndex,
  decryptSensitive,
  encryptSensitive,
  generateRandomToken,
  hashToken,
} from "@/lib/crypto";
import {
  sendAccountApprovedEmail,
  sendAccountRejectedEmail,
} from "@/lib/mailer";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/lib/errors";
import {
  decodeStoredMfaSecret,
  signSessionToken,
  verifyTotpCodeWithStep,
} from "@/lib/auth";
import { verifyAndConsumeCaptcha } from "@/lib/captcha";
import {
  normalizeDigitsId,
  validateAddress,
  validateBusinessEmail,
  validateCompanyName,
  validateNib,
  validateNpwp,
  validatePersonName,
  validatePhone,
} from "@/lib/registration-validation";
import { computeAutomaticKewenangan, rejectReasonSchema, uuidSchema } from "@/lib/validation";
import { env } from "@/lib/env";

export const registerPublikSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Kata sandi minimal 8 karakter"),
  jenis_pemohon: z.enum([
    "BUJK",
    "RANTAI_PASOK",
    "PENGGUNA_JASA_PPK",
    "PEMILIK_BANGUNAN",
  ]),
  sub_jenis: z.enum(["BADAN", "PERORANGAN"]).optional(),
  nama: z.string().trim().min(2),
  nib: z.string().trim().optional().nullable(),
  npwp: z.string().trim().optional().nullable(),
  nik: z.string().trim().min(16, "NIK minimal 16 digit").max(20),
  alamat: z.string().trim().min(3),
  kontak: z.string().trim().min(6),
  kualifikasi_usaha: z
    .enum(["KECIL", "MENENGAH", "BESAR", "SPESIALIS", "PERORANGAN"])
    .optional()
    .nullable(),
  captchaToken: z.string().optional(),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: "Persetujuan privasi wajib dicentang (9.2)" }),
  }),
  dokumen: z
    .array(
      z.object({
        jenis: z.enum(["NIB", "NPWP", "KTP", "SK"]),
        file_id: uuidSchema,
      })
    )
    .min(1),
});

function validateRequiredDocsByMatriks32(
  jenisPemohon: string,
  subJenis: string | undefined,
  docs: Array<{ jenis: string }>,
  nib?: string | null,
  npwp?: string | null
) {
  const docTypes = new Set(docs.map((d) => d.jenis));
  if (!docTypes.has("KTP")) {
    throw new ValidationError("Matriks 3.2: Dokumen KTP wajib diunggah");
  }
  if (jenisPemohon === "BUJK" || jenisPemohon === "RANTAI_PASOK") {
    if (!nib || !npwp || !docTypes.has("NIB") || !docTypes.has("NPWP")) {
      throw new ValidationError(
        "Matriks 3.2: BUJK dan Rantai Pasok wajib mengisi dan mengunggah NIB, NPWP, dan KTP"
      );
    }
  } else if (jenisPemohon === "PEMILIK_BANGUNAN") {
    if (subJenis === "BADAN") {
      if (!nib || !npwp || !docTypes.has("NIB") || !docTypes.has("NPWP")) {
        throw new ValidationError(
          "Matriks 3.2: Pemilik Bangunan (Badan) wajib NIB, NPWP, dan KTP"
        );
      }
    } else {
      if (!npwp || !docTypes.has("NPWP")) {
        throw new ValidationError(
          "Matriks 3.2: Pemilik Bangunan (Perorangan) wajib NPWP dan KTP (NIB opsional)"
        );
      }
    }
  } else if (jenisPemohon === "PENGGUNA_JASA_PPK") {
    if (!docTypes.has("SK")) {
      throw new ValidationError(
        "Matriks 3.2: Pengguna Jasa/PPK wajib mengunggah KTP dan SK/surat tugas"
      );
    }
  }
}

async function assertUniqueRegistration(
  client: PoolClient,
  fields: { email: string; nib?: string | null; npwpHash?: string | null }
) {
  const dupEmail = await client.query(
    `SELECT u.id
     FROM users u
     LEFT JOIN pemohon p ON p.user_id = u.id AND p.deleted_at IS NULL
     WHERE LOWER(u.email) = LOWER($1)
       AND u.deleted_at IS NULL
       AND (u.role <> 'PUBLIK' OR COALESCE(p.status_verifikasi, 'MENUNGGU_VERIFIKASI') <> 'DITOLAK')`,
    [fields.email]
  );
  if (dupEmail.rowCount && dupEmail.rowCount > 0) {
    throw new ConflictError("Email sudah terdaftar");
  }

  const normalizedNib = fields.nib ? normalizeDigitsId(fields.nib) : null;
  if (normalizedNib) {
    const dupRegisteredNib = await client.query(
      `SELECT id FROM pemohon
       WHERE regexp_replace(nib, '[\\s-]+', '', 'g') = $1
         AND status_registrasi = 'TERDAFTAR'
         AND status_verifikasi <> 'DITOLAK'
         AND deleted_at IS NULL`,
      [normalizedNib]
    );
    if (dupRegisteredNib.rowCount && dupRegisteredNib.rowCount > 0) {
      throw new ConflictError("NIB sudah terdaftar");
    }
  }

  if (fields.npwpHash) {
    const dupNpwp = await client.query(
      `SELECT id FROM pemohon
       WHERE npwp_hash = $1
         AND status_registrasi = 'TERDAFTAR'
         AND status_verifikasi <> 'DITOLAK'
         AND deleted_at IS NULL`,
      [fields.npwpHash]
    );
    if (dupNpwp.rowCount && dupNpwp.rowCount > 0) {
      throw new ConflictError("NPWP sudah terdaftar");
    }
  }

  // Izinkan pendaftar yang sebelumnya DITOLAK untuk mendaftar ulang dengan soft-delete entri ditolak lama
  const rejectedRes = await client.query<{ pemohon_id: string; user_id: string | null }>(
    `SELECT p.id AS pemohon_id, p.user_id
     FROM pemohon p
     LEFT JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
     WHERE p.deleted_at IS NULL
       AND p.status_registrasi = 'TERDAFTAR'
       AND p.status_verifikasi = 'DITOLAK'
       AND (
         (u.id IS NOT NULL AND LOWER(u.email) = LOWER($1))
         OR ($2::text IS NOT NULL AND p.nib IS NOT NULL AND regexp_replace(p.nib, '[\\s-]+', '', 'g') = $2)
         OR ($3::text IS NOT NULL AND p.npwp_hash = $3)
       )`,
    [fields.email, normalizedNib, fields.npwpHash ?? null]
  );
  if (rejectedRes.rowCount && rejectedRes.rowCount > 0) {
    const pemohonIds = rejectedRes.rows.map((r) => r.pemohon_id);
    const userIds = rejectedRes.rows.map((r) => r.user_id).filter((id): id is string => Boolean(id));
    await client.query(
      `UPDATE pemohon SET deleted_at = NOW(), updated_at = NOW() WHERE id = ANY($1::uuid[])`,
      [pemohonIds]
    );
    if (userIds.length > 0) {
      await client.query(
        `UPDATE users SET deleted_at = NOW(), updated_at = NOW() WHERE id = ANY($1::uuid[]) AND role = 'PUBLIK'`,
        [userIds]
      );
    }
  }
}

export async function registerPublik(
  rawInput: unknown,
  ip: string
): Promise<{
  userId: string;
  pemohonId: string;
  statusAkun: string;
  verificationToken: string;
}> {
  const input = registerPublikSchema.parse(rawInput);

  validateRequiredDocsByMatriks32(
    input.jenis_pemohon,
    input.sub_jenis,
    input.dokumen,
    input.nib,
    input.npwp
  );

  const normalizedNib = input.nib ? normalizeDigitsId(input.nib) : null;
  const passwordHash = await bcrypt.hash(input.password, 10);
  const nikEnc = encryptSensitive(input.nik);
  const nikHash = blindIndex(input.nik);
  const npwpEnc = input.npwp ? encryptSensitive(input.npwp) : null;
  const npwpHash = input.npwp ? blindIndex(input.npwp) : null;
  const rawToken = generateRandomToken(24);
  const tokenHash = hashToken(rawToken);

  return withTx({ role: "SYSTEM" }, async (client) => {
    await verifyAndConsumeCaptcha(client, input.captchaToken, env.captchaBypassDev);

    await client.query("SELECT pg_advisory_xact_lock(hashtext('reg_email:' || $1))", [
      input.email.toLowerCase(),
    ]);
    if (normalizedNib) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('reg_nib:' || $1))", [
        normalizedNib,
      ]);
    }
    if (npwpHash) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('reg_npwp:' || $1))", [
        npwpHash,
      ]);
    }

    await assertUniqueRegistration(client, {
      email: input.email,
      nib: normalizedNib,
      npwpHash,
    });

    const userRes = await client.query<{ id: string }>(
      `INSERT INTO users (role, email, password_hash, status_akun)
       VALUES ('PUBLIK', $1, $2, 'BELUM_VERIFIKASI_KONTAK')
       RETURNING id`,
      [input.email.toLowerCase(), passwordHash]
    );
    const userId = userRes.rows[0].id;

    // Jika NIB sudah tercatat sebagai entri TAMU_BELUM_TERDAFTAR, biarkan pendaftaran baru atau
    // buat record pemohon baru dengan NIB yang akan diklaim oleh admin saat verifikasi.
    // Namun agar uq_pemohon_nib_active tidak bentrok dengan entri tamu sebelum diklaim,
    // cek apakah ada entri tamu ber-NIB sama yang belum punya user_id:
    let pemohonId: string;
    const guestMatch = normalizedNib
      ? await client.query<{ id: string }>(
          `SELECT id FROM pemohon
           WHERE regexp_replace(nib, '[\\s-]+', '', 'g') = $1
             AND user_id IS NULL
             AND status_registrasi = 'TAMU_BELUM_TERDAFTAR'
             AND deleted_at IS NULL
           FOR UPDATE`,
          [normalizedNib]
        )
      : { rowCount: 0, rows: [] };

    if (guestMatch.rowCount && guestMatch.rowCount > 0) {
      pemohonId = guestMatch.rows[0].id;
      await client.query(
        `UPDATE pemohon
         SET user_id = $1,
             status_registrasi = 'TERDAFTAR',
             jenis_pemohon = $2,
             sub_jenis = $3,
             nama = $4,
             npwp_encrypted = $5,
             npwp_hash = $6,
             nik_encrypted = $7,
             nik_hash = $8,
             alamat = $9,
             kontak = $10,
             kualifikasi_usaha = $11,
             status_verifikasi = 'MENUNGGU_VERIFIKASI',
             updated_at = NOW(),
             version = version + 1
         WHERE id = $12`,
        [
          userId,
          input.jenis_pemohon,
          input.sub_jenis ?? null,
          input.nama,
          npwpEnc,
          npwpHash,
          nikEnc,
          nikHash,
          input.alamat,
          input.kontak,
          input.kualifikasi_usaha ?? null,
          pemohonId,
        ]
      );
    } else {
      const pemRes = await client.query<{ id: string }>(
        `INSERT INTO pemohon (
           user_id, status_registrasi, jenis_pemohon, sub_jenis, nama, nib,
           npwp_encrypted, npwp_hash, nik_encrypted, nik_hash, alamat, kontak,
           kualifikasi_usaha, status_verifikasi
         ) VALUES ($1, 'TERDAFTAR', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'MENUNGGU_VERIFIKASI')
         RETURNING id`,
        [
          userId,
          input.jenis_pemohon,
          input.sub_jenis ?? null,
          input.nama,
          normalizedNib,
          npwpEnc,
          npwpHash,
          nikEnc,
          nikHash,
          input.alamat,
          input.kontak,
          input.kualifikasi_usaha ?? null,
        ]
      );
      pemohonId = pemRes.rows[0].id;
    }

    for (const doc of input.dokumen) {
      const fCheck = await client.query<{ pemilik_id: string | null }>(
        "SELECT pemilik_id FROM file WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [doc.file_id]
      );
      if (fCheck.rowCount === 0) {
        throw new ValidationError("Berkas dokumen pendaftaran tidak ditemukan");
      }
      if (fCheck.rows[0].pemilik_id !== null && fCheck.rows[0].pemilik_id !== userId) {
        throw new ForbiddenError("Berkas milik pengguna lain tidak dapat ditautkan");
      }
      await client.query(
        `UPDATE file SET pemilik_id = $1 WHERE id = $2 AND pemilik_id IS NULL`,
        [userId, doc.file_id]
      );
      await client.query(
        `INSERT INTO pemohon_dokumen (pemohon_id, jenis, file_id, created_by)
         VALUES ($1, $2, $3, $4)`,
        [pemohonId, doc.jenis, doc.file_id, userId]
      );
    }

    await client.query(
      `INSERT INTO auth_tokens (user_id, jenis, token_hash, expires_at)
       VALUES ($1, 'VERIFIKASI_EMAIL', $2, NOW() + INTERVAL '24 hours')`,
      [userId, tokenHash]
    );

    await writeAuditLog(client, {
      aktorTipe: "PUBLIK",
      userId,
      aksi: "REGISTER_PUBLIK",
      entitas: "pemohon",
      entitasId: pemohonId,
      nilaiBaru: {
        jenis_pemohon: input.jenis_pemohon,
        status_akun: "BELUM_VERIFIKASI_KONTAK",
      },
      ip,
    });

    return {
      userId,
      pemohonId,
      statusAkun: "BELUM_VERIFIKASI_KONTAK",
      verificationToken: rawToken,
    };
  });
}

export const registerRekananSchema = z.object({
  nama_perusahaan: z.string().trim().min(2, "Nama perusahaan wajib diisi"),
  npwp: z.string().trim().min(10, "NPWP wajib diisi minimal 10 karakter"),
  nib: z.string().trim().min(5, "NIB wajib diisi minimal 5 karakter"),
  alamat: z.string().trim().min(5, "Alamat perusahaan wajib diisi"),
  nama_pemilik: z.string().trim().min(2, "Nama pemilik/direktur wajib diisi"),
  email: z.string().trim().email("Format email tidak valid"),
  telepon: z.string().trim().min(6, "No. telepon minimal 6 digit"),
  kualifikasi: z.enum(["Kecil", "Menengah", "Besar", "KECIL", "MENENGAH", "BESAR"]),
  klasifikasi: z.enum([
    "Bangunan Gedung",
    "Bangunan Sipil",
    "Mekanikal",
    "Elektrikal",
    "Tata Lingkungan",
  ]),
  asosiasi: z.enum([
    "GAPENSI",
    "ASPEKINDO",
    "AKLI",
    "INKINDO",
    "AKI",
    "GAPEKSINDO",
    "GABPEKNAS",
    "Lainnya",
  ]),
  captchaToken: z.string().optional(),
  hpTrap: z.string().optional(),
}).superRefine((data, ctx) => {
  const checks: Array<[keyof typeof data, string | null]> = [
    ["nama_perusahaan", validateCompanyName(data.nama_perusahaan)],
    ["npwp", validateNpwp(data.npwp)],
    ["nib", validateNib(data.nib)],
    ["alamat", validateAddress(data.alamat)],
    ["nama_pemilik", validatePersonName(data.nama_pemilik)],
    ["email", validateBusinessEmail(data.email)],
    ["telepon", validatePhone(data.telepon)],
  ];
  for (const [field, msg] of checks) {
    if (msg) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [field],
        message: msg,
      });
    }
  }
});

const KUALIFIKASI_MAP: Record<
  "Kecil" | "Menengah" | "Besar" | "KECIL" | "MENENGAH" | "BESAR",
  string
> = {
  Kecil: "KECIL",
  Menengah: "MENENGAH",
  Besar: "BESAR",
  KECIL: "KECIL",
  MENENGAH: "MENENGAH",
  BESAR: "BESAR",
};

/**
 * Pendaftaran rekanan (pelaku usaha) sesuai alur /registrasi-rekanan:
 * pendaftar belum langsung aktif; menunggu persetujuan admin untuk menerima akses ke email.
 */
export async function registerRekanan(
  rawInput: unknown,
  ip: string
): Promise<{ userId: string; pemohonId: string; statusVerifikasi: string }> {
  const input = registerRekananSchema.parse(rawInput);
  if (input.hpTrap && input.hpTrap.trim().length > 0) {
    throw new ValidationError("Permintaan ditolak oleh verifikasi keamanan");
  }
  const normalizedNib = normalizeDigitsId(input.nib);
  const npwpEnc = encryptSensitive(input.npwp);
  const npwpHash = blindIndex(input.npwp);
  const placeholderPass = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);
  const kualifikasiKode = KUALIFIKASI_MAP[input.kualifikasi];

  return withTx({ role: "SYSTEM" }, async (client) => {
    await verifyAndConsumeCaptcha(client, input.captchaToken, env.captchaBypassDev, {
      requiredMode: "image",
    });

    await client.query("SELECT pg_advisory_xact_lock(hashtext('reg_email:' || $1))", [
      input.email.toLowerCase(),
    ]);
    if (normalizedNib) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('reg_nib:' || $1))", [
        normalizedNib,
      ]);
    }
    if (npwpHash) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('reg_npwp:' || $1))", [
        npwpHash,
      ]);
    }

    await assertUniqueRegistration(client, {
      email: input.email,
      nib: normalizedNib,
      npwpHash,
    });

    const userRes = await client.query<{ id: string }>(
      `INSERT INTO users (role, email, password_hash, status_akun)
       VALUES ('PUBLIK', $1, $2, 'NONAKTIF')
       RETURNING id`,
      [input.email.toLowerCase(), placeholderPass]
    );
    const userId = userRes.rows[0].id;

    let pemohonId: string;
    const guestMatch = await client.query<{ id: string }>(
      `SELECT id FROM pemohon
       WHERE regexp_replace(nib, '[\\s-]+', '', 'g') = $1
         AND user_id IS NULL
         AND status_registrasi = 'TAMU_BELUM_TERDAFTAR'
         AND deleted_at IS NULL
       FOR UPDATE`,
      [normalizedNib]
    );

    if (guestMatch.rowCount && guestMatch.rowCount > 0) {
      pemohonId = guestMatch.rows[0].id;
      await client.query(
        `UPDATE pemohon
         SET user_id = $1,
             status_registrasi = 'TERDAFTAR',
             jenis_pemohon = 'BUJK',
             sub_jenis = 'BADAN',
             nama = $2,
             nama_pemilik = $3,
             npwp_encrypted = $4,
             npwp_hash = $5,
             alamat = $6,
             kontak = $7,
             kualifikasi_usaha = $8,
             klasifikasi_usaha = $9,
             asosiasi = $10,
             status_verifikasi = 'MENUNGGU_VERIFIKASI',
             alasan_tolak = NULL,
             updated_at = NOW(),
             version = version + 1
         WHERE id = $11`,
        [
          userId,
          input.nama_perusahaan,
          input.nama_pemilik,
          npwpEnc,
          npwpHash,
          input.alamat,
          input.telepon,
          kualifikasiKode,
          input.klasifikasi,
          input.asosiasi,
          pemohonId,
        ]
      );
    } else {
      const pemRes = await client.query<{ id: string }>(
        `INSERT INTO pemohon (
           user_id, status_registrasi, jenis_pemohon, sub_jenis, nama, nama_pemilik, nib,
           npwp_encrypted, npwp_hash, alamat, kontak, kualifikasi_usaha,
           klasifikasi_usaha, asosiasi, status_verifikasi
         ) VALUES ($1, 'TERDAFTAR', 'BUJK', 'BADAN', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'MENUNGGU_VERIFIKASI')
         RETURNING id`,
        [
          userId,
          input.nama_perusahaan,
          input.nama_pemilik,
          normalizedNib,
          npwpEnc,
          npwpHash,
          input.alamat,
          input.telepon,
          kualifikasiKode,
          input.klasifikasi,
          input.asosiasi,
        ]
      );
      pemohonId = pemRes.rows[0].id;
    }

    await writeAuditLog(client, {
      aktorTipe: "PUBLIK",
      userId,
      aksi: "REGISTER_REKANAN",
      entitas: "pemohon",
      entitasId: pemohonId,
      nilaiBaru: {
        nama_perusahaan: input.nama_perusahaan,
        nib: normalizedNib,
        kualifikasi: input.kualifikasi,
        klasifikasi: input.klasifikasi,
        asosiasi: input.asosiasi,
      },
      ip,
    });

    return {
      userId,
      pemohonId,
      statusVerifikasi: "MENUNGGU_VERIFIKASI",
    };
  });
}

export async function verifyContactToken(token: string, ip: string): Promise<{ userId: string }> {
  const tokenHash = hashToken(token);
  return withTx({ role: "SYSTEM" }, async (client) => {
    const consumed = await client.query<{ user_id: string }>(
      `UPDATE auth_tokens
       SET used_at = NOW()
       WHERE token_hash = $1
         AND jenis = 'VERIFIKASI_EMAIL'
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING user_id`,
      [tokenHash]
    );
    if (consumed.rowCount === 0) {
      throw new ValidationError("Token verifikasi tidak valid, sudah dipakai, atau kedaluwarsa");
    }
    const userId = consumed.rows[0].user_id;

    await client.query(
      `UPDATE users
       SET status_akun = 'AKTIF', email_verified_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [userId]
    );

    await writeAuditLog(client, {
      aktorTipe: "PUBLIK",
      userId,
      aksi: "VERIFY_CONTACT",
      entitas: "users",
      entitasId: userId,
      nilaiBaru: { status_akun: "AKTIF" },
      ip,
    });

    return { userId };
  });
}

const DUMMY_PASSWORD_HASH =
  "$2a$10$7EqJtq98hPqEX7fNZaFWoO5r5v7e9P5e7J9fM8r3M4n2n5Z2tM6yK";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
  captchaToken: z.string().optional(),
  hpTrap: z.string().optional(),
});

export async function loginUser(
  rawInput: unknown,
  ip: string
): Promise<{
  sessionToken: string;
  user: {
    id: string;
    email: string;
    role: "ADMIN_DINAS" | "PUBLIK";
    statusAkun: string;
    pemohonId: string | null;
    statusVerifikasiPemohon: string | null;
  };
}> {
  const input = loginSchema.parse(rawInput);
  if (input.hpTrap && input.hpTrap.trim().length > 0) {
    throw new UnauthorizedError("Permintaan ditolak oleh verifikasi keamanan");
  }

  const outcome = await withTx({ role: "SYSTEM" }, async (client) => {
    await verifyAndConsumeCaptcha(
      client,
      input.captchaToken,
      env.captchaBypassDev || process.env.NODE_ENV === "test",
      { requiredMode: "image" }
    );
    const res = await client.query<{
      id: string;
      role: "ADMIN_DINAS" | "PUBLIK";
      email: string;
      password_hash: string;
      status_akun: string;
      session_version: number;
      mfa_secret: string | null;
      last_totp_step: string | number | null;
      failed_attempts: number;
      locked_until: Date | null;
      pemohon_id: string | null;
      status_verifikasi: string | null;
    }>(
      `SELECT u.id, u.role, u.email, u.password_hash, u.status_akun, u.session_version,
              u.mfa_secret, u.last_totp_step,
              u.failed_attempts, u.locked_until,
              p.id AS pemohon_id, p.status_verifikasi
       FROM users u
       LEFT JOIN pemohon p ON p.user_id = u.id AND p.deleted_at IS NULL
       WHERE LOWER(u.email) = LOWER($1) AND u.deleted_at IS NULL
       FOR UPDATE OF u`,
      [input.email]
    );

    if (res.rowCount === 0) {
      await bcrypt.compare(input.password, DUMMY_PASSWORD_HASH);
      return { ok: false as const, err: new UnauthorizedError("Email atau kata sandi salah") };
    }

    const user = res.rows[0];
    const now = new Date();
    if (user.locked_until && new Date(user.locked_until) > now) {
      return {
        ok: false as const,
        err: new ForbiddenError(
          "Akun dikunci sementara karena terlalu banyak percobaan login gagal (coba lagi 15 menit)"
        ),
      };
    }

    const validPassword = await bcrypt.compare(input.password, user.password_hash);
    if (!validPassword) {
      // Jika masa kunci sebelumnya sudah berakhir, mulai ulang hitungan dari 0 (LOW-01)
      const baselineFailed = user.locked_until ? 0 : user.failed_attempts;
      const nextFailed = baselineFailed + 1;
      const shouldLock = nextFailed >= 5;
      await client.query(
        `UPDATE users
         SET failed_attempts = $1,
             locked_until = CASE WHEN $2 THEN NOW() + INTERVAL '15 minutes' ELSE NULL END,
             updated_at = NOW()
         WHERE id = $3`,
        [nextFailed, shouldLock, user.id]
      );
      return {
        ok: false as const,
        err: new UnauthorizedError(
          shouldLock
            ? "Percobaan gagal >= 5 kali. Akun dikunci selama 15 menit"
            : "Email atau kata sandi salah"
        ),
      };
    }

    if (user.status_akun === "NONAKTIF") {
      if (user.status_verifikasi === "MENUNGGU_VERIFIKASI") {
        return {
          ok: false as const,
          err: new ForbiddenError(
            "Pendaftaran akun Anda masih menunggu persetujuan Admin Dinas"
          ),
        };
      }
      if (user.status_verifikasi === "DITOLAK") {
        return {
          ok: false as const,
          err: new ForbiddenError("Pendaftaran akun Anda ditolak oleh Admin Dinas"),
        };
      }
      return { ok: false as const, err: new ForbiddenError("Akun dinonaktifkan") };
    }

    if (user.status_akun === "BELUM_VERIFIKASI_KONTAK") {
      return {
        ok: false as const,
        err: new ForbiddenError(
          "Email/kontak belum diverifikasi. Silakan selesaikan verifikasi kontak terlebih dahulu"
        ),
      };
    }

    let nextTotpStep: number | null = null;
    if (user.role === "ADMIN_DINAS" && user.mfa_secret) {
      if (!input.totpCode || !input.totpCode.trim()) {
        return {
          ok: false as const,
          err: new UnauthorizedError("Kode MFA (TOTP) diperlukan"),
        };
      }
      const secretBase32 = decodeStoredMfaSecret(user.mfa_secret);
      const totpCheck = verifyTotpCodeWithStep(secretBase32, input.totpCode);
      const isReplay =
        totpCheck.valid &&
        totpCheck.step !== null &&
        user.last_totp_step !== null &&
        totpCheck.step <= Number(user.last_totp_step);

      if (!totpCheck.valid || totpCheck.step === null || isReplay) {
        const baselineFailed = user.locked_until ? 0 : user.failed_attempts;
        const nextFailed = baselineFailed + 1;
        const shouldLock = nextFailed >= 5;
        await client.query(
          `UPDATE users
           SET failed_attempts = $1,
               locked_until = CASE WHEN $2 THEN NOW() + INTERVAL '15 minutes' ELSE NULL END,
               updated_at = NOW()
           WHERE id = $3`,
          [nextFailed, shouldLock, user.id]
        );
        return {
          ok: false as const,
          err: new UnauthorizedError(
            shouldLock
              ? "Percobaan MFA gagal >= 5 kali. Akun dikunci selama 15 menit"
              : isReplay
                ? "Kode MFA sudah digunakan, tunggu kode berikutnya"
                : "Kode MFA (TOTP) tidak valid"
          ),
        };
      }
      nextTotpStep = totpCheck.step;
    }

    await client.query(
      `UPDATE users
       SET failed_attempts = 0,
           locked_until = NULL,
           last_totp_step = COALESCE($2, last_totp_step),
           last_login = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [user.id, nextTotpStep]
    );

    const sessionToken = await signSessionToken({
      userId: user.id,
      role: user.role,
      sessionVersion: user.session_version,
    });

    await writeAuditLog(client, {
      aktorTipe: user.role === "ADMIN_DINAS" ? "SYSTEM" : "PUBLIK",
      userId: user.id,
      aksi: "LOGIN",
      entitas: "users",
      entitasId: user.id,
      ip,
    });

    return {
      ok: true as const,
      sessionToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        statusAkun: user.status_akun,
        pemohonId: user.pemohon_id,
        statusVerifikasiPemohon: user.status_verifikasi,
      },
    };
  });

  if (!outcome.ok) {
    throw outcome.err;
  }

  return {
    sessionToken: outcome.sessionToken,
    user: outcome.user,
  };
}

function maskNpwpEncryptedSafe(encrypted: string | null): string | null {
  if (!encrypted) return null;
  try {
    const digits = decryptSensitive(encrypted).replace(/[^0-9]/g, "");
    if (digits.length < 6) return "***";
    return `${digits.slice(0, 4)}****${digits.slice(-4)}`;
  } catch {
    return "***";
  }
}

async function getLatestOpdContact(client: PoolClient): Promise<{
  alamat: string | null;
  telepon: string | null;
  email: string | null;
}> {
  const res = await client.query<{ alamat: string; telepon: string; email: string }>(
    `SELECT alamat, telepon, email
     FROM profil_opd
     WHERE deleted_at IS NULL
     ORDER BY tahun DESC
     LIMIT 1`
  );
  if (res.rowCount === 0) {
    return { alamat: null, telepon: null, email: null };
  }
  return res.rows[0];
}

export async function verifyPemohonAccountByAdmin(params: {
  adminUserId: string;
  petugasId: string;
  pemohonId: string;
  keputusan: "TERVERIFIKASI" | "DITOLAK" | "BATAL_VERIFIKASI";
  alasan?: string;
  ip: string;
}) {
  if (params.keputusan === "DITOLAK") {
    rejectReasonSchema.parse(params.alasan ?? "");
  }

  let temporaryPassword: string | null = null;

  const txResult = await withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const existing = await client.query<{
        id: string;
        user_id: string | null;
        jenis_pemohon: string;
        nama: string;
        nama_pemilik: string | null;
        nib: string | null;
        npwp_encrypted: string | null;
        kualifikasi_usaha: string | null;
        klasifikasi_usaha: string | null;
        asosiasi: string | null;
        kontak: string | null;
        alamat: string | null;
        status_verifikasi: string;
        status_akun: string | null;
        email: string | null;
      }>(
        `SELECT p.id, p.user_id, p.jenis_pemohon, p.nama, p.nama_pemilik, p.nib, p.npwp_encrypted,
                p.kualifikasi_usaha, p.klasifikasi_usaha, p.asosiasi, p.kontak, p.alamat,
                p.status_verifikasi, u.status_akun, u.email
         FROM pemohon p
         LEFT JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
         WHERE p.id = $1 AND p.deleted_at IS NULL
         FOR UPDATE OF p`,
        [params.pemohonId]
      );
      if (existing.rowCount === 0) {
        throw new NotFoundError("Pemohon tidak ditemukan");
      }
      const row = existing.rows[0];
      if (row.status_verifikasi === "TERVERIFIKASI" && params.keputusan === "TERVERIFIKASI") {
        return { id: params.pemohonId, status_verifikasi: "TERVERIFIKASI" };
      }
      if (params.keputusan === "BATAL_VERIFIKASI") {
        if (row.status_verifikasi !== "TERVERIFIKASI") {
          throw new ValidationError("Hanya akun TERVERIFIKASI yang dapat dibatalkan verifikasinya");
        }
        const linkedObj = await client.query<{ id: string }>(
          `SELECT id FROM objek
           WHERE pemohon_id = $1 AND tipe = 'USAHA' AND deleted_at IS NULL
           ORDER BY created_at ASC LIMIT 1 FOR UPDATE`,
          [params.pemohonId]
        );
        if (linkedObj.rows[0]) {
          const inUse = await client.query<{ id: string }>(
            `SELECT id FROM rencana_objek WHERE objek_id = $1 AND deleted_at IS NULL
             UNION ALL
             SELECT id FROM permintaan_simak WHERE objek_id = $1 AND deleted_at IS NULL
             LIMIT 1`,
            [linkedObj.rows[0].id]
          );
          if ((inUse.rowCount ?? 0) > 0) {
            throw new ConflictError(
              "Objek usaha sudah terdaftar dalam rencana atau permintaan simak aktif sehingga verifikasi akun tidak dapat dibatalkan"
            );
          }
          await client.query(
            `UPDATE objek
             SET status_verifikasi = 'MENUNGGU_VERIFIKASI',
                 updated_at = NOW(),
                 updated_by = $1,
                 version = version + 1
             WHERE id = $2`,
            [params.adminUserId, linkedObj.rows[0].id]
          );
        }
      } else if (row.status_verifikasi === "TERVERIFIKASI" && params.keputusan === "DITOLAK") {
        throw new ConflictError("Akun sudah TERVERIFIKASI; gunakan BATAL_VERIFIKASI terlebih dahulu");
      }
      if (!row.user_id) {
        throw new ValidationError("Entri tamu belum terdaftar tidak dapat diverifikasi sebelum mendaftar akun");
      }
      if (row.status_akun === "BELUM_VERIFIKASI_KONTAK") {
        throw new ValidationError(
          "FR-AUT-05: Pendaftar belum memverifikasi email/kontak sehingga belum boleh diverifikasi admin"
        );
      }

      if (params.keputusan === "TERVERIFIKASI" && row.user_id && row.status_akun === "NONAKTIF") {
        temporaryPassword = `SjP!${crypto.randomBytes(12).toString("base64url")}`;
        const nextHash = await bcrypt.hash(temporaryPassword, 10);
        await client.query(
          `UPDATE users
           SET password_hash = $1,
               status_akun = 'AKTIF',
               email_verified_at = COALESCE(email_verified_at, NOW()),
               session_version = session_version + 1,
               updated_at = NOW(),
               updated_by = $2
           WHERE id = $3`,
          [nextHash, params.adminUserId, row.user_id]
        );
      }

      const nextStatus =
        params.keputusan === "BATAL_VERIFIKASI" ? "MENUNGGU_VERIFIKASI" : params.keputusan;
      await client.query(
        `UPDATE pemohon
         SET status_verifikasi = $1,
             alasan_tolak = $2,
             updated_at = NOW(),
             updated_by = $3,
             version = version + 1
         WHERE id = $4`,
        [
          nextStatus,
          params.keputusan === "DITOLAK" ? params.alasan!.trim() : null,
          params.adminUserId,
          params.pemohonId,
        ]
      );

      if (params.keputusan === "TERVERIFIKASI") {
        const dalamKewenangan = computeAutomaticKewenangan({
          tipeObjek: "USAHA",
          jenisPemohon: row.jenis_pemohon,
          kualifikasiUsaha: row.kualifikasi_usaha,
        });
        const existingObj = await client.query<{ id: string; status_verifikasi: string }>(
          `SELECT id, status_verifikasi FROM objek
           WHERE pemohon_id = $1 AND tipe = 'USAHA' AND deleted_at IS NULL
           ORDER BY created_at ASC LIMIT 1 FOR UPDATE`,
          [params.pemohonId]
        );
        if (existingObj.rowCount === 0) {
          await client.query(
            `INSERT INTO objek (
               pemohon_id, tipe, nama, lokasi, dalam_kewenangan,
               is_kewenangan_override, status_verifikasi, created_by
             ) VALUES ($1, 'USAHA', $2, $3, $4, FALSE, 'TERVERIFIKASI', $5)`,
            [params.pemohonId, row.nama, row.alamat, dalamKewenangan, params.adminUserId]
          );
        } else if (existingObj.rows[0].status_verifikasi !== "TERVERIFIKASI") {
          await client.query(
            `UPDATE objek
             SET status_verifikasi = 'TERVERIFIKASI',
                 alasan_tolak = NULL,
                 dalam_kewenangan = CASE WHEN is_kewenangan_override = FALSE THEN $1 ELSE dalam_kewenangan END,
                 updated_at = NOW(),
                 updated_by = $2
             WHERE id = $3`,
            [dalamKewenangan, params.adminUserId, existingObj.rows[0].id]
          );
        }
      }

      if (row.user_id && params.keputusan !== "BATAL_VERIFIKASI") {
        await client.query(
          `INSERT INTO notifikasi (user_id, jenis, judul, isi, tautan)
           VALUES ($1, 'VERIFIKASI_AKUN', $2, $3, '/portal')`,
          [
            row.user_id,
            `Status Akun: ${params.keputusan}`,
            params.keputusan === "TERVERIFIKASI"
              ? "Akun perusahaan Anda telah disetujui oleh Admin Dinas."
              : `Pendaftaran akun ditolak: ${params.alasan}`,
          ]
        );
      }

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: `VERIFIKASI_PEMOHON_${params.keputusan}`,
        entitas: "pemohon",
        entitasId: params.pemohonId,
        nilaiLama: { status_verifikasi: row.status_verifikasi },
        nilaiBaru: {
          status_verifikasi: nextStatus,
          alasan_tolak: params.keputusan === "DITOLAK" ? params.alasan : null,
        },
        ip: params.ip,
      });

      const opd = await getLatestOpdContact(client);

      return {
        id: params.pemohonId,
        status_verifikasi: nextStatus,
        email: row.email,
        namaPerusahaan: row.nama,
        namaPemilik: row.nama_pemilik,
        nib: row.nib,
        npwpMasked: maskNpwpEncryptedSafe(row.npwp_encrypted),
        kualifikasi: row.kualifikasi_usaha,
        klasifikasi: row.klasifikasi_usaha,
        asosiasi: row.asosiasi,
        kontak: row.kontak,
        alamat: row.alamat,
        opd,
      };
    }
  );

  let emailSent = false;
  let emailNote: string | undefined;
  if (txResult.email && params.keputusan !== "BATAL_VERIFIKASI") {
    try {
      const mailRes =
        params.keputusan === "TERVERIFIKASI"
          ? await sendAccountApprovedEmail({
              to: txResult.email,
              pemohonId: txResult.id,
              namaPerusahaan: txResult.namaPerusahaan,
              namaPemilik: txResult.namaPemilik,
              nib: txResult.nib,
              npwpMasked: txResult.npwpMasked,
              kualifikasi: txResult.kualifikasi,
              klasifikasi: txResult.klasifikasi,
              asosiasi: txResult.asosiasi,
              kontak: txResult.kontak,
              alamat: txResult.alamat,
              passwordSementara: temporaryPassword,
              opdAlamat: txResult.opd.alamat,
              opdTelepon: txResult.opd.telepon,
              opdEmail: txResult.opd.email,
            })
          : await sendAccountRejectedEmail({
              to: txResult.email,
              namaPerusahaan: txResult.namaPerusahaan,
              alasan: params.alasan ?? "",
            });
      emailSent = mailRes.sent;
      emailNote = mailRes.reason;
    } catch (err) {
      console.error("[mailer] Gagal mengirim email verifikasi akun:", err);
      emailSent = false;
      emailNote = (err as Error).message;
    }
  }

  return {
    id: txResult.id,
    status_verifikasi: txResult.status_verifikasi,
    ...(txResult.email ? { email: txResult.email } : {}),
    emailSent,
    ...(emailNote ? { emailNote } : {}),
    ...(env.exposeDevTokens && !emailSent && temporaryPassword ? { temporaryPassword } : {}),
  };
}

export async function resendPemohonAccessEmail(params: {
  adminUserId: string;
  petugasId: string;
  pemohonId: string;
  ip: string;
}) {
  const temporaryPassword = `SjP!${crypto.randomBytes(12).toString("base64url")}`;
  const nextHash = await bcrypt.hash(temporaryPassword, 10);

  const txResult = await withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const existing = await client.query<{
        id: string;
        user_id: string | null;
        jenis_pemohon: string;
        nama: string;
        nama_pemilik: string | null;
        nib: string | null;
        npwp_encrypted: string | null;
        kualifikasi_usaha: string | null;
        klasifikasi_usaha: string | null;
        asosiasi: string | null;
        kontak: string | null;
        alamat: string | null;
        status_registrasi: string;
        status_verifikasi: string;
        status_akun: string | null;
        email: string | null;
      }>(
        `SELECT p.id, p.user_id, p.jenis_pemohon, p.nama, p.nama_pemilik, p.nib, p.npwp_encrypted,
                p.kualifikasi_usaha, p.klasifikasi_usaha, p.asosiasi, p.kontak, p.alamat,
                p.status_registrasi, p.status_verifikasi, u.status_akun, u.email
         FROM pemohon p
         LEFT JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
         WHERE p.id = $1 AND p.deleted_at IS NULL
         FOR UPDATE OF p`,
        [params.pemohonId]
      );
      if (existing.rowCount === 0) {
        throw new NotFoundError("Pemohon tidak ditemukan");
      }
      const row = existing.rows[0];
      if (!row.user_id || !row.email || row.status_registrasi !== "TERDAFTAR") {
        throw new ValidationError("Akun login untuk pemohon ini belum terdaftar");
      }
      if (row.status_verifikasi !== "TERVERIFIKASI") {
        throw new ValidationError("Hanya akun yang sudah disetujui yang dapat dikirim ulang aksesnya");
      }
      if (row.status_akun === "BELUM_VERIFIKASI_KONTAK") {
        throw new ValidationError("Pendaftar belum memverifikasi kontak/email");
      }

      await client.query(
        `UPDATE users
         SET password_hash = $1,
             status_akun = 'AKTIF',
             email_verified_at = COALESCE(email_verified_at, NOW()),
             session_version = session_version + 1,
             updated_at = NOW(),
             updated_by = $2
         WHERE id = $3`,
        [nextHash, params.adminUserId, row.user_id]
      );

      await client.query(
        `INSERT INTO notifikasi (user_id, jenis, judul, isi, tautan)
         VALUES ($1, 'VERIFIKASI_AKUN', 'Akses Login Diperbarui', 'Admin Dinas mengirim ulang informasi akses login akun Anda.', '/portal')`,
        [row.user_id]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "RESEND_ACCESS_PEMOHON",
        entitas: "pemohon",
        entitasId: params.pemohonId,
        nilaiBaru: { email: row.email },
        ip: params.ip,
      });

      const opd = await getLatestOpdContact(client);

      return {
        id: row.id,
        email: row.email,
        namaPerusahaan: row.nama,
        namaPemilik: row.nama_pemilik,
        nib: row.nib,
        npwpMasked: maskNpwpEncryptedSafe(row.npwp_encrypted),
        kualifikasi: row.kualifikasi_usaha,
        klasifikasi: row.klasifikasi_usaha,
        asosiasi: row.asosiasi,
        kontak: row.kontak,
        alamat: row.alamat,
        opd,
      };
    }
  );

  let emailSent = false;
  let emailNote: string | undefined;
  try {
    const mailRes = await sendAccountApprovedEmail({
      to: txResult.email,
      pemohonId: txResult.id,
      namaPerusahaan: txResult.namaPerusahaan,
      namaPemilik: txResult.namaPemilik,
      nib: txResult.nib,
      npwpMasked: txResult.npwpMasked,
      kualifikasi: txResult.kualifikasi,
      klasifikasi: txResult.klasifikasi,
      asosiasi: txResult.asosiasi,
      kontak: txResult.kontak,
      alamat: txResult.alamat,
      passwordSementara: temporaryPassword,
      opdAlamat: txResult.opd.alamat,
      opdTelepon: txResult.opd.telepon,
      opdEmail: txResult.opd.email,
    });
    emailSent = mailRes.sent;
    emailNote = mailRes.reason;
  } catch (err) {
    console.error("[mailer] Gagal mengirim ulang email akses pemohon:", err);
    emailSent = false;
    emailNote = (err as Error).message;
  }

  return {
    id: txResult.id,
    email: txResult.email,
    emailSent,
    ...(emailNote ? { emailNote } : {}),
    ...(env.exposeDevTokens && !emailSent ? { temporaryPassword } : {}),
  };
}

export async function deletePemohonAkunByAdmin(params: {
  adminUserId: string;
  petugasId: string;
  pemohonId: string;
  ip: string;
}) {
  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const existing = await client.query<{
        id: string;
        user_id: string | null;
        jenis_pemohon: string;
        nama: string;
        email: string | null;
        user_role: string | null;
        status_registrasi: string;
        status_verifikasi: string;
      }>(
        `SELECT p.id, p.user_id, p.nama, u.email, u.role AS user_role,
                p.status_registrasi, p.status_verifikasi
         FROM pemohon p
         LEFT JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
         WHERE p.id = $1 AND p.deleted_at IS NULL
         FOR UPDATE OF p`,
        [params.pemohonId]
      );
      if (existing.rowCount === 0) {
        throw new NotFoundError("Data rekanan/pemohon tidak ditemukan");
      }
      const row = existing.rows[0];
      if (row.user_role === "ADMIN_DINAS" || row.user_id === params.adminUserId) {
        throw new ForbiddenError("Akun Administrator Dinas tidak dapat dihapus");
      }

      const relChecks = await client.query<{
        objek_count: number;
        paket_count: number;
        kecelakaan_count: number;
        laporan_count: number;
        sdm_count: number;
      }>(
        `SELECT
           (SELECT COUNT(*)::int FROM objek o WHERE o.pemohon_id = $1 AND o.deleted_at IS NULL
            AND (
              o.tipe <> 'USAHA'
              OR EXISTS (SELECT 1 FROM rencana_objek ro WHERE ro.objek_id = o.id AND ro.deleted_at IS NULL)
              OR EXISTS (SELECT 1 FROM permintaan_simak ps WHERE ps.objek_id = o.id AND ps.deleted_at IS NULL)
              OR EXISTS (SELECT 1 FROM insidental i WHERE i.objek_id = o.id AND i.deleted_at IS NULL)
              OR EXISTS (SELECT 1 FROM pengaduan pg WHERE pg.objek_id = o.id AND pg.deleted_at IS NULL)
            )
           ) AS objek_count,
           (SELECT COUNT(*)::int FROM paket_pekerjaan WHERE (penyedia_pemohon_id = $1 OR pengguna_jasa_pemohon_id = $1) AND deleted_at IS NULL) AS paket_count,
           (SELECT COUNT(*)::int FROM kecelakaan WHERE pemohon_id = $1 AND deleted_at IS NULL) AS kecelakaan_count,
           (SELECT COUNT(*)::int FROM laporan_pelaku WHERE pemohon_id = $1 AND deleted_at IS NULL) AS laporan_count,
           (SELECT COUNT(*)::int FROM pemohon_sdm WHERE pemohon_id = $1 AND deleted_at IS NULL) AS sdm_count`,
        [params.pemohonId]
      );
      const rel = relChecks.rows[0];
      const blockers: string[] = [];
      if (rel.objek_count > 0) blockers.push(`${rel.objek_count} objek pengawasan`);
      if (rel.paket_count > 0) blockers.push(`${rel.paket_count} paket pekerjaan`);
      if (rel.kecelakaan_count > 0) blockers.push(`${rel.kecelakaan_count} laporan kecelakaan`);
      if (rel.laporan_count > 0) blockers.push(`${rel.laporan_count} pelaporan pelaku`);
      if (rel.sdm_count > 0) blockers.push(`${rel.sdm_count} data SDM`);

      if (blockers.length > 0) {
        throw new ConflictError(
          `Data rekanan "${row.nama}" tidak dapat dihapus karena masih terhubung dengan ${blockers.join(", ")}.`
        );
      }

      await client.query(
        `UPDATE objek
         SET deleted_at = NOW(), updated_at = NOW(), updated_by = $2
         WHERE pemohon_id = $1 AND tipe = 'USAHA' AND deleted_at IS NULL`,
        [params.pemohonId, params.adminUserId]
      );

      await client.query(
        `UPDATE pemohon_dokumen
         SET deleted_at = NOW()
         WHERE pemohon_id = $1 AND deleted_at IS NULL`,
        [params.pemohonId]
      );

      await client.query(
        `UPDATE pemohon
         SET deleted_at = NOW(),
             updated_at = NOW(),
             updated_by = $2,
             version = version + 1
         WHERE id = $1`,
        [params.pemohonId, params.adminUserId]
      );

      if (row.user_id) {
        await client.query(
          `UPDATE auth_tokens
           SET used_at = COALESCE(used_at, NOW())
           WHERE user_id = $1 AND used_at IS NULL`,
          [row.user_id]
        );
        await client.query(
          `UPDATE users
           SET deleted_at = NOW(),
               status_akun = 'NONAKTIF',
               session_version = session_version + 1,
               updated_at = NOW(),
               updated_by = $2
           WHERE id = $1 AND role <> 'ADMIN_DINAS' AND deleted_at IS NULL`,
          [row.user_id, params.adminUserId]
        );
      }

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "DELETE_PEMOHON_AKUN",
        entitas: "pemohon",
        entitasId: params.pemohonId,
        nilaiLama: {
          nama: row.nama,
          email: row.email,
          status_registrasi: row.status_registrasi,
          status_verifikasi: row.status_verifikasi,
        },
        ip: params.ip,
      });

      return { id: params.pemohonId, deleted: true };
    }
  );
}

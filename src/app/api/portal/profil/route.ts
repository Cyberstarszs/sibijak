import bcrypt from "bcryptjs";
import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAuth } from "@/lib/auth";
import { decryptSensitive } from "@/lib/crypto";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "@/lib/errors";
import { ok, parseJson, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { computeAutomaticKewenangan } from "@/lib/validation";
import {
  validateAddress,
  validateCompanyName,
  validatePersonName,
  validatePhone,
} from "@/lib/registration-validation";

function maskNpwp(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.length < 6) return "***";
  return `${digits.slice(0, 4)}****${digits.slice(-4)}`;
}

export const GET = withApiHandler(async (req) => {
  const session = await requireAuth(req);
  if (session.role !== "PUBLIK" || !session.pemohonId) {
    throw new ForbiddenError("Hanya akun pelaku usaha yang diizinkan");
  }

  const data = await withTx(
    { role: "PUBLIK", userId: session.userId, pemohonId: session.pemohonId },
    async (client) => {
      const res = await client.query<{
        id: string;
        nama: string;
        nama_pemilik: string | null;
        nib: string | null;
        npwp_encrypted: string | null;
        alamat: string | null;
        kontak: string | null;
        kualifikasi_usaha: string | null;
        klasifikasi_usaha: string | null;
        asosiasi: string | null;
        status_verifikasi: string;
        alasan_tolak: string | null;
      }>(
        `SELECT id, nama, nama_pemilik, nib, npwp_encrypted, alamat, kontak,
                kualifikasi_usaha, klasifikasi_usaha, asosiasi, status_verifikasi, alasan_tolak
         FROM pemohon WHERE id = $1 AND deleted_at IS NULL`,
        [session.pemohonId]
      );
      if (res.rowCount === 0) throw new NotFoundError("Profil pelaku usaha tidak ditemukan");
      const r = res.rows[0];
      let npwpMasked: string | null = null;
      if (r.npwp_encrypted) {
        try {
          npwpMasked = maskNpwp(decryptSensitive(r.npwp_encrypted));
        } catch {
          npwpMasked = "***";
        }
      }
      return {
        id: r.id,
        email: session.email,
        nama: r.nama,
        nama_pemilik: r.nama_pemilik,
        nib: r.nib,
        npwp_masked: npwpMasked,
        alamat: r.alamat,
        kontak: r.kontak,
        kualifikasi_usaha: r.kualifikasi_usaha,
        klasifikasi_usaha: r.klasifikasi_usaha,
        asosiasi: r.asosiasi,
        status_verifikasi: r.status_verifikasi,
        alasan_tolak: r.alasan_tolak,
      };
    }
  );

  return ok(data);
});

const patchSchema = z.object({
  nama: z.string().trim().min(2).optional(),
  nama_pemilik: z.string().trim().min(2).optional(),
  alamat: z.string().trim().min(3).optional(),
  kontak: z.string().trim().min(6).optional(),
  kualifikasi_usaha: z
    .enum(["KECIL", "MENENGAH", "BESAR", "SPESIALIS", "PERORANGAN"])
    .optional(),
  klasifikasi_usaha: z.string().trim().min(2).optional(),
  asosiasi: z.string().trim().min(2).optional(),
  current_password: z.string().min(1).optional(),
  new_password: z.string().min(8, "Kata sandi baru minimal 8 karakter").max(128).optional(),
}).superRefine((data, ctx) => {
  const checks: Array<[keyof typeof data, string | null]> = [
    ["nama", data.nama !== undefined ? validateCompanyName(data.nama) : null],
    ["nama_pemilik", data.nama_pemilik !== undefined ? validatePersonName(data.nama_pemilik) : null],
    ["alamat", data.alamat !== undefined ? validateAddress(data.alamat) : null],
    ["kontak", data.kontak !== undefined ? validatePhone(data.kontak) : null],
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

export const PATCH = withApiHandler(async (req, { ip }) => {
  const session = await requireAuth(req);
  if (session.role !== "PUBLIK" || !session.pemohonId) {
    throw new ForbiddenError("Hanya akun pelaku usaha yang diizinkan");
  }
  const body = patchSchema.parse(await parseJson(req));

  const res = await withTx(
    { role: "PUBLIK", userId: session.userId, pemohonId: session.pemohonId },
    async (client) => {
      if (body.new_password) {
        checkRateLimit(`cred:${session.userId}`, 5, 15 * 60 * 1000);
        if (!body.current_password) {
          throw new UnauthorizedError("Kata sandi saat ini wajib diisi");
        }
        const uRes = await client.query<{ password_hash: string }>(
          "SELECT password_hash FROM users WHERE id = $1 AND deleted_at IS NULL",
          [session.userId]
        );
        if (uRes.rowCount === 0) throw new UnauthorizedError("Akun tidak ditemukan");
        const okPass = await bcrypt.compare(body.current_password, uRes.rows[0].password_hash);
        if (!okPass) throw new UnauthorizedError("Kata sandi saat ini salah");
        const nextHash = await bcrypt.hash(body.new_password, 10);
        await client.query(
          `UPDATE users
           SET password_hash = $1, session_version = session_version + 1, updated_at = NOW(), updated_by = $2
           WHERE id = $2`,
          [nextHash, session.userId]
        );
      }

      const curPem = await client.query<{
        jenis_pemohon: string;
        kualifikasi_usaha: string | null;
        status_verifikasi: string;
      }>(
        "SELECT jenis_pemohon, kualifikasi_usaha, status_verifikasi FROM pemohon WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [session.pemohonId]
      );
      if (curPem.rowCount === 0) throw new NotFoundError("Profil pelaku usaha tidak ditemukan");

      const identityChanged =
        body.nama !== undefined ||
        body.nama_pemilik !== undefined ||
        body.alamat !== undefined ||
        body.kualifikasi_usaha !== undefined ||
        body.klasifikasi_usaha !== undefined ||
        body.asosiasi !== undefined;
      const nextStatusVerifikasi =
        identityChanged &&
        (curPem.rows[0].status_verifikasi === "TERVERIFIKASI" ||
          curPem.rows[0].status_verifikasi === "DITOLAK")
          ? "MENUNGGU_VERIFIKASI"
          : curPem.rows[0].status_verifikasi;

      await client.query(
        `UPDATE pemohon
         SET nama = COALESCE($1, nama),
             nama_pemilik = COALESCE($2, nama_pemilik),
             alamat = COALESCE($3, alamat),
             kontak = COALESCE($4, kontak),
             kualifikasi_usaha = COALESCE($5, kualifikasi_usaha),
             klasifikasi_usaha = COALESCE($6, klasifikasi_usaha),
             asosiasi = COALESCE($7, asosiasi),
             status_verifikasi = $10,
             alasan_tolak = CASE WHEN $11 THEN NULL ELSE alasan_tolak END,
             updated_at = NOW(),
             updated_by = $8,
             version = version + 1
         WHERE id = $9 AND deleted_at IS NULL`,
        [
          body.nama ?? null,
          body.nama_pemilik ?? null,
          body.alamat ?? null,
          body.kontak ?? null,
          body.kualifikasi_usaha ?? null,
          body.klasifikasi_usaha ?? null,
          body.asosiasi ?? null,
          session.userId,
          session.pemohonId,
          nextStatusVerifikasi,
          identityChanged,
        ]
      );

      if (body.nama !== undefined || body.alamat !== undefined) {
        await client.query(
          `UPDATE objek
           SET nama = COALESCE($1, nama),
               lokasi = COALESCE($2, lokasi),
               updated_at = NOW(),
               updated_by = $3
           WHERE pemohon_id = $4 AND tipe = 'USAHA' AND deleted_at IS NULL`,
          [body.nama ?? null, body.alamat ?? null, session.userId, session.pemohonId]
        );
      }

      if (body.kualifikasi_usaha !== undefined) {
        const nextKewenangan = computeAutomaticKewenangan({
          tipeObjek: "USAHA",
          jenisPemohon: curPem.rows[0].jenis_pemohon,
          kualifikasiUsaha: body.kualifikasi_usaha,
        });
        await client.query(
          `UPDATE objek
           SET dalam_kewenangan = $1, updated_at = NOW(), updated_by = $2
           WHERE pemohon_id = $3 AND tipe = 'USAHA' AND is_kewenangan_override = FALSE AND deleted_at IS NULL`,
          [nextKewenangan, session.userId, session.pemohonId]
        );
      }

      await writeAuditLog(client, {
        aktorTipe: "PUBLIK",
        userId: session.userId,
        aksi: "UPDATE_PROFIL_REKANAN",
        entitas: "pemohon",
        entitasId: session.pemohonId,
        nilaiBaru: { updated: true, passwordChanged: Boolean(body.new_password) },
        ip,
      });

      return { id: session.pemohonId, updated: true, passwordChanged: Boolean(body.new_password) };
    }
  );

  return ok(res);
});

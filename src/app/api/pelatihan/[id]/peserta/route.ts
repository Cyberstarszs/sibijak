import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { blindIndex, encryptSensitive } from "@/lib/crypto";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { normalizeDigitsId, validateNikDigits } from "@/lib/registration-validation";
import { uuidSchema } from "@/lib/validation";
import { addPelatihanPeserta } from "@/services/sijaki.service";

const schema = z.object({
  nama: z.string().trim().min(2),
  jenis_kelamin: z.enum(["L", "P"]),
  nik: z
    .string()
    .trim()
    .transform((v) => normalizeDigitsId(v))
    .superRefine((val, ctx) => {
      const err = validateNikDigits(val);
      if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    }),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const pelatihanId = uuidSchema.parse(params.id);
    const body = schema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body) ?? "";

    const res = await addPelatihanPeserta({
      adminUserId: session.userId,
      petugasId,
      pelatihanId,
      nama: body.nama,
      jenisKelamin: body.jenis_kelamin,
      nik: body.nik,
      ip,
    });
    return ok(res, 201);
  }
);

const patchPesertaSchema = z.object({
  peserta_id: uuidSchema,
  nama: z.string().trim().min(2).optional(),
  jenis_kelamin: z.enum(["L", "P"]).optional(),
  nik: z
    .string()
    .trim()
    .superRefine((val, ctx) => {
      if (!val) return;
      const digits = normalizeDigitsId(val);
      if (!digits) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Format NIK harus berupa digit angka" });
        return;
      }
      const err = validateNikDigits(digits);
      if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    })
    .transform((v) => normalizeDigitsId(v))
    .optional(),
  petugas_id: z.string().uuid().optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const pelatihanId = uuidSchema.parse(params.id);
    const body = patchPesertaSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const pelCheck = await client.query<{ id: string }>(
          "SELECT id FROM pelatihan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [pelatihanId]
        );
        if (pelCheck.rowCount === 0) throw new NotFoundError("Pelatihan tidak ditemukan");
        const lap = await client.query<{ status_verifikasi: string | null }>(
          "SELECT status_verifikasi FROM laporan_pelatihan WHERE pelatihan_id = $1 AND deleted_at IS NULL FOR UPDATE",
          [pelatihanId]
        );
        if (lap.rows[0]?.status_verifikasi === "TERVERIFIKASI") {
          throw new ConflictError("Peserta pada laporan TERVERIFIKASI tidak dapat diubah");
        }
        const nikEnc = body.nik ? encryptSensitive(body.nik) : null;
        const nikHash = body.nik ? blindIndex(body.nik) : null;
        if (nikHash) {
          const dup = await client.query<{ id: string }>(
            "SELECT id FROM pelatihan_peserta WHERE pelatihan_id = $1 AND nik_hash = $2 AND id <> $3 AND deleted_at IS NULL LIMIT 1",
            [pelatihanId, nikHash, body.peserta_id]
          );
          if (dup.rowCount && dup.rowCount > 0) {
            throw new ConflictError("Peserta dengan NIK tersebut sudah terdaftar pada pelatihan ini");
          }
        }
        const upd = await client.query(
          `UPDATE pelatihan_peserta
           SET nama = COALESCE($1, nama),
               jenis_kelamin = COALESCE($2, jenis_kelamin),
               nik_encrypted = COALESCE($3, nik_encrypted),
               nik_hash = COALESCE($4, nik_hash)
           WHERE id = $5 AND pelatihan_id = $6 AND deleted_at IS NULL
           RETURNING id`,
          [body.nama ?? null, body.jenis_kelamin ?? null, nikEnc, nikHash, body.peserta_id, pelatihanId]
        );
        if (upd.rowCount === 0) throw new NotFoundError("Peserta pelatihan tidak ditemukan");
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_PESERTA_PELATIHAN",
          entitas: "pelatihan_peserta",
          entitasId: body.peserta_id,
          nilaiBaru: { nama: body.nama, jenis_kelamin: body.jenis_kelamin },
          ip,
        });
        return { id: body.peserta_id };
      }
    );
    return ok(res);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const pelatihanId = uuidSchema.parse(params.id);
    const url = new URL(req.url);
    const pesertaId = uuidSchema.parse(url.searchParams.get("peserta_id"));
    const petugasId = getPetugasIdFromReq(req);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const pelCheck = await client.query<{ id: string }>(
          "SELECT id FROM pelatihan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [pelatihanId]
        );
        if (pelCheck.rowCount === 0) throw new NotFoundError("Pelatihan tidak ditemukan");
        const lap = await client.query<{ status_verifikasi: string | null }>(
          "SELECT status_verifikasi FROM laporan_pelatihan WHERE pelatihan_id = $1 AND deleted_at IS NULL FOR UPDATE",
          [pelatihanId]
        );
        if (lap.rows[0]?.status_verifikasi === "TERVERIFIKASI") {
          throw new ConflictError("Peserta pada laporan TERVERIFIKASI tidak dapat dihapus");
        }
        const del = await client.query(
          `UPDATE pelatihan_peserta SET deleted_at = NOW()
           WHERE id = $1 AND pelatihan_id = $2 AND deleted_at IS NULL
           RETURNING id`,
          [pesertaId, pelatihanId]
        );
        if (del.rowCount === 0) throw new NotFoundError("Peserta pelatihan tidak ditemukan");
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "DELETE_PESERTA_PELATIHAN",
          entitas: "pelatihan_peserta",
          entitasId: pesertaId,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);

import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { stripDangerousKeys } from "@/lib/validation";

const updateSchema = z.object({
  judul: z.string().trim().min(3).optional(),
  sumber_lampiran: z.string().trim().min(2).optional(),
  status_verifikasi_definisi: z.enum(["UNVERIFIED", "OK"]).optional(),
  sasaran: z
    .array(
      z.object({
        jenis_pemohon: z.enum(["BUJK", "RANTAI_PASOK", "PENGGUNA_JASA_PPK", "PEMILIK_BANGUNAN"]),
        wajib: z.boolean().default(true),
      })
    )
    .optional(),
  fields: z
    .array(
      z.object({
        kunci: z.string().trim().min(1),
        label: z.string().trim().min(1),
        tipe: z.enum(["TEXT", "NUMBER", "DATE", "BOOLEAN", "SELECT", "TEXTAREA", "TABLE"]),
        wajib: z.boolean().default(false),
        urutan: z.coerce.number().int().min(1),
        opsi: z.unknown().optional(),
      })
    )
    .optional(),
  butir: z
    .array(
      z.object({
        kode_butir: z.string().trim().min(1),
        uraian_butir: z.string().trim().min(2),
        bobot_skor: z.coerce.number().min(0).default(1),
        urutan: z.coerce.number().int().min(1),
      })
    )
    .optional(),
  petugas_id: z.string().uuid().optional(),
});

/**
 * FR-ADM-05: Konfigurasi definisi simak dinamis (untuk melengkapi 14 simak pada Milestone 0).
 */
export const PUT = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = updateSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query(
          "SELECT id FROM simak_definisi WHERE id = $1",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Definisi simak tidak ditemukan");

        await client.query(
          `UPDATE simak_definisi
           SET judul = COALESCE($1, judul),
               sumber_lampiran = COALESCE($2, sumber_lampiran),
               status_verifikasi_definisi = COALESCE($3, status_verifikasi_definisi),
               updated_at = NOW()
           WHERE id = $4`,
          [
            body.judul ?? null,
            body.sumber_lampiran ?? null,
            body.status_verifikasi_definisi ?? null,
            params.id,
          ]
        );

        if (body.sasaran) {
          await client.query(
            "DELETE FROM simak_definisi_sasaran WHERE simak_definisi_id = $1",
            [params.id]
          );
          for (const sr of body.sasaran) {
            await client.query(
              `INSERT INTO simak_definisi_sasaran (simak_definisi_id, jenis_pemohon, wajib)
               VALUES ($1, $2, $3)`,
              [params.id, sr.jenis_pemohon, sr.wajib]
            );
          }
        }

        if (body.fields) {
          await client.query(
            "DELETE FROM simak_field WHERE simak_definisi_id = $1",
            [params.id]
          );
          for (const f of body.fields) {
            await client.query(
              `INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [
                params.id,
                f.kunci,
                f.label,
                f.tipe,
                f.wajib,
                f.urutan,
                f.opsi ? JSON.stringify(stripDangerousKeys(f.opsi)) : null,
              ]
            );
          }
        }

        if (body.butir) {
          for (const b of body.butir) {
            await client.query(
              `INSERT INTO simak_butir (simak_definisi_id, kode_butir, uraian_butir, bobot_skor, urutan)
               VALUES ($1, $2, $3, $4, $5)
               ON CONFLICT (simak_definisi_id, kode_butir) DO UPDATE
               SET uraian_butir = EXCLUDED.uraian_butir,
                   bobot_skor = EXCLUDED.bobot_skor,
                   urutan = EXCLUDED.urutan`,
              [params.id, b.kode_butir, b.uraian_butir, b.bobot_skor, b.urutan]
            );
          }

          const submittedCodes = body.butir.map((b) => b.kode_butir);
          const referenced = await client.query<{ kode_butir: string }>(
            `SELECT sb.kode_butir
             FROM simak_butir sb
             WHERE sb.simak_definisi_id = $1
               AND NOT (sb.kode_butir = ANY($2::text[]))
               AND EXISTS (
                 SELECT 1 FROM simak_penilaian sp WHERE sp.simak_butir_id = sb.id
               )`,
            [params.id, submittedCodes]
          );
          if (referenced.rowCount && referenced.rowCount > 0) {
            throw new ConflictError(
              `Butir (${referenced.rows.map((r) => r.kode_butir).join(", ")}) sudah digunakan pada penilaian sehingga tidak dapat dihapus`
            );
          }

          await client.query(
            `DELETE FROM simak_butir
             WHERE simak_definisi_id = $1
               AND NOT (kode_butir = ANY($2::text[]))`,
            [params.id, submittedCodes]
          );
        }

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_SIMAK_DEFINISI",
          entitas: "simak_definisi",
          entitasId: params.id,
          nilaiBaru: body,
          ip,
        });

        return { id: params.id };
      }
    );
    return ok(res);
  }
);

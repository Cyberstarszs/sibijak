import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { normalizeDigitsId } from "@/lib/registration-validation";
import { computeAutomaticKewenangan, paginationSchema, parseOptionalYearParam, uuidSchema } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const url = new URL(req.url);
  const { page, pageSize, search } = paginationSchema.parse(
    Object.fromEntries(url.searchParams)
  );
  const tahunNum = parseOptionalYearParam(url.searchParams.get("tahun"));
  const statusFilter = url.searchParams.get("status") || null;
  const sumberDanaRaw = url.searchParams.get("sumber_dana_id");
  const sumberDanaFilter = sumberDanaRaw ? uuidSchema.parse(sumberDanaRaw) : null;
  const jenisKontrakRaw = url.searchParams.get("jenis_kontrak_id");
  const jenisKontrakFilter = jenisKontrakRaw ? uuidSchema.parse(jenisKontrakRaw) : null;
  const karakterFilter = url.searchParams.get("karakteristik") || null;

  const data = await withTx(
    {
      role: session.role,
      userId: session.userId,
      pemohonId: session.pemohonId,
    },
    async (client) => {
      const offset = (page - 1) * pageSize;
      const summary = await client.query(
        `SELECT COUNT(*)::int AS total_paket,
                COALESCE(SUM(nilai_kontrak), 0)::text AS total_nilai_kontrak
         FROM paket_pekerjaan
         WHERE deleted_at IS NULL
           AND ($1::int IS NULL OR tahun = $1 OR ($1 BETWEEN tahun_mulai AND tahun_selesai))
           AND ($2::text IS NULL OR status_verifikasi = $2)
           AND ($3::uuid IS NULL OR sumber_dana_id = $3)
           AND ($4::uuid IS NULL OR jenis_kontrak_id = $4)
           AND ($5::text IS NULL OR karakteristik = $5)`,
        [tahunNum, statusFilter, sumberDanaFilter, jenisKontrakFilter, karakterFilter]
      );
      const items = await client.query(
        `SELECT pk.*, o.dalam_kewenangan, sd.nama AS sumber_dana_nama,
                jk.nama AS jenis_kontrak_nama, pem.nama AS penyedia_nama, pem.nib AS penyedia_nib
         FROM paket_pekerjaan pk
         JOIN objek o ON o.id = pk.objek_id AND o.deleted_at IS NULL
         JOIN master_sumber_dana sd ON sd.id = pk.sumber_dana_id
         JOIN master_jenis_kontrak jk ON jk.id = pk.jenis_kontrak_id
         JOIN pemohon pem ON pem.id = pk.penyedia_pemohon_id AND pem.deleted_at IS NULL
         WHERE pk.deleted_at IS NULL
           AND ($1::int IS NULL OR pk.tahun = $1 OR ($1 BETWEEN pk.tahun_mulai AND pk.tahun_selesai))
           AND ($2::text IS NULL OR pk.nama ILIKE '%' || $2 || '%' OR pk.nomor_kontrak ILIKE '%' || $2 || '%')
           AND ($3::text IS NULL OR pk.status_verifikasi = $3)
           AND ($4::uuid IS NULL OR pk.sumber_dana_id = $4)
           AND ($5::uuid IS NULL OR pk.jenis_kontrak_id = $5)
           AND ($6::text IS NULL OR pk.karakteristik = $6)
         ORDER BY CASE WHEN pk.status_verifikasi = 'MENUNGGU_VERIFIKASI' THEN 0 ELSE 1 END, pk.tahun DESC, pk.created_at DESC
         LIMIT $7 OFFSET $8`,
        [tahunNum, search ?? null, statusFilter, sumberDanaFilter, jenisKontrakFilter, karakterFilter, pageSize, offset]
      );
      const countRes = await client.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM paket_pekerjaan pk
         WHERE pk.deleted_at IS NULL
           AND ($1::int IS NULL OR pk.tahun = $1 OR ($1 BETWEEN pk.tahun_mulai AND pk.tahun_selesai))
           AND ($2::text IS NULL OR pk.nama ILIKE '%' || $2 || '%' OR pk.nomor_kontrak ILIKE '%' || $2 || '%')
           AND ($3::text IS NULL OR pk.status_verifikasi = $3)
           AND ($4::uuid IS NULL OR pk.sumber_dana_id = $4)
           AND ($5::uuid IS NULL OR pk.jenis_kontrak_id = $5)
           AND ($6::text IS NULL OR pk.karakteristik = $6)`,
        [tahunNum, search ?? null, statusFilter, sumberDanaFilter, jenisKontrakFilter, karakterFilter]
      );
      return { kartu: summary.rows[0], items: items.rows, total: countRes.rows[0]?.total ?? 0, page, pageSize };
    }
  );
  return ok(data);
});

const createSchema = z.object({
  tahun: z.coerce.number().int().min(2000).max(2100),
  nama: z.string().trim().min(2),
  nilai_kontrak: z.coerce.number().min(0),
  progres_fisik: z.coerce.number().min(0).max(100).default(0),
  progres_keuangan: z.coerce.number().min(0).max(100).default(0),
  mulai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  selesai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sumber_dana_id: uuidSchema,
  pengguna_jasa_pemohon_id: uuidSchema.optional().nullable(),
  penyedia_pemohon_id: uuidSchema.optional(),
  penyedia_tamu: z
    .object({ nama: z.string().min(2), nib: z.string().min(5) })
    .optional(),
  jenis_kontrak_id: uuidSchema,
  karakteristik: z.enum(["TAHUN_TUNGGAL", "TAHUN_JAMAK"]).default("TAHUN_TUNGGAL"),
  nomor_kontrak: z.string().trim().min(2),
  skpd: z.string().trim().min(2),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const body = createSchema.parse(await parseJson(req));
  if (body.selesai < body.mulai) {
    throw new ValidationError("INV-05: selesai harus >= mulai");
  }
  const petugasId = getPetugasIdFromReq(req, body);
  const isAdmin = session.role === "ADMIN_DINAS";
  const initialStatus = isAdmin ? "TERVERIFIKASI" : "MENUNGGU_VERIFIKASI";

  const created = await withTx(
    {
      role: session.role,
      userId: session.userId,
      pemohonId: session.pemohonId,
    },
    async (client) => {
      const sd = await client.query<{ dalam_kewenangan_kabupaten: boolean }>(
        "SELECT dalam_kewenangan_kabupaten FROM master_sumber_dana WHERE id = $1",
        [body.sumber_dana_id]
      );
      if (sd.rowCount === 0) throw new NotFoundError("Sumber dana tidak ditemukan");

      let penyediaId = isAdmin ? body.penyedia_pemohon_id : session.pemohonId!;
      if (!penyediaId) {
        if (!body.penyedia_tamu) {
          throw new ValidationError(
            "FR-REG-03: Wajib memilih penyedia_pemohon_id atau menyertakan penyedia_tamu (nama + NIB)"
          );
        }
        const normalizedGuestNib = normalizeDigitsId(body.penyedia_tamu.nib);
        if (!/^\d{5,20}$/.test(normalizedGuestNib)) {
          throw new ValidationError("NIB penyedia tamu minimal 5 digit angka");
        }
        await client.query("SELECT pg_advisory_xact_lock(hashtext('guest_nib:' || $1))", [
          normalizedGuestNib,
        ]);
        const existingGuest = await client.query<{ id: string }>(
          "SELECT id FROM pemohon WHERE regexp_replace(nib, '[\\s-]+', '', 'g') = $1 AND deleted_at IS NULL",
          [normalizedGuestNib]
        );
        if (existingGuest.rowCount && existingGuest.rowCount > 0) {
          penyediaId = existingGuest.rows[0].id;
        } else {
          const guest = await client.query<{ id: string }>(
            `INSERT INTO pemohon (
               status_registrasi, jenis_pemohon, sub_jenis, nama, nib,
               status_verifikasi, created_by
             ) VALUES ('TAMU_BELUM_TERDAFTAR', 'BUJK', 'BADAN', $1, $2, 'DRAFT', $3)
             RETURNING id`,
            [body.penyedia_tamu.nama, normalizedGuestNib, session.userId]
          );
          penyediaId = guest.rows[0].id;
        }
      }

      const dalamKewenangan = computeAutomaticKewenangan({
        tipeObjek: "PAKET",
        sumberDanaDalamKewenangan: sd.rows[0].dalam_kewenangan_kabupaten,
      });

      const ownerObjekPemohonId = isAdmin
        ? (body.pengguna_jasa_pemohon_id ?? penyediaId)
        : session.pemohonId!;

      const obj = await client.query<{ id: string }>(
        `INSERT INTO objek (
           pemohon_id, tipe, nama, dalam_kewenangan, status_verifikasi, created_by
         ) VALUES ($1, 'PAKET', $2, $3, $4, $5)
         RETURNING id`,
        [
          ownerObjekPemohonId,
          body.nama,
          dalamKewenangan,
          initialStatus,
          session.userId,
        ]
      );

      const pk = await client.query<{ id: string }>(
        `INSERT INTO paket_pekerjaan (
           objek_id, tahun, tahun_mulai, tahun_selesai, nama, nilai_kontrak,
           progres_fisik, progres_keuangan, mulai, selesai, sumber_dana_id,
           pengguna_jasa_pemohon_id, penyedia_pemohon_id, jenis_kontrak_id,
           karakteristik, nomor_kontrak, skpd, status_verifikasi,
           diverifikasi_oleh_petugas_id, diverifikasi_at, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
         RETURNING id`,
        [
          obj.rows[0].id,
          body.tahun,
          Number(body.mulai.slice(0, 4)),
          Number(body.selesai.slice(0, 4)),
          body.nama,
          body.nilai_kontrak,
          body.progres_fisik,
          body.progres_keuangan,
          body.mulai,
          body.selesai,
          body.sumber_dana_id,
          isAdmin ? (body.pengguna_jasa_pemohon_id ?? null) : null,
          penyediaId,
          body.jenis_kontrak_id,
          body.karakteristik,
          body.nomor_kontrak,
          body.skpd,
          initialStatus,
          isAdmin ? petugasId : null,
          isAdmin ? new Date() : null,
          session.userId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: isAdmin ? "ADMIN_DINAS" : "PUBLIK",
        userId: session.userId,
        petugasId,
        aksi: "CREATE_PAKET_PEKERJAAN",
        entitas: "paket_pekerjaan",
        entitasId: pk.rows[0].id,
        nilaiBaru: {
          nomor_kontrak: body.nomor_kontrak,
          dalam_kewenangan: dalamKewenangan,
          status_verifikasi: initialStatus,
        },
        ip,
      });

      return {
        id: pk.rows[0].id,
        objek_id: obj.rows[0].id,
        dalam_kewenangan: dalamKewenangan,
        status_verifikasi: initialStatus,
      };
    }
  );
  return ok(created, 201);
});

import { z } from "zod";
import { DbContext, withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import {
  addWorkingDaysWib,
  evaluateDeadlinesIdempotent,
  getHolidaySet,
  toWibDateString,
} from "@/lib/deadline";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import {
  assertFilesOwnedByUser,
  assertNotFutureDateWib,
  computeAutomaticKewenangan,
  httpUrlSchema,
  rejectReasonSchema,
  stripDangerousKeys,
  uuidSchema,
} from "@/lib/validation";

export const createObjekSchema = z.object({
  pemohon_id: uuidSchema.optional().nullable(),
  tipe: z.enum(["USAHA", "PAKET", "BANGUNAN"]),
  nama: z.string().trim().min(2),
  lokasi: z.string().trim().optional().nullable(),
  koordinat: z.string().trim().optional().nullable(),
  sumber_dana_id: uuidSchema.optional().nullable(),
  submit: z.boolean().default(false),
});

export async function createObjek(
  ctx: DbContext,
  rawInput: unknown,
  petugasId: string | null | undefined,
  ip: string
) {
  const input = createObjekSchema.parse(rawInput);

  return withTx(ctx, async (client) => {
    const ownerPemohonId =
      ctx.role === "PUBLIK" ? ctx.pemohonId! : (input.pemohon_id ?? null);

    let jenisPemohon: string | null = null;
    let kualifikasiUsaha: string | null = null;
    if (ownerPemohonId) {
      const pem = await client.query<{
        jenis_pemohon: string;
        kualifikasi_usaha: string | null;
      }>(
        "SELECT jenis_pemohon, kualifikasi_usaha FROM pemohon WHERE id = $1 AND deleted_at IS NULL",
        [ownerPemohonId]
      );
      if (pem.rowCount === 0) {
        throw new NotFoundError("Pemohon pemilik objek tidak ditemukan");
      }
      jenisPemohon = pem.rows[0].jenis_pemohon;
      kualifikasiUsaha = pem.rows[0].kualifikasi_usaha;
    }

    let sumberDanaKewenangan: boolean | null = null;
    if (input.sumber_dana_id) {
      const sd = await client.query<{ dalam_kewenangan_kabupaten: boolean }>(
        "SELECT dalam_kewenangan_kabupaten FROM master_sumber_dana WHERE id = $1",
        [input.sumber_dana_id]
      );
      if (sd.rowCount === 0) {
        throw new NotFoundError("Sumber dana tidak ditemukan");
      }
      sumberDanaKewenangan = sd.rows[0].dalam_kewenangan_kabupaten;
    }

    const dalamKewenangan = computeAutomaticKewenangan({
      tipeObjek: input.tipe,
      jenisPemohon,
      kualifikasiUsaha,
      sumberDanaDalamKewenangan: sumberDanaKewenangan,
    });

    const initialStatus = !input.submit
      ? "DRAFT"
      : ctx.role === "ADMIN_DINAS"
        ? "TERVERIFIKASI"
        : "MENUNGGU_VERIFIKASI";

    const res = await client.query<{ id: string }>(
      `INSERT INTO objek (
         pemohon_id, tipe, nama, lokasi, koordinat, dalam_kewenangan,
         is_kewenangan_override, status_verifikasi, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, FALSE, $7, $8)
       RETURNING id`,
      [
        ownerPemohonId,
        input.tipe,
        input.nama,
        input.lokasi ?? null,
        input.koordinat ?? null,
        dalamKewenangan,
        initialStatus,
        ctx.userId ?? null,
      ]
    );

    const id = res.rows[0].id;
    await writeAuditLog(client, {
      aktorTipe: ctx.role === "ADMIN_DINAS" ? "ADMIN_DINAS" : "PUBLIK",
      userId: ctx.userId,
      petugasId,
      aksi: "CREATE_OBJEK",
      entitas: "objek",
      entitasId: id,
      nilaiBaru: {
        tipe: input.tipe,
        dalam_kewenangan: dalamKewenangan,
        status_verifikasi: initialStatus,
      },
      ip,
    });

    return { id, dalam_kewenangan: dalamKewenangan, status_verifikasi: initialStatus };
  });
}

export async function verifyObjek(params: {
  adminUserId: string;
  petugasId: string;
  objekId: string;
  keputusan: "TERVERIFIKASI" | "DITOLAK" | "BATAL_VERIFIKASI";
  alasan?: string;
  ip: string;
}) {
  if (params.keputusan === "DITOLAK") {
    rejectReasonSchema.parse(params.alasan ?? "");
  }

  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const existing = await client.query<{ status_verifikasi: string }>(
        "SELECT status_verifikasi FROM objek WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [params.objekId]
      );
      if (existing.rowCount === 0) throw new NotFoundError("Objek tidak ditemukan");
      const currentStatus = existing.rows[0].status_verifikasi;

      if (params.keputusan === "BATAL_VERIFIKASI") {
        if (currentStatus !== "TERVERIFIKASI") {
          throw new ValidationError("Hanya objek TERVERIFIKASI yang dapat dibatalkan verifikasinya");
        }
        const inUse = await client.query<{ id: string }>(
          `SELECT id FROM rencana_objek WHERE objek_id = $1 AND deleted_at IS NULL
           UNION ALL
           SELECT id FROM permintaan_simak WHERE objek_id = $1 AND deleted_at IS NULL
           LIMIT 1`,
          [params.objekId]
        );
        if (inUse.rowCount && inUse.rowCount > 0) {
          throw new ConflictError(
            "Objek sudah terdaftar dalam rencana atau permintaan simak aktif sehingga verifikasi tidak dapat dibatalkan"
          );
        }
      } else if (currentStatus === "TERVERIFIKASI") {
        if (params.keputusan === "DITOLAK") {
          throw new ConflictError(
            "Objek sudah TERVERIFIKASI; gunakan BATAL_VERIFIKASI terlebih dahulu untuk menolak"
          );
        }
        return { id: params.objekId, status_verifikasi: "TERVERIFIKASI" };
      }

      const nextStatus =
        params.keputusan === "BATAL_VERIFIKASI" ? "MENUNGGU_VERIFIKASI" : params.keputusan;
      await client.query(
        `UPDATE objek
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
          params.objekId,
        ]
      );

      await client.query(
        `UPDATE paket_pekerjaan
         SET status_verifikasi = $1,
             alasan_tolak = $2,
             updated_at = NOW(),
             updated_by = $3,
             version = version + 1
         WHERE objek_id = $4 AND deleted_at IS NULL`,
        [
          nextStatus,
          params.keputusan === "DITOLAK" ? params.alasan!.trim() : null,
          params.adminUserId,
          params.objekId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: `VERIFIKASI_OBJEK_${params.keputusan}`,
        entitas: "objek",
        entitasId: params.objekId,
        nilaiLama: { status_verifikasi: existing.rows[0].status_verifikasi },
        nilaiBaru: { status_verifikasi: nextStatus },
        ip: params.ip,
      });

      return { id: params.objekId, status_verifikasi: nextStatus };
    }
  );
}

export async function createPermintaanSimak(params: {
  adminUserId: string;
  petugasId: string;
  rencanaId?: string | null;
  insidentalId?: string | null;
  jenisPengawasan: "RUTIN" | "INSIDENTAL";
  pemicuInsidental?: "KECELAKAAN" | "KEGAGALAN_BANGUNAN" | "SOSIAL_LINGKUNGAN" | "PENGADUAN" | "REKOMENDASI_RUTIN";
  judulInsidental?: string | null;
  objekId?: string | null;
  namaObjek?: string | null;
  simakDefinisiId: string;
  sasaranPeran: "PEMILIK" | "PPK" | "PENYEDIA_BUJK";
  kirimKePortal?: boolean;
  tanggalKirim?: Date;
  ip: string;
}) {
  if (params.jenisPengawasan === "RUTIN" && params.objekId && !params.rencanaId) {
    throw new ValidationError("Permintaan pengawasan RUTIN wajib memilih Rencana Kerja");
  }

  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      let resolvedObjekId: string;
      let resolvedObjekNama: string;

      const defRes = await client.query<{ kode: string; jenis_tertib: string }>(
        "SELECT kode, jenis_tertib FROM simak_definisi WHERE id = $1",
        [params.simakDefinisiId]
      );
      if (defRes.rowCount === 0) {
        throw new NotFoundError("Definisi Simak tidak ditemukan");
      }

      if (params.objekId) {
        const obj = await client.query<{
          id: string;
          nama: string;
          pemohon_id: string | null;
          status_verifikasi: string;
          dalam_kewenangan: boolean;
        }>(
          "SELECT id, nama, pemohon_id, status_verifikasi, dalam_kewenangan FROM objek WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
          [params.objekId]
        );
        if (obj.rowCount === 0) throw new NotFoundError("Objek tidak ditemukan");
        if (obj.rows[0].status_verifikasi !== "TERVERIFIKASI") {
          throw new ValidationError("Objek pengawasan harus berstatus TERVERIFIKASI (INV-08)");
        }
        if (!obj.rows[0].dalam_kewenangan) {
          throw new ValidationError("Objek pengawasan di luar kewenangan (INV-08)");
        }
        resolvedObjekId = obj.rows[0].id;
        resolvedObjekNama = obj.rows[0].nama;
      } else {
        const tipeObjek =
          defRes.rows[0].jenis_tertib === "PENYELENGGARAAN"
            ? "PAKET"
            : defRes.rows[0].jenis_tertib === "PEMANFAATAN"
              ? "BANGUNAN"
              : "USAHA";
        const namaBaru = params.namaObjek?.trim() || `Objek Simak ${defRes.rows[0].kode}`;
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
          `auto_objek:${tipeObjek}:${namaBaru.toLowerCase()}`,
        ]);
        const existingObj = await client.query<{ id: string; nama: string }>(
          `SELECT id, nama FROM objek
           WHERE deleted_at IS NULL AND tipe = $1 AND LOWER(nama) = LOWER($2) AND status_verifikasi = 'TERVERIFIKASI'
           ORDER BY created_at DESC LIMIT 1`,
          [tipeObjek, namaBaru]
        );
        if (existingObj.rowCount && existingObj.rows[0]) {
          resolvedObjekId = existingObj.rows[0].id;
          resolvedObjekNama = existingObj.rows[0].nama;
        } else {
          const insObj = await client.query<{ id: string; nama: string }>(
            `INSERT INTO objek (tipe, nama, dalam_kewenangan, status_verifikasi, created_by)
             VALUES ($1, $2, TRUE, 'TERVERIFIKASI', $3)
             RETURNING id, nama`,
            [tipeObjek, namaBaru, params.adminUserId]
          );
          resolvedObjekId = insObj.rows[0].id;
          resolvedObjekNama = insObj.rows[0].nama;
        }
      }

      let resolvedRencanaId: string | null = params.rencanaId ?? null;
      let resolvedInsidentalId: string | null = params.insidentalId ?? null;

      if (params.jenisPengawasan === "RUTIN" && params.rencanaId) {
        const renCheck = await client.query<{ status: string; jenis_tertib: string }>(
          "SELECT status, jenis_tertib FROM rencana WHERE id = $1 AND deleted_at IS NULL",
          [params.rencanaId]
        );
        if (renCheck.rowCount === 0) {
          throw new NotFoundError("Rencana pengawasan tidak ditemukan");
        }
        if (renCheck.rows[0].status !== "AKTIF_DISAHKAN") {
          throw new ConflictError(
            `Permintaan Simak rutin hanya dapat dibuat untuk rencana berstatus AKTIF_DISAHKAN (saat ini: ${renCheck.rows[0].status})`
          );
        }
        if (renCheck.rows[0].jenis_tertib !== defRes.rows[0].jenis_tertib) {
          throw new ValidationError(
            `Kode Simak (${defRes.rows[0].jenis_tertib}) tidak sesuai dengan jenis tertib rencana (${renCheck.rows[0].jenis_tertib})`
          );
        }
        if (params.objekId) {
          const mapped = await client.query<{ id: string }>(
            "SELECT id FROM rencana_objek WHERE rencana_id = $1 AND objek_id = $2 AND deleted_at IS NULL LIMIT 1",
            [params.rencanaId, resolvedObjekId]
          );
          if (mapped.rowCount === 0) {
            throw new ValidationError(
              "Objek belum dipetakan ke rencana pengawasan yang dipilih"
            );
          }
        }
      }

      if (params.jenisPengawasan === "INSIDENTAL") {
        resolvedRencanaId = null;
        if (!resolvedInsidentalId) {
          const insRes = await client.query<{ id: string }>(
            `INSERT INTO insidental (pemicu, objek_id, judul, status, created_by)
             VALUES ($1, $2, $3, 'TERBUKA', $4)
             RETURNING id`,
            [
              params.pemicuInsidental ?? "REKOMENDASI_RUTIN",
              resolvedObjekId,
              params.judulInsidental?.trim() || `Pengawasan Insidental: ${resolvedObjekNama}`,
              params.adminUserId,
            ]
          );
          resolvedInsidentalId = insRes.rows[0].id;
        }
      } else {
        resolvedInsidentalId = null;
      }

      const holidays = await getHolidaySet(client);
      const sendDate = params.tanggalKirim ?? new Date();
      const tenggat = addWorkingDaysWib(sendDate, 14, holidays);

      const res = await client.query<{ id: string }>(
        `INSERT INTO permintaan_simak (
           rencana_id, insidental_id, jenis_pengawasan, objek_id,
           simak_definisi_id, sasaran_peran, tanggal_kirim, tenggat,
           status, dibuat_oleh_petugas_id, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'DIMINTA', $9, $10)
         RETURNING id`,
        [
          resolvedRencanaId,
          resolvedInsidentalId,
          params.jenisPengawasan,
          resolvedObjekId,
          params.simakDefinisiId,
          params.sasaranPeran,
          sendDate,
          tenggat,
          params.petugasId,
          params.adminUserId,
        ]
      );

      const id = res.rows[0].id;

      // Notifikasi in-app untuk pihak sasaran
      const targetUser = await client.query<{ user_id: string | null }>(
        `SELECT u.id AS user_id
         FROM objek o
         LEFT JOIN paket_pekerjaan pk ON pk.objek_id = o.id AND pk.deleted_at IS NULL
         JOIN pemohon pem ON pem.id = CASE
           WHEN $2 = 'PPK' THEN COALESCE(pk.pengguna_jasa_pemohon_id, o.pemohon_id)
           WHEN $2 = 'PENYEDIA_BUJK' THEN COALESCE(pk.penyedia_pemohon_id, CASE WHEN o.tipe = 'USAHA' THEN o.pemohon_id ELSE NULL END)
           ELSE o.pemohon_id
         END AND pem.deleted_at IS NULL
         JOIN users u ON u.id = pem.user_id AND u.deleted_at IS NULL AND u.status_akun = 'AKTIF'
         WHERE o.id = $1`,
        [resolvedObjekId, params.sasaranPeran]
      );
      if (params.kirimKePortal && !targetUser.rows[0]?.user_id) {
        throw new ValidationError(
          "Objek atau sasaran yang dipilih tidak memiliki akun Portal perusahaan aktif; gunakan Tambah Simak untuk input langsung oleh Admin"
        );
      }
      if (targetUser.rows[0]?.user_id) {
        await client.query(
          `INSERT INTO notifikasi (user_id, jenis, judul, isi, tautan)
           VALUES ($1, 'PERMINTAAN_SIMAK', 'Permintaan Pengisian Simak Baru', $2, '/portal/simak')`,
          [
            targetUser.rows[0].user_id,
            `Anda diminta mengisi daftar simak paling lambat ${toWibDateString(tenggat)}.`,
          ]
        );
      }

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "CREATE_PERMINTAAN_SIMAK",
        entitas: "permintaan_simak",
        entitasId: id,
        nilaiBaru: {
          objek_id: params.objekId,
          sasaran_peran: params.sasaranPeran,
          tenggat: tenggat.toISOString(),
        },
        ip: params.ip,
      });

      return { id, tenggat, status: "DIMINTA" };
    }
  );
}

export async function submitOrSaveSimakIsian(params: {
  ctx: DbContext;
  permintaanId: string;
  jawaban: Record<string, unknown>;
  tanggalPengawasan: string;
  submit: boolean;
  enforceRequiredFields?: boolean;
  diinputAdmin?: boolean;
  petugasId?: string | null;
  lampiran?: Array<{ file_id: string; jenis: "SURAT_PERNYATAAN" | "BUKTI" }>;
  createRevisionIfVerified?: boolean;
  ip: string;
}) {
  assertNotFutureDateWib(params.tanggalPengawasan, "Tanggal pengawasan");
  const safeJawaban = stripDangerousKeys(params.jawaban);

  await withTx({ role: "SYSTEM", userId: params.ctx.userId }, async (sysClient) => {
    await evaluateDeadlinesIdempotent(sysClient);
  });

  return withTx(params.ctx, async (client) => {
    const tableFileIds: string[] = [];
    for (const val of Object.values(params.jawaban ?? {})) {
      if (!Array.isArray(val)) continue;
      for (const row of val) {
        if (!row || typeof row !== "object") continue;
        for (const cell of Object.values(row as Record<string, unknown>)) {
          if (cell && typeof cell === "object" && "file_id" in cell) {
            const fid = String((cell as { file_id?: unknown }).file_id ?? "").trim();
            if (fid) {
              if (!uuidSchema.safeParse(fid).success) {
                throw new ValidationError("ID file pada tabel tidak valid");
              }
              tableFileIds.push(fid);
            }
          }
        }
      }
    }
    const allFileIds = [
      ...(params.lampiran?.map((l) => l.file_id) ?? []),
      ...tableFileIds,
    ];
    if (params.ctx.role === "PUBLIK" && params.ctx.userId && allFileIds.length) {
      await assertFilesOwnedByUser(client, allFileIds, params.ctx.userId);
    }

    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      params.permintaanId,
    ]);

    const reqRes = await client.query<{
      id: string;
      status: string;
      sasaran_peran: string;
      objek_id: string;
      simak_definisi_id: string;
    }>(
      "SELECT id, status, sasaran_peran, objek_id, simak_definisi_id FROM permintaan_simak WHERE id = $1 AND deleted_at IS NULL",
      [params.permintaanId]
    );
    if (reqRes.rowCount === 0) {
      throw new NotFoundError("Permintaan simak tidak ditemukan");
    }
    const curPermintaan = reqRes.rows[0];
    if (
      params.ctx.role === "PUBLIK" &&
      (curPermintaan.status === "TIDAK_MENYAMPAIKAN" ||
        curPermintaan.status === "LEWAT_TENGGAT_PERBAIKAN")
    ) {
      throw new ForbiddenError(
        `Tenggat waktu penyampaian Simak telah berakhir (${curPermintaan.status})`
      );
    }

    if (params.enforceRequiredFields) {
      const fieldsRes = await client.query<{
        kunci: string;
        label: string;
        tipe: string;
        wajib: boolean;
        opsi: unknown;
      }>(
        `SELECT kunci, label, tipe, wajib, opsi
         FROM simak_field
         WHERE simak_definisi_id = $1
         ORDER BY urutan ASC`,
        [curPermintaan.simak_definisi_id]
      );
      for (const f of fieldsRes.rows) {
        const val = safeJawaban[f.kunci];
        if (f.tipe === "TABLE") {
          const rows = Array.isArray(val) ? (val as Array<Record<string, unknown>>) : [];
          if (params.submit && f.wajib && rows.length === 0) {
            throw new ValidationError(`Tabel "${f.label}" minimal harus memiliki 1 baris`);
          }
          const cols =
            f.opsi && typeof f.opsi === "object" && Array.isArray((f.opsi as { columns?: unknown }).columns)
              ? ((f.opsi as { columns: Array<{ kunci: string; label: string; tipe?: string; wajib?: boolean }> }).columns)
              : [];
          for (let i = 0; i < rows.length; i++) {
            for (const col of cols) {
              const cellVal = rows[i]?.[col.kunci];
              if (col.tipe === "FILE_OR_LINK") {
                const fileId =
                  cellVal && typeof cellVal === "object"
                    ? String((cellVal as { file_id?: unknown }).file_id ?? "").trim()
                    : "";
                const link =
                  cellVal && typeof cellVal === "object"
                    ? String((cellVal as { tautan?: unknown }).tautan ?? "").trim()
                    : typeof cellVal === "string"
                      ? cellVal.trim()
                      : "";
                if (link && !httpUrlSchema.safeParse(link).success) {
                  throw new ValidationError(
                    `Tautan pada baris ${i + 1} (${col.label}) harus berupa URL http:// atau https:// yang valid`
                  );
                }
                if (params.submit && col.wajib && !fileId && !link) {
                  throw new ValidationError(
                    `Kolom "${col.label}" pada baris ${i + 1} (${f.label}) belum diisi`
                  );
                }
                continue;
              }
              if (params.submit && col.wajib && (cellVal === undefined || cellVal === null || String(cellVal).trim().length === 0)) {
                throw new ValidationError(
                  `Kolom "${col.label}" pada baris ${i + 1} (${f.label}) belum diisi`
                );
              }
            }
          }
          continue;
        }
        if (!params.submit || !f.wajib) continue;
        const validVal =
          f.tipe === "BOOLEAN"
            ? typeof val === "boolean"
            : val !== undefined && val !== null && String(val).trim().length > 0;
        if (!validVal) {
          throw new ValidationError(`Kolom wajib "${f.label}" belum diisi`);
        }
      }
    }

    const latestRes = await client.query<{
      id: string;
      versi: number;
      status_verifikasi: string;
      is_versi_aktif: boolean;
    }>(
      `SELECT id, versi, status_verifikasi, is_versi_aktif
       FROM simak_isian
       WHERE permintaan_id = $1 AND deleted_at IS NULL
       ORDER BY versi DESC
       LIMIT 1`,
      [params.permintaanId]
    );

    const latest = latestRes.rows[0];
    let isianId: string;
    let versi = 1;
    const nextStatus = params.submit ? "MENUNGGU_VERIFIKASI" : "DRAFT";

    if (latest && latest.status_verifikasi === "TERVERIFIKASI") {
      if (params.ctx.role !== "ADMIN_DINAS") {
        throw new ForbiddenError(
          "INV-02: Simak TERVERIFIKASI terkunci dan hanya dapat dibuka revisi oleh Admin Dinas"
        );
      }
      if (!params.createRevisionIfVerified) {
        throw new ConflictError(
          "INV-02: Simak TERVERIFIKASI terkunci dan tidak dapat ditimpa; gunakan mode revisi untuk membuat versi baru"
        );
      }
      versi = latest.versi + 1;
      const activateNew = params.submit;
      if (activateNew) {
        await client.query(
          "UPDATE simak_isian SET is_versi_aktif = FALSE WHERE permintaan_id = $1 AND deleted_at IS NULL",
          [params.permintaanId]
        );
      }
      const ins = await client.query<{ id: string }>(
        `INSERT INTO simak_isian (
           permintaan_id, versi, is_versi_aktif, tanggal_pengawasan, jawaban,
           status_verifikasi, diinput_admin, diinput_oleh_petugas_id, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          params.permintaanId,
          versi,
          activateNew,
          params.tanggalPengawasan,
          JSON.stringify(safeJawaban),
          nextStatus,
          Boolean(params.diinputAdmin),
          params.diinputAdmin ? (params.petugasId ?? null) : null,
          params.ctx.userId ?? null,
        ]
      );
      isianId = ins.rows[0].id;
    } else if (latest && (latest.status_verifikasi === "DRAFT" || latest.status_verifikasi === "DITOLAK")) {
      isianId = latest.id;
      versi = latest.versi;
      const promoteActive = params.submit && !latest.is_versi_aktif;
      if (promoteActive) {
        await client.query(
          "UPDATE simak_isian SET is_versi_aktif = FALSE WHERE permintaan_id = $1 AND deleted_at IS NULL AND id <> $2",
          [params.permintaanId, isianId]
        );
      }
      await client.query(
        `UPDATE simak_isian
         SET tanggal_pengawasan = $1,
             jawaban = $2,
             status_verifikasi = $3,
             alasan_tolak = CASE WHEN $7 THEN NULL ELSE alasan_tolak END,
             is_versi_aktif = CASE WHEN $4 THEN TRUE ELSE is_versi_aktif END,
             updated_at = NOW(),
             updated_by = $5,
             version = version + 1
         WHERE id = $6`,
        [
          params.tanggalPengawasan,
          JSON.stringify(safeJawaban),
          nextStatus,
          promoteActive,
          params.ctx.userId ?? null,
          isianId,
          params.submit,
        ]
      );
    } else if (latest && latest.status_verifikasi === "MENUNGGU_VERIFIKASI") {
      throw new ConflictError("Isian simak sedang menunggu verifikasi admin");
    } else {
      const ins = await client.query<{ id: string }>(
        `INSERT INTO simak_isian (
           permintaan_id, versi, is_versi_aktif, tanggal_pengawasan, jawaban,
           status_verifikasi, diinput_admin, diinput_oleh_petugas_id, created_by
         ) VALUES ($1, 1, TRUE, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [
          params.permintaanId,
          params.tanggalPengawasan,
          JSON.stringify(safeJawaban),
          nextStatus,
          Boolean(params.diinputAdmin),
          params.diinputAdmin ? (params.petugasId ?? null) : null,
          params.ctx.userId ?? null,
        ]
      );
      isianId = ins.rows[0].id;
    }

    if (params.lampiran !== undefined) {
      await client.query(
        "UPDATE simak_lampiran SET deleted_at = NOW() WHERE simak_isian_id = $1 AND deleted_at IS NULL",
        [isianId]
      );
      const seen = new Set<string>();
      for (const l of params.lampiran) {
        const key = `${l.file_id}:${l.jenis}`;
        if (seen.has(key)) continue;
        seen.add(key);
        await client.query(
          `INSERT INTO simak_lampiran (simak_isian_id, file_id, jenis)
           VALUES ($1, $2, $3)`,
          [isianId, l.file_id, l.jenis]
        );
      }
    }

    if (params.submit && reqRes.rows[0].status === "DIMINTA") {
      await client.query("SELECT fn_mark_permintaan_disampaikan($1)", [
        params.permintaanId,
      ]);
    } else if (
      params.submit &&
      params.createRevisionIfVerified &&
      reqRes.rows[0].status !== "DIMINTA"
    ) {
      await client.query(
        "UPDATE permintaan_simak SET status = 'DISAMPAIKAN', updated_at = NOW(), version = version + 1 WHERE id = $1 AND deleted_at IS NULL",
        [params.permintaanId]
      );
    }

    await writeAuditLog(client, {
      aktorTipe: params.ctx.role === "ADMIN_DINAS" ? "ADMIN_DINAS" : "PUBLIK",
      userId: params.ctx.userId,
      petugasId: params.petugasId,
      aksi: params.submit ? "SUBMIT_SIMAK_ISIAN" : "SAVE_SIMAK_ISIAN_DRAFT",
      entitas: "simak_isian",
      entitasId: isianId,
      nilaiBaru: {
        permintaan_id: params.permintaanId,
        versi,
        status_verifikasi: nextStatus,
      },
      ip: params.ip,
    });

    return { id: isianId, versi, status_verifikasi: nextStatus };
  });
}

export async function verifySimakIsian(params: {
  adminUserId: string;
  petugasId: string;
  isianId: string;
  keputusan: "TERVERIFIKASI" | "DITOLAK" | "BATAL_VERIFIKASI";
  alasan?: string;
  kesimpulan?: string;
  penilaian?: Array<{
    simak_butir_id: string;
    hasil: "SESUAI" | "TIDAK" | "NA";
    temuan?: string | null;
    skor: number;
  }>;
  verifikasiAt?: Date;
  ip: string;
}) {
  if (!uuidSchema.safeParse(params.petugasId).success) {
    throw new ValidationError(
      "INV-16: Tindakan admin wajib memilih petugas yang menandatangani/memverifikasi"
    );
  }
  if (params.keputusan === "DITOLAK" || params.keputusan === "BATAL_VERIFIKASI") {
    rejectReasonSchema.parse(params.alasan ?? "");
  }

  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const existing = await client.query<{
        id: string;
        permintaan_id: string;
        status_verifikasi: string;
        is_versi_aktif: boolean;
      }>(
        "SELECT id, permintaan_id, status_verifikasi, is_versi_aktif FROM simak_isian WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [params.isianId]
      );
      if (existing.rowCount === 0) {
        throw new NotFoundError("Isian simak tidak ditemukan");
      }
      const row = existing.rows[0];

      if (params.keputusan === "BATAL_VERIFIKASI") {
        if (row.status_verifikasi !== "TERVERIFIKASI") {
          throw new ValidationError("Hanya data TERVERIFIKASI yang dapat dibatalkan verifikasinya");
        }
        const rekRef = await client.query(
          "SELECT 1 FROM rekomendasi WHERE simak_isian_id = $1 AND deleted_at IS NULL LIMIT 1",
          [params.isianId]
        );
        if (rekRef.rowCount && rekRef.rowCount > 0) {
          throw new ConflictError(
            "INV-11: Tidak dapat membatalkan verifikasi karena sudah ada rekomendasi yang merujuk isian ini"
          );
        }
        await client.query(
          `UPDATE simak_isian
           SET status_verifikasi = 'DRAFT',
               alasan_tolak = $1,
               tenggat_perbaikan = NULL,
               diverifikasi_oleh_petugas_id = NULL,
               diverifikasi_at = NULL,
               updated_at = NOW(),
               updated_by = $2,
               version = version + 1
           WHERE id = $3`,
          [params.alasan!.trim(), params.adminUserId, params.isianId]
        );
        await client.query(
          `UPDATE permintaan_simak
           SET status = 'DISAMPAIKAN', updated_at = NOW(), version = version + 1
           WHERE id = $1 AND deleted_at IS NULL AND $2::boolean = TRUE`,
          [row.permintaan_id, row.is_versi_aktif]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: params.adminUserId,
          petugasId: params.petugasId,
          aksi: "BATAL_VERIFIKASI_SIMAK",
          entitas: "simak_isian",
          entitasId: params.isianId,
          nilaiLama: { status_verifikasi: "TERVERIFIKASI" },
          nilaiBaru: { status_verifikasi: "DRAFT", alasan: params.alasan },
          ip: params.ip,
        });
        return { id: params.isianId, status_verifikasi: "DRAFT" };
      }

      if (row.status_verifikasi !== "MENUNGGU_VERIFIKASI") {
        throw new ValidationError(
          `Hanya isian berstatus MENUNGGU_VERIFIKASI yang dapat diverifikasi/ditolak (status saat ini: ${row.status_verifikasi})`
        );
      }

      let skorTotal: number | null = null;
      if (params.penilaian?.length) {
        const butirIds = Array.from(new Set(params.penilaian.map((p) => p.simak_butir_id)));
        const validButir = await client.query<{ id: string }>(
          `SELECT sb.id
           FROM simak_butir sb
           JOIN permintaan_simak ps ON ps.simak_definisi_id = sb.simak_definisi_id
           WHERE ps.id = $1 AND sb.id = ANY($2::uuid[])`,
          [row.permintaan_id, butirIds]
        );
        if ((validButir.rowCount ?? 0) !== butirIds.length) {
          throw new ValidationError("Butir penilaian tidak sesuai dengan definisi Simak permintaan ini");
        }
        for (const item of params.penilaian) {
          await client.query(
            `INSERT INTO simak_penilaian (simak_isian_id, simak_butir_id, hasil, temuan, skor)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (simak_isian_id, simak_butir_id)
             DO UPDATE SET hasil = EXCLUDED.hasil, temuan = EXCLUDED.temuan, skor = EXCLUDED.skor, updated_at = NOW()`,
            [params.isianId, item.simak_butir_id, item.hasil, item.temuan ?? null, item.skor]
          );
        }
        const sumRes = await client.query<{ total: string }>(
          "SELECT COALESCE(SUM(skor), 0)::text AS total FROM simak_penilaian WHERE simak_isian_id = $1",
          [params.isianId]
        );
        skorTotal = Number(sumRes.rows[0]?.total ?? 0);
      }

      if (params.keputusan === "TERVERIFIKASI") {
        const now = params.verifikasiAt ?? new Date();
        await client.query(
          `UPDATE simak_isian
           SET status_verifikasi = 'TERVERIFIKASI',
               alasan_tolak = NULL,
               tenggat_perbaikan = NULL,
               skor_total = COALESCE($1, skor_total),
               kesimpulan = COALESCE($2, kesimpulan),
               diverifikasi_oleh_petugas_id = $3,
               diverifikasi_at = $4,
               updated_at = NOW(),
               updated_by = $5,
               version = version + 1
           WHERE id = $6`,
          [
            skorTotal,
            params.kesimpulan ?? null,
            params.petugasId,
            now,
            params.adminUserId,
            params.isianId,
          ]
        );
        await client.query(
          `UPDATE permintaan_simak
           SET status = 'TERVERIFIKASI', updated_at = NOW(), version = version + 1
           WHERE id = $1 AND deleted_at IS NULL AND $2::boolean = TRUE`,
          [row.permintaan_id, row.is_versi_aktif]
        );
      } else {
        const holidays = await getHolidaySet(client);
        const now = params.verifikasiAt ?? new Date();
        const tenggatPerbaikan = addWorkingDaysWib(now, 5, holidays);
        await client.query(
          `UPDATE simak_isian
           SET status_verifikasi = 'DITOLAK',
               alasan_tolak = $1,
               tenggat_perbaikan = $2,
               skor_total = COALESCE($3, skor_total),
               kesimpulan = COALESCE($4, kesimpulan),
               diverifikasi_oleh_petugas_id = $5,
               diverifikasi_at = $6,
               updated_at = NOW(),
               updated_by = $7,
               version = version + 1
           WHERE id = $8`,
          [
            params.alasan!.trim(),
            tenggatPerbaikan,
            skorTotal,
            params.kesimpulan ?? null,
            params.petugasId,
            now,
            params.adminUserId,
            params.isianId,
          ]
        );
      }

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: `VERIFIKASI_SIMAK_${params.keputusan}`,
        entitas: "simak_isian",
        entitasId: params.isianId,
        nilaiLama: { status_verifikasi: row.status_verifikasi },
        nilaiBaru: { status_verifikasi: params.keputusan },
        ip: params.ip,
      });

      return { id: params.isianId, status_verifikasi: params.keputusan };
    }
  );
}

export async function createRekomendasi(params: {
  adminUserId: string;
  petugasId: string;
  simakIsianId: string;
  uraian: string;
  tindakan: string;
  tenggat: Date;
  sampaikanSekarang?: boolean;
  ip: string;
}) {
  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const isian = await client.query<{
        status_verifikasi: string;
        objek_id: string;
      }>(
        `SELECT si.status_verifikasi, ps.objek_id
         FROM simak_isian si
         JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL
         JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL
         WHERE si.id = $1 AND si.deleted_at IS NULL
         FOR SHARE OF si`,
        [params.simakIsianId]
      );
      if (isian.rowCount === 0) {
        throw new NotFoundError("Isian simak tidak ditemukan");
      }
      if (isian.rows[0].status_verifikasi !== "TERVERIFIKASI") {
        throw new ValidationError(
          "INV-11: Rekomendasi hanya dapat dibuat atas simak berstatus TERVERIFIKASI"
        );
      }

      const status = params.sampaikanSekarang ? "MENUNGGU_TINDAK_LANJUT" : "DRAFT";
      const res = await client.query<{ id: string }>(
        `INSERT INTO rekomendasi (
           simak_isian_id, objek_id, uraian, tindakan, tenggat, status, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [
          params.simakIsianId,
          isian.rows[0].objek_id,
          params.uraian,
          params.tindakan,
          params.tenggat,
          status,
          params.adminUserId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "CREATE_REKOMENDASI",
        entitas: "rekomendasi",
        entitasId: res.rows[0].id,
        nilaiBaru: { status, tenggat: params.tenggat.toISOString() },
        ip: params.ip,
      });

      return { id: res.rows[0].id, status };
    }
  );
}

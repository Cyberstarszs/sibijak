import crypto from "node:crypto";
import ExcelJS from "exceljs";
import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { verifyAndConsumeCaptcha } from "@/lib/captcha";
import { blindIndex, encryptSensitive } from "@/lib/crypto";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { env } from "@/lib/env";
import { normalizeDigitsId } from "@/lib/registration-validation";
import {
  assertNotFutureDateWib,
  computeAutomaticKewenangan,
  rejectReasonSchema,
  uuidSchema,
} from "@/lib/validation";

export const createPengaduanSchema = z.object({
  objek_id: uuidSchema.optional().nullable(),
  nama_pelapor: z.string().trim().max(150).optional().nullable(),
  kontak: z.string().trim().max(150).optional().nullable(),
  uraian: z.string().trim().min(10, "Uraian pengaduan minimal 10 karakter"),
  lampiran_file_ids: z.array(uuidSchema).max(5).optional(),
  captchaToken: z.string().optional(),
});

export async function createPengaduan(rawInput: unknown, ip: string) {
  const input = createPengaduanSchema.parse(rawInput);

  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(5).toString("hex").toUpperCase();
  const tiket = `ADU-${year}-${suffix}`;

  await withTx({ role: "SYSTEM" }, async (sysClient) => {
    await verifyAndConsumeCaptcha(sysClient, input.captchaToken, env.captchaBypassDev);
  });

  return withTx({ role: "ANONIM", ticket: tiket }, async (client) => {
    if (input.lampiran_file_ids?.length) {
      const checkRes = await client.query<{ ok: boolean }>(
        "SELECT fn_assert_anonymous_files_unowned($1::uuid[]) AS ok",
        [input.lampiran_file_ids]
      );
      if (!checkRes.rows[0]?.ok) {
        throw new ForbiddenError(
          "Lampiran berkas tidak ditemukan atau milik pengguna lain"
        );
      }
    }

    const res = await client.query<{ id: string }>(
      `INSERT INTO pengaduan (tiket, objek_id, nama_pelapor, kontak, uraian, status)
       VALUES ($1, $2, $3, $4, $5, 'DITERIMA')
       RETURNING id`,
      [
        tiket,
        input.objek_id ?? null,
        input.nama_pelapor ?? null,
        input.kontak ?? null,
        input.uraian,
      ]
    );
    const id = res.rows[0].id;

    if (input.lampiran_file_ids?.length) {
      for (const fileId of input.lampiran_file_ids) {
        await client.query(
          "INSERT INTO pengaduan_lampiran (pengaduan_id, file_id) VALUES ($1, $2)",
          [id, fileId]
        );
      }
    }

    await writeAuditLog(client, {
      aktorTipe: "ANONIM",
      aksi: "CREATE_PENGADUAN",
      entitas: "pengaduan",
      entitasId: id,
      nilaiBaru: { tiket, status: "DITERIMA" },
      ip,
    });

    return { id, tiket, status: "DITERIMA" };
  });
}

export async function validatePengaduan(params: {
  adminUserId: string;
  petugasId: string;
  pengaduanId: string;
  dapatDitindaklanjuti: boolean;
  alasan: string;
  buatInsidentalOtomatis?: boolean;
  noSkTim?: string;
  ip: string;
}) {
  rejectReasonSchema.parse(params.alasan);

  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const existing = await client.query<{
        id: string;
        tiket: string;
        objek_id: string | null;
        kontak: string | null;
        status: string;
      }>(
        "SELECT id, tiket, objek_id, kontak, status FROM pengaduan WHERE id = $1 AND deleted_at IS NULL",
        [params.pengaduanId]
      );
      if (existing.rowCount === 0) throw new NotFoundError("Pengaduan tidak ditemukan");
      const adu = existing.rows[0];

      let nextStatus = params.dapatDitindaklanjuti
        ? "DAPAT_DITINDAKLANJUTI"
        : "TIDAK_DAPAT_DITINDAKLANJUTI";
      let insidentalId: string | null = null;

      if (params.dapatDitindaklanjuti && params.buatInsidentalOtomatis) {
        const ins = await client.query<{ id: string }>(
          `INSERT INTO insidental (pemicu, referensi_id, objek_id, judul, uraian, status, no_sk_tim, created_by)
           VALUES ('PENGADUAN', $1, $2, $3, $4, 'TERBUKA', $5, $6)
           RETURNING id`,
          [
            adu.id,
            adu.objek_id,
            `Pengawasan Insidental atas Pengaduan ${adu.tiket}`,
            params.alasan,
            params.noSkTim ?? null,
            params.adminUserId,
          ]
        );
        insidentalId = ins.rows[0].id;
        nextStatus = "INSIDENTAL_DIBUAT";
      }

      const pemberitahuanNote = adu.kontak
        ? `Pemberitahuan hasil validasi dikirim/dicatat untuk kontak ${adu.kontak}`
        : "Pelapor tidak mencantumkan kontak; hasil dapat dipantau via nomor tiket";

      await client.query(
        `UPDATE pengaduan
         SET status = $1,
             hasil_validasi = $2,
             alasan = $3,
             catatan_pemberitahuan = $4,
             updated_at = NOW(),
             updated_by = $5,
             version = version + 1
         WHERE id = $6`,
        [
          nextStatus,
          params.dapatDitindaklanjuti ? "DAPAT_DITINDAKLANJUTI" : "TIDAK_DAPAT_DITINDAKLANJUTI",
          params.alasan.trim(),
          pemberitahuanNote,
          params.adminUserId,
          params.pengaduanId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "VALIDASI_PENGADUAN",
        entitas: "pengaduan",
        entitasId: params.pengaduanId,
        nilaiLama: { status: adu.status },
        nilaiBaru: {
          status: nextStatus,
          pemberitahuan: pemberitahuanNote,
          insidental_id: insidentalId,
        },
        ip: params.ip,
      });

      return {
        id: params.pengaduanId,
        status: nextStatus,
        catatan_pemberitahuan: pemberitahuanNote,
        insidental_id: insidentalId,
      };
    }
  );
}

export async function decideSanksi(params: {
  adminUserId: string;
  petugasId: string;
  sanksiId: string;
  keputusan: "DISETUJUI_BUPATI" | "DITOLAK_BUPATI" | "SELESAI" | "DICABUT";
  noKeputusanBupati?: string;
  tanggalKeputusan?: string;
  fileId?: string | null;
  ip: string;
}) {
  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const existing = await client.query<{
        id: string;
        status: string;
        no_keputusan_bupati: string | null;
        tanggal_keputusan: string | null;
      }>(
        "SELECT id, status, no_keputusan_bupati, tanggal_keputusan::text FROM sanksi WHERE id = $1 AND deleted_at IS NULL",
        [params.sanksiId]
      );
      if (existing.rowCount === 0) throw new NotFoundError("Data sanksi tidak ditemukan");
      const current = existing.rows[0];

      if (
        params.keputusan === "DISETUJUI_BUPATI" ||
        params.keputusan === "DITOLAK_BUPATI"
      ) {
        if (!params.noKeputusanBupati || !params.tanggalKeputusan) {
          throw new ValidationError(
            "INV-18: Keputusan bupati wajib mencantumkan nomor keputusan dan tanggal keputusan"
          );
        }
      } else {
        if (current.status !== "DISETUJUI_BUPATI") {
          throw new ConflictError(
            "INV-18: Hanya sanksi berstatus DISETUJUI_BUPATI yang dapat diubah menjadi SELESAI atau DICABUT"
          );
        }
      }

      await client.query(
        `UPDATE sanksi
         SET status = $1,
             no_keputusan_bupati = COALESCE($2, no_keputusan_bupati),
             tanggal_keputusan = COALESCE($3::date, tanggal_keputusan),
             file_id = COALESCE($4, file_id),
             updated_at = NOW(),
             updated_by = $5,
             version = version + 1
         WHERE id = $6`,
        [
          params.keputusan,
          params.noKeputusanBupati ?? null,
          params.tanggalKeputusan ?? null,
          params.fileId ?? null,
          params.adminUserId,
          params.sanksiId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: `UPDATE_SANKSI_${params.keputusan}`,
        entitas: "sanksi",
        entitasId: params.sanksiId,
        nilaiLama: { status: current.status },
        nilaiBaru: {
          status: params.keputusan,
          no_keputusan_bupati: params.noKeputusanBupati ?? current.no_keputusan_bupati,
        },
        ip: params.ip,
      });

      return { id: params.sanksiId, status: params.keputusan };
    }
  );
}

export async function importPaketExcel(params: {
  adminUserId: string;
  petugasId: string;
  buffer: Buffer;
  partialImport: boolean;
  ip: string;
}) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(params.buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new ValidationError("Berkas Excel tidak memiliki worksheet");

  const errors: Array<{ row: number; column: string; reason: string }> = [];
  const validRows: Array<{
    rowNum: number;
    tahun: number;
    nama: string;
    nomorKontrak: string;
    skpd: string;
    nilaiKontrak: number;
    mulai: string;
    selesai: string;
    sumberDanaKode: string;
    jenisKontrakKode: string;
    karakteristik: "TAHUN_TUNGGAL" | "TAHUN_JAMAK";
    penyediaNib: string;
    penyediaNama: string;
  }> = [];

  if (ws.rowCount > 5001) {
    throw new ValidationError("Jumlah baris melebihi batas maksimal 5.000 baris");
  }

  const parseExcelDateCell = (val: unknown): string => {
    const raw =
      val && typeof val === "object" && "result" in (val as Record<string, unknown>)
        ? (val as { result: unknown }).result
        : val;
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
      return raw.toISOString().slice(0, 10);
    }
    return String(raw ?? "").trim().slice(0, 10);
  };

  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const tahun = Number(row.getCell(1).value);
    const nama = String(row.getCell(2).value ?? "").trim();
    const nomorKontrak = String(row.getCell(3).value ?? "").trim();
    const skpd = String(row.getCell(4).value ?? "").trim();
    const nilaiKontrak = Number(row.getCell(5).value ?? 0);
    const mulai = parseExcelDateCell(row.getCell(6).value);
    const selesai = parseExcelDateCell(row.getCell(7).value);
    const sumberDanaKode = String(row.getCell(8).value ?? "").trim().toUpperCase();
    const jenisKontrakKode = String(row.getCell(9).value ?? "HARGA_SATUAN").trim().toUpperCase();
    const karakteristikRaw = String(row.getCell(10).value ?? "TAHUN_TUNGGAL").trim().toUpperCase();
    const penyediaNib = String(row.getCell(11).value ?? "").trim();
    const penyediaNama = String(row.getCell(12).value ?? "").trim();

    if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
      errors.push({ row: rowNumber, column: "tahun", reason: "Tahun tidak valid" });
      return;
    }
    if (!nama || !nomorKontrak || !skpd) {
      errors.push({ row: rowNumber, column: "nama/nomor_kontrak/skpd", reason: "Wajib diisi" });
      return;
    }
    if (Number.isNaN(nilaiKontrak) || nilaiKontrak < 0) {
      errors.push({ row: rowNumber, column: "nilai_kontrak", reason: "Harus >= 0" });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(mulai) || !/^\d{4}-\d{2}-\d{2}$/.test(selesai) || selesai < mulai) {
      errors.push({ row: rowNumber, column: "mulai/selesai", reason: "Format tanggal wajib YYYY-MM-DD dan selesai >= mulai" });
      return;
    }
    const normalizedNibCheck = normalizeDigitsId(penyediaNib);
    if (!normalizedNibCheck || !penyediaNama) {
      errors.push({ row: rowNumber, column: "penyedia", reason: "NIB dan Nama Penyedia wajib" });
      return;
    }
    const karakteristik =
      karakteristikRaw === "TAHUN_JAMAK" ? "TAHUN_JAMAK" : "TAHUN_TUNGGAL";
    validRows.push({
      rowNum: rowNumber,
      tahun,
      nama,
      nomorKontrak,
      skpd,
      nilaiKontrak,
      mulai,
      selesai,
      sumberDanaKode,
      jenisKontrakKode,
      karakteristik,
      penyediaNib,
      penyediaNama,
    });
  });

  if (errors.length > 0 && !params.partialImport) {
    return { importedCount: 0, errors };
  }

  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      let importedCount = 0;
      const ktRes = await client.query<{ tahun: number }>("SELECT tahun FROM konfigurasi_tahun");
      const validTahunSet = new Set(ktRes.rows.map((r) => r.tahun));

      for (const item of validRows) {
        if (!validTahunSet.has(item.tahun)) {
          errors.push({
            row: item.rowNum,
            column: "tahun",
            reason: `Tahun ${item.tahun} belum terdaftar pada konfigurasi tahun`,
          });
          continue;
        }
        await client.query("SELECT pg_advisory_xact_lock(hashtext('paket_import:' || $1 || ':' || $2))", [
          String(item.tahun),
          item.nomorKontrak.toLowerCase(),
        ]);
        const dup = await client.query(
          `SELECT id FROM paket_pekerjaan
           WHERE tahun = $1 AND LOWER(nomor_kontrak) = LOWER($2) AND deleted_at IS NULL`,
          [item.tahun, item.nomorKontrak]
        );
        if (dup.rowCount && dup.rowCount > 0) {
          errors.push({
            row: item.rowNum,
            column: "nomor_kontrak",
            reason: "Duplikat tahun + nomor kontrak",
          });
          continue;
        }

        const sd = await client.query<{ id: string; dalam_kewenangan_kabupaten: boolean }>(
          "SELECT id, dalam_kewenangan_kabupaten FROM master_sumber_dana WHERE kode = $1 AND aktif = TRUE",
          [item.sumberDanaKode]
        );
        const jk = await client.query<{ id: string }>(
          "SELECT id FROM master_jenis_kontrak WHERE kode = $1 AND aktif = TRUE",
          [item.jenisKontrakKode]
        );
        if (sd.rowCount === 0 || jk.rowCount === 0) {
          errors.push({
            row: item.rowNum,
            column: "sumber_dana/jenis_kontrak",
            reason: "Kode master tidak ditemukan",
          });
          continue;
        }

        let penyediaId: string;
        const normalizedGuestNib = normalizeDigitsId(item.penyediaNib);
        await client.query("SELECT pg_advisory_xact_lock(hashtext('guest_nib:' || $1))", [
          normalizedGuestNib,
        ]);
        const existingBujk = await client.query<{ id: string }>(
          "SELECT id FROM pemohon WHERE regexp_replace(nib, '[\\s-]+', '', 'g') = $1 AND deleted_at IS NULL",
          [normalizedGuestNib]
        );
        if (existingBujk.rowCount && existingBujk.rowCount > 0) {
          penyediaId = existingBujk.rows[0].id;
        } else {
          const guest = await client.query<{ id: string }>(
            `INSERT INTO pemohon (
               status_registrasi, jenis_pemohon, sub_jenis, nama, nib,
               status_verifikasi, created_by
             ) VALUES ('TAMU_BELUM_TERDAFTAR', 'BUJK', 'BADAN', $1, $2, 'DRAFT', $3)
             RETURNING id`,
            [item.penyediaNama, normalizedGuestNib, params.adminUserId]
          );
          penyediaId = guest.rows[0].id;
        }

        const dalamKewenangan = computeAutomaticKewenangan({
          tipeObjek: "PAKET",
          sumberDanaDalamKewenangan: sd.rows[0].dalam_kewenangan_kabupaten,
        });

        const obj = await client.query<{ id: string }>(
          `INSERT INTO objek (tipe, nama, dalam_kewenangan, status_verifikasi, created_by)
           VALUES ('PAKET', $1, $2, 'TERVERIFIKASI', $3)
           RETURNING id`,
          [item.nama, dalamKewenangan, params.adminUserId]
        );

        await client.query(
          `INSERT INTO paket_pekerjaan (
             objek_id, tahun, tahun_mulai, tahun_selesai, nama, nilai_kontrak,
             mulai, selesai, sumber_dana_id, penyedia_pemohon_id,
             jenis_kontrak_id, karakteristik, nomor_kontrak, skpd,
             diverifikasi_oleh_petugas_id, diverifikasi_at, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW(), $16)`,
          [
            obj.rows[0].id,
            item.tahun,
            Number(item.mulai.slice(0, 4)),
            Number(item.selesai.slice(0, 4)),
            item.nama,
            item.nilaiKontrak,
            item.mulai,
            item.selesai,
            sd.rows[0].id,
            penyediaId,
            jk.rows[0].id,
            item.karakteristik,
            item.nomorKontrak,
            item.skpd,
            params.petugasId,
            params.adminUserId,
          ]
        );
        importedCount++;
      }

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "IMPORT_PAKET_EXCEL",
        entitas: "paket_pekerjaan",
        nilaiBaru: { importedCount, errorCount: errors.length },
        ip: params.ip,
      });

      return { importedCount, errors };
    }
  );
}

export async function addPelatihanPeserta(params: {
  adminUserId: string;
  petugasId: string;
  pelatihanId: string;
  nama: string;
  jenisKelamin: "L" | "P";
  nik: string;
  ip: string;
}) {
  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const pel = await client.query<{
        id: string;
        laporan_status: string | null;
      }>(
        `SELECT p.id, lp.status_verifikasi AS laporan_status
         FROM pelatihan p
         LEFT JOIN laporan_pelatihan lp ON lp.pelatihan_id = p.id AND lp.deleted_at IS NULL
         WHERE p.id = $1 AND p.deleted_at IS NULL
         FOR UPDATE OF p`,
        [params.pelatihanId]
      );
      if (pel.rowCount === 0) throw new NotFoundError("Pelatihan tidak ditemukan");
      if (pel.rows[0].laporan_status === "TERVERIFIKASI") {
        throw new ConflictError(
          "INV-02/INV-07: Peserta tidak dapat ditambah/diubah setelah laporan pelatihan TERVERIFIKASI"
        );
      }

      const nikEnc = encryptSensitive(params.nik);
      const nikHash = blindIndex(params.nik);
      const dupPeserta = await client.query<{ id: string }>(
        "SELECT id FROM pelatihan_peserta WHERE pelatihan_id = $1 AND nik_hash = $2 AND deleted_at IS NULL LIMIT 1",
        [params.pelatihanId, nikHash]
      );
      if (dupPeserta.rowCount && dupPeserta.rowCount > 0) {
        throw new ConflictError("Peserta dengan NIK tersebut sudah terdaftar pada pelatihan ini");
      }
      const ins = await client.query<{ id: string }>(
        `INSERT INTO pelatihan_peserta (
           pelatihan_id, nama, jenis_kelamin, nik_encrypted, nik_hash, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          params.pelatihanId,
          params.nama,
          params.jenisKelamin,
          nikEnc,
          nikHash,
          params.adminUserId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "ADD_PELATIHAN_PESERTA",
        entitas: "pelatihan_peserta",
        entitasId: ins.rows[0].id,
        nilaiBaru: { pelatihan_id: params.pelatihanId, jenis_kelamin: params.jenisKelamin },
        ip: params.ip,
      });

      return { id: ins.rows[0].id };
    }
  );
}

export async function bulkSoftDeletePelatihan(params: {
  adminUserId: string;
  petugasId: string;
  pelatihanIds: string[];
  ip: string;
}) {
  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      await client.query(
        "SELECT id FROM pelatihan WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL FOR UPDATE",
        [params.pelatihanIds]
      );
      const verifiedCheck = await client.query<{ id: string; nama: string }>(
        `SELECT p.id, p.nama
         FROM pelatihan p
         JOIN laporan_pelatihan lp ON lp.pelatihan_id = p.id AND lp.deleted_at IS NULL
         WHERE p.id = ANY($1::uuid[])
           AND p.deleted_at IS NULL
           AND lp.status_verifikasi = 'TERVERIFIKASI'`,
        [params.pelatihanIds]
      );
      if (verifiedCheck.rowCount && verifiedCheck.rowCount > 0) {
        throw new ConflictError(
          `INV-13/T-19: Penghapusan diblokir karena pelatihan "${verifiedCheck.rows[0].nama}" sudah memiliki laporan TERVERIFIKASI`
        );
      }

      const res = await client.query<{ id: string }>(
        `UPDATE pelatihan
         SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1, version = version + 1
         WHERE id = ANY($2::uuid[]) AND deleted_at IS NULL
         RETURNING id`,
        [params.adminUserId, params.pelatihanIds]
      );
      await client.query(
        "UPDATE laporan_pelatihan SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1 WHERE pelatihan_id = ANY($2::uuid[]) AND deleted_at IS NULL",
        [params.adminUserId, params.pelatihanIds]
      );
      await client.query(
        "UPDATE pelatihan_peserta SET deleted_at = NOW() WHERE pelatihan_id = ANY($1::uuid[]) AND deleted_at IS NULL",
        [params.pelatihanIds]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "BULK_DELETE_PELATIHAN",
        entitas: "pelatihan",
        nilaiBaru: { deletedIds: res.rows.map((r) => r.id) },
        ip: params.ip,
      });

      return { deletedCount: res.rowCount ?? 0 };
    }
  );
}

export async function createPelatihanWithLaporan(params: {
  adminUserId: string;
  petugasId: string;
  tahun: number;
  nama: string;
  metode: string;
  kategoriPeserta?: "UMUM" | "TENAGA_AHLI" | "TENAGA_TERAMPIL";
  lokasi: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  ip: string;
}) {
  if (params.tanggalSelesai < params.tanggalMulai) {
    throw new ValidationError("INV-05: tanggal_selesai harus >= tanggal_mulai");
  }
  assertNotFutureDateWib(params.tanggalSelesai, "Tanggal selesai pelatihan realisasi");

  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const pel = await client.query<{ id: string }>(
        `INSERT INTO pelatihan (tahun, nama, metode, kategori_peserta, lokasi, tanggal_mulai, tanggal_selesai, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          params.tahun,
          params.nama,
          params.metode,
          params.kategoriPeserta ?? "UMUM",
          params.lokasi,
          params.tanggalMulai,
          params.tanggalSelesai,
          params.adminUserId,
        ]
      );
      const pelatihanId = pel.rows[0].id;

      const lap = await client.query<{ id: string }>(
        `INSERT INTO laporan_pelatihan (pelatihan_id, status_verifikasi, created_by)
         VALUES ($1, 'DRAFT', $2)
         RETURNING id`,
        [pelatihanId, params.adminUserId]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "CREATE_PELATIHAN",
        entitas: "pelatihan",
        entitasId: pelatihanId,
        nilaiBaru: { nama: params.nama, tahun: params.tahun },
        ip: params.ip,
      });

      return { pelatihanId, laporanPelatihanId: lap.rows[0].id };
    }
  );
}

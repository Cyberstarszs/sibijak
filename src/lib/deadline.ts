import { PoolClient } from "pg";
import { writeAuditLog } from "./audit";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Mengonversi Date ke string tanggal lokal WIB (YYYY-MM-DD).
 */
export function toWibDateString(date: Date): string {
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  return wib.toISOString().slice(0, 10);
}

/**
 * Membuat objek Date untuk pukul 23:59:59.999 WIB pada tanggal YYYY-MM-DD tertentu.
 */
export function wibEndOfDay(dateStr: string): Date {
  return new Date(`${dateStr}T23:59:59.999+07:00`);
}

/**
 * Menghitung tanggal tenggat hari kerja (Senin-Jumat di luar hari libur).
 * Awal hitungan: hari berikutnya setelah startDate (4.2, S-01).
 */
export function addWorkingDaysWib(
  startDate: Date,
  workingDays: number,
  holidays: Set<string>
): Date {
  if (workingDays <= 0) {
    return wibEndOfDay(toWibDateString(startDate));
  }

  let cursor = new Date(`${toWibDateString(startDate)}T12:00:00+07:00`);
  let counted = 0;

  while (counted < workingDays) {
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
    const dayStr = toWibDateString(cursor);
    const wibDayOfWeek = new Date(cursor.getTime() + WIB_OFFSET_MS).getUTCDay();
    const isWeekend = wibDayOfWeek === 0 || wibDayOfWeek === 6;
    if (!isWeekend && !holidays.has(dayStr)) {
      counted++;
    }
  }

  return wibEndOfDay(toWibDateString(cursor));
}

export async function getHolidaySet(client: PoolClient): Promise<Set<string>> {
  const res = await client.query<{ tanggal: string }>(
    "SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal FROM hari_libur"
  );
  return new Set(res.rows.map((r) => r.tanggal));
}

export interface DeadlineEvaluationResult {
  tidakMenyampaikanCount: number;
  lewatPerbaikanCount: number;
  rekomendasiLewatTenggatCount: number;
}

/**
 * Evaluasi tenggat idempoten (4.2, 4.4, INV-14, T-05, T-06, T-29).
 * Dapat dipanggil oleh cron harian maupun saat halaman dibuka.
 */
export async function evaluateDeadlinesIdempotent(
  client: PoolClient,
  now: Date = new Date()
): Promise<DeadlineEvaluationResult> {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('evaluate_deadlines_idempotent'))");

  // 1. DIMINTA -> TIDAK_MENYAMPAIKAN (hanya jika belum ada isian MENUNGGU_VERIFIKASI / TERVERIFIKASI)
  const resTidak = await client.query<{ id: string }>(
    `UPDATE permintaan_simak ps
     SET status = 'TIDAK_MENYAMPAIKAN',
         updated_at = NOW(),
         version = ps.version + 1
     WHERE ps.deleted_at IS NULL
       AND ps.jenis_pengawasan = 'RUTIN'
       AND ps.status = 'DIMINTA'
       AND ps.tenggat < $1
       AND NOT EXISTS (
         SELECT 1 FROM simak_isian si
         WHERE si.permintaan_id = ps.id
           AND si.deleted_at IS NULL
           AND si.status_verifikasi IN ('MENUNGGU_VERIFIKASI', 'TERVERIFIKASI')
       )
     RETURNING ps.id`,
    [now]
  );

  for (const row of resTidak.rows) {
    await writeAuditLog(client, {
      aktorTipe: "SYSTEM",
      aksi: "AUTO_TIDAK_MENYAMPAIKAN",
      entitas: "permintaan_simak",
      entitasId: row.id,
      nilaiLama: { status: "DIMINTA" },
      nilaiBaru: { status: "TIDAK_MENYAMPAIKAN" },
    });
  }

  // 2. DISAMPAIKAN -> LEWAT_TENGGAT_PERBAIKAN
  // HANYA jika isian aktif masih DITOLAK atau DRAFT perbaikan setelah tenggat_perbaikan.
  // Bila pemohon sudah mengirim ulang (MENUNGGU_VERIFIKASI) sebelum tenggat, TIDAK diubah (T-29).
  const resPerbaikan = await client.query<{ id: string }>(
    `UPDATE permintaan_simak ps
     SET status = 'LEWAT_TENGGAT_PERBAIKAN',
         updated_at = NOW(),
         version = ps.version + 1
     WHERE ps.deleted_at IS NULL
       AND ps.jenis_pengawasan = 'RUTIN'
       AND ps.status = 'DISAMPAIKAN'
       AND EXISTS (
         SELECT 1 FROM simak_isian si
         WHERE si.permintaan_id = ps.id
           AND si.deleted_at IS NULL
           AND si.is_versi_aktif = TRUE
           AND si.status_verifikasi IN ('DITOLAK', 'DRAFT')
           AND si.tenggat_perbaikan IS NOT NULL
           AND si.tenggat_perbaikan < $1
       )
     RETURNING ps.id`,
    [now]
  );

  for (const row of resPerbaikan.rows) {
    await writeAuditLog(client, {
      aktorTipe: "SYSTEM",
      aksi: "AUTO_LEWAT_TENGGAT_PERBAIKAN",
      entitas: "permintaan_simak",
      entitasId: row.id,
      nilaiLama: { status: "DISAMPAIKAN" },
      nilaiBaru: { status: "LEWAT_TENGGAT_PERBAIKAN" },
    });
  }

  // 3. Rekomendasi MENUNGGU_TINDAK_LANJUT -> LEWAT_TENGGAT
  // Hanya jika tidak ada bukti aktif berstatus MENUNGGU_VERIFIKASI.
  const resRek = await client.query<{ id: string }>(
    `UPDATE rekomendasi r
     SET status = 'LEWAT_TENGGAT',
         updated_at = NOW(),
         version = r.version + 1
     WHERE r.deleted_at IS NULL
       AND r.status = 'MENUNGGU_TINDAK_LANJUT'
       AND r.tenggat < $1
       AND NOT EXISTS (
         SELECT 1 FROM tindak_lanjut tl
         WHERE tl.rekomendasi_id = r.id
           AND tl.deleted_at IS NULL
           AND tl.status_verifikasi = 'MENUNGGU_VERIFIKASI'
       )
     RETURNING r.id`,
    [now]
  );

  for (const row of resRek.rows) {
    await writeAuditLog(client, {
      aktorTipe: "SYSTEM",
      aksi: "AUTO_REKOMENDASI_LEWAT_TENGGAT",
      entitas: "rekomendasi",
      entitasId: row.id,
      nilaiLama: { status: "MENUNGGU_TINDAK_LANJUT" },
      nilaiBaru: { status: "LEWAT_TENGGAT" },
    });
  }

  // 4. FR-SIM-09: Pengingat otomatis H-3 dan H-1 sebelum tenggat (idempoten, basis hari kalender WIB)
  const reminderTargets = await client.query<{
    permintaan_id: string;
    user_id: string;
    tenggat: Date;
    kode: string;
  }>(
    `SELECT DISTINCT ps.id AS permintaan_id, u.id AS user_id, ps.tenggat, sd.kode
     FROM permintaan_simak ps
     JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
     JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL
     LEFT JOIN paket_pekerjaan pk ON pk.objek_id = o.id AND pk.deleted_at IS NULL
     JOIN pemohon pem ON pem.id = CASE
       WHEN ps.sasaran_peran = 'PPK' THEN COALESCE(pk.pengguna_jasa_pemohon_id, o.pemohon_id)
       WHEN ps.sasaran_peran = 'PENYEDIA_BUJK' THEN COALESCE(pk.penyedia_pemohon_id, CASE WHEN o.tipe = 'USAHA' THEN o.pemohon_id ELSE NULL END)
       ELSE o.pemohon_id
     END AND pem.deleted_at IS NULL
     JOIN users u ON u.id = pem.user_id AND u.deleted_at IS NULL AND u.status_akun = 'AKTIF'
     WHERE ps.deleted_at IS NULL
       AND ps.status = 'DIMINTA'
       AND ps.tenggat > $1
       AND ps.tenggat <= ($1 + INTERVAL '4 days')`,
    [now]
  );

  const todayWibMs = Date.parse(`${toWibDateString(now)}T00:00:00Z`);
  for (const r of reminderTargets.rows) {
    const tenggatWibMs = Date.parse(`${toWibDateString(new Date(r.tenggat))}T00:00:00Z`);
    const daysLeft = Math.round((tenggatWibMs - todayWibMs) / 86_400_000);
    if (daysLeft > 3) continue;
    const isH1 = daysLeft <= 1;
    const jenis = isH1 ? "REMINDER_SIMAK_H1" : "REMINDER_SIMAK_H3";
    const marker = `[ref:${r.permintaan_id}]`;

    const existsNotif = await client.query(
      "SELECT 1 FROM notifikasi WHERE user_id = $1 AND jenis = $2 AND isi LIKE '%' || $3 || '%'",
      [r.user_id, jenis, marker]
    );
    if (existsNotif.rowCount === 0) {
      await client.query(
        `INSERT INTO notifikasi (user_id, jenis, judul, isi, tautan)
         VALUES ($1, $2, $3, $4, '/portal/simak')`,
        [
          r.user_id,
          jenis,
          `Pengingat Tenggat Simak ${r.kode} (${isH1 ? "H-1" : "H-3"})`,
          `Segera lengkapi Simak ${r.kode} sebelum ${toWibDateString(new Date(r.tenggat))} 23:59 WIB. ${marker}`,
        ]
      );
    }
  }

  return {
    tidakMenyampaikanCount: resTidak.rowCount ?? 0,
    lewatPerbaikanCount: resPerbaikan.rowCount ?? 0,
    rekomendasiLewatTenggatCount: resRek.rowCount ?? 0,
  };
}

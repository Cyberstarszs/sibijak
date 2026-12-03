import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { getPool, withTx } from "@/db/pool";
import { resetRateLimitsForTest } from "@/lib/rate-limit";
import { evaluateDeadlinesIdempotent } from "@/lib/deadline";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { POST as registerRekananHandler } from "@/app/api/auth/register-rekanan/route";
import { POST as verifyAkunHandler } from "@/app/api/admin/akun/[id]/verify/route";
import { POST as resendAccessHandler } from "@/app/api/admin/akun/[id]/resend-access/route";
import { DELETE as deleteAkunHandler } from "@/app/api/admin/akun/[id]/route";
import { GET as sdmListHandler, POST as sdmCreateHandler } from "@/app/api/sdm/route";
import { DELETE as sdmDeleteHandler } from "@/app/api/sdm/[id]/route";
import { POST as sdmVerifyHandler } from "@/app/api/sdm/[id]/verify/route";
import { POST as sdmCertCreateHandler } from "@/app/api/sdm/sertifikat/route";
import { POST as sdmCertVerifyHandler } from "@/app/api/sdm/sertifikat/[id]/verify/route";
import { POST as paketCreateHandler } from "@/app/api/paket/route";
import { POST as paketVerifyHandler } from "@/app/api/paket/[id]/verify/route";
import { POST as forgotHandler } from "@/app/api/auth/forgot-password/route";
import { GET as fileDownloadHandler } from "@/app/api/files/[id]/route";
import { POST as fileUploadHandler } from "@/app/api/files/route";
import { POST as objekHandler } from "@/app/api/objek/route";
import { GET as beritaHandler, POST as beritaCreateHandler } from "@/app/api/berita/route";
import { GET as publikSipjakiHandler } from "@/app/api/publik/sipjaki/route";
import { POST as profilOpdPostHandler } from "@/app/api/sijaki/profil-opd/route";
import { GET as rekListHandler, POST as rekCreateHandler } from "@/app/api/rekomendasi/route";
import { PATCH as rekPatchHandler } from "@/app/api/rekomendasi/[id]/route";
import { POST as rekTlSubmitHandler } from "@/app/api/rekomendasi/[id]/tindak-lanjut/route";
import { POST as rekTlVerifyHandler } from "@/app/api/rekomendasi/tindak-lanjut/[tlId]/verify/route";
import { GET as adminNotifHandler } from "@/app/api/admin/notifikasi/route";
import {
  registerPublik,
  verifyContactToken,
  verifyPemohonAccountByAdmin,
} from "@/services/auth.service";
import {
  createObjek,
  createPermintaanSimak,
  submitOrSaveSimakIsian,
  verifyObjek,
  verifySimakIsian,
} from "@/services/supervision.service";
import {
  addPelatihanPeserta,
  bulkSoftDeletePelatihan,
  createPelatihanWithLaporan,
  importPaketExcel,
} from "@/services/sijaki.service";
import { getDashboardWilayah } from "@/services/dashboard.service";
import { writeAuditLog } from "@/lib/audit";

function jsonReq(url: string, method: string, body?: unknown, headers?: Record<string, string>) {
  return new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...(headers ?? {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Integration Tests - Real PostgreSQL + RLS + Tusi DPRKP", () => {
  let adminUserId: string;
  let adminPetugasId: string;
  let adminToken: string;

  let fileKtpId: string;
  let fileNibId: string;
  let fileNpwpId: string;
  let fileKtpBId: string;
  let fileSkId: string;
  let fileKtpLockId: string;
  let fileNpwpLockId: string;

  let pemohonAId: string;
  let userAId: string;
  let tokenA: string;

  let pemohonBId: string;
  let userBId: string;

  beforeAll(async () => {
    process.env.CAPTCHA_BYPASS_DEV = "true";
    resetRateLimitsForTest();

    await withTx({ role: "SYSTEM" }, async (client) => {
      const admin = await client.query<{ id: string }>(
        "SELECT id FROM users WHERE role = 'ADMIN_DINAS' AND deleted_at IS NULL LIMIT 1"
      );
      adminUserId = admin.rows[0].id;

      const pet = await client.query<{ id: string }>(
        "SELECT id FROM petugas WHERE deleted_at IS NULL AND aktif = TRUE LIMIT 1"
      );
      adminPetugasId = pet.rows[0].id;

      const mkDummy = async (name: string) => {
        const f = await client.query<{ id: string }>(
          "INSERT INTO file (nama_asli, path, mime, ukuran, checksum) VALUES ($1, $2, 'application/pdf', 1024, 'chk') RETURNING id",
          [name, `test/${name}-${Date.now()}-${Math.random()}.pdf`]
        );
        return f.rows[0].id;
      };
      fileKtpId = await mkDummy("ktp-a.pdf");
      fileNibId = await mkDummy("nib-a.pdf");
      fileNpwpId = await mkDummy("npwp-a.pdf");
      fileKtpBId = await mkDummy("ktp-b.pdf");
      fileSkId = await mkDummy("sk-b.pdf");
      fileKtpLockId = await mkDummy("ktp-lock.pdf");
      fileNpwpLockId = await mkDummy("npwp-lock.pdf");
    });

    const loginRes = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: process.env.SEED_ADMIN_EMAIL ?? "admin@dprkp.pamekasankab.go.id",
        password: process.env.SEED_ADMIN_PASSWORD ?? "AdminSipjaki#2026!",
      })
    );
    expect(loginRes.status).toBe(200);
    const admCookie = loginRes.headers.get("set-cookie") ?? "";
    adminToken = decodeURIComponent(admCookie.match(/sipjaki_session=([^;]+)/)![1]);
  });

  afterAll(async () => {
    await getPool().end();
  });

  it("T-01, T-22 & T-30: Klaim entri tamu, enkripsi PII, verifikasi kontak & admin", async () => {
    const uniq = Date.now();
    const guestNib = `912000${uniq}`;
    await withTx({ role: "SYSTEM" }, async (client) => {
      await client.query(
        `INSERT INTO pemohon (status_registrasi, jenis_pemohon, sub_jenis, nama, nib, status_verifikasi)
         VALUES ('TAMU_BELUM_TERDAFTAR', 'BUJK', 'BADAN', 'PT Tamu Uji', $1, 'DRAFT')`,
        [guestNib]
      );
    });

    const regA = await registerPublik(
      {
        email: `bujk.a.${uniq}@example.com`,
        password: "Password123!",
        jenis_pemohon: "BUJK",
        sub_jenis: "BADAN",
        nama: "PT Karya Pamekasan A",
        nib: guestNib,
        npwp: `012345${String(uniq).slice(-9)}`,
        nik: `352801${String(uniq).slice(-10)}`,
        alamat: "Jl. Kabupaten Pamekasan No. 1",
        kontak: "081234567890",
        kualifikasi_usaha: "KECIL",
        consentAccepted: true,
        dokumen: [
          { jenis: "NIB", file_id: fileNibId },
          { jenis: "NPWP", file_id: fileNpwpId },
          { jenis: "KTP", file_id: fileKtpId },
        ],
      },
      "127.0.0.1"
    );
    userAId = regA.userId;
    pemohonAId = regA.pemohonId;
    expect(regA.statusAkun).toBe("BELUM_VERIFIKASI_KONTAK");

    await verifyContactToken(regA.verificationToken, "127.0.0.1");

    const loginA = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: `bujk.a.${uniq}@example.com`,
        password: "Password123!",
      })
    );
    expect(loginA.status).toBe(200);
    const cookieA = loginA.headers.get("set-cookie") ?? "";
    tokenA = decodeURIComponent(cookieA.match(/sipjaki_session=([^;]+)/)![1]);

    const blockedObj = await objekHandler(
      jsonReq(
        "http://localhost/api/objek",
        "POST",
        { tipe: "USAHA", nama: "Usaha Belum Verified" },
        { authorization: `Bearer ${tokenA}` }
      )
    );
    expect(blockedObj.status).toBe(403);

    const verifiedA = await verifyPemohonAccountByAdmin({
      adminUserId,
      petugasId: adminPetugasId,
      pemohonId: pemohonAId,
      keputusan: "TERVERIFIKASI",
      ip: "127.0.0.1",
    });
    expect(verifiedA.status_verifikasi).toBe("TERVERIFIKASI");

    await withTx({ role: "SYSTEM" }, async (client) => {
      const checkNik = await client.query<{
        nik_encrypted: string;
        nik_hash: string;
        status_registrasi: string;
      }>(
        "SELECT nik_encrypted, nik_hash, status_registrasi FROM pemohon WHERE id = $1",
        [pemohonAId]
      );
      expect(checkNik.rows[0].nik_encrypted).toContain(":");
      expect(checkNik.rows[0].nik_hash).toHaveLength(64);
      expect(checkNik.rows[0].status_registrasi).toBe("TERDAFTAR");
    });

    const regB = await registerPublik(
      {
        email: `ppk.b.${uniq}@example.com`,
        password: "Password123!",
        jenis_pemohon: "PENGGUNA_JASA_PPK",
        nama: "PPK Dinas B",
        nik: `352802${String(uniq).slice(-10)}`,
        alamat: "Jl. PPK Pamekasan No. 2",
        kontak: "081234567891",
        consentAccepted: true,
        dokumen: [
          { jenis: "KTP", file_id: fileKtpBId },
          { jenis: "SK", file_id: fileSkId },
        ],
      },
      "127.0.0.1"
    );
    userBId = regB.userId;
    pemohonBId = regB.pemohonId;
    await verifyContactToken(regB.verificationToken, "127.0.0.1");
    await verifyPemohonAccountByAdmin({
      adminUserId,
      petugasId: adminPetugasId,
      pemohonId: pemohonBId,
      keputusan: "TERVERIFIKASI",
      ip: "127.0.0.1",
    });
  });

  it("T-02 & INV-ISO: Isolasi baris DB (RLS) pada tabel objek", async () => {
    const objA = await createObjek(
      { role: "PUBLIK", userId: userAId, pemohonId: pemohonAId },
      { tipe: "USAHA", nama: "Usaha Milik A", submit: true },
      null,
      "127.0.0.1"
    );

    const countSeenByB = await withTx(
      { role: "PUBLIK", userId: userBId, pemohonId: pemohonBId },
      async (client) => {
        const res = await client.query("SELECT id FROM objek WHERE id = $1", [objA.id]);
        return res.rowCount;
      }
    );
    expect(countSeenByB).toBe(0);

    const countSeenByA = await withTx(
      { role: "PUBLIK", userId: userAId, pemohonId: pemohonAId },
      async (client) => {
        const res = await client.query("SELECT id FROM objek WHERE id = $1", [objA.id]);
        return res.rowCount;
      }
    );
    expect(countSeenByA).toBe(1);
  });

  it("T-05, T-06, T-07, T-08 & T-29: Siklus Simak, Tenggat Idempoten, dan Revisi", async () => {
    const obj = await createObjek(
      { role: "ADMIN_DINAS", userId: adminUserId },
      { tipe: "USAHA", nama: `Usaha Pengawasan ${Date.now()}`, submit: true },
      adminPetugasId,
      "127.0.0.1"
    );
    await verifyObjek({
      adminUserId,
      petugasId: adminPetugasId,
      objekId: obj.id,
      keputusan: "TERVERIFIKASI",
      ip: "127.0.0.1",
    });

    let rencanaId!: string;
    let simakDefId!: string;
    await withTx({ role: "ADMIN_DINAS", userId: adminUserId }, async (client) => {
      const ren = await client.query<{ id: string }>(
        `INSERT INTO rencana (tahun, jenis_tertib, judul, status)
         VALUES (2026, 'USAHA', 'Rencana Uji 2026', 'AKTIF_DISAHKAN') RETURNING id`
      );
      rencanaId = ren.rows[0].id;
      await client.query(
        "INSERT INTO rencana_objek (rencana_id, objek_id) VALUES ($1, $2)",
        [rencanaId, obj.id]
      );
      const sd = await client.query<{ id: string }>(
        "SELECT id FROM simak_definisi WHERE kode = '1.b.1'"
      );
      simakDefId = sd.rows[0].id;
    });

    const expiredReq = await createPermintaanSimak({
      adminUserId,
      petugasId: adminPetugasId,
      rencanaId,
      jenisPengawasan: "RUTIN",
      objekId: obj.id,
      simakDefinisiId: simakDefId,
      sasaranPeran: "PEMILIK",
      tanggalKirim: new Date("2025-01-01T10:00:00+07:00"),
      ip: "127.0.0.1",
    });

    await withTx({ role: "SYSTEM" }, async (client) => {
      await evaluateDeadlinesIdempotent(client, new Date("2025-03-01T00:00:01+07:00"));
      const check = await client.query<{ status: string }>(
        "SELECT status FROM permintaan_simak WHERE id = $1",
        [expiredReq.id]
      );
      expect(check.rows[0].status).toBe("TIDAK_MENYAMPAIKAN");
    });

    const req2 = await createPermintaanSimak({
      adminUserId,
      petugasId: adminPetugasId,
      rencanaId,
      jenisPengawasan: "RUTIN",
      objekId: obj.id,
      simakDefinisiId: simakDefId,
      sasaranPeran: "PEMILIK",
      ip: "127.0.0.1",
    });

    const isian1 = await submitOrSaveSimakIsian({
      ctx: { role: "ADMIN_DINAS", userId: adminUserId },
      permintaanId: req2.id,
      jawaban: { catatan: "Isian awal" },
      tanggalPengawasan: "2026-12-01",
      submit: true,
      petugasId: adminPetugasId,
      ip: "127.0.0.1",
    });

    await expect(
      verifySimakIsian({
        adminUserId,
        petugasId: adminPetugasId,
        isianId: isian1.id,
        keputusan: "DITOLAK",
        alasan: "kurang",
        ip: "127.0.0.1",
      })
    ).rejects.toThrow();

    await verifySimakIsian({
      adminUserId,
      petugasId: adminPetugasId,
      isianId: isian1.id,
      keputusan: "DITOLAK",
      alasan: "Dokumen bukti izin belum terlampir lengkap",
      verifikasiAt: new Date("2026-12-01T10:00:00+07:00"),
      ip: "127.0.0.1",
    });

    await submitOrSaveSimakIsian({
      ctx: { role: "ADMIN_DINAS", userId: adminUserId },
      permintaanId: req2.id,
      jawaban: { catatan: "Perbaikan lengkap" },
      tanggalPengawasan: "2026-12-01",
      submit: true,
      petugasId: adminPetugasId,
      ip: "127.0.0.1",
    });

    await withTx({ role: "SYSTEM" }, async (client) => {
      await evaluateDeadlinesIdempotent(client, new Date("2027-01-15T10:00:00+07:00"));
      const ps = await client.query<{ status: string }>(
        "SELECT status FROM permintaan_simak WHERE id = $1",
        [req2.id]
      );
      expect(ps.rows[0].status).toBe("DISAMPAIKAN");
    });

    await verifySimakIsian({
      adminUserId,
      petugasId: adminPetugasId,
      isianId: isian1.id,
      keputusan: "TERVERIFIKASI",
      kesimpulan: "Patuh",
      ip: "127.0.0.1",
    });

    await expect(
      submitOrSaveSimakIsian({
        ctx: { role: "ADMIN_DINAS", userId: adminUserId },
        permintaanId: req2.id,
        jawaban: { catatan: "Timpa ilegal" },
        tanggalPengawasan: "2026-12-01",
        submit: true,
        createRevisionIfVerified: false,
        petugasId: adminPetugasId,
        ip: "127.0.0.1",
      })
    ).rejects.toThrow();

    const revisi = await submitOrSaveSimakIsian({
      ctx: { role: "ADMIN_DINAS", userId: adminUserId },
      permintaanId: req2.id,
      jawaban: { catatan: "Revisi versi 2" },
      tanggalPengawasan: "2026-12-01",
      submit: true,
      createRevisionIfVerified: true,
      petugasId: adminPetugasId,
      ip: "127.0.0.1",
    });
    expect(revisi.versi).toBe(2);
  });

  it("T-13, T-19 & INV-07: Pelatihan peserta, rekap otomatis, dan blokir hapus data verified", async () => {
    const pel = await createPelatihanWithLaporan({
      adminUserId,
      petugasId: adminPetugasId,
      tahun: 2026,
      nama: "Pelatihan K3 Konstruksi",
      metode: "REGULER",
      lokasi: "Pamekasan",
      tanggalMulai: "2026-11-01",
      tanggalSelesai: "2026-11-03",
      ip: "127.0.0.1",
    });

    await addPelatihanPeserta({
      adminUserId,
      petugasId: adminPetugasId,
      pelatihanId: pel.pelatihanId,
      nama: "Peserta 1",
      jenisKelamin: "L",
      nik: `35280900000000${Math.floor(10 + Math.random() * 89)}`,
      ip: "127.0.0.1",
    });

    await withTx({ role: "ADMIN_DINAS", userId: adminUserId }, async (client) => {
      await client.query(
        "UPDATE laporan_pelatihan SET status_verifikasi = 'TERVERIFIKASI' WHERE id = $1",
        [pel.laporanPelatihanId]
      );
    });

    await expect(
      addPelatihanPeserta({
        adminUserId,
        petugasId: adminPetugasId,
        pelatihanId: pel.pelatihanId,
        nama: "Peserta Ilegal",
        jenisKelamin: "P",
        nik: "3528099999999999",
        ip: "127.0.0.1",
      })
    ).rejects.toThrow();

    await expect(
      bulkSoftDeletePelatihan({
        adminUserId,
        petugasId: adminPetugasId,
        pelatihanIds: [pel.pelatihanId],
        ip: "127.0.0.1",
      })
    ).rejects.toThrow();
  });

  it("T-20, T-24, T-31 & Audit Log Append-Only: Berita DRAFT, Petugas Wajib, Dashboard SIPJAKI", async () => {
    await withTx({ role: "ADMIN_DINAS", userId: adminUserId }, async (client) => {
      await client.query(
        "INSERT INTO berita (judul, slug, isi, status) VALUES ('Berita Rahasia Draft', $1, 'Isi berita draft panjang sekali', 'DRAFT')",
        [`draft-${Date.now()}`]
      );
    });
    const anonBerita = await beritaHandler(new Request("http://localhost/api/berita"));
    const anonBeritaBody = await anonBerita.json();
    expect(
      anonBeritaBody.data.items.some((b: { status: string }) => b.status === "DRAFT")
    ).toBe(false);

    await expect(
      withTx({ role: "ADMIN_DINAS", userId: adminUserId }, async (client) => {
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: adminUserId,
          petugasId: null,
          aksi: "AKSI_TANPA_PETUGAS",
          entitas: "objek",
        });
      })
    ).rejects.toThrow();

    await withTx({ role: "ADMIN_DINAS", userId: adminUserId }, async (client) => {
      await client.query(
        "UPDATE konfigurasi_tahun SET kecelakaan_nihil = TRUE WHERE tahun = 2026"
      );
    });
    const dash = await getDashboardWilayah(
      { role: "ADMIN_DINAS", userId: adminUserId },
      2026
    );
    const sipjaki = dash.indikator.find((i) => i.kode === "SIPJAKI")!;
    const comp3 = (sipjaki.detail as Array<{ komponen: string; terpenuhi: boolean }>).find(
      (c) => c.komponen.includes("Kecelakaan")
    );
    expect(comp3?.terpenuhi).toBe(true);

    await expect(
      withTx({ role: "SYSTEM" }, async (client) => {
        await client.query("DELETE FROM audit_log");
      })
    ).rejects.toThrow();
  });

  it("T-18 & T-26: Impor Excel Paket (validasi baris + tamu) dan Lockout 5x gagal login", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Paket");
    ws.addRow([
      "tahun",
      "nama",
      "nomor_kontrak",
      "skpd",
      "nilai_kontrak",
      "mulai",
      "selesai",
      "sumber_dana",
      "jenis_kontrak",
      "karakteristik",
      "penyedia_nib",
      "penyedia_nama",
    ]);
    ws.addRow([
      2026,
      "Paket Jalan Pamekasan",
      `KTR-${Date.now()}`,
      "DPRKP Pamekasan",
      500000000,
      "2026-03-01",
      "2026-09-30",
      "DAU",
      "HARGA_SATUAN",
      "TAHUN_TUNGGAL",
      `812000${Date.now()}`,
      "CV Penyedia Excel",
    ]);
    ws.addRow([
      2026,
      "Paket Gagal Tanggal",
      `KTR-ERR-${Date.now()}`,
      "DPRKP",
      -100,
      "2026-10-01",
      "2026-09-01",
      "DAU",
      "HARGA_SATUAN",
      "TAHUN_TUNGGAL",
      "12345",
      "CV Error",
    ]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const imp = await importPaketExcel({
      adminUserId,
      petugasId: adminPetugasId,
      buffer: buf,
      partialImport: true,
      ip: "127.0.0.1",
    });
    expect(imp.importedCount).toBe(1);
    expect(imp.errors.length).toBe(1);

    const lockRand = crypto.randomInt(100000, 999999);
    const lockEmail = `locktest.${Date.now()}.${lockRand}@example.com`;
    const regLock = await registerPublik(
      {
        email: lockEmail,
        password: "Password123!",
        jenis_pemohon: "PEMILIK_BANGUNAN",
        sub_jenis: "PERORANGAN",
        nama: "Pemilik Lock",
        npwp: `998877665${lockRand}`,
        nik: `352805${String(Date.now()).slice(-4)}${lockRand}`,
        alamat: "Pamekasan",
        kontak: "081234567000",
        consentAccepted: true,
        dokumen: [
          { jenis: "KTP", file_id: fileKtpLockId },
          { jenis: "NPWP", file_id: fileNpwpLockId },
        ],
      },
      "127.0.0.1"
    );
    await verifyContactToken(regLock.verificationToken, "127.0.0.1");

    for (let i = 1; i <= 5; i++) {
      const failRes = await loginHandler(
        jsonReq("http://localhost/api/auth/login", "POST", {
          email: lockEmail,
          password: "WrongPassword!",
        })
      );
      expect(failRes.status).toBe(401);
    }

    const lockedRes = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: lockEmail,
        password: "Password123!",
      })
    );
    expect(lockedRes.status).toBe(403);
  });

  it("Rekanan: Registrasi Rekanan -> Approval Admin -> Login -> SDM/Sertifikat & Paket (Auto-Verify Admin vs Pending User)", async () => {
    const uniq = Date.now();
    const emailRek = `rekanan.${uniq}@example.com`;
    const nibRek = `923000${uniq}`;

    const regRes = await registerRekananHandler(
      jsonReq("http://localhost/api/auth/register-rekanan", "POST", {
        nama_perusahaan: "PT Rekanan Pamekasan",
        npwp: `02${String(uniq).slice(-9)}6090`,
        nib: nibRek,
        alamat: "Jl. Raya Nyalaran Pamekasan",
        nama_pemilik: "Budi Santoso",
        email: emailRek,
        telepon: "081299988877",
        kualifikasi: "Menengah",
        klasifikasi: "Bangunan Sipil",
        asosiasi: "GAPENSI",
      })
    );
    expect(regRes.status).toBe(201);
    const regBody = (await regRes.json()).data as { pemohonId: string; statusVerifikasi: string };
    expect(regBody.statusVerifikasi).toBe("MENUNGGU_VERIFIKASI");

    // Admin menyetujui rekanan -> status_akun AKTIF + menghasilkan temporaryPassword (saat SMTP lokal kosong)
    const approveRes = await verifyAkunHandler(
      jsonReq(
        `http://localhost/api/admin/akun/${regBody.pemohonId}/verify`,
        "POST",
        { keputusan: "TERVERIFIKASI", petugas_id: adminPetugasId },
        { authorization: `Bearer ${adminToken}` }
      ),
      { params: Promise.resolve({ id: regBody.pemohonId }) }
    );
    expect(approveRes.status).toBe(200);
    const approveBody = (await approveRes.json()).data as {
      status_verifikasi: string;
      temporaryPassword?: string;
    };
    expect(approveBody.status_verifikasi).toBe("TERVERIFIKASI");
    expect(approveBody.temporaryPassword).toBeTruthy();

    // Login rekanan dengan email & kata sandi sementara
    const loginRek = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: emailRek,
        password: approveBody.temporaryPassword,
      })
    );
    expect(loginRek.status).toBe(200);
    const rekCookie = loginRek.headers.get("set-cookie") ?? "";
    const rekToken = decodeURIComponent(rekCookie.match(/sipjaki_session=([^;]+)/)![1]);

    // 1) Rekanan input SDM -> status MENUNGGU_VERIFIKASI
    const sdmUserRes = await sdmCreateHandler(
      jsonReq(
        "http://localhost/api/sdm",
        "POST",
        {
          nama: "Ahmad Teknik",
          nik: `352804${String(uniq).slice(-10)}`,
          jenis_kelamin: "L",
          jabatan_kerja: "Pelaksana Lapangan",
        },
        { authorization: `Bearer ${rekToken}` }
      )
    );
    expect(sdmUserRes.status).toBe(201);
    const sdmUserData = (await sdmUserRes.json()).data as { id: string; status_verifikasi: string };
    expect(sdmUserData.status_verifikasi).toBe("MENUNGGU_VERIFIKASI");

    // 2) Rekanan tambah Sertifikat pada SDM -> status MENUNGGU_VERIFIKASI
    const certUserRes = await sdmCertCreateHandler(
      jsonReq(
        "http://localhost/api/sdm/sertifikat",
        "POST",
        {
          sdm_id: sdmUserData.id,
          jenis_sertifikat: "SKK",
          nomor_sertifikat: `SKK-${uniq}`,
          klasifikasi: "Sipil",
          jenjang: "Jenjang 5",
        },
        { authorization: `Bearer ${rekToken}` }
      )
    );
    expect(certUserRes.status).toBe(201);
    const certUserData = (await certUserRes.json()).data as { id: string; status_verifikasi: string };
    expect(certUserData.status_verifikasi).toBe("MENUNGGU_VERIFIKASI");

    // 3) Admin input SDM langsung -> OTOMATIS TERVERIFIKASI
    const sdmAdminRes = await sdmCreateHandler(
      jsonReq(
        "http://localhost/api/sdm",
        "POST",
        {
          pemohon_id: regBody.pemohonId,
          nama: "Siti Pengawas",
          jenis_kelamin: "P",
          jabatan_kerja: "Ahli K3 Konstruksi",
          petugas_id: adminPetugasId,
        },
        { authorization: `Bearer ${adminToken}` }
      )
    );
    expect(sdmAdminRes.status).toBe(201);
    expect((await sdmAdminRes.json()).data.status_verifikasi).toBe("TERVERIFIKASI");

    // 4) Admin verifikasi SDM & Sertifikat user -> TERVERIFIKASI, lalu hapus oleh user ditolak (403)
    const verSdm = await sdmVerifyHandler(
      jsonReq(
        `http://localhost/api/sdm/${sdmUserData.id}/verify`,
        "POST",
        { keputusan: "TERVERIFIKASI", petugas_id: adminPetugasId },
        { authorization: `Bearer ${adminToken}` }
      ),
      { params: Promise.resolve({ id: sdmUserData.id }) }
    );
    expect(verSdm.status).toBe(200);

    const verCert = await sdmCertVerifyHandler(
      jsonReq(
        `http://localhost/api/sdm/sertifikat/${certUserData.id}/verify`,
        "POST",
        { keputusan: "TERVERIFIKASI", petugas_id: adminPetugasId },
        { authorization: `Bearer ${adminToken}` }
      ),
      { params: Promise.resolve({ id: certUserData.id }) }
    );
    expect(verCert.status).toBe(200);

    const blockDelSdm = await sdmDeleteHandler(
      new Request(`http://localhost/api/sdm/${sdmUserData.id}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${rekToken}` },
      }),
      { params: Promise.resolve({ id: sdmUserData.id }) }
    );
    expect(blockDelSdm.status).toBe(403);

    // 5) RLS isolation: User A tidak bisa melihat SDM milik Rekanan
    const sdmSeenByA = await sdmListHandler(
      new Request("http://localhost/api/sdm", {
        headers: { authorization: `Bearer ${tokenA}` },
      })
    );
    expect(sdmSeenByA.status).toBe(200);
    const sdmABody = (await sdmSeenByA.json()).data as { items: Array<{ id: string }> };
    expect(sdmABody.items.some((s) => s.id === sdmUserData.id)).toBe(false);

    // 6) Paket Pekerjaan: input user -> MENUNGGU_VERIFIKASI, input Admin -> OTOMATIS TERVERIFIKASI
    let sumberDanaId!: string;
    let jenisKontrakId!: string;
    await withTx({ role: "SYSTEM" }, async (client) => {
      const sd = await client.query<{ id: string }>("SELECT id FROM master_sumber_dana WHERE aktif = TRUE LIMIT 1");
      const jk = await client.query<{ id: string }>("SELECT id FROM master_jenis_kontrak WHERE aktif = TRUE LIMIT 1");
      sumberDanaId = sd.rows[0].id;
      jenisKontrakId = jk.rows[0].id;
    });

    const pkUserRes = await paketCreateHandler(
      jsonReq(
        "http://localhost/api/paket",
        "POST",
        {
          tahun: 2026,
          nama: "Paket Input Rekanan",
          nomor_kontrak: `KTR-REK-${uniq}`,
          skpd: "DPRKP Kab. Pamekasan",
          nilai_kontrak: 250000000,
          mulai: "2026-04-01",
          selesai: "2026-09-01",
          sumber_dana_id: sumberDanaId,
          jenis_kontrak_id: jenisKontrakId,
          karakteristik: "TAHUN_TUNGGAL",
        },
        { authorization: `Bearer ${rekToken}` }
      )
    );
    expect(pkUserRes.status).toBe(201);
    const pkUserData = (await pkUserRes.json()).data as { id: string; status_verifikasi: string };
    expect(pkUserData.status_verifikasi).toBe("MENUNGGU_VERIFIKASI");

    const pkAdminRes = await paketCreateHandler(
      jsonReq(
        "http://localhost/api/paket",
        "POST",
        {
          tahun: 2026,
          nama: "Paket Input Langsung Admin",
          nomor_kontrak: `KTR-ADM-${uniq}`,
          skpd: "DPRKP Kab. Pamekasan",
          nilai_kontrak: 400000000,
          mulai: "2026-04-01",
          selesai: "2026-09-01",
          sumber_dana_id: sumberDanaId,
          jenis_kontrak_id: jenisKontrakId,
          karakteristik: "TAHUN_TUNGGAL",
          penyedia_pemohon_id: regBody.pemohonId,
          petugas_id: adminPetugasId,
        },
        { authorization: `Bearer ${adminToken}` }
      )
    );
    expect(pkAdminRes.status).toBe(201);
    expect((await pkAdminRes.json()).data.status_verifikasi).toBe("TERVERIFIKASI");

    const verPk = await paketVerifyHandler(
      jsonReq(
        `http://localhost/api/paket/${pkUserData.id}/verify`,
        "POST",
        { keputusan: "TERVERIFIKASI", petugas_id: adminPetugasId },
        { authorization: `Bearer ${adminToken}` }
      ),
      { params: Promise.resolve({ id: pkUserData.id }) }
    );
    expect(verPk.status).toBe(200);
    expect((await verPk.json()).data.status_verifikasi).toBe("TERVERIFIKASI");

    // 7) Regression: File sertifikat SDM yang diunggah Admin dapat diunduh rekanan pemilik (RLS p_file_select), tidak bisa oleh User A
    const certFd = new FormData();
    certFd.append("file", new Blob([Buffer.from("%PDF-1.7\n%admin-cert")], { type: "application/pdf" }), "skk-admin.pdf");
    const upCertRes = await fileUploadHandler(
      new Request("http://localhost/api/files", {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: certFd,
      })
    );
    expect(upCertRes.status).toBe(201);
    const adminCertFileId = (await upCertRes.json()).data.id as string;

    const admCertAttach = await sdmCertCreateHandler(
      jsonReq(
        "http://localhost/api/sdm/sertifikat",
        "POST",
        {
          sdm_id: sdmUserData.id,
          jenis_sertifikat: "SKK",
          nomor_sertifikat: `SKK-ADM-${uniq}`,
          klasifikasi: "Gedung",
          file_id: adminCertFileId,
          petugas_id: adminPetugasId,
        },
        { authorization: `Bearer ${adminToken}` }
      )
    );
    expect(admCertAttach.status).toBe(201);

    const ownerDl = await fileDownloadHandler(
      new Request(`http://localhost/api/files/${adminCertFileId}`, {
        headers: { authorization: `Bearer ${rekToken}` },
      }),
      { params: Promise.resolve({ id: adminCertFileId }) }
    );
    expect(ownerDl.status).toBe(200);

    const otherDl = await fileDownloadHandler(
      new Request(`http://localhost/api/files/${adminCertFileId}`, {
        headers: { authorization: `Bearer ${tokenA}` },
      }),
      { params: Promise.resolve({ id: adminCertFileId }) }
    );
    expect(otherDl.status).toBe(404);

    // 8) Regression: Akun NONAKTIF (belum disetujui) tidak memicu token forgot-password
    const pendingEmail = `pending.fp.${uniq}@example.com`;
    await registerRekananHandler(
      jsonReq("http://localhost/api/auth/register-rekanan", "POST", {
        nama_perusahaan: "CV Pending Lupa",
        npwp: `03${String(uniq).slice(-9)}6090`,
        nib: `933000${uniq}`,
        alamat: "Jl. Pending Pamekasan",
        nama_pemilik: "Andi",
        email: pendingEmail,
        telepon: "081211122233",
        kualifikasi: "Kecil",
        klasifikasi: "Bangunan Gedung",
        asosiasi: "ASPEKINDO",
      })
    );
    const fpPending = await forgotHandler(
      jsonReq("http://localhost/api/auth/forgot-password", "POST", { email: pendingEmail })
    );
    expect(fpPending.status).toBe(200);
    expect((await fpPending.json()).data.devResetToken).toBeUndefined();
  });

  it("Data SIPJAKI Public CMS: Profil OPD, Banner/Lampiran Publik, dan Statistik /api/publik/sipjaki", async () => {
    const uniq = Date.now();

    // Simpan snapshot profil_opd tahun 2026 sebelum uji agar data beranda publik tidak tertimpa permanen
    const prevProfil = await withTx({ role: "SYSTEM" }, async (client) => {
      const r = await client.query<{
        id: string;
        tipe_opd: string;
        kategori: string;
        bidang: string;
        seksi: string;
        level_suburusan: string;
        alamat: string;
        telepon: string;
        email: string;
        website: string | null;
        jumlah_pns: number;
        pejabat_manajerial: number;
        pejabat_fungsional: number;
        jumlah_p3k: number;
        jumlah_non_asn: number;
        data_pendukung: unknown;
        pelaksanaan_pengawasan: unknown;
      }>(
        `SELECT id, tipe_opd, kategori, bidang, seksi, level_suburusan, alamat, telepon, email, website,
                jumlah_pns, pejabat_manajerial, pejabat_fungsional, jumlah_p3k, jumlah_non_asn,
                data_pendukung, pelaksanaan_pengawasan
         FROM profil_opd
         WHERE tahun = 2026 AND deleted_at IS NULL
         LIMIT 1`
      );
      return r.rows[0] ?? null;
    });

    let createdBeritaId: string | null = null;
    try {
      // Upload banner PNG valid 1x1 untuk Profil OPD
      const bannerFd = new FormData();
      const pngBytes = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
        "base64"
      );
      bannerFd.append("file", new Blob([pngBytes], { type: "image/png" }), "banner-opd.png");
      const upBanner = await fileUploadHandler(
        new Request("http://localhost/api/files", {
          method: "POST",
          headers: { authorization: `Bearer ${adminToken}` },
          body: bannerFd,
        })
      );
      expect(upBanner.status).toBe(201);
      const bannerFileId = (await upBanner.json()).data.id as string;

      // Upload lampiran PDF untuk Berita Publik
      const berFd = new FormData();
      berFd.append("file", new Blob([Buffer.from("%PDF-1.7\n%berita-lampiran")], { type: "application/pdf" }), "lampiran-berita.pdf");
      const upBerFile = await fileUploadHandler(
        new Request("http://localhost/api/files", {
          method: "POST",
          headers: { authorization: `Bearer ${adminToken}` },
          body: berFd,
        })
      );
      expect(upBerFile.status).toBe(201);
      const beritaFileId = (await upBerFile.json()).data.id as string;

      // Simpan Profil OPD dengan Hero & Banner Publik
      const heroJudul = `Transparansi Jasa Konstruksi ${uniq}`;
      const opdRes = await profilOpdPostHandler(
        jsonReq(
          "http://localhost/api/sijaki/profil-opd",
          "POST",
          {
            tahun: 2026,
            tipe_opd: "Dinas",
            kategori: "Perumahan Rakyat & Kawasan Permukiman",
            bidang: "Bidang Jasa Konstruksi Pamekasan",
            seksi: "Seksi Pembinaan Konstruksi",
            level_suburusan: "Tusi",
            alamat: "Jl. Kabupaten Pamekasan",
            telepon: "0324-321000",
            email: "dprkp@pamekasankab.go.id",
            website: "https://sipjaki.pamekasankab.go.id",
            jumlah_pns: 12,
            pejabat_manajerial: 3,
            pejabat_fungsional: 5,
            jumlah_p3k: 1,
            jumlah_non_asn: 2,
            data_pendukung: {
              hero_judul: heroJudul,
              hero_subjudul: "Informasi publik bidang jasa konstruksi",
              tentang_bidang: "Melayani pembinaan & pengawasan jasa konstruksi.",
              banner_file_id: bannerFileId,
              banner_file_nama: "banner-opd.png",
            },
            pelaksanaan_pengawasan: { catatan: "Terlaksana sesuai jadwal" },
            petugas_id: adminPetugasId,
          },
          { authorization: `Bearer ${adminToken}` }
        )
      );
      expect(opdRes.status).toBe(200);

      // Terbitkan berita publik dengan file_id
      const berRes = await beritaCreateHandler(
        jsonReq(
          "http://localhost/api/berita",
          "POST",
          {
            judul: `Sosialisasi Publik ${uniq}`,
            isi: "Kegiatan sosialisasi penyelenggaraan jasa konstruksi Kabupaten Pamekasan.",
            status: "PUBLISHED",
            file_id: beritaFileId,
            petugas_id: adminPetugasId,
          },
          { authorization: `Bearer ${adminToken}` }
        )
      );
      expect(berRes.status).toBe(201);
      const berData = (await berRes.json()).data as { id: string };
      createdBeritaId = berData.id;

      // Akses endpoint publik /api/publik/sipjaki sebagai ANONIM (tanpa token)
      const pubRes = await publikSipjakiHandler(new Request("http://localhost/api/publik/sipjaki"));
      expect(pubRes.status).toBe(200);
      const pubJson = (await pubRes.json()).data as {
        profil: {
          bidang: string;
          data_pendukung?: Record<string, unknown>;
          banner_file?: { id: string } | null;
        } | null;
        statistik: {
          total_paket_terverifikasi: number;
          total_rekanan_terverifikasi: number;
          total_berita_published: number;
        };
        paket: Array<Record<string, unknown>>;
        berita: Array<{ id: string; file_id?: string | null }>;
      };

      expect(pubJson.profil?.bidang).toBe("Bidang Jasa Konstruksi Pamekasan");
      expect(pubJson.profil?.data_pendukung?.hero_judul).toBe(heroJudul);
      expect(pubJson.profil?.banner_file?.id).toBe(bannerFileId);
      expect(pubJson.statistik.total_berita_published).toBeGreaterThanOrEqual(1);

      const foundBerita = pubJson.berita.find((b) => b.id === berData.id);
      expect(foundBerita?.file_id).toBe(beritaFileId);

      // Pastikan tidak ada field PII sensitif di data paket publik
      for (const pk of pubJson.paket) {
        expect(pk.nik_encrypted).toBeUndefined();
        expect(pk.npwp_encrypted).toBeUndefined();
      }

      // ANONIM bisa mengunduh banner Profil OPD & lampiran Berita PUBLISHED via /api/files/[id]
      const anonBannerDl = await fileDownloadHandler(
        new Request(`http://localhost/api/files/${bannerFileId}`),
        { params: Promise.resolve({ id: bannerFileId }) }
      );
      expect(anonBannerDl.status).toBe(200);

      const anonBeritaDl = await fileDownloadHandler(
        new Request(`http://localhost/api/files/${beritaFileId}`),
        { params: Promise.resolve({ id: beritaFileId }) }
      );
      expect(anonBeritaDl.status).toBe(200);
    } finally {
      await withTx({ role: "SYSTEM" }, async (client) => {
        if (createdBeritaId) {
          await client.query("UPDATE berita SET deleted_at = NOW() WHERE id = $1", [createdBeritaId]);
        }
        if (prevProfil) {
          await client.query(
            `UPDATE profil_opd
             SET tipe_opd = $2, kategori = $3, bidang = $4, seksi = $5, level_suburusan = $6,
                 alamat = $7, telepon = $8, email = $9, website = $10,
                 jumlah_pns = $11, pejabat_manajerial = $12, pejabat_fungsional = $13,
                 jumlah_p3k = $14, jumlah_non_asn = $15,
                 data_pendukung = $16::jsonb, pelaksanaan_pengawasan = $17::jsonb, updated_at = NOW()
             WHERE id = $1`,
            [
              prevProfil.id,
              prevProfil.tipe_opd,
              prevProfil.kategori,
              prevProfil.bidang,
              prevProfil.seksi,
              prevProfil.level_suburusan,
              prevProfil.alamat,
              prevProfil.telepon,
              prevProfil.email,
              prevProfil.website,
              prevProfil.jumlah_pns,
              prevProfil.pejabat_manajerial,
              prevProfil.pejabat_fungsional,
              prevProfil.jumlah_p3k,
              prevProfil.jumlah_non_asn,
              JSON.stringify(prevProfil.data_pendukung ?? {}),
              JSON.stringify(prevProfil.pelaksanaan_pengawasan ?? {}),
            ]
          );
        } else {
          await client.query("UPDATE profil_opd SET deleted_at = NOW() WHERE tahun = 2026 AND deleted_at IS NULL");
        }
      });
    }
  });

  it("Rekomendasi & Tindak Lanjut: INV-11 Simak Terverifikasi -> Pelaku Usaha Kirim Bukti -> RLS -> Admin Verifikasi & Selesai", async () => {
    const uniq = Date.now();
    // 1) Siapkan objek milik Pemohon A dan permintaan Simak + Isian belum/sudah terverifikasi
    const objA = await createObjek(
      { role: "ADMIN_DINAS", userId: adminUserId },
      { pemohon_id: pemohonAId, tipe: "USAHA", nama: `BUJK Rekom ${uniq}`, lokasi: "Pamekasan" },
      adminPetugasId,
      "127.0.0.1"
    );
    await verifyObjek({
      adminUserId,
      petugasId: adminPetugasId,
      objekId: objA.id,
      keputusan: "TERVERIFIKASI",
      ip: "127.0.0.1",
    });

    let rencanaId!: string;
    let defId!: string;
    await withTx({ role: "ADMIN_DINAS", userId: adminUserId }, async (c) => {
      const ren = await c.query<{ id: string }>(
        `INSERT INTO rencana (tahun, jenis_tertib, judul, status)
         VALUES (2026, 'USAHA', 'Rencana Rekomendasi ${uniq}', 'AKTIF_DISAHKAN') RETURNING id`
      );
      rencanaId = ren.rows[0].id;
      await c.query(
        "INSERT INTO rencana_objek (rencana_id, objek_id) VALUES ($1, $2)",
        [rencanaId, objA.id]
      );
      const d = await c.query<{ id: string }>(
        "SELECT id FROM simak_definisi WHERE kode = '1.a.1' LIMIT 1"
      );
      defId = d.rows[0].id;
    });

    const ps = await createPermintaanSimak({
      adminUserId,
      petugasId: adminPetugasId,
      rencanaId,
      objekId: objA.id,
      simakDefinisiId: defId,
      sasaranPeran: "PEMILIK",
      jenisPengawasan: "RUTIN",
      ip: "127.0.0.1",
    });

    const draftIsian = await submitOrSaveSimakIsian({
      ctx: { role: "PUBLIK", userId: userAId, pemohonId: pemohonAId },
      permintaanId: ps.id,
      jawaban: { catatan: "Masih menunggu verifikasi" },
      tanggalPengawasan: "2026-11-20",
      submit: true,
      ip: "127.0.0.1",
    });

    // 2) INV-11: Ditolak membuat rekomendasi bila Simak belum TERVERIFIKASI
    const blockedRek = await rekCreateHandler(
      jsonReq(
        "http://localhost/api/rekomendasi",
        "POST",
        {
          simak_isian_id: draftIsian.id,
          uraian: "Temuan uji coba INV-11 belum diverifikasi",
          tindakan: "Tindakan uji coba INV-11 belum diverifikasi",
          tenggat: "2026-12-20",
          petugas_id: adminPetugasId,
        },
        { authorization: `Bearer ${adminToken}` }
      )
    );
    expect(blockedRek.status).toBe(400);

    // Verifikasi Simak lebih dulu
    await verifySimakIsian({
      adminUserId,
      petugasId: adminPetugasId,
      isianId: draftIsian.id,
      keputusan: "TERVERIFIKASI",
      kesimpulan: "Perlu melengkapi bukti SBU",
      ip: "127.0.0.1",
    });

    // 3) Admin menerbitkan Rekomendasi atas Simak TERVERIFIKASI
    const createdRek = await rekCreateHandler(
      jsonReq(
        "http://localhost/api/rekomendasi",
        "POST",
        {
          simak_isian_id: draftIsian.id,
          uraian: "Ditemukan dokumen klasifikasi SBU belum diperbarui",
          tindakan: "Unggah salinan SBU aktif paling lambat sesuai tenggat",
          tenggat: "2026-12-25",
          sampaikan_langsung: true,
          petugas_id: adminPetugasId,
        },
        { authorization: `Bearer ${adminToken}` }
      )
    );
    expect(createdRek.status).toBe(201);
    const rekId = (await createdRek.json()).data.id as string;

    // Tidak bisa langsung SELESAI bila belum ada bukti TERVERIFIKASI
    const earlyClose = await rekPatchHandler(
      jsonReq(
        `http://localhost/api/rekomendasi/${rekId}`,
        "PATCH",
        { aksi: "SELESAI", petugas_id: adminPetugasId },
        { authorization: `Bearer ${adminToken}` }
      ),
      { params: Promise.resolve({ id: rekId }) }
    );
    expect(earlyClose.status).toBe(400);

    // 4) User A pemilik objek bisa melihat rekomendasi & mengirim bukti tindak lanjut
    const listA = await rekListHandler(
      new Request("http://localhost/api/rekomendasi?jenis_tertib=USAHA", {
        headers: { authorization: `Bearer ${tokenA}` },
      })
    );
    expect(listA.status).toBe(200);
    const listAData = (await listA.json()).data as { items: Array<{ id: string }> };
    expect(listAData.items.some((i) => i.id === rekId)).toBe(true);

    // User B (bukan pemilik objek A) terisolasi oleh RLS saat mengakses atau kirim bukti
    const loginB = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: `b@test.local`,
        password: "Password!123",
      })
    ).catch(() => null);
    // Verifikasi isolasi langsung ke /api/rekomendasi/[id]/tindak-lanjut memakai file milik userA tidak boleh lewat user lain
    const tlFd = new FormData();
    tlFd.append("file", new Blob([Buffer.from("%PDF-1.7\n%bukti-sbu")], { type: "application/pdf" }), "bukti-sbu.pdf");
    const upTl = await fileUploadHandler(
      new Request("http://localhost/api/files", {
        method: "POST",
        headers: { authorization: `Bearer ${tokenA}` },
        body: tlFd,
      })
    );
    expect(upTl.status).toBe(201);
    const tlFileId = (await upTl.json()).data.id as string;
    void loginB;

    const subTl = await rekTlSubmitHandler(
      jsonReq(
        `http://localhost/api/rekomendasi/${rekId}/tindak-lanjut`,
        "POST",
        {
          uraian: "Sudah memperbarui SBU dan melampirkan bukti pengesahan",
          file_id: tlFileId,
        },
        { authorization: `Bearer ${tokenA}` }
      ),
      { params: Promise.resolve({ id: rekId }) }
    );
    expect(subTl.status).toBe(201);
    const tlId = (await subTl.json()).data.id as string;

    // Antrean notifikasi admin mencatat tindak_lanjut MENUNGGU_VERIFIKASI
    const notifRes = await adminNotifHandler(
      new Request("http://localhost/api/admin/notifikasi", {
        headers: { authorization: `Bearer ${adminToken}` },
      })
    );
    expect(notifRes.status).toBe(200);
    const notifJson = (await notifRes.json()).data as { counts: { tindak_lanjut: number } };
    expect(notifJson.counts.tindak_lanjut).toBeGreaterThanOrEqual(1);

    // 5) Admin memverifikasi bukti tindak lanjut & menutup rekomendasi SELESAI
    const verTl = await rekTlVerifyHandler(
      jsonReq(
        `http://localhost/api/rekomendasi/tindak-lanjut/${tlId}/verify`,
        "POST",
        {
          keputusan: "TERVERIFIKASI",
          tutup_selesai: true,
          petugas_id: adminPetugasId,
        },
        { authorization: `Bearer ${adminToken}` }
      ),
      { params: Promise.resolve({ tlId }) }
    );
    expect(verTl.status).toBe(200);
    const verTlData = (await verTl.json()).data as { status_verifikasi: string; rekomendasi_status?: string };
    expect(verTlData.status_verifikasi).toBe("TERVERIFIKASI");
    expect(verTlData.rekomendasi_status).toBe("SELESAI");

    // Verifikasi isolasi RLS DB langsung untuk Pemohon B tidak bisa baca rekomendasi objek Pemohon A
    const rlsBCount = await withTx(
      { role: "PUBLIK", userId: userBId, pemohonId: pemohonBId },
      async (c) => {
        const res = await c.query("SELECT id FROM rekomendasi WHERE id = $1", [rekId]);
        return res.rowCount ?? 0;
      }
    );
    expect(rlsBCount).toBe(0);
  });

  it("Admin Akun: Kirim ulang akses & hapus akun rekanan (blokir 409 jika punya data aktif)", async () => {
    const uniq = Date.now() + 91;
    const emailHapus = `hapus.${uniq}@example.com`;
    const regDelRes = await registerRekananHandler(
      jsonReq("http://localhost/api/auth/register-rekanan", "POST", {
        nama_perusahaan: `CV Hapus Test ${uniq}`,
        npwp: `02.111.222.3-444.${String(uniq).slice(-3)}`,
        nib: `777${String(uniq).slice(-10)}`,
        alamat: "Jl. Raya Pamekasan No. 8",
        nama_pemilik: "Tester Hapus",
        email: emailHapus,
        telepon: "081233344455",
        kualifikasi: "Kecil",
        klasifikasi: "Bangunan Gedung",
        asosiasi: "GAPENSI",
      })
    );
    expect(regDelRes.status).toBe(201);
    const regDelBody = (await regDelRes.json()).data as { pemohonId: string };

    // Setujui dulu agar bisa uji resend-access
    const verRes = await verifyAkunHandler(
      jsonReq(
        `http://localhost/api/admin/akun/${regDelBody.pemohonId}/verify`,
        "POST",
        { keputusan: "TERVERIFIKASI", petugas_id: adminPetugasId },
        { authorization: `Bearer ${adminToken}` }
      ),
      { params: Promise.resolve({ id: regDelBody.pemohonId }) }
    );
    expect(verRes.status).toBe(200);

    const resendRes = await resendAccessHandler(
      jsonReq(
        `http://localhost/api/admin/akun/${regDelBody.pemohonId}/resend-access`,
        "POST",
        { petugas_id: adminPetugasId },
        { authorization: `Bearer ${adminToken}` }
      ),
      { params: Promise.resolve({ id: regDelBody.pemohonId }) }
    );
    expect(resendRes.status).toBe(200);
    const resendBody = (await resendRes.json()).data as { temporaryPassword?: string };
    expect(resendBody.temporaryPassword).toBeTruthy();

    // Hapus akun bersih yang belum punya objek/paket/sdm/simak
    const delOk = await deleteAkunHandler(
      new Request(`http://localhost/api/admin/akun/${regDelBody.pemohonId}`, {
        method: "DELETE",
        headers: {
          authorization: `Bearer ${adminToken}`,
          "x-petugas-id": adminPetugasId,
        },
      }),
      { params: Promise.resolve({ id: regDelBody.pemohonId }) }
    );
    expect(delOk.status).toBe(200);

    // Akun yang baru terhapus tidak bisa login lagi
    const loginAfterDel = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: emailHapus,
        password: resendBody.temporaryPassword,
      })
    );
    expect(loginAfterDel.status).toBe(401);

    // Pemohon A masih punya objek/SDM aktif -> harus ditolak 409 Conflict
    const delConflict = await deleteAkunHandler(
      new Request(`http://localhost/api/admin/akun/${pemohonAId}`, {
        method: "DELETE",
        headers: {
          authorization: `Bearer ${adminToken}`,
          "x-petugas-id": adminPetugasId,
        },
      }),
      { params: Promise.resolve({ id: pemohonAId }) }
    );
    expect(delConflict.status).toBe(409);
  });
});

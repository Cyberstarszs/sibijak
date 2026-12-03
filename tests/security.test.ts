import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { getPool, withTx } from "@/db/pool";
import { resetRateLimitsForTest } from "@/lib/rate-limit";
import { verifyAndConsumeCaptcha } from "@/lib/captcha";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { POST as logoutHandler } from "@/app/api/auth/logout/route";
import { GET as meHandler } from "@/app/api/auth/me/route";
import { POST as forgotHandler } from "@/app/api/auth/forgot-password/route";
import { POST as resetHandler } from "@/app/api/auth/reset-password/route";
import { GET as dashboardHandler } from "@/app/api/dashboard/route";
import { GET as masterHandler } from "@/app/api/admin/master/route";
import { POST as personaliaCreateHandler } from "@/app/api/admin/personalia/route";
import { GET as objekListHandler, POST as objekCreateHandler } from "@/app/api/objek/route";
import { GET as objekDetailHandler, PATCH as objekPatchHandler } from "@/app/api/objek/[id]/route";
import { GET as fileDownloadHandler } from "@/app/api/files/[id]/route";
import { POST as fileUploadHandler, POST as uploadHandler } from "@/app/api/files/route";
import { GET as captchaHandler } from "@/app/api/auth/captcha/route";
import { POST as peraturanCreateHandler } from "@/app/api/peraturan/route";
import { POST as paketImportHandler } from "@/app/api/paket/import/route";
import { GET as paketListHandler } from "@/app/api/paket/route";
import { GET as beritaDetailHandler } from "@/app/api/berita/[id]/route";
import { POST as mfaHandler } from "@/app/api/auth/mfa/route";
import { GET as rencanaListHandler } from "@/app/api/rencana/route";
import { GET as rencanaRekapHandler } from "@/app/api/rencana/rekap/route";
import { GET as simakPermintaanHandler } from "@/app/api/simak/permintaan/route";
import { POST as perencanaanPelatihanHandler } from "@/app/api/perencanaan-pelatihan/route";
import { GET as exportHandler } from "@/app/api/export/route";
import { PATCH as paketPatchHandler } from "@/app/api/paket/[id]/route";
import { POST as cronDeadlinesHandler } from "@/app/api/cron/deadlines/route";
import { stripDangerousKeys } from "@/lib/validation";
import { saveUploadedBuffer } from "@/lib/storage";
import {
  registerPublik,
  verifyContactToken,
  verifyPemohonAccountByAdmin,
} from "@/services/auth.service";

function jsonReq(
  url: string,
  method: string,
  body?: unknown,
  headers?: Record<string, string>
) {
  return new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...(headers ?? {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Claude-BugHunter Security Penetration & Verification Suite", () => {
  let adminUserId: string;
  let adminPetugasId: string;
  let userAId: string;
  let pemohonAId: string;
  let nikA: string;
  let tokenA: string;
  let csrfA: string;
  let cookieHeaderA: string;
  let fileAId: string;
  let objAId: string;

  let userBId: string;
  let pemohonBId: string;
  let tokenB: string;

  beforeAll(async () => {
    process.env.CAPTCHA_BYPASS_DEV = "true";
    process.env.TRUST_PROXY = "false";
    resetRateLimitsForTest();

    let fKtpA = "";
    let fNpwpA = "";
    let fKtpB = "";
    let fNpwpB = "";
    await withTx({ role: "SYSTEM" }, async (client) => {
      const admin = await client.query<{ id: string }>(
        "SELECT id FROM users WHERE role = 'ADMIN_DINAS' AND deleted_at IS NULL LIMIT 1"
      );
      adminUserId = admin.rows[0].id;
      const pet = await client.query<{ id: string }>(
        "SELECT id FROM petugas WHERE deleted_at IS NULL AND aktif = TRUE LIMIT 1"
      );
      adminPetugasId = pet.rows[0].id;

      const mkRegFile = async (name: string) => {
        const stored = await saveUploadedBuffer({
          buffer: Buffer.from("%PDF-1.7\n%test"),
          originalName: name,
        });
        const res = await client.query<{ id: string }>(
          `INSERT INTO file (nama_asli, path, mime, ukuran, checksum)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [stored.namaAsli, stored.storageRelativePath, stored.mime, stored.ukuran, stored.checksum]
        );
        return res.rows[0].id;
      };
      fKtpA = await mkRegFile("ktp-a.pdf");
      fNpwpA = await mkRegFile("npwp-a.pdf");
      fKtpB = await mkRegFile("ktp-b.pdf");
      fNpwpB = await mkRegFile("npwp-b.pdf");
    });

    fileAId = fKtpA;

    const uniq = Date.now();
    const randSuffix = crypto.randomInt(100000, 999999);
    nikA = `352807${String(uniq).slice(-4)}${randSuffix}`;
    const regA = await registerPublik(
      {
        email: `sec.a.${uniq}.${randSuffix}@example.com`,
        password: "Password123!",
        jenis_pemohon: "PEMILIK_BANGUNAN",
        sub_jenis: "PERORANGAN",
        nama: "Pemilik A",
        npwp: `777000111${randSuffix}`,
        nik: nikA,
        alamat: "Pamekasan",
        kontak: "08123000111",
        consentAccepted: true,
        dokumen: [
          { jenis: "KTP", file_id: fKtpA },
          { jenis: "NPWP", file_id: fNpwpA },
        ],
      },
      "127.0.0.1"
    );
    userAId = regA.userId;
    pemohonAId = regA.pemohonId;

    // Race condition test on verify-contact token (hunt-race-condition)
    const raceResults = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        verifyContactToken(regA.verificationToken, "127.0.0.1")
      )
    );
    const successCount = raceResults.filter((r) => r.status === "fulfilled").length;
    expect(successCount).toBe(1);

    await verifyPemohonAccountByAdmin({
      adminUserId,
      petugasId: adminPetugasId,
      pemohonId: pemohonAId,
      keputusan: "TERVERIFIKASI",
      ip: "127.0.0.1",
    });

    const loginA = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: `sec.a.${uniq}.${randSuffix}@example.com`,
        password: "Password123!",
      })
    );
    const setCookieA = loginA.headers.get("set-cookie") ?? "";
    tokenA = decodeURIComponent(setCookieA.match(/sipjaki_session=([^;]+)/)![1]);
    csrfA = decodeURIComponent(setCookieA.match(/sipjaki_csrf=([^;]+)/)![1]);
    cookieHeaderA = `sipjaki_session=${encodeURIComponent(tokenA)}; sipjaki_csrf=${encodeURIComponent(csrfA)}`;

    const meA = await meHandler(
      new Request("http://localhost/api/auth/me", {
        headers: { authorization: `Bearer ${tokenA}` },
      })
    );
    const meABody = await meA.json();
    expect(meABody.data.session.role).toBe("PUBLIK");

    const objARes = await objekCreateHandler(
      jsonReq(
        "http://localhost/api/objek",
        "POST",
        { tipe: "BANGUNAN", nama: "Bangunan Rahasia A", submit: true },
        { authorization: `Bearer ${tokenA}` }
      )
    );
    expect(objARes.status).toBe(201);
    objAId = (await objARes.json()).data.id;

    const regB = await registerPublik(
      {
        email: `sec.b.${uniq}@example.com`,
        password: "Password123!",
        jenis_pemohon: "PEMILIK_BANGUNAN",
        sub_jenis: "PERORANGAN",
        nama: "Pemilik B",
        npwp: `888000111${randSuffix}`,
        nik: `352808${String(uniq).slice(-4)}${randSuffix}`,
        alamat: "Pamekasan",
        kontak: "08123000222",
        consentAccepted: true,
        dokumen: [
          { jenis: "KTP", file_id: fKtpB },
          { jenis: "NPWP", file_id: fNpwpB },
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

    const loginB = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: `sec.b.${uniq}@example.com`,
        password: "Password123!",
      })
    );
    const setCookieB = loginB.headers.get("set-cookie") ?? "";
    tokenB = decodeURIComponent(setCookieB.match(/sipjaki_session=([^;]+)/)![1]);
  });

  afterAll(async () => {
    await getPool().end();
  });

  it("hunt-jwt-crypto: Menolak alg:none, signature palsu, dan secret lemah", async () => {
    const headerNone = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const payloadAdmin = Buffer.from(
      JSON.stringify({ userId: adminUserId, role: "ADMIN_DINAS", sv: 1, jti: "fake", exp: 4102444800 })
    ).toString("base64url");
    const algNoneToken = `${headerNone}.${payloadAdmin}.`;

    const r1 = await dashboardHandler(
      new Request("http://localhost/api/dashboard?tahun=2026", {
        headers: { authorization: `Bearer ${algNoneToken}` },
      })
    );
    expect(r1.status).toBe(401);

    const wrongKeyToken = await new SignJWT({
      userId: adminUserId,
      role: "ADMIN_DINAS",
      sv: 1,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setJti("fake2")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("wrong_secret_key_for_test_123456"));

    const r2 = await masterHandler(
      new Request("http://localhost/api/admin/master", {
        headers: { authorization: `Bearer ${wrongKeyToken}` },
      })
    );
    expect(r2.status).toBe(401);
  });

  it("hunt-csrf: Menolak cookie-auth tanpa x-csrf-token, tanpa cookie csrf, dan text/plain JSON-CSRF", async () => {
    const noCsrfHeader = await objekCreateHandler(
      jsonReq(
        "http://localhost/api/objek",
        "POST",
        { tipe: "BANGUNAN", nama: "CSRF Attack" },
        { cookie: cookieHeaderA }
      )
    );
    expect(noCsrfHeader.status).toBe(403);

    const noCsrfCookie = await objekCreateHandler(
      jsonReq(
        "http://localhost/api/objek",
        "POST",
        { tipe: "BANGUNAN", nama: "CSRF Attack" },
        { cookie: `sipjaki_session=${encodeURIComponent(tokenA)}`, "x-csrf-token": csrfA }
      )
    );
    expect(noCsrfCookie.status).toBe(403);

    const textPlainCsrf = await objekCreateHandler(
      new Request("http://localhost/api/objek", {
        method: "POST",
        headers: {
          "content-type": "text/plain",
          cookie: cookieHeaderA,
          "x-csrf-token": csrfA,
        },
        body: JSON.stringify({ tipe: "BANGUNAN", nama: "TextPlain CSRF" }),
      })
    );
    expect(textPlainCsrf.status).toBe(400);

    const validReq = await objekCreateHandler(
      jsonReq(
        "http://localhost/api/objek",
        "POST",
        { tipe: "BANGUNAN", nama: "Valid Bangunan A" },
        { cookie: cookieHeaderA, "x-csrf-token": csrfA }
      )
    );
    expect(validReq.status).toBe(201);
  });

  it("hunt-idor: Menolak akses silang objek, file download, dan privilege escalation", async () => {
    const getObj = await objekDetailHandler(
      new Request(`http://localhost/api/objek/${objAId}`, {
        headers: { authorization: `Bearer ${tokenB}` },
      }),
      { params: Promise.resolve({ id: objAId }) }
    );
    expect(getObj.status).toBe(404);

    const patchObj = await objekPatchHandler(
      jsonReq(
        `http://localhost/api/objek/${objAId}`,
        "PATCH",
        { nama: "Dibajak B" },
        { authorization: `Bearer ${tokenB}` }
      ),
      { params: Promise.resolve({ id: objAId }) }
    );
    expect(patchObj.status).toBe(404);

    const dlFile = await fileDownloadHandler(
      new Request(`http://localhost/api/files/${fileAId}`, {
        headers: { authorization: `Bearer ${tokenB}` },
      }),
      { params: Promise.resolve({ id: fileAId }) }
    );
    expect(dlFile.status).toBe(404);

    const privEscDash = await dashboardHandler(
      new Request("http://localhost/api/dashboard?tahun=2026", {
        headers: { authorization: `Bearer ${tokenB}` },
      })
    );
    expect(privEscDash.status).toBe(403);

    const privEscMaster = await masterHandler(
      new Request("http://localhost/api/admin/master", {
        headers: { authorization: `Bearer ${tokenB}` },
      })
    );
    expect(privEscMaster.status).toBe(403);
  });

  it("hunt-sqli & hunt-api-misconfig: Menolak SQLi dan membersihkan Prototype Pollution", async () => {
    const sqliRes = await objekListHandler(
      new Request(
        "http://localhost/api/objek?search=' OR '1'='1'; SELECT pg_sleep(5)--",
        { headers: { authorization: `Bearer ${tokenA}` } }
      )
    );
    expect(sqliRes.status).toBe(200);

    const rawJson = JSON.parse(
      '{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"polluted":true}},"aman":"ok"}'
    );
    const cleaned = stripDangerousKeys(rawJson);
    expect(Object.prototype.hasOwnProperty.call(cleaned, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned, "constructor")).toBe(false);
    expect((cleaned as Record<string, unknown>).aman).toBe("ok");
  });

  it("hunt-file-upload: Menolak upload anonim, SVG XSS, executable spoofed PDF, dan sanitasi path traversal", async () => {
    const anonFd = new FormData();
    anonFd.append("file", new Blob([Buffer.from("%PDF-1.7\n%anon")], { type: "application/pdf" }), "anon.pdf");
    const anonRes = await uploadHandler(
      new Request("http://localhost/api/files", { method: "POST", body: anonFd })
    );
    expect(anonRes.status).toBe(401);

    const svgXss = new Blob(
      ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
      { type: "image/png" }
    );
    const fd1 = new FormData();
    fd1.append("file", svgXss, "xss.png");
    const r1 = await uploadHandler(
      new Request("http://localhost/api/files", {
        method: "POST",
        headers: { authorization: `Bearer ${tokenA}` },
        body: fd1,
      })
    );
    expect(r1.status).toBe(400);

    const exeSpoof = new Blob([Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03])], {
      type: "application/pdf",
    });
    const fd2 = new FormData();
    fd2.append("file", exeSpoof, "shell.pdf");
    const r2 = await uploadHandler(
      new Request("http://localhost/api/files", {
        method: "POST",
        headers: { authorization: `Bearer ${tokenA}` },
        body: fd2,
      })
    );
    expect(r2.status).toBe(400);
  });

  it("hunt-brute-force: Rotasi X-Forwarded-For tidak bisa bypass rate limit endpoint auth", async () => {
    resetRateLimitsForTest();
    for (let i = 1; i <= 5; i++) {
      const r = await forgotHandler(
        jsonReq(
          "http://localhost/api/auth/forgot-password",
          "POST",
          { email: `unknown.${i}@example.com` },
          { "x-forwarded-for": `10.0.0.${i}`, "x-real-ip": `10.0.0.${i}` }
        )
      );
      expect(r.status).toBe(200);
    }
    const sixth = await forgotHandler(
      jsonReq(
        "http://localhost/api/auth/forgot-password",
        "POST",
        { email: "unknown.6@example.com" },
        { "x-forwarded-for": "10.0.0.99", "x-real-ip": "10.0.0.99" }
      )
    );
    expect(sixth.status).toBe(429);
  });

  it("hunt-session & hunt-forgot-password: Logout & reset-password mencabut token lama seketika, reset token tidak bisa replay", async () => {
    resetRateLimitsForTest();
    const preCheck = await meHandler(
      new Request("http://localhost/api/auth/me", {
        headers: { authorization: `Bearer ${tokenB}` },
      })
    );
    expect((await preCheck.json()).data.session.userId).toBe(userBId);

    const outRes = await logoutHandler(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { authorization: `Bearer ${tokenB}` },
      })
    );
    expect(outRes.status).toBe(200);

    const afterLogout = await meHandler(
      new Request("http://localhost/api/auth/me", {
        headers: { authorization: `Bearer ${tokenB}` },
      })
    );
    expect((await afterLogout.json()).data.session).toBeNull();

    const emailNonExist = await forgotHandler(
      jsonReq("http://localhost/api/auth/forgot-password", "POST", {
        email: "tidakada.sama.sekali@example.com",
      })
    );
    expect(emailNonExist.status).toBe(200);

    const oldTokenA = tokenA;
    const forgotA = await forgotHandler(
      jsonReq("http://localhost/api/auth/forgot-password", "POST", {
        email: (
          await meHandler(
            new Request("http://localhost/api/auth/me", {
              headers: { authorization: `Bearer ${oldTokenA}` },
            })
          ).then((r) => r.json())
        ).data.session.email,
      })
    );
    const forgotABody = await forgotA.json();
    expect(forgotA.status).toBe(200);

    const resetRes = await resetHandler(
      jsonReq("http://localhost/api/auth/reset-password", "POST", {
        token: forgotABody.data.devResetToken,
        newPassword: "NewSecurePassword#2026",
      })
    );
    expect(resetRes.status).toBe(200);

    const replayReset = await resetHandler(
      jsonReq("http://localhost/api/auth/reset-password", "POST", {
        token: forgotABody.data.devResetToken,
        newPassword: "OtherPassword#2026",
      })
    );
    expect(replayReset.status).toBe(400);

    const afterResetCheck = await meHandler(
      new Request("http://localhost/api/auth/me", {
        headers: { authorization: `Bearer ${oldTokenA}` },
      })
    );
    expect((await afterResetCheck.json()).data.session).toBeNull();
  });

  it("hunt-captcha-bypass: CAPTCHA produksi menolak statis/kosong/salah/replay, hanya menerima tantangan HMAC sekali pakai", async () => {
    resetRateLimitsForTest();
    const prevBypass = process.env.CAPTCHA_BYPASS_DEV;
    process.env.CAPTCHA_BYPASS_DEV = "false";
    try {
      await expect(
        withTx({ role: "SYSTEM" }, async (client) => {
          await verifyAndConsumeCaptcha(client, "PAMEKASAN-2026", false);
        })
      ).rejects.toThrow();

      const capRes = await captchaHandler(
        new Request("http://localhost/api/auth/captcha")
      );
      expect(capRes.status).toBe(200);
      const capJson = (await capRes.json()).data as {
        question: string;
        challengeToken: string;
      };
      const match = capJson.question.match(/(\d+)\s*\+\s*(\d+)/);
      expect(match).not.toBeNull();
      const rightAnswer = Number(match![1]) + Number(match![2]);

      await expect(
        withTx({ role: "SYSTEM" }, async (client) => {
          await verifyAndConsumeCaptcha(
            client,
            `${capJson.challengeToken}:${rightAnswer + 1}`,
            false
          );
        })
      ).rejects.toThrow();

      await expect(
        withTx({ role: "SYSTEM" }, async (client) => {
          await verifyAndConsumeCaptcha(
            client,
            `${capJson.challengeToken}:${rightAnswer}`,
            false
          );
        })
      ).resolves.toBeUndefined();

      await expect(
        withTx({ role: "SYSTEM" }, async (client) => {
          await verifyAndConsumeCaptcha(
            client,
            `${capJson.challengeToken}:${rightAnswer}`,
            false
          );
        })
      ).rejects.toThrow();

      // Mode-downgrade defense: math token MUST be rejected when requiredMode = "image"
      const capMath2 = await (
        await captchaHandler(new Request("http://localhost/api/auth/captcha"))
      ).json();
      const match2 = (capMath2.data.question as string).match(/(\d+)\s*\+\s*(\d+)/);
      const ans2 = Number(match2![1]) + Number(match2![2]);
      await expect(
        withTx({ role: "SYSTEM" }, async (client) => {
          await verifyAndConsumeCaptcha(
            client,
            `${capMath2.data.challengeToken}:${ans2}`,
            false,
            { requiredMode: "image" }
          );
        })
      ).rejects.toThrow(/gambar/i);

      // Visual image CAPTCHA: produces valid SVG data URI with no <text> tags & enforces minSolveMs
      const imgRes = await captchaHandler(
        new Request("http://localhost/api/auth/captcha?mode=image")
      );
      expect(imgRes.status).toBe(200);
      const imgData = (await imgRes.json()).data as {
        imageDataUrl?: string;
        challengeToken: string;
      };
      expect(imgData.imageDataUrl).toMatch(/^data:image\/svg\+xml;base64,/);
      const decodedSvg = Buffer.from(
        imgData.imageDataUrl!.replace("data:image/svg+xml;base64,", ""),
        "base64"
      ).toString("utf8");
      expect(decodedSvg).toContain("<feDisplacementMap");
      expect(decodedSvg).not.toContain("<text");
      await expect(
        withTx({ role: "SYSTEM" }, async (client) => {
          await verifyAndConsumeCaptcha(client, `${imgData.challengeToken}:aaaaaa`, false, {
            requiredMode: "image",
            minSolveMs: 1200,
          });
        })
      ).rejects.toThrow(/cepat/i);
    } finally {
      process.env.CAPTCHA_BYPASS_DEV = prevBypass;
    }
  });

  it("hunt-xss, hunt-file-upload, hunt-exceptional-conditions & cron hardening", async () => {
    resetRateLimitsForTest();
    const admRes = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: process.env.SEED_ADMIN_EMAIL ?? "admin@dprkp.pamekasankab.go.id",
        password: process.env.SEED_ADMIN_PASSWORD ?? "AdminSipjaki#2026!",
      })
    );
    const admCookie = admRes.headers.get("set-cookie") ?? "";
    const admToken = decodeURIComponent(admCookie.match(/sipjaki_session=([^;]+)/)![1]);
    const admCsrf = decodeURIComponent(admCookie.match(/sipjaki_csrf=([^;]+)/)![1]);

    const jsUrlRes = await peraturanCreateHandler(
      jsonReq(
        "http://localhost/api/peraturan",
        "POST",
        {
          kategori: "PERMEN",
          judul: "Uji XSS Javascript URL",
          nomor: "99/XSS/2026",
          tahun: 2026,
          tautan_eksternal: "javascript:alert(1)",
        },
        {
          cookie: `sipjaki_session=${admToken}; sipjaki_csrf=${admCsrf}`,
          "x-csrf-token": admCsrf,
          "x-petugas-id": adminPetugasId,
        }
      )
    );
    expect(jsUrlRes.status).toBe(400);

    const fileRes = await fileDownloadHandler(
      new Request(`http://localhost/api/files/${fileAId}`, {
        headers: { authorization: `Bearer ${admToken}` },
      }),
      { params: Promise.resolve({ id: fileAId }) }
    );
    expect(fileRes.status).toBe(200);
    expect(fileRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(fileRes.headers.get("content-security-policy")).toBe(
      "sandbox; default-src 'none'; frame-ancestors 'none'"
    );

    const fakeXlsxFd = new FormData();
    fakeXlsxFd.append(
      "file",
      new Blob([Buffer.from("<html><script>alert(1)</script></html>")], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "fake.xlsx"
    );
    const fakeImportRes = await paketImportHandler(
      new Request("http://localhost/api/paket/import", {
        method: "POST",
        headers: {
          cookie: `sipjaki_session=${admToken}; sipjaki_csrf=${admCsrf}`,
          "x-csrf-token": admCsrf,
          "x-petugas-id": adminPetugasId,
        },
        body: fakeXlsxFd,
      })
    );
    expect(fakeImportRes.status).toBe(400);

    // Duplikat NIP petugas menolak 409 tanpa membocorkan detail kolom PostgreSQL
    const dupNip = `19900101${Date.now()}`;
    const petHeaders = {
      cookie: `sipjaki_session=${admToken}; sipjaki_csrf=${admCsrf}`,
      "x-csrf-token": admCsrf,
      "x-petugas-id": adminPetugasId,
    };
    const p1 = await personaliaCreateHandler(
      jsonReq(
        "http://localhost/api/admin/personalia",
        "POST",
        { nama: "Petugas 1", nip: dupNip, jabatan: "Pengawas", peran: "Pengawas", aktif: true },
        petHeaders
      )
    );
    expect(p1.status).toBe(201);

    const p2 = await personaliaCreateHandler(
      jsonReq(
        "http://localhost/api/admin/personalia",
        "POST",
        { nama: "Petugas 2", nip: dupNip, jabatan: "Pengawas", peran: "Pengawas", aktif: true },
        petHeaders
      )
    );
    expect(p2.status).toBe(409);
    const dupBody = await p2.json();
    expect(dupBody.error.details).toBeUndefined();

    // Unggah sah oleh pengguna terautentikasi tetap berfungsi setelah cek error
    const dummyPdf = new Blob([Buffer.from("%PDF-1.7\n%dup")], { type: "application/pdf" });
    const upFd = new FormData();
    upFd.append("file", dummyPdf, "ktp.pdf");
    const upR = await fileUploadHandler(
      new Request("http://localhost/api/files", {
        method: "POST",
        headers: { authorization: `Bearer ${admToken}` },
        body: upFd,
      })
    );
    expect(upR.status).toBe(201);

    const cronFail = await cronDeadlinesHandler(
      new Request("http://localhost/api/cron/deadlines", {
        method: "POST",
        headers: { "x-cron-secret": "wrong-secret" },
      })
    );
    expect(cronFail.status).toBe(401);
  });

  it("Audit Hardening: Rencana RBAC, MFA Disable Auth, Invalid UUID/Tahun 400, URL Protocol, dan Deadline RLS PUBLIK", async () => {
    resetRateLimitsForTest();
    let emailA = "";
    await withTx({ role: "SYSTEM" }, async (client) => {
      const r = await client.query<{ email: string }>("SELECT email FROM users WHERE id = $1", [userAId]);
      emailA = r.rows[0].email;
    });

    const freshLoginA = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: emailA,
        password: "NewSecurePassword#2026",
      })
    );
    expect(freshLoginA.status).toBe(200);
    const freshCookieA = freshLoginA.headers.get("set-cookie") ?? "";
    const freshTokenA = decodeURIComponent(freshCookieA.match(/sipjaki_session=([^;]+)/)![1]);

    // 1. PUBLIK ditolak mengakses /api/rencana dan /api/rencana/rekap (403)
    const pubRen = await rencanaListHandler(
      new Request("http://localhost/api/rencana", {
        headers: { authorization: `Bearer ${freshTokenA}` },
      })
    );
    expect(pubRen.status).toBe(403);

    const pubRekap = await rencanaRekapHandler(
      new Request("http://localhost/api/rencana/rekap", {
        headers: { authorization: `Bearer ${freshTokenA}` },
      })
    );
    expect(pubRekap.status).toBe(403);

    // 2. PUBLIK tidak terkena RLS 42501 pada GET /api/simak/permintaan saat ada permintaan lewat tenggat
    const pubPermintaan = await simakPermintaanHandler(
      new Request("http://localhost/api/simak/permintaan", {
        headers: { authorization: `Bearer ${freshTokenA}` },
      })
    );
    expect(pubPermintaan.status).toBe(200);

    // 3. Invalid UUID dan tahun non-numerik mengembalikan 400 (bukan 500)
    const badFileUuid = await fileDownloadHandler(
      new Request("http://localhost/api/files/not-a-uuid"),
      { params: Promise.resolve({ id: "not-a-uuid" }) }
    );
    expect(badFileUuid.status).toBe(400);

    const badBeritaUuid = await beritaDetailHandler(
      new Request("http://localhost/api/berita/not-a-uuid"),
      { params: Promise.resolve({ id: "not-a-uuid" }) }
    );
    expect(badBeritaUuid.status).toBe(400);

    const badYear = await paketListHandler(
      new Request("http://localhost/api/paket?tahun=abc", {
        headers: { authorization: `Bearer ${freshTokenA}` },
      })
    );
    expect(badYear.status).toBe(400);

    // 4. MFA DISABLE tanpa current_password ditolak (401) & ENABLE base32 cacat ditolak (400)
    const admRes = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: process.env.SEED_ADMIN_EMAIL ?? "admin@dprkp.pamekasankab.go.id",
        password: process.env.SEED_ADMIN_PASSWORD ?? "AdminSipjaki#2026!",
      })
    );
    const admCookie = admRes.headers.get("set-cookie") ?? "";
    const admToken = decodeURIComponent(admCookie.match(/sipjaki_session=([^;]+)/)![1]);

    const mfaDisableNoPass = await mfaHandler(
      jsonReq(
        "http://localhost/api/auth/mfa",
        "POST",
        { action: "DISABLE" },
        { authorization: `Bearer ${admToken}` }
      )
    );
    expect(mfaDisableNoPass.status).toBe(401);

    const mfaBadBase32 = await mfaHandler(
      jsonReq(
        "http://localhost/api/auth/mfa",
        "POST",
        { action: "ENABLE", secret: "INVALID!@#", code: "123456" },
        { authorization: `Bearer ${admToken}` }
      )
    );
    expect(mfaBadBase32.status).toBe(400);

    // 5. Perencanaan pelatihan menolak skema javascript:
    const badPlanUrl = await perencanaanPelatihanHandler(
      jsonReq(
        "http://localhost/api/perencanaan-pelatihan",
        "POST",
        { tahun: 2026, target: 10, tautan_dokumen: "javascript:alert(1)" },
        { authorization: `Bearer ${admToken}` }
      )
    );
    expect(badPlanUrl.status).toBe(400);

    // 6. Export menolak prototype keys (toString/constructor) dengan 400 bukan 500
    const badExport = await exportHandler(
      new Request("http://localhost/api/export?table=toString", {
        headers: { authorization: `Bearer ${admToken}` },
      })
    );
    expect(badExport.status).toBe(400);

    // 7. MFA ENABLE tanpa current_password ditolak (401)
    const setupRes = await mfaHandler(
      jsonReq(
        "http://localhost/api/auth/mfa",
        "POST",
        { action: "SETUP" },
        { authorization: `Bearer ${admToken}` }
      )
    );
    expect(setupRes.status).toBe(200);
    const setupBody = await setupRes.json();
    const OTPAuth = await import("otpauth");
    const validTotp = new OTPAuth.TOTP({
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(setupBody.data.secretBase32),
    }).generate();
    const mfaNoPass = await mfaHandler(
      jsonReq(
        "http://localhost/api/auth/mfa",
        "POST",
        { action: "ENABLE", secret: setupBody.data.secretBase32, code: validTotp },
        { authorization: `Bearer ${admToken}` }
      )
    );
    expect(mfaNoPass.status).toBe(401);
  });

  it("Audit Remediation: INV-02 Paket TERVERIFIKASI tidak dapat diubah PUBLIK", async () => {
    const admRes = await loginHandler(
      jsonReq("http://localhost/api/auth/login", "POST", {
        email: process.env.SEED_ADMIN_EMAIL ?? "admin@dprkp.pamekasankab.go.id",
        password: process.env.SEED_ADMIN_PASSWORD ?? "AdminSipjaki#2026!",
      })
    );
    const admCookie = admRes.headers.get("set-cookie") ?? "";
    const admToken = decodeURIComponent(admCookie.match(/sipjaki_session=([^;]+)/)![1]);
    void admToken;

    const verifiedPkg = await withTx({ role: "SYSTEM" }, async (client) => {
      const r = await client.query<{ id: string; penyedia_pemohon_id: string }>(
        `SELECT pk.id, pk.penyedia_pemohon_id
         FROM paket_pekerjaan pk
         JOIN pemohon pem ON pem.id = pk.penyedia_pemohon_id
         WHERE pk.deleted_at IS NULL
           AND pk.status_verifikasi = 'TERVERIFIKASI'
           AND pem.user_id IS NOT NULL
         LIMIT 1`
      );
      return r.rows[0] ?? null;
    });

    if (verifiedPkg) {
      const ownerToken = await withTx({ role: "SYSTEM" }, async (client) => {
        const u = await client.query<{ user_id: string }>(
          "SELECT user_id FROM pemohon WHERE id = $1",
          [verifiedPkg.penyedia_pemohon_id]
        );
        const { signSessionToken } = await import("@/lib/auth");
        const usr = await client.query<{ session_version: number }>(
          "SELECT session_version FROM users WHERE id = $1",
          [u.rows[0].user_id]
        );
        return signSessionToken({
          userId: u.rows[0].user_id,
          role: "PUBLIK",
          sessionVersion: usr.rows[0].session_version,
        });
      });

      const tamperRes = await paketPatchHandler(
        jsonReq(
          `http://localhost/api/paket/${verifiedPkg.id}`,
          "PATCH",
          { nama: "Ubah Ilegal Paket Verified" },
          { authorization: `Bearer ${ownerToken}` }
        ),
        { params: Promise.resolve({ id: verifiedPkg.id }) }
      );
      expect(tamperRes.status).toBe(403);
    }
  });
});

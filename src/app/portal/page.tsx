"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppSelect } from "@/components/AppSelect";
import { AlertBanner, StatusBadge } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";
import { swalError, swalSuccess } from "@/lib/swal";

interface ProfilRekanan {
  id: string;
  email: string;
  nama: string;
  nama_pemilik: string | null;
  nib: string | null;
  npwp_masked: string | null;
  alamat: string | null;
  kontak: string | null;
  kualifikasi_usaha: string | null;
  klasifikasi_usaha: string | null;
  asosiasi: string | null;
  status_verifikasi: string;
  alasan_tolak: string | null;
}

export default function PortalProfilPage() {
  const router = useRouter();
  const [profil, setProfil] = useState<ProfilRekanan | null>(null);
  const [nama, setNama] = useState("");
  const [namaPemilik, setNamaPemilik] = useState("");
  const [alamat, setAlamat] = useState("");
  const [kontak, setKontak] = useState("");
  const [kualifikasi, setKualifikasi] = useState("KECIL");
  const [klasifikasi, setKlasifikasi] = useState("Bangunan Gedung");
  const [asosiasi, setAsosiasi] = useState("GAPENSI");

  const [curPass, setCurPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [busyProfil, setBusyProfil] = useState(false);
  const [busyPass, setBusyPass] = useState(false);

  async function load() {
    try {
      const p = await apiFetch<ProfilRekanan>("/api/portal/profil", { includePetugas: false });
      setProfil(p);
      setNama(p.nama ?? "");
      setNamaPemilik(p.nama_pemilik ?? "");
      setAlamat(p.alamat ?? "");
      setKontak(p.kontak ?? "");
      setKualifikasi(p.kualifikasi_usaha ?? "KECIL");
      setKlasifikasi(p.klasifikasi_usaha ?? "Bangunan Gedung");
      setAsosiasi(p.asosiasi ?? "GAPENSI");
    } catch (err) {
      await swalError((err as Error).message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveProfil(e: React.FormEvent) {
    e.preventDefault();
    setBusyProfil(true);
    try {
      await apiFetch("/api/portal/profil", {
        method: "PATCH",
        includePetugas: false,
        body: {
          nama,
          nama_pemilik: namaPemilik,
          alamat,
          kontak,
          kualifikasi_usaha: kualifikasi,
          klasifikasi_usaha: klasifikasi,
          asosiasi,
        },
      });
      await load();
      await swalSuccess("Profil perusahaan diperbarui.");
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setBusyProfil(false);
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusyPass(true);
    try {
      await apiFetch("/api/portal/profil", {
        method: "PATCH",
        includePetugas: false,
        body: {
          current_password: curPass,
          new_password: newPass.trim(),
        },
      });
      setCurPass("");
      setNewPass("");
      await swalSuccess("Kata sandi diperbarui. Silakan masuk kembali.");
      await apiFetch("/api/auth/logout", { method: "POST", includePetugas: false }).catch(
        () => undefined
      );
      router.replace("/login");
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setBusyPass(false);
    }
  }

  if (!profil) {
    return (
      <div className="card card-pad" style={{ fontSize: "14px", color: "var(--ink-muted)" }}>
        Memuat profil perusahaan...
      </div>
    );
  }

  const quickLinks = [
    { href: "/portal/sdm", label: "SDM & Sertifikat" },
    { href: "/portal/paket", label: "Paket Pekerjaan" },
    { href: "/portal/simak", label: "Daftar Simak" },
    { href: "/portal/tindak-lanjut", label: "Tindak Lanjut" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: "16px", fontWeight: 600, color: "var(--ink)" }}>{profil.nama}</div>
            <div className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)", marginTop: "2px" }}>
              {profil.email} · NIB {profil.nib ?? "-"} · NPWP {profil.npwp_masked ?? "-"}
            </div>
          </div>
          <StatusBadge status={profil.status_verifikasi} />
        </div>

        <div
          style={{
            display: "flex",
            gap: "8px",
            flexWrap: "wrap",
            paddingTop: "12px",
            borderTop: "1px solid var(--border)",
          }}
        >
          {quickLinks.map((ql) => (
            <Link key={ql.href} href={ql.href} className="btn btn-secondary btn-sm">
              {ql.label}
            </Link>
          ))}
        </div>
      </div>

      {profil.alasan_tolak && (
        <AlertBanner tone="error" message={`Catatan Admin: ${profil.alasan_tolak}`} />
      )}

      <form onSubmit={saveProfil} className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Data Perusahaan</h2>
        <div className="grid-2">
          <div>
            <label className="label" htmlFor="pr-nama">Nama Perusahaan</label>
            <input id="pr-nama" className="input" required value={nama} onChange={(e) => setNama(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pr-pem">Pemilik / Direktur *</label>
            <input id="pr-pem" className="input" required value={namaPemilik} onChange={(e) => setNamaPemilik(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pr-knt">Telepon *</label>
            <input id="pr-knt" className="input mono" required value={kontak} onChange={(e) => setKontak(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pr-kual">Kualifikasi</label>
            <AppSelect id="pr-kual" value={kualifikasi} onChange={(e) => setKualifikasi(e.target.value)}>
              <option value="KECIL">Kecil</option>
              <option value="MENENGAH">Menengah</option>
              <option value="BESAR">Besar</option>
              <option value="SPESIALIS">Spesialis</option>
              <option value="PERORANGAN">Perorangan</option>
            </AppSelect>
          </div>
          <div>
            <label className="label" htmlFor="pr-klas">Klasifikasi</label>
            <AppSelect id="pr-klas" value={klasifikasi} onChange={(e) => setKlasifikasi(e.target.value)}>
              <option value="Bangunan Gedung">Bangunan Gedung</option>
              <option value="Bangunan Sipil">Bangunan Sipil</option>
              <option value="Mekanikal">Mekanikal</option>
              <option value="Elektrikal">Elektrikal</option>
              <option value="Tata Lingkungan">Tata Lingkungan</option>
            </AppSelect>
          </div>
          <div>
            <label className="label" htmlFor="pr-aso">Asosiasi</label>
            <AppSelect id="pr-aso" value={asosiasi} onChange={(e) => setAsosiasi(e.target.value)}>
              <option value="GAPENSI">GAPENSI</option>
              <option value="ASPEKINDO">ASPEKINDO</option>
              <option value="AKLI">AKLI</option>
              <option value="INKINDO">INKINDO</option>
              <option value="AKI">AKI</option>
              <option value="GAPEKSINDO">GAPEKSINDO</option>
              <option value="GABPEKNAS">GABPEKNAS</option>
              <option value="Lainnya">Lainnya</option>
            </AppSelect>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pr-alm">Alamat Perusahaan *</label>
          <textarea id="pr-alm" className="textarea" rows={2} required value={alamat} onChange={(e) => setAlamat(e.target.value)} />
        </div>
        <div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busyProfil}>
            {busyProfil ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </form>

      <form onSubmit={savePassword} className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Ubah Kata Sandi</h2>
        <div className="grid-2">
          <div>
            <label className="label" htmlFor="pr-curp">Kata Sandi Saat Ini</label>
            <input
              id="pr-curp"
              type="password"
              className="input"
              required
              value={curPass}
              onChange={(e) => setCurPass(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="pr-newp">Kata Sandi Baru</label>
            <input
              id="pr-newp"
              type="password"
              className="input"
              minLength={8}
              placeholder="Sandi"
              required
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
            />
          </div>
        </div>
        <div>
          <button type="submit" className="btn btn-secondary btn-sm" disabled={busyPass}>
            {busyPass ? "Memperbarui..." : "Perbarui Kata Sandi"}
          </button>
        </div>
      </form>
    </div>
  );
}

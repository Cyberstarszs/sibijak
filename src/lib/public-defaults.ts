export const DEFAULT_HERO_JUDUL =
  "Layanan Informasi Jasa Konstruksi Kabupaten Pamekasan";

export const DEFAULT_HERO_SUBJUDUL =
  "Akses informasi resmi paket pekerjaan konstruksi, daftar badan usaha, tenaga kerja bersertifikat, jadwal pelatihan, dan peraturan daerah dari Dinas Perumahan Rakyat dan Kawasan Permukiman Kabupaten Pamekasan.";

const LEGACY_HERO_JUDUL =
  "Portal Informasi Jasa Konstruksi Kabupaten Pamekasan";

const LEGACY_HERO_SUBJUDUL =
  "Dinas Perumahan Rakyat dan Kawasan Permukiman menyajikan data paket pekerjaan terverifikasi, badan usaha, tenaga kerja bersertifikat, pelatihan, serta peraturan konstruksi daerah.";

export function resolveHeroJudul(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_HERO_JUDUL;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === LEGACY_HERO_JUDUL) return DEFAULT_HERO_JUDUL;
  return trimmed;
}

export function resolveHeroSubjudul(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_HERO_SUBJUDUL;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === LEGACY_HERO_SUBJUDUL) return DEFAULT_HERO_SUBJUDUL;
  return trimmed;
}

export const DEFAULT_RENSTRA_TEXT = [
  "Memperkuat tertib usaha jasa konstruksi melalui pendataan badan usaha, sertifikasi tenaga kerja, dan keterbukaan rantai pasok di Kabupaten Pamekasan.",
  "Mendorong pelaksanaan pekerjaan konstruksi yang memenuhi standar keamanan, keselamatan, kesehatan, dan keberlanjutan (K4).",
  "Meningkatkan pengawasan rutin serta keterbukaan informasi layanan pembinaan jasa konstruksi daerah.",
].join("\n\n");

export const DEFAULT_TUPOKSI_TEXT = [
  "Menyelenggarakan pembinaan, pelatihan tenaga kerja konstruksi, serta fasilitasi layanan informasi jasa konstruksi di tingkat daerah.",
  "Melaksanakan pengawasan tertib usaha, tertib penyelenggaraan, dan tertib pemanfaatan hasil pekerjaan konstruksi sesuai kewenangan kabupaten.",
  "Mengelola data paket pekerjaan, badan usaha, tenaga kerja bersertifikat, dan pelaporan kegiatan jasa konstruksi secara berkala.",
].join("\n\n");

export const DEFAULT_STRUKTUR_TEXT =
  "Susunan bidang dan tim pelaksana pembinaan serta pengawasan jasa konstruksi pada Dinas Perumahan Rakyat dan Kawasan Permukiman Kabupaten Pamekasan.";

export const DEFAULT_SEKILAS_TEXT = [
  "SIBIJAK Kabupaten Pamekasan memudahkan masyarakat, pelaku usaha, dan instansi daerah mengakses informasi paket pekerjaan konstruksi, daftar penyedia jasa, tenaga kerja bersertifikat, jadwal pelatihan, regulasi, serta laporan pengawasan dalam satu tempat.",
  "Badan usaha maupun tenaga kerja konstruksi dapat mendaftarkan akun rekanan secara daring, memperbarui profil perusahaan dan sertifikat keahlian, serta menyampaikan laporan kegiatan sesuai standar keselamatan kerja.",
].join("\n\n");

export const DEFAULT_FAQ_TEXT = [
  "T: Siapa saja yang dapat mendaftar sebagai rekanan?\nJ: Badan usaha jasa konstruksi (BUJK), konsultan perencana maupun pengawas, serta tenaga kerja konstruksi ahli dan terampil yang beroperasi atau mengikuti pekerjaan konstruksi di Kabupaten Pamekasan.",
  "T: Dokumen apa saja yang perlu disiapkan saat mendaftar?\nJ: Siapkan Nomor Induk Berusaha (NIB), NPWP, alamat email aktif untuk menerima akses akun, serta Sertifikat Badan Usaha (SBU) atau Sertifikat Kompetensi Kerja (SKK/SKA/SKT) bila tersedia.",
  "T: Di mana saya bisa melihat paket pekerjaan dan daftar penyedia?\nJ: Buka menu Data Konstruksi di bagian atas halaman, lalu pilih daftar perangkat daerah, paket pekerjaan, atau badan usaha dan tenaga kerja.",
  "T: Apakah jadwal pelatihan dan laporan keselamatan kerja bisa diakses umum?\nJ: Bisa. Jadwal pelatihan tersedia pada menu Pelatihan, sedangkan ringkasan keselamatan dan laporan kejadian kerja tersedia pada menu Pengawasan.",
].join("\n\n");

export const DEFAULT_SMAP_ETIK_TEXT =
  "Aparatur pembina dan pengawas jasa konstruksi berkomitmen menjaga profesionalisme, objektivitas penilaian, kerahasiaan data peserta, serta pelayanan yang adil tanpa konflik kepentingan.";

export const DEFAULT_SMAP_INTEGRITAS_TEXT =
  "Seluruh proses pendataan, pemeriksaan berkas rekanan, pelatihan tenaga kerja, dan pengawasan konstruksi dijalankan secara jujur, terbuka, dan dapat dipertanggungjawabkan.";

export const DEFAULT_SMAP_ANTISUAP_TEXT =
  "Kami menolak segala bentuk suap, gratifikasi, dan pungutan tidak resmi dalam seluruh tahapan pelayanan maupun pengawasan jasa konstruksi di Kabupaten Pamekasan.";

export const DEFAULT_REGISTRASI_JUDUL = "Pendaftaran Rekanan";

export const DEFAULT_REGISTRASI_SUBJUDUL =
  "Daftarkan badan usaha Anda sebagai penyedia jasa konstruksi Kabupaten Pamekasan.";

export interface PublicVideoItem {
  id: string;
  judul: string;
  subjudul: string;
  src: string;
  poster?: string;
}

export const DEFAULT_PUBLIC_VIDEOS: readonly PublicVideoItem[] = [
  {
    id: "video-1",
    judul: "Pengenalan Layanan SIBIJAK",
    subjudul:
      "Gambaran layanan informasi, pemantauan paket pekerjaan, dan pengawasan jasa konstruksi di Kabupaten Pamekasan.",
    src: "/videos/VIDEO_1.mp4",
  },
  {
    id: "video-2",
    judul: "Pedoman Teknis Pelatihan",
    subjudul:
      "Panduan teknis pelatihan bagi calon asesor badan usaha jasa konstruksi nasional.",
    src: "/videos/VIDEO_2.mp4",
    poster: "/videos/COVER_VIDEO_2.png",
  },
  {
    id: "video-3",
    judul: "Penerapan Anti Penyuapan (ISO 37001)",
    subjudul:
      "Materi umum penerapan manajemen anti penyuapan untuk menjaga integritas layanan konstruksi.",
    src: "/videos/VIDEO_3.mp4",
    poster: "/videos/COVER_VIDEO_3.png",
  },
] as const;

export function safeVideoUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

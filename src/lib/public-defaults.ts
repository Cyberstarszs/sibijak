export const DEFAULT_HERO_JUDUL =
  "Portal Informasi Jasa Konstruksi Kabupaten Pamekasan";

export const DEFAULT_HERO_SUBJUDUL =
  "Dinas Perumahan Rakyat dan Kawasan Permukiman menyajikan data paket pekerjaan terverifikasi, badan usaha, tenaga kerja bersertifikat, pelatihan, serta peraturan konstruksi daerah.";

export const DEFAULT_RENSTRA_TEXT = [
  "Meningkatkan tertib usaha jasa konstruksi melalui pendataan badan usaha, sertifikasi tenaga kerja, dan keterbukaan rantai pasok di Kabupaten Pamekasan.",
  "Meningkatkan tertib penyelenggaraan pekerjaan konstruksi yang memenuhi standar keamanan, keselamatan, kesehatan, dan keberlanjutan (K4).",
  "Meningkatkan kapasitas pengawasan rutin serta pemanfaatan sistem informasi jasa konstruksi daerah yang terintegrasi dan akuntabel.",
].join("\n\n");

export const DEFAULT_TUPOKSI_TEXT = [
  "Menyelenggarakan pembinaan, pelatihan tenaga kerja konstruksi, serta fasilitasi layanan informasi jasa konstruksi daerah.",
  "Melaksanakan pengawasan tertib usaha, tertib penyelenggaraan, dan tertib pemanfaatan produk jasa konstruksi sesuai kewenangan kabupaten.",
  "Mengelola data paket pekerjaan, badan usaha, tenaga terampil/ahli, serta pelaporan penyelenggaraan jasa konstruksi secara berkala.",
].join("\n\n");

export const DEFAULT_STRUKTUR_TEXT =
  "Struktur organisasi suburusan pembinaan dan pengawasan jasa konstruksi di lingkungan Dinas Perumahan Rakyat dan Kawasan Permukiman Kabupaten Pamekasan.";

export const DEFAULT_SEKILAS_TEXT = [
  "Sistem Informasi Bina Jasa Konstruksi (SIBIJAK) Kabupaten Pamekasan menyediakan layanan informasi terpadu untuk data paket pekerjaan, penyedia jasa konstruksi, tenaga kerja bersertifikat, pelatihan, regulasi, dan hasil pengawasan.",
  "Badan usaha dan perorangan dapat mengajukan registrasi akun rekanan secara daring, mengelola profil usaha maupun sertifikat keahlian/keterampilan, serta melaporkan kegiatan pengawasan sesuai standar keselamatan konstruksi.",
].join("\n\n");

export const DEFAULT_FAQ_TEXT = [
  "T: Siapa saja yang dapat mendaftar melalui menu Registrasi?\nJ: Badan usaha jasa konstruksi (BUJK), konsultan perencana/pengawas, serta tenaga kerja konstruksi (ahli maupun terampil) yang beroperasi atau berpartisipasi pada pekerjaan konstruksi di Kabupaten Pamekasan.",
  "T: Dokumen apa yang disiapkan saat registrasi rekanan?\nJ: Nomor Induk Berusaha (NIB), NPWP, alamat email aktif untuk verifikasi akun, serta sertifikat badan usaha (SBU) atau sertifikat kompetensi kerja (SKK/SKA/SKT) bila tersedia.",
  "T: Bagaimana cara melihat paket pekerjaan dan daftar penyedia terverifikasi?\nJ: Buka menu Data Jakon pada navigasi atas, lalu pilih sub-menu Daftar OPD, Paket Pekerjaan, atau Badan Usaha & TKK.",
  "T: Apakah pelatihan dan data kecelakaan kerja dapat diakses publik?\nJ: Ya. Daftar pelatihan tersedia di menu Pelatihan dan rekap kecelakaan konstruksi tersedia pada menu Pengawasan -> Data Kecelakaan.",
].join("\n\n");

export const DEFAULT_SMAP_ETIK_TEXT =
  "Aparatur pembina dan pengawas jasa konstruksi berkomitmen menjunjung profesionalisme, objektivitas penilaian, kerahasiaan data peserta, serta pelayanan yang adil dan bebas konflik kepentingan.";

export const DEFAULT_SMAP_INTEGRITAS_TEXT =
  "Seluruh proses pendataan, verifikasi rekanan, pelatihan tenaga kerja konstruksi, dan pengawasan tertib konstruksi dilaksanakan secara jujur, terbuka, dan dapat dipertanggungjawabkan.";

export const DEFAULT_SMAP_ANTISUAP_TEXT =
  "Menolak segala bentuk suap, gratifikasi, dan pungutan tidak resmi dalam setiap tahapan layanan maupun pengawasan penyelenggaraan jasa konstruksi di Kabupaten Pamekasan.";

export const DEFAULT_REGISTRASI_JUDUL = "Registrasi Rekanan";

export const DEFAULT_REGISTRASI_SUBJUDUL =
  "Daftarkan perusahaan Anda sebagai rekanan/penyedia jasa konstruksi Kabupaten Pamekasan.";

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
    judul: "Pengenalan SIBIJAK",
    subjudul:
      "Sistem Informasi Monitoring dan Pengawasan Jasa Konstruksi Terpadu secara real-time.",
    src: "/videos/VIDEO_1.mp4",
  },
  {
    id: "video-2",
    judul: "Pedoman Teknis Pelatihan",
    subjudul:
      "Petunjuk teknis pelatihan calon asesor badan usaha jasa konstruksi nasional.",
    src: "/videos/VIDEO_2.mp4",
    poster: "/videos/COVER_VIDEO_2.png",
  },
  {
    id: "video-3",
    judul: "Penerapan SMAP (ISO 37001)",
    subjudul:
      "Sistem Manajemen Anti Penyuapan (SMAP) Modul Umum untuk integritas konstruksi.",
    src: "/videos/VIDEO_3.mp4",
    poster: "/videos/COVER_VIDEO_3.png",
  },
] as const;

export function safeVideoUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith("/")) return trimmed;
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

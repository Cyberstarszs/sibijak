import { withTx } from "@/db/pool";
import { ok, withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async () => {
  const data = await withTx({ role: "ANONIM" }, async (client) => {
    const [tahun, sumberDana, jenisKontrak, kualifikasi, kategoriPeraturan, metodePelatihan] =
      await Promise.all([
        client.query("SELECT tahun, aktif FROM konfigurasi_tahun WHERE aktif = TRUE ORDER BY tahun DESC"),
        client.query(
          "SELECT id, kode, nama, dalam_kewenangan_kabupaten FROM master_sumber_dana WHERE aktif = TRUE ORDER BY nama"
        ),
        client.query("SELECT id, kode, nama FROM master_jenis_kontrak WHERE aktif = TRUE ORDER BY nama"),
        client.query(
          "SELECT kode, nama, dalam_kewenangan_kabupaten FROM master_kualifikasi_usaha WHERE aktif = TRUE ORDER BY nama"
        ),
        client.query("SELECT kode, nama FROM master_kategori_peraturan WHERE aktif = TRUE ORDER BY kode"),
        client.query("SELECT kode, nama FROM master_metode_pelatihan WHERE aktif = TRUE ORDER BY kode"),
      ]);

    return {
      tahun: tahun.rows,
      sumber_dana: sumberDana.rows,
      jenis_kontrak: jenisKontrak.rows,
      kualifikasi_usaha: kualifikasi.rows,
      kategori_peraturan: kategoriPeraturan.rows,
      metode_pelatihan: metodePelatihan.rows,
    };
  });
  return ok(data);
});

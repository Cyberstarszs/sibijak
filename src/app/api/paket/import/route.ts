import { requireAdmin } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, withApiHandler } from "@/lib/http";
import { importPaketExcel } from "@/services/sijaki.service";

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const formData = await req.formData();
  const file = formData.get("file");
  const partialImport = formData.get("partial") === "true";
  const petugasId = getPetugasIdFromReq(req, {
    petugas_id: formData.get("petugas_id")?.toString() ?? null,
  });
  if (!petugasId) {
    throw new ValidationError("Petugas penanggung jawab wajib dipilih (INV-16)");
  }

  if (!(file instanceof File)) {
    throw new ValidationError("Berkas Excel wajib diunggah");
  }
  if (file.size === 0 || file.size > 10 * 1024 * 1024) {
    throw new ValidationError("Ukuran berkas Excel harus antara 1 byte hingga 10 MB");
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (
    buffer.length < 4 ||
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    throw new ValidationError("Berkas harus berupa file .xlsx (ZIP) yang valid");
  }
  const result = await importPaketExcel({
    adminUserId: session.userId,
    petugasId,
    buffer,
    partialImport,
    ip,
  });
  return ok(result);
});

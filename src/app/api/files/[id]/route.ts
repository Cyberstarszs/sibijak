import { NextResponse } from "next/server";
import { withTx } from "@/db/pool";
import { extractSessionFromRequest } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { withParamApiHandler } from "@/lib/http";
import { readStoredFileBuffer } from "@/lib/storage";

export const GET = withParamApiHandler<{ id: string }>(
  async (req, { params }) => {
    const rawSession = await extractSessionFromRequest(req);
    const session =
      rawSession && rawSession.statusAkun === "BELUM_VERIFIKASI_KONTAK"
        ? null
        : rawSession;

    const meta = await withTx(
      {
        role: session ? session.role : "ANONIM",
        userId: session?.userId ?? null,
        pemohonId: session?.pemohonId ?? null,
      },
      async (client) => {
        const res = await client.query<{
          nama_asli: string;
          path: string;
          mime: string;
          encrypted_at_rest: boolean;
        }>(
          "SELECT nama_asli, path, mime, encrypted_at_rest FROM file WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (res.rowCount === 0) {
          throw new NotFoundError("Berkas tidak ditemukan atau akses ditolak");
        }
        return res.rows[0];
      }
    );

    const buffer = await readStoredFileBuffer(meta.path, meta.encrypted_at_rest);
    const safeFilename =
      meta.nama_asli.replace(/[^\w.\- ]+/g, "_").trim() || "dokumen";
    const disposition =
      meta.mime === "application/pdf" ? "inline" : "attachment";
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": meta.mime,
        "Content-Disposition": `${disposition}; filename="${safeFilename}"`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none'; frame-ancestors 'none'",
        "Cache-Control": "private, no-store",
      },
    });
  }
);

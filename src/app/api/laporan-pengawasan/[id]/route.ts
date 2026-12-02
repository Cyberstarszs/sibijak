import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, withParamApiHandler } from "@/lib/http";

export const GET = withParamApiHandler<{ id: string }>(
  async (req, { params }) => {
    const session = await requireAdmin(req);
    const item = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const res = await client.query(
          "SELECT * FROM laporan_pengawasan WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (res.rowCount === 0) throw new NotFoundError("Laporan pengawasan tidak ditemukan");
        return res.rows[0];
      }
    );
    return ok(item);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const petugasId = getPetugasIdFromReq(req);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ status: string }>(
          "SELECT status FROM laporan_pengawasan WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Laporan pengawasan tidak ditemukan");
        if (cur.rows[0].status === "TERVERIFIKASI") {
          throw new ConflictError("INV-13: Laporan pengawasan TERVERIFIKASI tidak dapat dihapus");
        }
        await client.query(
          "UPDATE laporan_pengawasan SET deleted_at = NOW(), updated_by = $1 WHERE id = $2",
          [session.userId, params.id]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_LAPORAN_PENGAWASAN",
          entitas: "laporan_pengawasan",
          entitasId: params.id,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);

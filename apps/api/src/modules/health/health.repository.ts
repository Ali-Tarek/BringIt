import { db } from "../../prisma/db.js";

export async function pingDatabase(): Promise<void> {
  const plan = db.raw.sql`SELECT 1 AS ok`.returnsRow({ ok: "pg/int4@1" }).build();
  await db.query(plan);
}

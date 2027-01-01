import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Versão que está no ar; cada aba compara com a versão em que foi montada (UpdateNotice). */
export function GET() {
  const version = process.env.VERCEL_GIT_COMMIT_SHA || "dev";
  return NextResponse.json({ version }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}

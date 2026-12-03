import { checkStorage } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Says whether the app can save: which storage it's using and, if it's broken, why. No secrets. */
export async function GET() {
  const status = await checkStorage();
  return Response.json(status, { status: status.ok ? 200 : 503 });
}

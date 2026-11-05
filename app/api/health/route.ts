import { withApiHandler } from "@/lib/api/responses";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Liveness only: no database, authentication, or AI provider is contacted.
export const GET = withApiHandler(() => ({ status: "ok" as const }));

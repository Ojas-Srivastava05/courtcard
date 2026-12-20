import { getIndex, getSummary } from "@/lib/data";
import { encode, toRankRow } from "@/lib/rank";

export const dynamic = "force-static";

/** Full rankings list, fetched by the Rankings page after first paint. */
export function GET() {
  const rows = getIndex().filter((r) => r.apps >= 5 && !r.partial_name).map(toRankRow);
  return Response.json(encode(rows, getSummary().areas));
}

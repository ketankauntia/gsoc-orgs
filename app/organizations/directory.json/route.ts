import { directoryOrganizations } from "@/components/cobalt/data";

export const dynamic = "force-static";

/** Data for the directory filters, fetched by the browser only when a filter is used. */
export function GET() {
  return Response.json(directoryOrganizations());
}

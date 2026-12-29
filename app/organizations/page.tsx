import type { Metadata } from "next";
import { cobaltOrganizations, defaultDirectory } from "@/components/cobalt/data";
import { CobaltDirectory } from "@/components/cobalt/directory";
import { AZList } from "@/components/cobalt/page";
import { buildPageMetadata } from "@/lib/seo";

// One static file for every filter combination. Reading searchParams here would send each
// request through the Worker again (see scripts/copy-static-pages.mjs).
export const dynamic = "error";

export const metadata: Metadata = buildPageMetadata({
  title: "All GSoC Organizations",
  description:
    "Explore every Google Summer of Code participating organization. Filter by technology, topic, and year to find the right match for your skills.",
  path: "/organizations",
});

/**
 * Organization directory. Filters live in the URL (q, scope, tech, topic, year, category, new,
 * cap, rec, sort, page, view) and are applied in the browser; the earlier parameter names (techs,
 * topics, categories, years, firstTimeOnly) are still accepted. The WebSite SearchAction on the
 * home page targets ?q=.
 */
export default function OrganizationsPage() {
  return (
    <CobaltDirectory initial={defaultDirectory(24)}>
      {/* Every organization as a plain link, so crawlers reach each page without the filters. */}
      <AZList id="cb-az" eyebrow="A TO Z" title="Every organization since 2016" items={cobaltOrganizations().map((org) => ({ label: org.name, href: `/organizations/${org.slug}` }))} />
    </CobaltDirectory>
  );
}

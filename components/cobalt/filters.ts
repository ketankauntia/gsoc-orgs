import { ARCHIVE_YEARS } from "@/lib/generated/archive-years";
import { techLabel, topicLabel } from "./labels";

// Directory filtering, sorting and facet counts. The browser runs this too, so it must not
// import catalog JSON or anything server-only.

export const YEARS: number[] = [...ARCHIVE_YEARS];
export const CURRENT_YEAR = YEARS[YEARS.length - 1];

export type SearchParams = Record<string, string | string[] | undefined>;

/** What the directory needs to know about an organization (served by /organizations/directory.json). */
export interface DirectoryOrg {
  slug: string;
  name: string;
  category: string;
  description: string;
  activeYears: number[];
  withdrawnYears: number[];
  firstYear: number;
  lastYear: number;
  technologies: string[];
  topics: string[];
  totalProjects: number;
  slots: number[];
  logo: string | null;
  logoDark: boolean;
  cycles: number;
  current: number;
  previous: number;
  inCurrent: boolean;
  isNew: boolean;
  everyYear: boolean;
  growing: boolean;
  returning: boolean;
}

export interface DirectoryPreset { label: string; count: number; params: Partial<CobaltFilters> }

export const norm = (value: string) => value.trim().toLocaleLowerCase("en").replace(/\s+/g, " ");

export function active(org: Pick<DirectoryOrg, "activeYears" | "withdrawnYears">, year: number) {
  return org.activeYears.includes(year) && !org.withdrawnYears.includes(year);
}

export type RecordFilter = "every" | "five" | "growing" | "returning";
export type CapBucket = "1-2" | "3-5" | "6-9" | "10+";

export const capBuckets: Array<{ value: CapBucket; label: string; test: (n: number) => boolean }> = [
  { value: "1-2", label: "1–2", test: (n) => n >= 1 && n <= 2 },
  { value: "3-5", label: "3–5", test: (n) => n >= 3 && n <= 5 },
  { value: "6-9", label: "6–9", test: (n) => n >= 6 && n <= 9 },
  { value: "10+", label: "10 or more", test: (n) => n >= 10 },
];

export const recordFilters: Array<{ value: RecordFilter; label: string; detail: string; test: (org: DirectoryOrg) => boolean }> = [
  { value: "every", label: "Every cycle since 2016", detail: "Selected in all eleven cycles", test: (org) => org.everyYear },
  { value: "five", label: "Five or more cycles", detail: "A long record in the program", test: (org) => org.cycles >= 5 },
  { value: "growing", label: `Growing in ${CURRENT_YEAR}`, detail: "More than last cycle and well above its recent average", test: (org) => org.growing },
  { value: "returning", label: "Back after a break", detail: `Returned in ${CURRENT_YEAR} after missing ${CURRENT_YEAR - 1}`, test: (org) => org.returning },
];

export type CobaltSort = "relevance" | "slots" | "cycles" | "total" | "growth" | "name" | "newest";
export const sortOptions: Array<{ value: CobaltSort; label: string; short: string }> = [
  { value: "relevance", label: "Best match", short: "Best match" },
  { value: "slots", label: `Most contributors in ${CURRENT_YEAR}`, short: `Most in ${CURRENT_YEAR}` },
  { value: "growth", label: `Biggest change since ${CURRENT_YEAR - 1}`, short: "Biggest change" },
  { value: "cycles", label: "Most cycles", short: "Most cycles" },
  { value: "total", label: "Most projects since 2016", short: "Most projects" },
  { value: "newest", label: "Newest to the program", short: "Newest" },
  { value: "name", label: "Name A–Z", short: "A–Z" },
];

export interface CobaltFilters {
  q: string;
  scope: "current" | "archive";
  tech: string[];
  topic: string[];
  years: number[];
  category: string;
  isNew: boolean;
  cap: CapBucket[];
  rec: RecordFilter | "";
  sort: CobaltSort;
  /** True when the sort came from the URL rather than the default. */
  sortSet: boolean;
  page: number;
  view: "table" | "cards";
}

const scalar = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] ?? "" : value ?? "");
const list = (value: string | string[] | undefined) => [...new Set((Array.isArray(value) ? value : value ? [value] : []).flatMap((item) => item.split(",")).map(norm).filter(Boolean))];

export function parseFilters(params: SearchParams): CobaltFilters {
  const q = scalar(params.q).trim().slice(0, 100);
  // Every organization since 2016 by default; ?scope=current narrows to this cycle.
  const scope = scalar(params.scope) === "current" ? "current" : "archive";
  const rawSort = scalar(params.sort) as CobaltSort;
  const sortSet = sortOptions.some((option) => option.value === rawSort) && (rawSort !== "relevance" || Boolean(q));
  const rec = scalar(params.rec) as RecordFilter;
  const page = Number.parseInt(scalar(params.page), 10);
  return {
    q,
    scope,
    tech: list(params.tech ?? params.techs),
    topic: list(params.topic ?? params.topics),
    years: list(params.year ?? params.years).map(Number).filter((year) => YEARS.includes(year)),
    category: (scalar(params.category) || scalar(params.categories).split(",")[0] || "").trim().slice(0, 80),
    isNew: scalar(params.new) === "1" || scalar(params.firstTimeOnly) === "true",
    cap: list(params.cap).filter((value): value is CapBucket => capBuckets.some((bucket) => bucket.value === value)),
    rec: recordFilters.some((filter) => filter.value === rec) ? rec : "",
    sort: sortSet ? rawSort : q ? "relevance" : "name",
    sortSet,
    page: Number.isFinite(page) && page > 0 ? page : 1,
    view: scalar(params.view) === "cards" ? "cards" : "table",
  };
}

type FacetKey = "tech" | "topic" | "years" | "category" | "isNew" | "cap" | "rec";

function matchesQuery(org: DirectoryOrg, terms: string[]) {
  if (!terms.length) return true;
  const haystack = norm([org.name, org.category, org.description, ...org.technologies, ...org.topics].join(" "));
  return terms.every((term) => haystack.includes(term));
}

function relevance(org: DirectoryOrg, q: string) {
  const name = norm(org.name);
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.includes(q)) return 2;
  if (org.technologies.some((tech) => norm(tech) === q) || org.topics.some((topic) => norm(topic) === q)) return 3;
  return 4;
}

function filterOrgs(orgs: DirectoryOrg[], filters: CobaltFilters, except?: FacetKey) {
  const terms = norm(filters.q).split(" ").filter(Boolean);
  return orgs.filter((org) => {
    if (filters.scope === "current" && !org.inCurrent) return false;
    if (!matchesQuery(org, terms)) return false;
    if (except !== "category" && filters.category && norm(org.category) !== norm(filters.category)) return false;
    if (except !== "tech" && filters.tech.length && !filters.tech.some((tech) => org.technologies.some((value) => norm(value) === tech))) return false;
    if (except !== "topic" && filters.topic.length && !filters.topic.some((topic) => org.topics.some((value) => norm(value) === topic))) return false;
    if (except !== "years" && filters.years.length && !filters.years.some((year) => active(org, year))) return false;
    if (except !== "isNew" && filters.isNew && !org.isNew) return false;
    if (except !== "cap" && filters.cap.length && !capBuckets.some((bucket) => filters.cap.includes(bucket.value) && bucket.test(org.current))) return false;
    if (except !== "rec" && filters.rec && !recordFilters.find((filter) => filter.value === filters.rec)?.test(org)) return false;
    return true;
  });
}

function sortOrgs(orgs: DirectoryOrg[], filters: CobaltFilters) {
  const q = norm(filters.q);
  const byName = (a: DirectoryOrg, b: DirectoryOrg) => a.name.localeCompare(b.name, "en");
  const sorters: Record<CobaltSort, (a: DirectoryOrg, b: DirectoryOrg) => number> = {
    relevance: (a, b) => relevance(a, q) - relevance(b, q) || b.current - a.current || byName(a, b),
    slots: (a, b) => b.current - a.current || b.cycles - a.cycles || byName(a, b),
    growth: (a, b) => (b.current - b.previous) - (a.current - a.previous) || b.current - a.current || byName(a, b),
    cycles: (a, b) => b.cycles - a.cycles || b.totalProjects - a.totalProjects || byName(a, b),
    total: (a, b) => b.totalProjects - a.totalProjects || byName(a, b),
    newest: (a, b) => b.firstYear - a.firstYear || b.current - a.current || byName(a, b),
    name: byName,
  };
  return [...orgs].sort(sorters[filters.sort]);
}

function countValues(orgs: DirectoryOrg[], select: (org: DirectoryOrg) => string[]) {
  const counts = new Map<string, number>();
  for (const org of orgs) for (const value of new Set(select(org).map(norm).filter((item) => item && item.length <= 40))) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

export interface Facet { value: string; label: string; count: number }

function facetList(counts: Map<string, number>, selected: string[], label: (value: string) => string): Facet[] {
  const items = [...counts.entries()].map(([value, count]) => ({ value, label: label(value), count }));
  for (const value of selected) if (!counts.has(value)) items.push({ value, label: label(value), count: 0 });
  return items.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** One page of results with facet counts. Runs at build time for the default view and in the browser for every other one. */
export function buildDirectory(orgs: DirectoryOrg[], presets: DirectoryPreset[], params: SearchParams, pageSize: number) {
  const filters = parseFilters(params);
  const matched = sortOrgs(filterOrgs(orgs, filters), filters);
  const pages = Math.max(1, Math.ceil(matched.length / pageSize));
  const page = Math.min(filters.page, pages);
  const without = (key: FacetKey) => filterOrgs(orgs, filters, key);

  const categoryCounts = countValues(without("category"), (org) => [org.category]);
  const yearBase = without("years");
  const capBase = without("cap");
  const recBase = without("rec");
  return {
    filters: { ...filters, page },
    items: matched.slice((page - 1) * pageSize, page * pageSize),
    total: matched.length,
    pages,
    pageSize,
    scopeCounts: { current: orgs.filter((org) => org.inCurrent).length, archive: orgs.length },
    maxCurrent: Math.max(1, ...orgs.map((org) => org.current)),
    facets: {
      category: [...categoryCounts.entries()].map(([value, count]) => ({ value, label: orgs.find((org) => norm(org.category) === value)?.category ?? value, count })).sort((a, b) => b.count - a.count),
      tech: facetList(countValues(without("tech"), (org) => org.technologies), filters.tech, techLabel),
      topic: facetList(countValues(without("topic"), (org) => org.topics), filters.topic, topicLabel),
      years: YEARS.map((year) => ({ year, count: yearBase.filter((org) => active(org, year)).length })),
      cap: capBuckets.map((bucket) => ({ value: bucket.value, label: bucket.label, count: capBase.filter((org) => bucket.test(org.current)).length })),
      rec: recordFilters.map((filter) => ({ value: filter.value, label: filter.label, detail: filter.detail, count: recBase.filter(filter.test).length })),
      isNew: without("isNew").filter((org) => org.isNew).length,
    },
    presets,
  };
}
export type CobaltDirectory = ReturnType<typeof buildDirectory>;

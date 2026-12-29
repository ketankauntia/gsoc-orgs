"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "@/components/link";
import { IconArrowLeft, IconArrowRight, IconCheck, IconLayoutGrid, IconSearch, IconTable, IconX } from "@tabler/icons-react";
import { DirectorySearch, FacetList, FilterButton, FilterRail, SaveButton, SortMenu } from "./controls";
import { buildDirectory, capBuckets, CURRENT_YEAR, parseFilters, recordFilters, sortOptions, YEARS, type CobaltDirectory as DirectoryView, type DirectoryOrg, type SearchParams } from "./filters";
import { techLabel, topicLabel } from "./labels";
import { cobaltLinks, pageWindow } from "./links";
import { OrgTable } from "./page";
import { Eyebrow, fmt, Logo, plural, Sparkline } from "./ui";

const PATH = "/organizations";
const DATA_URL = "/organizations/directory.json";

let request: Promise<DirectoryOrg[]> | null = null;
/** Kept for the visit, so coming back to a filtered directory shows it at once. Always null while hydrating. */
let loaded: DirectoryOrg[] | null = null;

/** Every organization, fetched once per visit and only when a filter needs it. */
function loadOrganizations() {
  request ??= fetch(DATA_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Directory data returned ${response.status}`);
      return response.json() as Promise<DirectoryOrg[]>;
    })
    .then((list) => (loaded = list))
    .catch((error) => { request = null; throw error; });
  return request;
}

function toParams(search: string): SearchParams {
  const params: SearchParams = {};
  const query = new URLSearchParams(search);
  for (const key of new Set(query.keys())) {
    const values = query.getAll(key);
    params[key] = values.length > 1 ? values : values[0];
  }
  return params;
}

/** Reports the query string. Kept apart because useSearchParams leaves its Suspense boundary out of the static HTML. */
function QueryWatcher({ onChange }: { onChange: (search: string) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => onChange(search), [search, onChange]);
  return null;
}

function Check({ href, label, count, active, detail }: { href: string; label: string; count: number; active: boolean; detail?: string }) {
  return (
    <Link href={href} scroll={false} className="cb-check" aria-current={active || undefined} data-empty={!count && !active ? "" : undefined}>
      <span className="cb-check-box" aria-hidden="true">{active ? <IconCheck size={12} stroke={3} /> : null}</span>
      <span className="cb-check-copy">
        <span className="cb-truncate">{label}</span>
        {detail ? <small>{detail}</small> : null}
      </span>
      <span className="cb-check-count">{count}</span>
    </Link>
  );
}

function Stack({ org, limit = 3 }: { org: DirectoryOrg; limit?: number }) {
  const shown = org.technologies.slice(0, limit);
  const more = org.technologies.length - shown.length;
  return (
    <span className="cb-tags">
      {shown.map((tech) => <span key={tech} className="cb-tag">{techLabel(tech)}</span>)}
      {more > 0 ? <span className="cb-tag cb-tag-more">+{more}</span> : null}
    </span>
  );
}

/**
 * The directory page is one static file: `initial` is the unfiltered first page, and filters in
 * the URL are applied in the browser. Filter links keep real hrefs, but a plain click only
 * updates the URL, so filtering never reaches the server.
 */
export function CobaltDirectory({ initial, children }: { initial: DirectoryView; children?: React.ReactNode }) {
  const [search, setSearch] = useState(() => (loaded && window.location.pathname === PATH ? window.location.search.slice(1) : ""));
  const [orgs, setOrgs] = useState<DirectoryOrg[] | null>(() => loaded);
  const [failed, setFailed] = useState(false);
  const onSearch = useCallback((next: string) => { setSearch(next); setFailed(false); }, []);

  const params = useMemo(() => toParams(search), [search]);
  const requested = useMemo(() => parseFilters(params), [params]);
  const filtered = cobaltLinks(PATH, requested).self !== PATH;
  const waiting = filtered && !orgs;
  const data = useMemo<DirectoryView>(() => {
    if (!filtered) return initial;
    if (orgs) return buildDirectory(orgs, initial.presets, params, initial.pageSize);
    // Until the data arrives, show the requested filters as selected so further clicks build on them.
    return { ...initial, filters: { ...requested, page: 1 } };
  }, [filtered, orgs, initial, params, requested]);

  useEffect(() => {
    if (!waiting || failed) return;
    let live = true;
    loadOrganizations().then((list) => { if (live) setOrgs(list); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [waiting, failed]);

  function onClickCapture(event: React.MouseEvent<HTMLElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest("a");
    if (!link || link.target || link.getAttribute("href")?.startsWith("#")) return;
    const url = new URL(link.href);
    if (url.origin !== window.location.origin || url.pathname !== PATH) return;
    event.preventDefault();
    if (url.search !== window.location.search) window.history.pushState(null, "", url.pathname + url.search);
    if (link.closest(".cb-pagination")) window.scrollTo(0, 0);
  }

  /** Fetch the data as the pointer reaches a filter, so the first click is instant. */
  function preload(event: React.PointerEvent<HTMLElement>) {
    if (!orgs && (event.target as Element).closest(".cb-rail, .cb-dir-search, .cb-presets, .cb-segmented, .cb-pagination")) loadOrganizations().catch(() => {});
  }

  const { filters: f, facets } = data;
  const path = PATH;
  const links = cobaltLinks(path, f);
  const profile = (slug: string) => `${path}/${slug}`;
  const first = data.total ? (f.page - 1) * data.pageSize + 1 : 0;
  const lastShown = Math.min(f.page * data.pageSize, data.total);
  const sorts = sortOptions.filter((option) => option.value !== "relevance" || f.q);
  const activeSort = sorts.find((option) => option.value === f.sort) ?? sorts[0];

  const chips: Array<{ label: string; href: string }> = [
    ...(f.q ? [{ label: `“${f.q}”`, href: links.search() }] : []),
    ...f.tech.map((value) => ({ label: techLabel(value), href: links.tech(value) })),
    ...f.topic.map((value) => ({ label: topicLabel(value), href: links.topic(value) })),
    ...f.cap.map((value) => ({ label: `${capBuckets.find((bucket) => bucket.value === value)?.label} contributors`, href: links.cap(value) })),
    ...(f.rec ? [{ label: recordFilters.find((filter) => filter.value === f.rec)?.label ?? f.rec, href: links.rec(f.rec) }] : []),
    ...(f.category ? [{ label: f.category, href: links.category(f.category) }] : []),
    ...f.years.map((year) => ({ label: `Took part in ${year}`, href: links.year(year) })),
    ...(f.isNew ? [{ label: `First time in ${CURRENT_YEAR}`, href: links.isNew() }] : []),
  ];

  const presets = [
    { label: "All", params: {} },
    ...data.presets,
  ];

  return (
    <main onClickCapture={onClickCapture} onPointerOver={preload}>
      <Suspense fallback={null}><QueryWatcher onChange={onSearch} /></Suspense>
      <section className="cb-dir-head">
        <div className="cb-page">
          <nav className="cb-crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Organizations</span>
          </nav>
          <div className="cb-dir-title">
            <div>
              <Eyebrow>DIRECTORY</Eyebrow>
              <h1>{f.scope === "current" ? <>{data.scopeCounts.current} organizations <span className="cb-quiet">in GSoC {CURRENT_YEAR}</span></> : <>{data.scopeCounts.archive} organizations <span className="cb-quiet">since 2016</span></>}</h1>
              <p>Filter by stack, capacity and track record. Every number comes from Google&apos;s public archive.</p>
            </div>
            <div className="cb-segmented" role="group" aria-label="Which organizations">
              <Link href={links.scope("archive")} scroll={false} aria-current={f.scope === "archive" || undefined}>Since 2016 <span>{data.scopeCounts.archive}</span></Link>
              <Link href={links.scope("current")} scroll={false} aria-current={f.scope === "current" || undefined}>GSoC {CURRENT_YEAR} <span>{data.scopeCounts.current}</span></Link>
            </div>
          </div>
          <DirectorySearch action={path} value={f.q} placeholder="Search by name, technology or topic" pending={waiting && !failed} />
          <div className="cb-presets" aria-label="Collections">
            {presets.map((preset) => (
              <Link key={preset.label} href={links.preset(preset.params)} scroll={false} aria-current={links.isPreset(preset.params) || undefined}>
                {preset.label}
                {"count" in preset ? <span>{preset.count}</span> : null}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="cb-page cb-dir-body">
        <FilterRail total={data.total}>
          <div className="cb-rail-head">
            <p>Filters</p>
            {links.facetCount ? <Link href={links.clear()} scroll={false}>Clear all</Link> : null}
          </div>

          <fieldset className="cb-facet">
            <legend>Technology</legend>
            <FacetList name="technologies" options={facets.tech.map((option) => ({ label: option.label, count: option.count, href: links.tech(option.value), active: f.tech.includes(option.value) }))} />
          </fieldset>

          <fieldset className="cb-facet">
            <legend>Contributors in {CURRENT_YEAR}</legend>
            <ul>{facets.cap.map((option) => <li key={option.value}><Check href={links.cap(option.value)} label={option.label} count={option.count} active={f.cap.includes(option.value)} /></li>)}</ul>
          </fieldset>

          <fieldset className="cb-facet">
            <legend>Track record</legend>
            <ul>{facets.rec.map((option) => <li key={option.value}><Check href={links.rec(option.value)} label={option.label} detail={option.detail} count={option.count} active={f.rec === option.value} /></li>)}</ul>
          </fieldset>

          <fieldset className="cb-facet">
            <legend>Category</legend>
            <ul>{facets.category.map((option) => <li key={option.value}><Check href={links.category(option.label)} label={option.label} count={option.count} active={links.isCategory(option.label)} /></li>)}</ul>
          </fieldset>

          <fieldset className="cb-facet">
            <legend>Topic</legend>
            <FacetList name="topics" initial={6} options={facets.topic.map((option) => ({ label: option.label, count: option.count, href: links.topic(option.value), active: f.topic.includes(option.value) }))} />
          </fieldset>

          <fieldset className="cb-facet">
            <legend>Took part in</legend>
            <div className="cb-years">
              {facets.years.map((option) => (
                <Link key={option.year} href={links.year(option.year)} scroll={false} aria-current={f.years.includes(option.year) || undefined} data-empty={!option.count || undefined} data-tip={String(option.year)} data-tip-rows={`-|Organizations|${option.count}`}>
                  {option.year}
                </Link>
              ))}
            </div>
          </fieldset>

          <fieldset className="cb-facet">
            <legend>Newcomers</legend>
            <Link href={links.isNew()} scroll={false} className="cb-switch-row" aria-current={f.isNew || undefined}>
              <span>First time in {CURRENT_YEAR}<small>{facets.isNew} organizations</small></span>
              <span className="cb-switch" aria-hidden="true"><i /></span>
            </Link>
          </fieldset>
        </FilterRail>

        <div className="cb-results" aria-busy={(waiting && !failed) || undefined}>
          <div className="cb-results-bar">
            <p className="cb-results-count" aria-live="polite">
              {waiting && failed ? null : data.total ? <>Showing <strong>{first}–{lastShown}</strong> of <strong>{plural(data.total, "organization")}</strong></> : "No organizations"}
            </p>
            <div className="cb-results-tools">
              <FilterButton count={links.facetCount} />
              <SortMenu label={activeSort.label} short={activeSort.short} options={sorts.map((option) => ({ label: option.label, href: links.sort(option.value), active: option.value === f.sort }))} />
              <div className="cb-segmented cb-segmented-icons" role="group" aria-label="View">
                <Link href={links.view("table")} scroll={false} aria-current={f.view === "table" || undefined} aria-label="Table view" title="Table"><IconTable size={16} stroke={1.75} aria-hidden /></Link>
                <Link href={links.view("cards")} scroll={false} aria-current={f.view === "cards" || undefined} aria-label="Card view" title="Cards"><IconLayoutGrid size={16} stroke={1.75} aria-hidden /></Link>
              </div>
            </div>
          </div>
          {chips.length ? (
            <div className="cb-chips" aria-label="Active filters">
              {chips.map((chip) => (
                <Link key={chip.label} href={chip.href} scroll={false} className="cb-chip" aria-label={`Remove ${chip.label}`}>
                  {chip.label}<IconX size={12} stroke={2.25} aria-hidden />
                </Link>
              ))}
              <Link href={links.clear()} scroll={false} className="cb-chip-clear">Clear all</Link>
            </div>
          ) : null}

          {waiting && failed ? (
            <div className="cb-empty" role="alert">
              <h2>Filters could not load</h2>
              <div><button type="button" className="cb-button cb-button-ink cb-button-sm" onClick={() => setFailed(false)}>Try again</button></div>
            </div>
          ) : !data.items.length ? (
            <div className="cb-empty">
              <span className="cb-empty-icon" aria-hidden="true"><IconSearch size={20} stroke={1.75} /></span>
              <h2>No organizations match</h2>
              <p>{f.scope === "current" ? `Try every organization since 2016, or remove a filter.` : "Remove a filter or try a broader search."}</p>
              <div>
                {f.scope === "current" ? <Link href={links.scope("archive")} className="cb-button cb-button-outline cb-button-sm">Search since 2016</Link> : null}
                <Link href={links.clear()} className="cb-button cb-button-ink cb-button-sm">Clear filters</Link>
              </div>
            </div>
          ) : f.view === "table" ? (
            <OrgTable orgs={data.items} maxCurrent={data.maxCurrent} caption="Organizations matching the filters" />
          ) : (
            <ul className="cb-cards">
              {data.items.map((org) => (
                <li key={org.slug}>
                  <article className="cb-org-card">
                    <div className="cb-org-card-head">
                      <Logo org={org} size="lg" />
                      <SaveButton slug={org.slug} name={org.name} />
                    </div>
                    <h2><Link href={profile(org.slug)} className="cb-row-link">{org.name}</Link></h2>
                    <p className="cb-org-card-meta">{org.category}{org.isNew ? <span className="cb-badge" data-tone="accent">New in {CURRENT_YEAR}</span> : null}</p>
                    <p className="cb-org-card-desc">{org.description.split(/\n\s*\n/)[0]}</p>
                    <dl className="cb-org-card-stats">
                      <div><dt>{CURRENT_YEAR}</dt><dd>{org.current || "–"}</dd></div>
                      <div><dt>Cycles</dt><dd>{org.cycles}</dd></div>
                      <div><dt>Projects</dt><dd>{fmt(org.totalProjects)}</dd></div>
                      <div className="cb-org-card-spark"><dt className="cb-sr-only">Trend</dt><dd><Sparkline values={org.slots} years={YEARS} name={org.name} width={104} height={30} /></dd></div>
                    </dl>
                    <Stack org={org} limit={4} />
                  </article>
                </li>
              ))}
            </ul>
          )}

          {data.pages > 1 && !waiting ? (
            <nav className="cb-pagination" aria-label="Pages">
              {f.page > 1 ? <Link href={links.page(f.page - 1)} className="cb-button cb-button-outline cb-button-sm"><IconArrowLeft size={14} stroke={2} aria-hidden />Previous</Link> : <span className="cb-button cb-button-outline cb-button-sm" aria-disabled="true"><IconArrowLeft size={14} stroke={2} aria-hidden />Previous</span>}
              <ol>
                {pageWindow(f.page, data.pages).map((value, index) => (
                  <li key={value ?? `gap-${index}`}>
                    {value === null ? <span className="cb-page-gap">…</span> : <Link href={links.page(value)} aria-current={value === f.page ? "page" : undefined}>{value}</Link>}
                  </li>
                ))}
              </ol>
              {f.page < data.pages ? <Link href={links.page(f.page + 1)} className="cb-button cb-button-outline cb-button-sm">Next<IconArrowRight size={14} stroke={2} aria-hidden /></Link> : <span className="cb-button cb-button-outline cb-button-sm" aria-disabled="true">Next<IconArrowRight size={14} stroke={2} aria-hidden /></span>}
            </nav>
          ) : null}
          <p className="cb-results-note">Contributor counts are accepted projects per cycle.</p>
        </div>
      </div>
      {children}
    </main>
  );
}

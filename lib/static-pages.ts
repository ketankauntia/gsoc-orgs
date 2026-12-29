import staticPages from "./static-pages.json";

const pages = new Set(staticPages.pages.map((page) => (page === "index" ? "/" : `/${page}`)));

/** True for pages that scripts/copy-static-pages.mjs copies into the static assets. */
export function isStaticPage(href: string) {
  if (!href.startsWith("/") || href.startsWith("//")) return false;
  const pathname = href.split(/[?#]/)[0];
  if (pages.has(pathname)) return true;
  const [folder, page, ...rest] = pathname.slice(1).split("/");
  return Boolean(page) && !rest.length && staticPages.folders.includes(folder);
}

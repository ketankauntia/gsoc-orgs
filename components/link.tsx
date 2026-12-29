import type { ComponentProps } from "react";
import NextLink from "next/link";
import { isStaticPage } from "@/lib/static-pages";

/**
 * next/link without preloading. Every preload is a Worker request, and pages here show dozens
 * of links, so preloading multiplied each page view many times over against the daily limit.
 *
 * Pages served as static assets have no router payload, so next/link would download their HTML,
 * discard it and load the page again. A plain anchor loads it once.
 */
type LinkProps = Omit<ComponentProps<"a">, "href"> & { href: ComponentProps<typeof NextLink>["href"]; scroll?: boolean; replace?: boolean };

export default function Link({ href, scroll, replace, ...anchor }: LinkProps) {
  if (typeof href === "string" && isStaticPage(href)) return <a href={href} {...anchor} />;
  return <NextLink href={href} scroll={scroll} replace={replace} prefetch={false} {...anchor} />;
}

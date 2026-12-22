import type { PageId } from '../types/index.ts';
import { PAGE_PATHS } from './navigation.ts';
import { MODULES, moduleFor } from '../modules/registry.ts';
import { site } from '../config/site.ts';

export const SITE_URL = site.url;

/** Short names for the app header; the longer search titles are only for the browser tab and crawlers. */
export const PAGE_TITLES = Object.fromEntries(MODULES.map(module => [module.id, module.title])) as Record<PageId, string>;

export function pageMeta(page: PageId): { title: string; description: string; canonical: string } {
  const path = PAGE_PATHS[page] ?? '/today';
  return { ...moduleFor(page).seo, canonical: `${SITE_URL}${path}` };
}

/** Crawlers that run scripts read these from the document, so keep them in step with the route. */
export function applyPageMeta(page: PageId, doc: Document = document): void {
  const meta = pageMeta(page);
  doc.title = meta.title;
  doc.querySelector('meta[name="description"]')?.setAttribute('content', meta.description);
  doc.querySelector('link[rel="canonical"]')?.setAttribute('href', meta.canonical);
}

import type { PageId } from '../types/index.ts';
import { MODULES } from '../modules/registry.ts';

export const PAGE_PATHS = Object.fromEntries(MODULES.map(module => [module.id, module.path])) as Record<PageId, string>;

export function pathForPage(page: PageId): string {
  return PAGE_PATHS[page] ?? '/today';
}

export function pageForLocation(pathname: string, _search = ''): PageId | null {
  return MODULES.find(module => !module.alias && module.path === pathname)?.id ?? null;
}

export function resolveInitialPath(pathname: string, storedPage: string | null): string {
  if (pathname !== '/') return pathname;
  if (!storedPage) return '/today';
  if (storedPage.startsWith('/')) {
    const [path, query = ''] = storedPage.split('?');
    return pageForLocation(path, query) ? storedPage : '/today';
  }
  return PAGE_PATHS[storedPage as PageId] ?? '/today';
}

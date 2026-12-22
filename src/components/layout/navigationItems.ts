import type { PageId } from '@/types';
import { moduleFor, navModules, type NavGroup } from '@/modules/registry';
import { NavDecks, NavLessons, NavLibrary, NavQuiz, NavReview, NavToday, NotebookPen, type Icon } from '@/components/ui/icons';

export type NavigationItem = { page: PageId; label: string; icon: Icon; group?: NavGroup };

const ICONS: Partial<Record<PageId, Icon>> = { dashboard: NavToday, library: NavLibrary, lessons: NavLessons, flashcards: NavDecks, srs: NavReview, quiz: NavQuiz, progress: NotebookPen };

export const NAV_GROUPS: { id: NavGroup; heading?: string }[] = [{ id: 'today' }, { id: 'learn', heading: 'Học' }, { id: 'practice', heading: 'Luyện' }, { id: 'you' }];

const modules = navModules();
export const PRIMARY_NAV_ITEMS: NavigationItem[] = modules.map(module => ({ page: module.id, label: module.nav!.label, icon: ICONS[module.id] ?? NavToday, group: module.nav!.group }));
export const MOBILE_NAV_ITEMS: NavigationItem[] = PRIMARY_NAV_ITEMS.filter(item => moduleFor(item.page).nav?.mobile)
  .map(item => ({ ...item, label: moduleFor(item.page).nav!.shortLabel ?? item.label }));

export function isNavigationItemActive(item: NavigationItem, currentPage: PageId): boolean {
  for (let page: PageId | undefined = currentPage; page; page = moduleFor(page).parent) if (page === item.page) return true;
  return false;
}

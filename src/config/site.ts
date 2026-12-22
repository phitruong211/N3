/** The one place to white-label the app: brand, public address, disabled modules and first-run defaults. */
import type { AppSettings, PageId } from '../types/index.ts';
import type { InkId } from './ink.ts';

export interface SiteConfig {
  name: string;
  tagline: string;
  /** Public origin, no trailing slash. index.html is static and keeps its own copy. */
  url: string;
  /** Modules that leave the menu and redirect to /today. 'dashboard' is ignored here. */
  disabledModules: PageId[];
  defaults: Pick<AppSettings, 'theme' | 'dailyGoal'>;
  /** Ink colour for a device that has not picked one. */
  ink: InkId;
}

export const site: SiteConfig = {
  name: 'SỔ NHẬT',
  tagline: 'Mỗi ngày, một trang mới',
  url: 'https://n3-green.vercel.app',
  disabledModules: [],
  defaults: { theme: 'light', dailyGoal: 20 },
  ink: 'matsu',
};

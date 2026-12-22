/**
 * Every page of the app is declared here once; router, menus, shortcuts and tab titles derive from it.
 * Pure TypeScript (no JSX, no '@/' imports) so node tests can load it. Icons live in layout/navigationItems.ts,
 * page components in App.tsx. Object order is menu order.
 */
import type { LibraryPart } from '../hooks/useApp.tsx';
import type { PageId } from '../types/index.ts';
import { site } from '../config/site.ts';

export type NavGroup = 'today' | 'learn' | 'practice' | 'you';

export interface ModuleDefinition {
  path: string;
  /** Short name for the app header. */
  title: string;
  nav?: { group: NavGroup; label: string; shortLabel?: string; mobile?: boolean };
  /** Label in the parent's tab row and overview. */
  tab?: string;
  /** Second key of the "g x" shortcut. */
  key?: string;
  /** Lights up the parent's menu item; disabling the parent disables this module too. */
  parent?: PageId;
  /** Another id for the same screen: no route of its own. */
  alias?: PageId;
  /** Built-in data the page waits for before it renders. */
  library?: readonly LibraryPart[] | 'all';
  seo: { title: string; description: string };
}

const titled = (title: string) => `${title} · ${site.name}`;
const HOME_SEO = {
  title: `${site.name} · Học tiếng Nhật mỗi ngày với từ vựng, kanji và ngữ pháp JLPT`,
  description: `${site.name} giúp bạn học tiếng Nhật mỗi ngày: từ vựng, ngữ pháp và kanji JLPT N5–N2, luyện nghe và lịch ôn ngắt quãng để nhớ lâu hơn.`,
};
const REVIEW_SEO = { title: titled('Ôn ngắt quãng FSRS'), description: 'Ôn thẻ đến hạn bằng lịch ôn ngắt quãng FSRS: học ít hơn nhưng nhớ lâu hơn, đồng bộ giữa các thiết bị.' };

export const DEFINITIONS = {
  dashboard: { path: '/today', title: 'Hôm nay', key: 'd', nav: { group: 'today', label: 'Hôm nay', mobile: true }, seo: HOME_SEO },
  library: { path: '/library', title: 'Thư viện', nav: { group: 'learn', label: 'Thư viện', mobile: true },
    seo: { title: titled('Thư viện học tiếng Nhật'), description: 'Lộ trình học tiếng Nhật từ đầu: bảng chữ cái, từ vựng, ngữ pháp, kanji, luyện nghe và đề thi JLPT, kèm tiến độ từng phần.' } },
  lessons: { path: '/lessons', title: 'Bài giảng', key: 'l', library: ['grammar'], nav: { group: 'learn', label: 'Bài giảng', mobile: true },
    seo: { title: titled('Bài giảng ngữ pháp N4–N3'), description: 'Bài giảng ngữ pháp JLPT N4–N3 theo nhóm chủ đề: hình ảnh để nhớ, cách nối, nghĩa, ví dụ và so sánh các mẫu dễ nhầm.' } },
  flashcards: { path: '/decks', title: 'Bộ thẻ', key: 'f', library: 'all', nav: { group: 'practice', label: 'Bộ thẻ', mobile: true },
    seo: { title: titled('Bộ thẻ flashcard tiếng Nhật'), description: 'Tạo, nhập (Anki, Excel, CSV, JSON) và chia sẻ bộ thẻ flashcard tiếng Nhật. Ôn bằng thuật toán FSRS để nhớ đúng lúc.' } },
  srs: { path: '/review', title: 'Ôn tập', key: 's', library: 'all', nav: { group: 'practice', label: 'Ôn tập', mobile: true }, seo: REVIEW_SEO },
  anki: { path: '/review', title: 'Ôn tập', alias: 'srs', parent: 'srs', seo: REVIEW_SEO },
  quiz: { path: '/quiz', title: 'Trắc nghiệm', key: 'q', library: 'all', nav: { group: 'practice', label: 'Trắc nghiệm' },
    seo: { title: titled('Trắc nghiệm tiếng Nhật'), description: 'Làm trắc nghiệm từ vựng và kanji tiếng Nhật để kiểm tra mức độ ghi nhớ.' } },
  progress: { path: '/progress', title: 'Tiến độ', key: 'p', library: 'all', nav: { group: 'you', label: 'Tiến độ' },
    seo: { title: titled('Tiến độ học'), description: 'Theo dõi chuỗi ngày học, số thẻ đã ôn và thời gian học mỗi ngày.' } },
  kana: { path: '/library/kana', title: 'Thư viện', parent: 'library', tab: 'Bảng chữ cái',
    seo: { title: titled('Bảng chữ cái Hiragana, Katakana'), description: 'Học bảng chữ cái tiếng Nhật Hiragana và Katakana cho người mới: cách đọc từng hàng cột, mẹo nhớ mặt chữ và thứ tự nét viết.' } },
  vocabulary: { path: '/library/vocabulary', title: 'Thư viện', parent: 'library', tab: 'Từ vựng', key: 'v', library: ['vocabulary'],
    seo: { title: titled('Từ vựng tiếng Nhật JLPT N5–N2'), description: 'Học từ vựng tiếng Nhật theo cấp độ JLPT N5–N2 với cách đọc, Hán Việt, nghĩa và ví dụ. Lưu từ yêu thích và ôn lại bằng thẻ ghi nhớ.' } },
  grammar: { path: '/library/grammar', title: 'Thư viện', parent: 'library', tab: 'Ngữ pháp', library: ['grammar'],
    seo: { title: titled('Ngữ pháp tiếng Nhật JLPT N5–N2'), description: 'Tra cứu mẫu ngữ pháp tiếng Nhật JLPT N5–N2 với cách dùng, ví dụ và ghi chú dễ hiểu bằng tiếng Việt.' } },
  kanji: { path: '/library/kanji', title: 'Thư viện', parent: 'library', tab: 'Kanji', library: ['kanji'],
    seo: { title: titled('Kanji JLPT N5–N2'), description: 'Học kanji JLPT N5–N2 theo cấp độ: âm on, âm kun, Hán Việt, nghĩa và từ vựng đi kèm.' } },
  listening: { path: '/library/listening', title: 'Thư viện', parent: 'library', tab: 'Luyện nghe',
    seo: { title: titled('Luyện nghe tiếng Nhật JLPT'), description: 'Luyện nghe tiếng Nhật: podcast chọn theo cấp độ và bài nghe JLPT có câu hỏi, giải thích đáp án.' } },
  exam: { path: '/library/exam', title: 'Thư viện', parent: 'library', tab: 'Đề thi JLPT',
    seo: { title: titled('Đề thi JLPT N3 có đồng hồ'), description: 'Làm đề thi JLPT N3 các năm như phòng thi thật: đồng hồ đếm ngược từng phần, chấm điểm tự động, lưu kết quả và thời gian.' } },
  session: { path: '/session', title: 'Buổi học', parent: 'dashboard', library: 'all',
    seo: { title: titled('Buổi học hôm nay'), description: 'Một buổi học liền mạch: ôn thẻ đến hạn, học thẻ mới đúng cấp độ, kiểm tra nhanh rồi đóng dấu trang hôm nay.' } },
  bookmarks: { path: '/saved', title: 'Đã lưu', key: 'b', library: 'all',
    seo: { title: titled('Đã lưu'), description: 'Các từ vựng, kanji và mẫu ngữ pháp bạn đã đánh dấu để xem lại.' } },
  settings: { path: '/settings', title: 'Cài đặt',
    seo: { title: titled('Cài đặt'), description: 'Tuỳ chỉnh giao diện, cỡ chữ, furigana, mục tiêu hằng ngày và lịch ôn.' } },
  search: { path: '/today', title: 'Tìm kiếm', alias: 'dashboard', seo: HOME_SEO },
} as const satisfies Record<PageId, ModuleDefinition>;

type AliasId = { [K in PageId]: typeof DEFINITIONS[K] extends { alias: PageId } ? K : never }[PageId];
/** Ids that have a route and therefore need a page component. */
export type RoutedPageId = Exclude<PageId, AliasId>;

export type AppModule = ModuleDefinition & { id: PageId };
export const MODULES: readonly AppModule[] = (Object.keys(DEFINITIONS) as PageId[]).map(id => ({ id, ...(DEFINITIONS[id] as ModuleDefinition) }));

export const moduleFor = (id: PageId): ModuleDefinition => DEFINITIONS[id];

export function isModuleEnabled(id: PageId, disabled: readonly PageId[] = site.disabledModules): boolean {
  if (id !== 'dashboard' && disabled.includes(id)) return false;
  const parent = moduleFor(id).parent;
  return !parent || isModuleEnabled(parent, disabled);
}

export function navModules(disabled: readonly PageId[] = site.disabledModules): AppModule[] {
  return MODULES.filter(module => module.nav && isModuleEnabled(module.id, disabled));
}

export function shortcutPages(disabled: readonly PageId[] = site.disabledModules): Record<string, PageId> {
  return Object.fromEntries(MODULES.filter(module => module.key && isModuleEnabled(module.id, disabled)).map(module => [module.key!, module.id]));
}

/** For lists that link by path (search, library overview); a path no module owns stays visible. */
export function isPathEnabled(path: string, disabled: readonly PageId[] = site.disabledModules): boolean {
  const owner = MODULES.find(module => module.path === path && !module.alias);
  return !owner || isModuleEnabled(owner.id, disabled);
}

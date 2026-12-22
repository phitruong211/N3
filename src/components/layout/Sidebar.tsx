import { NavSettings, LogIn, LogOut, PanelLeftClose, PanelLeftOpen, Search } from '@/components/ui/icons';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { BrandMark } from '@/components/ui/BrandMark';
import { isNavigationItemActive, NAV_GROUPS, PRIMARY_NAV_ITEMS, type NavigationItem } from './navigationItems';
import { site } from '@/config/site';

export function Sidebar() {
  const { currentPage, setCurrentPage, setSearchOpen, sidebarCollapsed, setSidebarCollapsed } = useApp();
  const { user, signOut, setPrompt } = useAuth();
  const name = user?.displayName || 'Khách';
  const avatar = <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--color-accent)] text-sm font-semibold text-[var(--color-text-inverse)]">{name.trim().charAt(0).toUpperCase()}</span>;

  const renderItem = (item: NavigationItem) => {
    const active = isNavigationItemActive(item, currentPage);
    return <button key={item.page} onClick={() => setCurrentPage(item.page)} title={sidebarCollapsed ? item.label : undefined} aria-current={active ? 'page' : undefined}
      className={`relative flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left text-sm transition-[color,background,padding] duration-[var(--dur-base)] ease-[var(--ease-out)] ${active ? 'bg-[var(--color-accent-subtle)] font-semibold text-[var(--color-accent-text)]' : 'font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]'} ${sidebarCollapsed ? 'justify-center' : ''}`}>
      <item.icon size={22} strokeWidth={1.6} className="shrink-0"/><span className={sidebarCollapsed ? 'sr-only' : ''}>{item.label}</span>
    </button>;
  };

  return (
    <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)] transition-[width] duration-200 lg:flex ${sidebarCollapsed ? 'w-[4.75rem]' : 'w-60'}`} aria-label="Điều hướng chính">
      <div className={`flex items-center gap-2 px-3 py-4 ${sidebarCollapsed ? 'flex-col' : 'justify-between'}`}>
        <button onClick={() => setCurrentPage('dashboard')} className="flex min-w-0 flex-1 items-center gap-2.5 text-left" aria-label={`${site.name}, về trang Hôm nay`}>
          <BrandMark size={44} className="shrink-0"/>
          {!sidebarCollapsed && <span className="line-clamp-2 min-w-0 break-words font-[family-name:var(--font-display)] text-base font-semibold leading-tight">{site.name}</span>}
        </button>
        <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="study-button !min-h-11 !w-11 shrink-0 !p-0" aria-label={sidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}>
          {sidebarCollapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>} 
        </button>
      </div>

      <button onClick={() => setSearchOpen(true)} className={`study-button mx-3 mt-1 !min-h-10 ${sidebarCollapsed ? '!px-0' : '!justify-start'}`} aria-label={sidebarCollapsed ? 'Tìm kiếm' : undefined}>
        <Search size={17}/>{!sidebarCollapsed && <><span className="flex-1 text-left">Tìm kiếm</span><kbd className="kbd-shortcut">⌘ K</kbd></>}
      </button>

      <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Các trang học">
        {NAV_GROUPS.map(group => {
          const items = PRIMARY_NAV_ITEMS.filter(item => item.group === group.id);
          if (!items.length) return null;
          return <div key={group.id} role={group.heading ? 'group' : undefined} aria-label={group.heading} className="space-y-1 [&+&]:mt-4">
            {group.heading && !sidebarCollapsed && <p aria-hidden="true" className="study-eyebrow px-3">{group.heading}</p>}
            {items.map(renderItem)}
          </div>;
        })}
      </nav>

      <div className="space-y-1 border-t border-[var(--color-border)] p-3">
        {renderItem({ page: 'settings', label: 'Cài đặt', icon: NavSettings })}
        {user
          ? <div className={`flex items-center gap-2.5 px-1 pt-2 ${sidebarCollapsed ? 'justify-center' : ''}`}>
            {!sidebarCollapsed && <>{avatar}<span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-[var(--color-text)]">{name}</span>
              <span className="block truncate text-xs text-[var(--color-text-tertiary)]">{user.email}</span>
            </span></>}
            <button className="study-button hit !min-h-9 !w-9 shrink-0 !p-0" title="Đăng xuất" aria-label="Đăng xuất" onClick={() => void signOut()}><LogOut size={16}/></button>
          </div>
          : <button className={`study-button w-full ${sidebarCollapsed ? '!px-0' : '!justify-start'}`} title="Đăng nhập" onClick={() => setPrompt('login')}>
            <LogIn size={17}/><span className={sidebarCollapsed ? 'sr-only' : undefined}>Đăng nhập</span>
          </button>}
      </div>
    </aside>
  );
}

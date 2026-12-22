import { NavLink, Outlet, useLocation } from 'react-router-dom';

import { isModuleEnabled, MODULES } from '@/modules/registry';

const tabs = MODULES.filter(module => module.tab && isModuleEnabled(module.id)).map(module => [module.path, module.tab!] as const);

export function LibraryLayout() {
  const { pathname } = useLocation();
  // The overview already lists every section in learning order; a tab row beside it would say the same thing twice.
  if (pathname === '/library') return <Outlet/>;
  return <div className="-mt-4 space-y-4 sm:mt-0 sm:space-y-6">
    <div className="border-b border-[var(--color-border-strong)]">
      <nav aria-label="Nội dung thư viện" className="h-scroll -mb-px flex max-w-full gap-6">
        {tabs.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `min-w-11 whitespace-nowrap border-b-2 py-3 text-center text-sm font-medium transition-[color,border-color] duration-[var(--dur-base)] ease-[var(--ease-out)] ${isActive ? 'border-[var(--color-accent)] text-[var(--color-text)]' : 'border-transparent text-[var(--color-text-tertiary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]'}`}>{label}</NavLink>)}
      </nav>
    </div>
    <div key={pathname} className="page-turn"><Outlet/></div>
  </div>;
}

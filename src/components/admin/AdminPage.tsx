import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { NotFoundPage } from '@/components/layout/NotFoundPage';
import { PageHeading } from '@/components/ui/StudyUI';
import { AppDialog } from '@/components/ui/AppDialog';
import { ApiError } from '@/lib/api';
import { removeDeckFromSharing, restoreDeckSharing } from '@/lib/deckSharing';
import {
  deleteAdminDeck, getAdminOverview, getAdminUser, listAdminDecks, listAdminUsers, unlistAdminDeck, updateAdminUser,
  type AdminDay, type AdminDeckPage, type AdminDeckRow, type AdminOverview, type AdminUserDetail, type AdminUserPage, type AdminUserRow,
} from '@/lib/adminApi';

const TABS = [['overview', 'Tổng quan'], ['users', 'Người dùng'], ['decks', 'Bộ thẻ']] as const;
type Tab = typeof TABS[number][0];
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const SECTION_LABELS: Record<string, string> = {
  root: 'Trang chủ', today: 'Hôm nay', decks: 'Bộ thẻ', review: 'Ôn tập', quiz: 'Kiểm tra', lessons: 'Bài học', progress: 'Tiến độ',
  saved: 'Đã lưu', settings: 'Cài đặt', explore: 'Thư viện chia sẻ', shared: 'Bộ thẻ được chia sẻ', s: 'Mã chia sẻ', library: 'Thư viện',
  'library/vocabulary': 'Từ vựng', 'library/grammar': 'Ngữ pháp', 'library/kanji': 'Kanji', 'library/kana': 'Kana',
  'library/listening': 'Nghe', 'library/exam': 'Đề thi', other: 'Khác',
};
const sectionLabel = (key: string) => SECTION_LABELS[key] ?? key;
const fmtNumber = (value: number) => value.toLocaleString('vi-VN');
const fmtPercent = (value: number | null | undefined) => value == null ? '—' : `${Math.round(value * 100)}%`;
const fmtDate = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString('vi-VN') : '—';
const fmtDateTime = (value: string | null | undefined) => value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const errorText = (error: unknown, fallback: string) => error instanceof ApiError || error instanceof Error ? error.message || fallback : fallback;

/** Admin dashboard: accounts and guests, study habits and effectiveness, and every deck. The server re-checks the role on each call. */
export function AdminPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'overview') as Tab;
  const [openUser, setOpenUser] = useState<string | null>(null);
  if (user?.role !== 'ADMIN') return <NotFoundPage />;
  return <section className="space-y-6" aria-label="Quản trị">
    <PageHeading title="Quản trị" subtitle="Theo dõi tài khoản, khách vãng lai, thói quen và hiệu quả học; quản lý bộ thẻ." />
    <div role="tablist" aria-label="Khu vực quản trị" className="h-scroll flex max-w-full gap-6 border-b border-[var(--color-border-strong)]">
      {TABS.map(([id, label]) => <button key={id} role="tab" id={`admin-tab-${id}`} aria-selected={tab === id} aria-controls="admin-panel" onClick={() => setParams({ tab: id })}
        className={`-mb-px whitespace-nowrap border-b-2 py-3.5 text-sm font-medium ${tab === id ? 'border-[var(--color-gold)] text-[var(--color-text)]' : 'border-transparent text-[var(--color-text-tertiary)] hover:text-[var(--color-text)]'}`}>{label}</button>)}
      <Link to="/admin/reports" className="-mb-px whitespace-nowrap border-b-2 border-transparent py-3.5 text-sm font-medium text-[var(--color-text-tertiary)] hover:text-[var(--color-text)]">Báo cáo ↗</Link>
    </div>
    <div id="admin-panel" role="tabpanel" aria-labelledby={`admin-tab-${tab}`}>
      {tab === 'overview' && <OverviewTab onOpenUser={setOpenUser} />}
      {tab === 'users' && <UsersTab onOpenUser={setOpenUser} />}
      {tab === 'decks' && <DecksTab />}
    </div>
    {openUser && <UserDialog id={openUser} selfId={user.id} onClose={() => setOpenUser(null)} />}
  </section>;
}

function useLoad<T>(load: () => Promise<T>, deps: unknown[]): { data: T | null; error: string; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let valid = true;
    load().then(next => { if (valid) { setData(next); setError(''); } })
      .catch(reason => { if (valid) setError(errorText(reason, 'Không tải được dữ liệu.')); });
    return () => { valid = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);
  return { data, error, reload: () => setVersion(value => value + 1) };
}

function Stat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return <div className="study-panel !p-4">
    <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-tertiary)]">{label}</p>
    <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--color-text)]">{value}</p>
    {detail && <p className="study-copy mt-0.5 text-xs">{detail}</p>}
  </div>;
}

/** Vertical bars with an accessible data table behind a disclosure. */
function Bars({ title, labels, values, secondary, color = 'var(--color-accent)', secondaryLabel, unit = '', summable = true }: {
  title: string; labels: string[]; values: number[]; secondary?: number[]; color?: string; secondaryLabel?: string; unit?: string;
  /** False for counts of people: one person on several days would be counted several times. */
  summable?: boolean;
}) {
  const max = Math.max(1, ...values);
  const total = values.reduce((sum, value) => sum + value, 0);
  return <figure className="study-panel space-y-3">
    <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
      <span className="text-sm font-semibold text-[var(--color-text)]">{title}</span>
      <span className="study-copy text-xs">{summable ? `Tổng ${fmtNumber(total)}${unit}` : 'Mỗi cột: số người trong ngày'}{secondary && secondaryLabel ? ` · phần đậm: ${secondaryLabel}` : ''}</span>
    </figcaption>
    <div className="flex h-32 items-end gap-[2px]" aria-hidden="true">
      {values.map((value, i) => <div key={i} className="relative flex h-full flex-1 items-end" title={`${labels[i]}: ${fmtNumber(value)}${secondary ? ` (${secondaryLabel} ${fmtNumber(secondary[i])})` : ''}`}>
        <div className="w-full rounded-t-sm" style={{ height: `${(value / max) * 100}%`, background: `color-mix(in srgb, ${color} 35%, transparent)` }}>
          {secondary && <div className="absolute bottom-0 w-full rounded-t-sm" style={{ height: `${(secondary[i] / max) * 100}%`, background: color }} />}
        </div>
      </div>)}
    </div>
    <div className="flex justify-between text-[10px] text-[var(--color-text-tertiary)]" aria-hidden="true">
      <span>{labels[0]}</span><span>{labels[Math.floor(labels.length / 2)]}</span><span>{labels[labels.length - 1]}</span>
    </div>
    <details className="text-xs"><summary className="cursor-pointer text-[var(--color-text-tertiary)]">Xem bảng số liệu</summary>
      <table className="mt-2 w-full text-left tabular-nums"><thead><tr><th className="py-1">Mốc</th><th>Giá trị</th>{secondary && <th>{secondaryLabel}</th>}</tr></thead>
        <tbody>{values.map((value, i) => <tr key={i} className="border-t border-[var(--color-border)]"><td className="py-1">{labels[i]}</td><td>{fmtNumber(value)}</td>{secondary && <td>{fmtNumber(secondary[i])}</td>}</tr>)}</tbody></table>
    </details>
  </figure>;
}

const dayLabel = (day: AdminDay) => { const [, m, d] = day.date.split('-'); return `${d}/${m}`; };

function HabitCharts({ hours, weekdays }: { hours: number[]; weekdays: number[] }) {
  const peak = hours.indexOf(Math.max(...hours));
  const busiest = weekdays.indexOf(Math.max(...weekdays));
  const any = hours.some(Boolean);
  return <div className="grid gap-4 lg:grid-cols-2">
    <Bars title={any ? `Giờ học trong ngày · cao điểm ${peak}h` : 'Giờ học trong ngày'} labels={hours.map((_, h) => `${h}h`)} values={hours} color="var(--color-gold)" unit=" lượt ôn" />
    <Bars title={any ? `Ngày trong tuần · nhiều nhất ${WEEKDAYS[busiest]}` : 'Ngày trong tuần'} labels={WEEKDAYS} values={weekdays} color="var(--color-gold)" unit=" lượt ôn" />
  </div>;
}

function SectionList({ items, title }: { items: { key: string; count: number }[]; title: string }) {
  const max = Math.max(1, ...items.map(item => item.count));
  return <section className="study-panel space-y-2">
    <h3 className="text-sm font-semibold">{title}</h3>
    {!items.length && <p className="study-copy text-sm">Chưa có dữ liệu.</p>}
    <ul className="space-y-1.5">{items.map(item => <li key={item.key} className="grid grid-cols-[8rem_1fr_3.5rem] items-center gap-2 text-sm">
      <span className="truncate">{sectionLabel(item.key)}</span>
      <span className="h-2 rounded-full bg-[var(--color-surface-alt)]"><span className="block h-2 rounded-full bg-[var(--color-accent)]" style={{ width: `${(item.count / max) * 100}%` }} /></span>
      <span className="text-right tabular-nums">{fmtNumber(item.count)}</span>
    </li>)}</ul>
  </section>;
}

function OverviewTab({ onOpenUser }: { onOpenUser: (id: string) => void }) {
  const [days, setDays] = useState(30);
  const { data, error } = useLoad<AdminOverview>(() => getAdminOverview(days), [days]);
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Khoảng thời gian">
      {[7, 30, 90].map(value => <button key={value} type="button" className={`study-button ${days === value ? 'study-button-primary' : ''}`} aria-pressed={days === value} onClick={() => setDays(value)}>{value} ngày</button>)}
      <span className="study-copy text-xs">Giờ Việt Nam (UTC+7). Lượt truy cập bắt đầu được đếm từ khi cập nhật này chạy.</span>
    </div>
    {error && <p role="alert" className="text-sm text-[var(--color-error)]">{error}</p>}
    {!data && !error && <p className="study-copy">Đang tải…</p>}
    {data && <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Tài khoản" value={fmtNumber(data.totals.users)} detail={`+${fmtNumber(data.totals.newUsers)} mới · ${fmtNumber(data.totals.lockedUsers)} bị khóa`} />
        <Stat label="Người học hoạt động" value={fmtNumber(data.totals.activeLearners)} detail="có ít nhất 1 lượt ôn" />
        <Stat label="Khách vãng lai" value={fmtNumber(data.totals.guestVisitors)} detail={`${fmtNumber(data.totals.memberVisitors)} thành viên truy cập`} />
        <Stat label="Lượt xem trang" value={fmtNumber(data.totals.views)} />
        <Stat label="Lượt ôn thẻ" value={fmtNumber(data.totals.reviews)} detail={data.totals.activeLearners ? `${fmtNumber(Math.round(data.totals.reviews / data.totals.activeLearners))} / người` : undefined} />
        <Stat label="Tỉ lệ nhớ" value={fmtPercent(data.totals.retention)} detail="lượt ôn không chọn “Quên”" />
        <Stat label="Bộ thẻ" value={fmtNumber(data.totals.decks)} detail={`${fmtNumber(data.totals.publicDecks)} công khai · ${fmtNumber(data.totals.removedDecks)} bị gỡ`} />
        <Stat label="Báo cáo chờ" value={<Link className="underline" to="/admin/reports">{fmtNumber(data.totals.openReports)}</Link>} detail={`${fmtNumber(data.totals.underReview)} bộ đang tạm ẩn`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Bars title="Truy cập theo ngày" labels={data.daily.map(dayLabel)} values={data.daily.map(d => d.views)} unit=" lượt xem" />
        <Bars title="Người truy cập theo ngày" labels={data.daily.map(dayLabel)} values={data.daily.map(d => d.guests + d.members)} secondary={data.daily.map(d => d.members)} secondaryLabel="thành viên" summable={false} />
        <Bars title="Lượt ôn theo ngày" labels={data.daily.map(dayLabel)} values={data.daily.map(d => d.reviews)} secondary={data.daily.map(d => d.correct)} secondaryLabel="nhớ đúng" color="var(--color-success)" />
        <Bars title="Người học & đăng ký mới theo ngày" labels={data.daily.map(dayLabel)} values={data.daily.map(d => d.learners)} secondary={data.daily.map(d => d.newUsers)} secondaryLabel="đăng ký mới" color="var(--color-kanji)" summable={false} />
      </div>
      <HabitCharts hours={data.hours} weekdays={data.weekdays} />
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionList title="Trang được xem nhiều" items={data.sections} />
        <section className="study-panel space-y-2">
          <h3 className="text-sm font-semibold">Học chăm nhất</h3>
          {!data.topLearners.length && <p className="study-copy text-sm">Chưa có lượt ôn nào.</p>}
          <ol className="space-y-1">{data.topLearners.map(row => <li key={row.id}>
            <button type="button" className="flex w-full items-center justify-between gap-2 rounded px-1 py-1 text-left text-sm hover:bg-[var(--color-surface-hover)]" onClick={() => onOpenUser(row.id)}>
              <span className="min-w-0 truncate">{row.displayName} <span className="text-[var(--color-text-tertiary)]">· {row.email}</span></span>
              <span className="shrink-0 tabular-nums">{fmtNumber(row.reviews30)} lượt · {fmtPercent(row.retention30)}</span>
            </button>
          </li>)}</ol>
        </section>
      </div>
    </>}
  </div>;
}

function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) {
  if (totalPages <= 1) return null;
  return <div className="flex items-center gap-3"><button type="button" className="study-button" disabled={page <= 0} onClick={() => onPage(page - 1)}>Trước</button>
    <span className="study-copy text-sm">Trang {page + 1} / {totalPages}</span>
    <button type="button" className="study-button" disabled={page >= totalPages - 1} onClick={() => onPage(page + 1)}>Sau</button></div>;
}

/** Debounces typing so each keystroke does not hit the API. */
function useDebounced(value: string, ms = 300) {
  const [current, setCurrent] = useState(value);
  useEffect(() => { const id = setTimeout(() => setCurrent(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return current;
}

const statusLabel = (status: string) => status === 'ACTIVE' ? 'Hoạt động' : status === 'LOCKED' ? 'Bị khóa' : 'Vô hiệu';

function UsersTab({ onOpenUser }: { onOpenUser: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(0);
  const term = useDebounced(search);
  useEffect(() => setPage(0), [term, sort]);
  const { data, error } = useLoad<AdminUserPage>(() => listAdminUsers(term, sort, page), [term, sort, page]);
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <input className="study-input max-w-xs" type="search" placeholder="Tìm tên hoặc email" aria-label="Tìm người dùng" value={search} onChange={event => setSearch(event.target.value)} />
      <select className="study-input w-auto" aria-label="Sắp xếp" value={sort} onChange={event => setSort(event.target.value)}>
        <option value="recent">Mới đăng ký</option><option value="login">Đăng nhập gần đây</option><option value="name">Tên A–Z</option>
      </select>
      {data && <span className="study-copy self-center text-sm">{fmtNumber(data.total)} tài khoản</span>}
    </div>
    {error && <p role="alert" className="text-sm text-[var(--color-error)]">{error}</p>}
    {data && !data.users.length && <p className="study-copy">Không có tài khoản nào khớp.</p>}
    {data && data.users.length > 0 && <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
      <thead className="text-xs text-[var(--color-text-tertiary)]"><tr><th className="py-2">Người dùng</th><th>Trạng thái</th><th>Đăng ký</th><th>Truy cập cuối</th><th>Ôn cuối</th><th className="text-right">Bộ thẻ</th><th className="text-right">Ôn 30 ngày</th><th className="text-right">Nhớ</th></tr></thead>
      <tbody>{data.users.map(row => <tr key={row.id} className="border-t border-[var(--color-border)]">
        <td className="py-2"><button type="button" className="text-left hover:underline" onClick={() => onOpenUser(row.id)}>
          <span className="font-medium">{row.displayName}</span>{row.role === 'ADMIN' && <span className="study-pill ml-1.5 !py-0 text-[10px]">ADMIN</span>}
          <span className="block text-xs text-[var(--color-text-tertiary)]">{row.email}{row.google ? ' · Google' : ''}</span></button></td>
        <td className={row.status === 'ACTIVE' ? '' : 'text-[var(--color-error)]'}>{statusLabel(row.status)}</td>
        <td>{fmtDate(row.createdAt)}</td><td>{fmtDateTime(row.lastSeenAt ?? row.lastLoginAt)}</td><td>{fmtDateTime(row.lastReviewAt)}</td>
        <td className="text-right tabular-nums">{fmtNumber(row.decks)}</td><td className="text-right tabular-nums">{fmtNumber(row.reviews30)}</td><td className="text-right tabular-nums">{fmtPercent(row.retention30)}</td>
      </tr>)}</tbody>
    </table></div>}
    {data && <Pager page={data.page} totalPages={data.totalPages} onPage={setPage} />}
  </div>;
}

function UserDialog({ id, selfId, onClose }: { id: string; selfId: string; onClose: () => void }) {
  const { data, error, reload } = useLoad<AdminUserDetail>(() => getAdminUser(id), [id]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const row: AdminUserRow | undefined = data?.user;
  async function change(update: { role?: string; status?: string }, question: string) {
    if (!confirm(question)) return;
    setBusy(true); setActionError('');
    try { await updateAdminUser(id, update); reload(); }
    catch (reason) { setActionError(errorText(reason, 'Thao tác chưa thành công.')); }
    finally { setBusy(false); }
  }
  const self = id === selfId;
  return <AppDialog open title={row ? row.displayName : 'Người dùng'} onClose={onClose} className="max-w-3xl">
    {error && <p role="alert" className="text-sm text-[var(--color-error)]">{error}</p>}
    {!data && !error && <p className="study-copy">Đang tải…</p>}
    {data && row && <div className="space-y-4">
      <p className="study-copy text-sm">{row.email} · {row.role === 'ADMIN' ? 'Quản trị viên' : 'Học viên'} · {statusLabel(row.status)} · đăng ký {fmtDate(row.createdAt)} · đăng nhập {fmtDateTime(row.lastLoginAt)}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Chuỗi ngày học" value={`${data.streak} ngày`} />
        <Stat label="Ngày học (30 ngày)" value={`${data.activeDays30}/30`} />
        <Stat label="Lượt ôn 30 ngày" value={fmtNumber(row.reviews30)} detail={`Tổng ${fmtNumber(data.totalReviews)}`} />
        <Stat label="Tỉ lệ nhớ" value={fmtPercent(row.retention30)} />
        <Stat label="Thời gian trả lời TB" value={data.avgAnswerSeconds == null ? '—' : `${data.avgAnswerSeconds.toFixed(1)} giây`} detail="bộ thẻ cá nhân" />
        <Stat label="Lượt truy cập 30 ngày" value={fmtNumber(data.visits30)} />
      </div>
      <Bars title="Lượt ôn 30 ngày qua" labels={data.daily.map(dayLabel)} values={data.daily.map(d => d.reviews)} secondary={data.daily.map(d => d.correct)} secondaryLabel="nhớ đúng" color="var(--color-success)" />
      <HabitCharts hours={data.hours} weekdays={data.weekdays} />
      <SectionList title="Hay xem trang" items={data.sections} />
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Bộ thẻ ({data.decks.length})</h3>
        {!data.decks.length && <p className="study-copy text-sm">Chưa tạo bộ thẻ nào.</p>}
        <ul className="space-y-1 text-sm">{data.decks.map(deck => <li key={deck.id} className="flex justify-between gap-2 border-t border-[var(--color-border)] pt-1">
          <span className="min-w-0 truncate">{deck.name}</span><span className="shrink-0 text-[var(--color-text-tertiary)]">{fmtNumber(deck.cardCount)} thẻ · {deckState(deck)}</span></li>)}</ul>
      </section>
      {actionError && <p role="alert" className="text-sm text-[var(--color-error)]">{actionError}</p>}
      {self ? <p className="study-copy text-sm">Đây là tài khoản của bạn; không thể tự khóa hoặc tự bỏ quyền.</p> : <div className="flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-4">
        {row.status === 'ACTIVE'
          ? <button type="button" className="study-button border-[var(--color-error)] text-[var(--color-error)]" disabled={busy} onClick={() => void change({ status: 'LOCKED' }, `Khóa ${row.email}? Người này bị đăng xuất khỏi mọi thiết bị trong tối đa 15 phút.`)}>Khóa tài khoản</button>
          : <button type="button" className="study-button" disabled={busy} onClick={() => void change({ status: 'ACTIVE' }, `Mở khóa ${row.email}?`)}>Mở khóa</button>}
        {row.role === 'ADMIN'
          ? <button type="button" className="study-button" disabled={busy} onClick={() => void change({ role: 'USER' }, `Thu quyền quản trị của ${row.email}?`)}>Thu quyền Admin</button>
          : <button type="button" className="study-button" disabled={busy} onClick={() => void change({ role: 'ADMIN' }, `Cấp quyền quản trị cho ${row.email}? Người này sẽ xem được toàn bộ dữ liệu người dùng.`)}>Cấp quyền Admin</button>}
      </div>}
    </div>}
  </AppDialog>;
}

function deckState(deck: AdminDeckRow) {
  if (deck.moderation === 'REMOVED') return 'Đã gỡ';
  if (deck.moderation === 'UNDER_REVIEW') return 'Tạm ẩn (bị báo cáo)';
  if (deck.visibility === 'PUBLIC') return 'Công khai';
  return deck.shareToken ? 'Chia sẻ bằng link' : 'Riêng tư';
}

const DECK_FILTERS = [['all', 'Tất cả'], ['public', 'Công khai'], ['shared', 'Có link chia sẻ'], ['reported', 'Bị báo cáo'], ['review', 'Tạm ẩn'], ['removed', 'Đã gỡ']] as const;

function DecksTab() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const term = useDebounced(search);
  useEffect(() => setPage(0), [term, filter, sort]);
  const { data, error, reload } = useLoad<AdminDeckPage>(() => listAdminDecks(term, filter, sort, page), [term, filter, sort, page]);
  async function act(action: () => Promise<void>) {
    setBusy(true); setActionError('');
    try { await action(); reload(); }
    catch (reason) { setActionError(errorText(reason, 'Thao tác chưa thành công.')); }
    finally { setBusy(false); }
  }
  function remove(deck: AdminDeckRow) {
    const reason = prompt(`Lý do gỡ “${deck.name}” (chủ bộ sẽ thấy):`);
    if (reason?.trim()) void act(() => removeDeckFromSharing(deck.id, reason.trim()));
  }
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc bộ thẻ">
      {DECK_FILTERS.map(([value, label]) => <button key={value} type="button" className={`study-button ${filter === value ? 'study-button-primary' : ''}`} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <input className="study-input max-w-xs" type="search" placeholder="Tìm tên bộ, chủ bộ, email" aria-label="Tìm bộ thẻ" value={search} onChange={event => setSearch(event.target.value)} />
      <select className="study-input w-auto" aria-label="Sắp xếp bộ thẻ" value={sort} onChange={event => setSort(event.target.value)}>
        <option value="recent">Cập nhật gần đây</option><option value="downloads">Nhiều lượt tải</option><option value="cards">Nhiều thẻ</option>
      </select>
      {data && <span className="study-copy self-center text-sm">{fmtNumber(data.total)} bộ</span>}
    </div>
    {(error || actionError) && <p role="alert" className="text-sm text-[var(--color-error)]">{error || actionError}</p>}
    {data && !data.decks.length && <p className="study-copy">Không có bộ thẻ nào.</p>}
    <ul className="space-y-3">{data?.decks.map(deck => <li key={deck.id} className="study-panel space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h3 className="break-words font-semibold">{deck.name}</h3>
          <p className="study-copy text-xs">{deck.owner} · {deck.ownerEmail} · {fmtNumber(deck.cardCount)} thẻ · {fmtNumber(deck.downloads)} lượt tải{deck.level ? ` · ${deck.level}` : ''} · cập nhật {fmtDate(deck.updatedAt)}</p></div>
        <span className="flex shrink-0 gap-1.5"><span className="study-pill">{deckState(deck)}</span>{deck.openReports > 0 && <span className="study-pill text-[var(--color-error)]">{deck.openReports} báo cáo</span>}</span>
      </div>
      {deck.removedReason && <p className="text-sm">Lý do gỡ: {deck.removedReason}</p>}
      <div className="flex flex-wrap gap-2">
        {deck.shareToken && <a className="study-button" href={`/shared/${encodeURIComponent(deck.shareToken)}`} target="_blank" rel="noreferrer">Xem</a>}
        {deck.visibility === 'PUBLIC' && <button type="button" className="study-button" disabled={busy} onClick={() => void act(() => unlistAdminDeck(deck.id))}>Ẩn khỏi thư viện</button>}
        {deck.moderation !== 'REMOVED' && (deck.shareToken || deck.visibility === 'PUBLIC') && <button type="button" className="study-button" disabled={busy} onClick={() => remove(deck)}>Gỡ chia sẻ</button>}
        {deck.moderation === 'REMOVED' && <button type="button" className="study-button" disabled={busy} onClick={() => void act(() => restoreDeckSharing(deck.id))}>Khôi phục quyền chia sẻ</button>}
        <button type="button" className="study-button border-[var(--color-error)] text-[var(--color-error)]" disabled={busy}
          onClick={() => { if (confirm(`Xóa bộ “${deck.name}” của ${deck.owner}? Bộ sẽ biến mất khỏi tài khoản của họ; bản người khác đã lưu vẫn giữ.`)) void act(() => deleteAdminDeck(deck.id)); }}>Xóa</button>
      </div>
    </li>)}</ul>
    {data && <Pager page={data.page} totalPages={data.totalPages} onPage={setPage} />}
  </div>;
}

import { useState } from 'react';
import { AlertTriangle } from '@/components/ui/icons';
import { useApp } from '@/hooks/useApp';
import { useLearningStorage } from '@/hooks/useApp';
import { JLPT_LEVELS, startLevel, TARGET_LEVEL_KEY } from '@/lib/targetLevel';
import type { ThemeMode } from '@/types';
import { PageHeading } from '@/components/ui/StudyUI';
import { useAuth } from '@/hooks/useAuth';
import { AccountLearningStatus } from '@/components/auth/AccountLearningStatus';
import { GoogleLink } from '@/components/auth/GoogleLink';
import { UNLIMITED_NEW_CARDS } from '@/lib/deckSchedule';
import { INKS } from '@/config/ink';

// Swatch colours are fixed so each card previews its own theme whichever one is active.
const themes: { id: ThemeMode; label: string; bg: string; surface: string; text: string; accent: string }[] = [
  { id: 'light', label: 'Sáng', bg: '#F1F4F0', surface: '#FCFDFB', text: '#14201B', accent: '#17573F' },
  { id: 'dark', label: 'Tối', bg: '#0F1D18', surface: '#152721', text: '#EEF1E8', accent: '#F0D27A' },
  { id: 'reading', label: 'Đọc sách', bg: '#EFE5CF', surface: '#F6EEDC', text: '#3A2F22', accent: '#8A4426' },
  { id: 'high-contrast', label: 'Tương phản cao', bg: '#FFFFFF', surface: '#FFFFFF', text: '#000000', accent: '#003EA8' },
];
const sizes = [{ id: 'small', label: 'Nhỏ' }, { id: 'medium', label: 'Vừa' }, { id: 'large', label: 'Lớn' }] as const;
type Tab = 'account' | 'appearance' | 'study' | 'srs';
const TABS: { id: Tab; label: string; detail: string }[] = [
  { id: 'account', label: 'Tài khoản', detail: 'Đăng nhập, đồng bộ, xóa dữ liệu' },
  { id: 'appearance', label: 'Giao diện', detail: 'Màu nền, cỡ chữ, hiệu ứng' },
  { id: 'study', label: 'Học tập', detail: 'Furigana, phát âm, mục tiêu ngày' },
  { id: 'srs', label: 'Lịch ôn', detail: 'Thẻ mới mỗi ngày, lịch ôn' },
];
const dailyNewCardPresets = [0, 10, 20, 50, 100, 200, UNLIMITED_NEW_CARDS] as const;
const presetLabel = (value: number) => value === 0 ? 'Chỉ ôn' : value === UNLIMITED_NEW_CARDS ? 'Không giới hạn' : String(value);

export function SettingsPage() {
  const storage = useLearningStorage();
  const { resetAllData } = storage;
  const [targetLevel, setTargetLevel] = useState(() => startLevel(storage.getJSON(TARGET_LEVEL_KEY, 'all'), JLPT_LEVELS));
  const { settings, updateSettings, settingsSync, ink, setInk } = useApp();
  const inkTheme = settings.theme === 'light' || settings.theme === 'dark' ? settings.theme : null;
  const { user, signOut, requestAuth } = useAuth();
  const [tab, setTab] = useState<Tab>('appearance');
  const [confirmReset, setConfirmReset] = useState(false);
  const [srsError, setSrsError] = useState('');
  const [discordError, setDiscordError] = useState('');
  const dailyNewLimitStatus = !user
    ? 'Tự động lưu trên thiết bị'
    : settingsSync.pending
      ? 'Đang lưu…'
      : settingsSync.error
        ? 'Chưa đồng bộ'
        : 'Đã lưu';
  const unlimitedNewCards = settings.srsDailyNewLimit >= UNLIMITED_NEW_CARDS;
  const changeDailyNewLimit = (value: number) => {
    const next = Number.isFinite(value) ? Math.round(value) : 0;
    updateSettings({ srsDailyNewLimit: Math.min(UNLIMITED_NEW_CARDS, Math.max(0, next)) });
  };
  const changeAgain = (value: number) => {
    const next = Math.min(30, Math.max(1, Math.round(value || 1)));
    if (next >= settings.srsGoodMinutes) { setSrsError('Thời gian kiểm tra lại phải lớn hơn thời gian học lại.'); return; }
    setSrsError(''); updateSettings({ srsAgainMinutes: next });
  };
  const changeGood = (value: number) => {
    const next = Math.min(720, Math.max(2, Math.round(value || 2)));
    if (next <= settings.srsAgainMinutes) { setSrsError('Thời gian kiểm tra lại phải lớn hơn thời gian học lại.'); return; }
    setSrsError(''); updateSettings({ srsGoodMinutes: next });
  };
  const hasPreview = tab === 'appearance' || tab === 'study';
  const handleReset = () => {
    if (!confirmReset) { setConfirmReset(true); return; }
    if (resetAllData()) window.location.reload();
  };
  return <div className="study-page settings-page">
    <PageHeading title="Cài đặt" />
    {user && <div role="status" className="study-copy">{settingsSync.pending ? "Đang đồng bộ cài đặt…" : settingsSync.error ? <><span role="alert">{settingsSync.error} Cài đặt vẫn được giữ trên thiết bị.</span> <button className="study-button" onClick={()=>void settingsSync.retry()}>Thử lưu lại</button></> : "Cài đặt đã đồng bộ"}</div>}
    <div role="tablist" aria-label="Nhóm cài đặt" className="h-scroll -mb-2 flex max-w-full gap-6 border-b border-[var(--color-border-strong)]">
      {TABS.map(item => <button key={item.id} role="tab" id={`settings-tab-${item.id}`} aria-selected={tab === item.id} aria-controls="settings-panel" title={item.detail} onClick={() => setTab(item.id)}
        className={`-mb-px whitespace-nowrap border-b-2 py-3.5 text-sm font-medium transition-[color,border-color] duration-[var(--dur-base)] ease-[var(--ease-out)] ${tab === item.id ? 'border-[var(--color-accent)] text-[var(--color-text)]' : 'border-transparent text-[var(--color-text-tertiary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]'}`}>{item.label}</button>)}
    </div>
    <p className="study-copy">{TABS.find(item => item.id === tab)!.detail}.</p>
    <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`} className={`grid items-start gap-6 ${hasPreview ? 'lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]' : 'max-w-3xl'}`}>
      <div className="space-y-6">
        {tab === 'account' && <>
        <section className="study-panel">
          <h2 className="text-base font-semibold text-[var(--color-text)]">Tài khoản</h2>
          <p className="study-copy mt-1">{user ? `${user.displayName} · ${user.email}` : 'Bạn đang học thử trên thiết bị này.'}</p>
          {user?.role === 'ADMIN' && <p className="mt-1"><a className="underline" href="/admin/reports">Quản trị: báo cáo bộ thẻ</a></p>}
          <button className="study-button mt-4" onClick={() => user ? void signOut() : requestAuth()}>{user ? 'Đăng xuất' : 'Đăng nhập / Đăng ký'}</button>
          <GoogleLink />
          {user && <div className="mt-5 border-t border-[var(--color-border)] pt-4"><AccountLearningStatus /></div>}
        </section>
        <details className="study-panel">
          <summary className="hit flex cursor-pointer list-none items-center gap-2 text-[var(--color-error)]"><AlertTriangle size={18}/><span className="text-base font-semibold">Vùng nguy hiểm</span></summary>
          <h2 className="mt-4 text-base font-semibold">Xóa dữ liệu trên thiết bị</h2>
          <p className="study-copy mt-2">Xóa lịch ôn, hoạt động học, mục đã lưu, dữ liệu nghe và cài đặt trên thiết bị của phiên hiện tại. Tiến độ đã đồng bộ sẽ được tải lại từ tài khoản. Không xóa dữ liệu của tài khoản khác, dữ liệu Guest khi đang đăng nhập hoặc bộ thẻ trên máy chủ.</p>
          <button className="study-button mt-4 border-[var(--color-error)] text-[var(--color-error)]" onClick={handleReset}>
            {confirmReset ? 'Xác nhận xóa toàn bộ dữ liệu' : 'Xóa dữ liệu học'}
          </button>
          {confirmReset && <button className="study-button ml-2 mt-4" onClick={() => setConfirmReset(false)}>Hủy</button>}
        </details>
        </>}
        {tab === 'appearance' && <>
        <section className="study-panel">
          <h2 className="text-base font-semibold text-[var(--color-text)]">Giao diện</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{themes.map(theme => {
            const active = settings.theme === theme.id;
            return <button key={theme.id} aria-pressed={active} onClick={() => updateSettings({ theme: theme.id })}
              className={'group rounded-lg border p-2 text-left transition-[border-color,box-shadow,transform] duration-[var(--dur-base)] ease-[var(--ease-out)] hover:-translate-y-0.5 ' + (active ? 'border-[var(--color-accent)] shadow-[0_0_0_1px_var(--color-accent)]' : 'border-[var(--color-border)] hover:border-[var(--color-border-strong)]')}>
              <span aria-hidden="true" className="relative block aspect-[16/10] overflow-hidden rounded-md border" style={{ background: theme.bg, borderColor: theme.text + '22' }}>
                <span className="absolute inset-x-2 top-2 h-1.5 w-1/3 rounded-full" style={{ background: theme.text }}/>
                <span className="absolute inset-x-2 top-5 h-1 w-1/2 rounded-full opacity-50" style={{ background: theme.text }}/>
                <span className="absolute inset-x-2 bottom-2 flex h-[38%] items-end justify-between rounded-sm p-1.5" style={{ background: theme.surface, border: `1px solid ${theme.text}1f` }}>
                  <span className="h-1.5 w-1/3 rounded-full" style={{ background: theme.accent }}/>
                  <span className="size-2 rounded-full" style={{ background: theme.accent }}/>
                </span>
              </span>
              <span className="mt-2 block text-sm font-semibold text-[var(--color-text)]">{theme.label}</span>
            </button>;
          })}</div>
          <SettingToggle label="Giảm chuyển động" detail="Giảm hiệu ứng chuyển cảnh và lật thẻ" checked={settings.reducedMotion} onChange={value => updateSettings({ reducedMotion: value })}/>
        </section>
        <section className="study-panel">
          <h2 className="text-base font-semibold text-[var(--color-text)]">Màu mực</h2>
          <p className="study-copy mt-1">{inkTheme ? 'Màu nhấn của giao diện Sáng và Tối. Lưu trên thiết bị này.' : 'Giao diện Đọc sách và Tương phản cao có màu cố định. Chọn Sáng hoặc Tối để đổi màu mực.'}</p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Màu mực">{INKS.map(item => <button key={item.id} type="button" aria-pressed={ink === item.id} disabled={!inkTheme} onClick={() => setInk(item.id)}
            className={'study-button min-h-11 gap-2 ' + (ink === item.id ? '!border-[var(--color-accent)] !bg-[var(--color-accent-subtle)]' : '')}>
            <span aria-hidden="true" className="size-4 shrink-0 rounded-full" style={{ background: item[inkTheme ?? 'light'] }}/>
            <span aria-hidden="true" lang="ja" className="font-jp-serif">{item.ja}</span>{item.label}
          </button>)}</div>
        </section>
        <section className="study-panel">
          <h2 className="text-base font-semibold text-[var(--color-text)]">Cỡ chữ giao diện</h2>
          <div className="mt-4 grid grid-cols-3 gap-2">{sizes.map(size => <button key={size.id} aria-pressed={settings.fontSize === size.id}
            className={'study-button min-h-11 ' + (settings.fontSize === size.id ? '!border-[var(--color-accent)] !bg-[var(--color-accent-subtle)]' : '')}
            onClick={() => updateSettings({ fontSize: size.id })}>{size.label}</button>)}</div>
        </section>
        </>}
        {tab === 'study' && <>
        <section className="study-panel">
          <h2 className="text-base font-semibold text-[var(--color-text)]">Cấp độ mục tiêu</h2>
          <p className="study-copy mt-1">Thư viện và Trắc nghiệm sẽ mở sẵn ở cấp này. Lưu trên thiết bị này.</p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Cấp độ mục tiêu">
            {(['all', ...JLPT_LEVELS] as const).map(value => <button key={value} className={'study-button ' + (targetLevel === value ? '!border-[var(--color-accent)] !bg-[var(--color-accent-subtle)]' : '')} aria-pressed={targetLevel === value}
              onClick={() => { storage.setJSON(TARGET_LEVEL_KEY, value); setTargetLevel(value); }}>{value === 'all' ? 'Tất cả' : value}</button>)}
          </div>
          {targetLevel === 'N1' && <p className="study-copy mt-3">Nội dung N1 đang được bổ sung; hiện mới có Kanji N2–N1.</p>}
        </section>
        <section className="study-panel">
          <h2 className="mb-3 text-base font-semibold text-[var(--color-text)]">Khi học</h2>
          <SettingToggle label="Hiện furigana mặt trước" detail="Hiện hiragana trên Kanji trước khi lật thẻ" checked={settings.showFuriganaFront} onChange={value => updateSettings({ showFuriganaFront: value })}/>
          <SettingToggle label="Hiện furigana mặt sau" detail="Hiện hiragana trên Kanji sau khi lật thẻ" checked={settings.showFuriganaBack} onChange={value => updateSettings({ showFuriganaBack: value })}/>
          <SettingToggle label="Tự phát âm" detail="Đọc thẻ khi bắt đầu học nếu trình duyệt hỗ trợ" checked={settings.autoPlayAudio} onChange={value=>updateSettings({autoPlayAudio:value})}/>
          <label className="block py-3">Mục tiêu mỗi ngày (thẻ)<input key={settings.dailyGoal} className="study-input" type="number" min={1} max={1000} defaultValue={settings.dailyGoal}
            onKeyDown={e=>{ if (e.key === 'Enter') e.currentTarget.blur(); }}
            onBlur={e=>{ const next = Math.max(1,Math.min(1000,Math.round(Number(e.target.value)||settings.dailyGoal))); e.target.value = String(next); if (next !== settings.dailyGoal) updateSettings({dailyGoal:next}); }}/></label>
          <p className="study-copy">Tính mọi thẻ bạn học hoặc ôn trong ngày. Số thẻ mới mỗi ngày chỉnh ở tab Lịch ôn.</p>
        </section>
        {user && <section className="study-panel">
          <h2 className="text-base font-semibold text-[var(--color-text)]">Nhắc học trên Discord</h2>
          <p className="study-copy mt-1">Mỗi tối 21h, bot gọi tên bạn trong kênh học nếu hôm nay chưa học đủ từ mới hoặc còn thẻ chưa ôn. Lấy ID: Discord → Cài đặt → Nâng cao → bật Chế độ nhà phát triển, rồi chuột phải tên bạn → Sao chép ID người dùng. Để trống để tắt.</p>
          <input key={settings.discordUserId} className="study-input mt-3" aria-label="Discord user ID" inputMode="numeric" placeholder="Ví dụ: 123456789012345678" defaultValue={settings.discordUserId}
            onBlur={event => {
              const value = event.target.value.trim();
              if (value === settings.discordUserId) return;
              if (value && !/^\d{17,20}$/.test(value)) { setDiscordError('ID Discord là dãy 17–20 chữ số.'); return; }
              setDiscordError('');
              updateSettings({ discordUserId: value });
            }}/>
          {discordError && <p role="alert" className="mt-2 text-sm text-[var(--color-error)]">{discordError}</p>}
        </section>}
        </>}
        {tab === 'srs' && <>
        <section className="study-panel">
          <h2 className="text-base font-semibold text-[var(--color-text)]">Lịch ôn</h2>
          <p className="study-copy mt-1">Nếu không nhớ đáp án, hãy chọn Quên; Khó chỉ dùng khi bạn vẫn nhớ nhưng phải suy nghĩ nhiều.</p>
          <div className="mt-5 border-t border-[var(--color-border)] pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <label htmlFor="srs-daily-new-limit" className="block text-sm font-semibold text-[var(--color-text)]">Giới hạn thẻ mới mỗi ngày</label>
                <p className="study-copy mt-1">Thẻ đến hạn luôn được ưu tiên trước thẻ mới.</p>
              </div>
              <span role="status" className={'study-pill ' + (settingsSync.error && user ? '!text-[var(--color-error)]' : '')}>{dailyNewLimitStatus}</span>
            </div>

            <div className="relative mt-4">
              <input
                id="srs-daily-new-limit"
                className="study-input !pr-28 text-lg font-semibold"
                aria-describedby="srs-daily-new-limit-help"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder="Không giới hạn"
                value={unlimitedNewCards ? '' : settings.srsDailyNewLimit}
                onChange={event => changeDailyNewLimit(Number(event.target.value))}
              />
              <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm font-medium text-[var(--color-text-secondary)]">thẻ / ngày</span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Chọn nhanh giới hạn thẻ mới">
              <span className="mr-1 text-sm text-[var(--color-text-tertiary)]">Chọn nhanh</span>
              {dailyNewCardPresets.map(value => <button
                key={value}
                type="button"
                aria-pressed={settings.srsDailyNewLimit === value}
                className={'min-h-11 min-w-11 rounded-lg border px-3 text-sm font-semibold transition-colors focus-ring ' + (settings.srsDailyNewLimit === value
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent-text)]'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]')}
                onClick={() => changeDailyNewLimit(value)}
              >{presetLabel(value)}</button>)}
            </div>

            <p id="srs-daily-new-limit-help" className="mt-4 text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {settings.srsDailyNewLimit === 0
                ? 'Hôm nay hệ thống chỉ đưa thẻ đang học và thẻ đến hạn vào phiên ôn.'
                : unlimitedNewCards
                  ? 'Mỗi phiên đưa toàn bộ thẻ chưa học vào lịch ôn. Học càng nhiều thẻ mới hôm nay thì số thẻ đến hạn những ngày sau càng lớn.'
                  : `Mỗi ngày hệ thống đưa tối đa ${settings.srsDailyNewLimit.toLocaleString('vi-VN')} thẻ mới vào lịch ôn. Bạn vẫn có thể nhập một số khác, hoặc bấm “Học thêm” ngay trong phiên khi muốn học quá mức này một hôm nào đó.`}
            </p>
          </div>
          <details className="mt-4" open={Boolean(srsError) || undefined}>
            <summary className="cursor-pointer text-sm font-semibold text-[var(--color-text-secondary)]">Tùy chỉnh nâng cao</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">Học lại khi quên
              <span className="study-copy mt-1 block">Số phút trước khi thẻ quay lại</span>
              <input className="study-input mt-2" aria-label="Học lại khi quên" type="number" min={1} max={30} value={settings.srsAgainMinutes} onChange={event => changeAgain(Number(event.target.value))}/>
            </label>
            <label className="text-sm font-semibold">Kiểm tra lại khi vừa nhớ
              <span className="study-copy mt-1 block">Bước nhớ đầu tiên, tính bằng phút</span>
              <input className="study-input mt-2" aria-label="Kiểm tra lại khi vừa nhớ" type="number" min={2} max={720} value={settings.srsGoodMinutes} onChange={event => changeGood(Number(event.target.value))}/>
            </label>
          </div>
          {srsError && <p role="alert" className="mt-3 text-sm text-[var(--color-error)]">{srsError}</p>}
          </details>
          <p className="mt-5 text-sm font-semibold">Mức ghi nhớ mục tiêu</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {([{ value: 0.9, label: 'Cân bằng · 90%' }, { value: 0.93, label: 'Ghi nhớ cao · 93%' }, { value: 0.95, label: 'Ôn kỹ · 95%' }] as const).map(option =>
              <button key={option.value} className={'study-button ' + (settings.srsDesiredRetention === option.value ? '!border-[var(--color-accent)] !bg-[var(--color-accent-subtle)]' : '')} aria-pressed={settings.srsDesiredRetention === option.value} onClick={() => updateSettings({ srsDesiredRetention: option.value })}>{option.label}</button>)}
          </div>
          <button className="study-button mt-4" onClick={() => { setSrsError(''); updateSettings({ srsDailyNewLimit: 20, srsAgainMinutes: 1, srsGoodMinutes: 10, srsDesiredRetention: 0.9 }); }}>Khôi phục mặc định</button>
        </section>
        </>}
      </div>
      {hasPreview && <section className="study-panel lg:sticky lg:top-20">
        <p className="study-eyebrow">Xem trước</p>
        <div className="mt-4 border-y border-[var(--color-border)] py-6 text-center">
          <p className="study-eyebrow mb-2">Mặt trước</p>
          {settings.showFuriganaFront && <p className="font-jp text-sm text-[var(--color-text-secondary)]">じゅんび</p>}
          <p className="font-jp-serif mt-2 text-5xl text-[var(--color-text)]">準備</p>
          <div className="mt-5 border-t border-[var(--color-border)] pt-4">
            <p className="study-eyebrow mb-2">Mặt sau</p>
            {settings.showFuriganaBack && <p className="font-jp text-sm text-[var(--color-text-secondary)]">じゅんび</p>}
            <p className="mt-3 text-sm text-[var(--color-text-secondary)]">sự chuẩn bị</p>
          </div>
        </div>
        <p className="study-copy mt-4">{user ? 'Cài đặt, bộ thẻ, dấu trang và tiến độ ôn được đồng bộ với tài khoản. Lịch sử nghe vẫn lưu trên thiết bị.' : 'Cài đặt và tiến độ học thử chỉ lưu trên thiết bị này, chưa đồng bộ vào tài khoản.'}</p>
      </section>}
    </div>
  </div>;
}

function SettingToggle({ label, detail, checked, onChange }: { label: string; detail: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <div className="flex items-center justify-between gap-4 border-t border-[var(--color-border)] py-4">
    <div><p className="text-sm font-semibold text-[var(--color-text)]">{label}</p><p className="study-copy mt-1">{detail}</p></div>
    <button role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={'hit relative h-7 w-12 shrink-0 rounded-full transition-colors focus-ring ' + (checked ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-border-strong)]')}>
      <span className={'absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform ' + (checked ? 'translate-x-5' : '')}/>
    </button>
  </div>;
}

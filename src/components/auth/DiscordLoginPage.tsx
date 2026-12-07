import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LoaderCircle } from '@/components/ui/icons';
import { SharedPageLayout } from '@/components/flashcard/SharedPageLayout';
import { useAuth } from '@/hooks/useAuth';
import { approveHandoff } from '@/lib/api';

/** Normal web: the signed-in user approves the code shown in the Discord Activity, which then signs in as them. */
export function DiscordLoginPage() {
  const { user, loading, setPrompt } = useAuth();
  const search = useLocation().search;
  const linkCode = new URLSearchParams(search).get('code') ?? '';
  const [code, setCode] = useState(linkCode);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState('');
  async function confirm() {
    setState('busy'); setError('');
    try { await approveHandoff(code); setState('done'); }
    catch (reason) { setState('idle'); setError(reason instanceof Error ? reason.message : 'Không thể xác nhận.'); }
  }
  return <SharedPageLayout>
    <section className="study-panel mx-auto mt-8 max-w-md">
      <h1 className="text-xl font-semibold">Đăng nhập SỔ NHẬT trong Discord</h1>
      {state === 'done' ? <p role="status" className="study-copy mt-3">Xong! Quay lại Discord, bạn sẽ được đăng nhập trong giây lát. Có thể đóng trang này.</p> : <>
        {linkCode ? <>
          <p className="mt-4 text-sm font-semibold">Mã đang hiện trong Discord</p>
          <p className="mt-1 text-center text-3xl font-semibold tracking-[0.2em]" aria-label={`Mã ${linkCode.split('').join(' ')}`}>{linkCode.slice(0, 4)}-{linkCode.slice(4)}</p>
        </> : <label className="mt-4 block text-sm font-semibold">Nhập mã đang hiện trong Discord
          <input className="study-input mt-1 text-center text-2xl font-semibold uppercase tracking-[0.2em]" autoComplete="off" maxLength={9} value={code} onChange={event => setCode(event.target.value)}/>
        </label>}
        {loading ? <p className="mt-4 flex items-center gap-2 text-sm"><LoaderCircle className="auth-spinner" size={16}/>Đang kiểm tra phiên đăng nhập…</p>
          : !user ? <>
            <p className="study-copy mt-4">Đăng nhập bằng Google, email hoặc cách bạn vẫn dùng, rồi quay lại đây để xác nhận.</p>
            <button type="button" className="study-button study-button-primary mt-3 w-full" onClick={() => setPrompt('login')}>Đăng nhập</button>
          </> : <>
            <p className="study-copy mt-4">Bạn đang đăng nhập là <strong>{user.displayName}</strong>. Chỉ xác nhận nếu chính bạn vừa mở SỔ NHẬT trong Discord và thấy đúng mã này.</p>
            <button type="button" className="study-button study-button-primary mt-3 w-full" disabled={state === 'busy' || !code.trim()} onClick={() => void confirm()}>Xác nhận đăng nhập vào Discord</button>
          </>}
        {error && <p role="alert" className="mt-3 text-sm text-[var(--color-error)]">{error}</p>}
      </>}
    </section>
  </SharedPageLayout>;
}

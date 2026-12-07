import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle } from '@/components/ui/icons';
import { useAuth } from '@/hooks/useAuth';
import { ApiError, startHandoff } from '@/lib/api';
import { openInBrowser, WEB_APP_URL } from '@/lib/discordActivity';

let autoSignInTried = false;
const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Không thể đăng nhập bằng Discord.';

/** Sign-in panel inside the Discord Activity: signs a linked Discord user straight in, otherwise lets them choose. */
export function DiscordSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const { signInWithDiscord, signInViaBrowser, setPrompt } = useAuth();
  const [state, setState] = useState<'working' | 'unlinked' | 'error' | 'browser'>('working');
  const [error, setError] = useState('');
  const [handoff, setHandoff] = useState<{ code: string; url: string } | null>(null);
  const attempt = useCallback(async (create: boolean) => {
    try { await signInWithDiscord(create); onSignedIn(); }
    catch (reason) {
      if (reason instanceof ApiError && reason.code === 'DISCORD_NOT_LINKED') setState('unlinked');
      else { setState('error'); setError(message(reason)); }
    }
  }, [signInWithDiscord, onSignedIn]);
  useEffect(() => {
    if (autoSignInTried) return;
    autoSignInTried = true;
    void attempt(false); // state starts as 'working'
  }, [attempt]);
  const retry = (create: boolean) => { setState('working'); setError(''); void attempt(create); };
  // Google and other popups cannot open inside Discord: sign in on the normal web, then claim that session here.
  async function viaBrowser() {
    setState('working'); setError('');
    try {
      const started = await startHandoff();
      const url = `${WEB_APP_URL}/discord-login?code=${started.code}`;
      setHandoff({ code: started.code, url }); setState('browser');
      await openInBrowser(url);
      await signInViaBrowser(started.code, started.secret);
      onSignedIn();
    } catch (reason) {
      setHandoff(null);
      if (reason instanceof DOMException && reason.name === 'AbortError') setState('unlinked');
      else { setState('error'); setError(message(reason)); }
    }
  }
  const browserButton = WEB_APP_URL && <button type="button" className="study-button mt-2 w-full" onClick={() => void viaBrowser()}>Đăng nhập bằng Google hoặc cách khác</button>;

  return <section className="study-panel mb-5" aria-live="polite">
    {state === 'working' && <p className="flex items-center gap-2 text-sm font-semibold"><LoaderCircle className="auth-spinner" size={18}/>Đang đăng nhập bằng Discord…</p>}
    {state === 'unlinked' && <>
      <h2 className="text-base font-semibold">Discord này chưa liên kết tài khoản học</h2>
      <p className="study-copy mt-1">Đã có tài khoản SỔ NHẬT? Đăng nhập bằng Google hoặc email, Discord sẽ được liên kết tự động để lần sau vào thẳng.</p>
      <button type="button" className="study-button study-button-primary mt-3 w-full" onClick={() => retry(true)}>Chưa có, tạo tài khoản mới bằng Discord</button>
      {browserButton}
    </>}
    {state === 'browser' && handoff && <>
      <h2 className="text-base font-semibold">Đăng nhập trên trình duyệt</h2>
      <p className="study-copy mt-1">Trình duyệt vừa mở trang SỔ NHẬT. Đăng nhập (Google, email…) rồi xác nhận mã:</p>
      <p className="my-3 text-center text-3xl font-semibold tracking-[0.2em]" aria-label={`Mã ${handoff.code.split('').join(' ')}`}>{handoff.code.slice(0, 4)}-{handoff.code.slice(4)}</p>
      <p className="flex items-center gap-2 text-sm"><LoaderCircle className="auth-spinner" size={16}/>Đang chờ xác nhận…</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="study-button" onClick={() => void openInBrowser(handoff.url).catch(reason => setError(message(reason)))}>Mở lại trang</button>
        <button type="button" className="study-button" onClick={() => setPrompt(null)}>Huỷ</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--color-error)]">{error}</p>}
    </>}
    {state === 'error' && <>
      <p role="alert" className="text-sm text-[var(--color-error)]">{error}</p>
      <button type="button" className="study-button mt-3" onClick={() => retry(false)}>Thử lại</button>
      {browserButton}
    </>}
  </section>;
}

/** Once signed in inside Discord (e.g. with email), link this Discord user so the next launch signs in by itself. */
export function DiscordAutoLink() {
  const { user, linkDiscordAccount } = useAuth();
  const [error, setError] = useState('');
  const needsLink = Boolean(user && !user.discordLinked);
  // The context hands out a new function each render; link once per unlinked account, not once per render.
  const link = useRef(linkDiscordAccount);
  useEffect(() => { link.current = linkDiscordAccount; });
  useEffect(() => {
    if (!needsLink) return;
    let active = true;
    link.current().catch(reason => { if (active) setError(message(reason)); });
    return () => { active = false; };
  }, [needsLink, user?.id]);
  if (!error) return null;
  return <div role="alert" className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm shadow-lg">
    <p>Chưa liên kết được Discord: {error}</p>
    <button type="button" className="study-button mt-2" onClick={() => setError('')}>Đóng</button>
  </div>;
}

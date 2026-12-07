import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle } from '@/components/ui/icons';
import { useAuth } from '@/hooks/useAuth';
import { ApiError } from '@/lib/api';

let autoSignInTried = false;
const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Không thể đăng nhập bằng Discord.';

/** Sign-in panel inside the Discord Activity: signs a linked Discord user straight in, otherwise lets them choose. */
export function DiscordSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const { signInWithDiscord } = useAuth();
  const [state, setState] = useState<'working' | 'unlinked' | 'error'>('working');
  const [error, setError] = useState('');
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

  return <section className="study-panel mb-5" aria-live="polite">
    {state === 'working' && <p className="flex items-center gap-2 text-sm font-semibold"><LoaderCircle className="auth-spinner" size={18}/>Đang đăng nhập bằng Discord…</p>}
    {state === 'unlinked' && <>
      <h2 className="text-base font-semibold">Discord này chưa liên kết tài khoản học</h2>
      <p className="study-copy mt-1">Đã có tài khoản SỔ NHẬT? Đăng nhập bằng email bên dưới, Discord sẽ được liên kết tự động để lần sau vào thẳng.</p>
      <button type="button" className="study-button study-button-primary mt-3 w-full" onClick={() => retry(true)}>Chưa có, tạo tài khoản mới bằng Discord</button>
    </>}
    {state === 'error' && <>
      <p role="alert" className="text-sm text-[var(--color-error)]">{error}</p>
      <button type="button" className="study-button mt-3" onClick={() => retry(false)}>Thử lại</button>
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

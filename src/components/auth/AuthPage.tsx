import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, LoaderCircle, LogIn } from '@/components/ui/icons';
import { BrandMark } from '@/components/ui/BrandMark';
import { useAuth } from '@/hooks/useAuth';
import { GoogleButton, googleEnabled } from './GoogleButton';
import { DiscordSignIn } from './DiscordActivity';
import { inDiscordActivity } from '@/lib/discordActivity';
import './auth.css';
import { useLocation, useNavigate } from 'react-router-dom';
import { site } from '@/config/site';

/** No login and no learning data was ever kept on this device. */
const isFirstVisit = () => { try { return !Object.keys(localStorage).some(key => /^(user:|guest:|auth:|n3_|nhat-)/.test(key)); } catch { return false; } };

export function AuthPage({ initialMode = 'login', compact = false }: { initialMode?: 'login' | 'register'; compact?: boolean }) {
  const { signIn, signUp, signInWithGoogle, enterGuest, setPrompt } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Inside Discord the form links an existing account, so it keeps login first.
  const [firstVisit] = useState(() => !compact && !inDiscordActivity && isFirstVisit());
  const [mode, setMode] = useState<'login' | 'register'>(firstVisit ? 'register' : initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    await run(() => mode === 'login' ? signIn(email, password) : signUp(email, password, displayName));
  }
  function goHome() {
    setPrompt(null);
    if (!compact || !/^\/(?:shared\/(?:groups\/)?[^/]+|discord-login)\/?$/.test(location.pathname)) navigate('/today', { replace: true });
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await action();
      goHome();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể kết nối máy chủ.'); }
    finally { setBusy(false); }
  }

  const tryGuest = () => { enterGuest(); navigate('/today', { replace: true }); };

  return <main className={compact ? "auth-page auth-page-compact" : "auth-page"}>
    {!compact && <section className="auth-story" aria-label="Học tiếng Nhật mỗi ngày">
      <img className="auth-photo" src="/landing/photos/1280-20181110_fushimi_inari_torii_12.jpg" alt="" referrerPolicy="no-referrer" decoding="async"/>
      <a className="auth-brand" href="/welcome.html"><BrandMark size={46}/><div>{site.name}<small>Học tiếng Nhật mỗi ngày</small></div><span className="sr-only">, về trang giới thiệu</span></a>
      <div className="auth-editorial"><h1>Những bước nhỏ.<br/>{' '}<em>Một hành trình lớn.</em></h1><p className="auth-description">Từ những từ vựng đầu tiên đến một thế giới mới.<br/>Tiếp tục hành trình tiếng Nhật theo nhịp của bạn.</p></div>
      <p className="auth-bigkanji" lang="ja" aria-hidden="true">歩</p>
      <div className="auth-story-footer"><span>Fushimi Inari, Kyōto — ảnh Balon Greyjoy, CC0</span><span lang="ja">一日一歩。</span></div>
    </section>}
    <section className="auth-form-side" aria-label="Tài khoản">
    <div className="auth-form-wrap">
      <div className="auth-heading"><h2>{mode === 'login' ? 'Chào bạn trở lại.' : 'Bắt đầu từ trang đầu tiên.'}</h2><p>{mode === 'login' ? 'Bộ thẻ và lịch ôn đang chờ. Cùng học tiếp nhé.' : 'Tạo không gian học tiếng Nhật của riêng bạn.'}</p></div>
      {firstVisit && <div className="auth-try">
        <button type="button" className="auth-submit" disabled={busy} onClick={tryGuest}>Học thử, không cần tài khoản</button>
        <p>Hoặc tạo tài khoản để giữ tiến độ trên mọi thiết bị.</p>
      </div>}
      {inDiscordActivity && !compact && <DiscordSignIn onSignedIn={goHome}/>}
      <div className="auth-tabs"><button disabled={busy} aria-pressed={mode === 'login'} onClick={() => { setMode('login'); setError(''); setShowPassword(false); }}><LogIn size={16}/>Đăng nhập</button><button disabled={busy} aria-pressed={mode === 'register'} onClick={() => { setMode('register'); setError(''); setShowPassword(false); }}>Đăng ký</button></div>
      <form className="auth-form" onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy} className="space-y-5">
        {mode === 'register' && <label className="block text-sm font-semibold">Tên hiển thị<input className="study-input mt-1" required maxLength={100} value={displayName} onChange={e => setDisplayName(e.target.value)}/></label>}
        <label className="block text-sm font-semibold">Email<input className="study-input mt-1" type="email" autoComplete="email" required maxLength={320} value={email} onChange={e => setEmail(e.target.value)}/></label>
        <div><label htmlFor="auth-password" className="block text-sm font-semibold">Mật khẩu</label><div className="auth-password"><input id="auth-password" className="study-input mt-1" placeholder="Nhập mật khẩu của bạn" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 8 : undefined} maxLength={72} value={password} onChange={e => setPassword(e.target.value)}/><button type="button" aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button></div>{mode === 'register' && <p className="auth-hint">Sử dụng ít nhất 8 ký tự.</p>}</div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-[var(--color-error)]">{error}</p>}
        <button className={firstVisit ? 'auth-submit auth-submit-quiet' : 'auth-submit'} disabled={busy}>{busy ? <><LoaderCircle className="auth-spinner" size={19}/>Đang kết nối…</> : <>{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</>}</button>
      </form>
      {googleEnabled && <><div className="auth-divider"><span>hoặc</span></div>
      <GoogleButton disabled={busy} text={mode === 'login' ? 'signin_with' : 'signup_with'} onCredential={idToken => void run(() => signInWithGoogle(idToken))}/></>}
      {!googleEnabled && !inDiscordActivity && import.meta.env.DEV && <p className="auth-hint mt-4">Nút Google đang ẩn: đặt VITE_GOOGLE_CLIENT_ID trong .env.local rồi chạy lại npm run dev.</p>}
      {!firstVisit && <button type="button" className="study-button w-full mt-4" disabled={busy && !compact} onClick={() => compact ? setPrompt(null) : tryGuest()}>{compact ? 'Tiếp tục học thử' : 'Học thử'}</button>}
    </div>
    </section>
  </main>;
}

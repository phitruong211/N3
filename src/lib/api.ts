import type { AppSettings, Rating, SRSCard } from '@/types';

// In development Vite proxies this relative URL to Spring Boot. Deployments can
// override it with VITE_API_URL when the API is hosted on a different origin.
export const API_URL = (import.meta.env?.VITE_API_URL || '/api/v1').replace(/\/$/, '');
const ACCESS_TOKEN_KEY = 'auth:access_token';
const REFRESH_TOKEN_KEY = 'auth:refresh_token';

export interface ApiUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  locale: string;
  timezone: string;
  createdAt: string;
  /** Set by the backend once a Google account is linked. */
  googleLinked?: boolean;
  discordLinked?: boolean;
}

interface AuthResponse { accessToken: string; refreshToken: string; expiresIn: number; user: ApiUser }
interface ApiErrorBody { message?: string; fieldErrors?: Record<string, string>; code?: string }

export class ApiError extends Error {
  status: number;
  fields?: Record<string, string>;
  code?: string;
  constructor(status: number, message: string, fields?: Record<string, string>, code?: string) {
    super(message); this.status = status; this.fields = fields; this.code = code;
  }
}

const SESSION_KEY = 'auth:session_id';
let verifiedSession: string | null = null;

function migrateTokens() {
  const legacyRefresh = localStorage.getItem('n3_refresh_token');
  if (!localStorage.getItem(REFRESH_TOKEN_KEY) && legacyRefresh) {
    const legacyAccess = localStorage.getItem('n3_access_token');
    if (legacyAccess) localStorage.setItem(ACCESS_TOKEN_KEY, legacyAccess);
    localStorage.setItem(REFRESH_TOKEN_KEY, legacyRefresh);
  }
  // Never combine the old account's access token with a newer refresh token.
  localStorage.removeItem('n3_access_token');
  localStorage.removeItem('n3_refresh_token');
  if (localStorage.getItem(REFRESH_TOKEN_KEY) && !localStorage.getItem(SESSION_KEY)) localStorage.setItem(SESSION_KEY, crypto.randomUUID());
}
export function sessionIdentity(): string | null { migrateTokens(); return localStorage.getItem(SESSION_KEY); }
export function isSessionStorageKey(key: string | null): boolean { return key === null || key === SESSION_KEY; }
export function invalidateApiSession(): void { verifiedSession = null; }
function notifySessionExpired() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('auth-session-expired'));
}
function saveTokens(response: AuthResponse, newSession = false) {
  localStorage.setItem(ACCESS_TOKEN_KEY, response.accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, response.refreshToken);
  if (newSession) localStorage.setItem(SESSION_KEY, crypto.randomUUID());
}
export function hasSession(): boolean { migrateTokens(); return Boolean(localStorage.getItem(REFRESH_TOKEN_KEY)); }
export function clearSession(): void {
  verifiedSession = null;
  for (const key of [ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, SESSION_KEY, 'n3_access_token', 'n3_refresh_token']) localStorage.removeItem(key);
}
function assertSession(identity: string | null) {
  if (sessionIdentity() !== identity) throw new ApiError(401, 'Phiên đã thay đổi. Vui lòng thực hiện lại thao tác.');
}

async function parseError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => ({})) as ApiErrorBody;
  return new ApiError(response.status, body.message || `Yêu cầu thất bại (${response.status})`, body.fieldErrors, body.code);
}

/** Caller signal + timeout without AbortSignal.any/timeout, which Safari < 17.4 lacks. */
export function timeoutSignal(ms: number, signal?: AbortSignal | null) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(new DOMException('Timeout', 'TimeoutError')); }, ms);
  const forward = () => { clearTimeout(timer); controller.abort(signal?.reason); };
  if (signal?.aborted) forward(); else signal?.addEventListener('abort', forward, { once: true });
  return { signal: controller.signal, timedOut: () => timedOut };
}

let refreshFlight:{ identity: string | null; promise: Promise<boolean> } | null = null;
async function refreshAccessToken(identity: string | null): Promise<boolean> {
  assertSession(identity);
  if (refreshFlight?.identity === identity) return refreshFlight.promise;
  const before = localStorage.getItem(REFRESH_TOKEN_KEY);
  const run = async () => {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    if (!refreshToken) return false;
    // Another tab renewed the session while this one waited: use its tokens, the old one is spent.
    if (refreshToken !== before) return true;
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST', signal: timeoutSignal(30_000).signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken, deviceName: navigator.userAgent.slice(0, 200) }),
    });
    assertSession(identity);
    if (response.status === 401) { clearSession(); notifySessionExpired(); return false; }
    if (!response.ok) throw await parseError(response);
    const tokens = await response.json() as AuthResponse;
    assertSession(identity);
    saveTokens(tokens);
    return true;
  };
  // One refresh at a time across tabs: the server accepts each refresh token once.
  const promise = typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request('auth:refresh', run) : run();
  const flight = { identity, promise };
  refreshFlight = flight;
  try { return await promise; } finally { if (refreshFlight === flight) refreshFlight = null; }
}

async function apiFetch(path: string, init: RequestInit, retry: boolean): Promise<{ response: Response; identity: ReturnType<typeof sessionIdentity> }> {
  const identity = sessionIdentity();
  const publicAuth = ['/auth/login', '/auth/register', '/auth/google', '/auth/discord', '/auth/handoff', '/auth/handoff/claim', '/auth/logout', '/auth/refresh'].includes(path);
  if (!publicAuth && path !== '/auth/me' && (!identity || verifiedSession !== identity)) {
    throw new ApiError(401, 'Đăng nhập để lưu và đồng bộ bộ thẻ của bạn');
  }
  if (path === '/auth/me' && !hasSession()) throw new ApiError(401, 'Chưa có phiên đăng nhập.');
  const headers = new Headers(init.headers);
  headers.delete('Authorization');
  // A FormData body needs the browser to set its own multipart boundary.
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (token && !publicAuth) headers.set('Authorization', `Bearer ${token}`);
  const { signal, timedOut } = timeoutSignal(90_000, init.signal);
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...init, headers, signal });
  } catch {
    if (timedOut()) throw new ApiError(0, 'Máy chủ phản hồi quá lâu. Bản nháp vẫn được giữ; hãy thử lại.');
    throw new ApiError(0, 'Không thể kết nối máy chủ. Hãy kiểm tra backend đang chạy ở cổng 8080.');
  }
  init.signal?.throwIfAborted();
  assertSession(identity);
  if (response.status === 401 && retry && (path === '/auth/me' || !path.startsWith('/auth/'))) {
    if (await refreshAccessToken(identity)) return apiFetch(path, init, false);
  }
  if (response.status === 401 && !publicAuth && !retry) { clearSession(); notifySessionExpired(); }
  if (!response.ok) { const error = await parseError(response); assertSession(identity); throw error; }
  return { response, identity };
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const { response, identity } = await apiFetch(path, init, retry);
  if (response.status === 204) return undefined as T;
  const body = await response.json() as T;
  init.signal?.throwIfAborted();
  assertSession(identity);
  return body;
}

/** Raw bytes of an authenticated resource, such as an uploaded font. */
export async function apiBytes(path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const { response, identity } = await apiFetch(path, { signal }, true);
  const bytes = await response.arrayBuffer();
  assertSession(identity);
  return bytes;
}

export async function login(email: string, password: string, signal?: AbortSignal): Promise<ApiUser> {
  const identity = sessionIdentity();
  const response = await apiRequest<AuthResponse>('/auth/login', {
    method: 'POST', signal, body: JSON.stringify({ email, password, deviceName: navigator.userAgent.slice(0, 200) }),
  });
  signal?.throwIfAborted();
  assertSession(identity);
  saveTokens(response, true); verifiedSession = sessionIdentity(); return response.user;
}

export async function register(email: string, password: string, displayName: string, signal?: AbortSignal): Promise<ApiUser> {
  const identity = sessionIdentity();
  const response = await apiRequest<AuthResponse>('/auth/register', {
    method: 'POST', signal, body: JSON.stringify({ email, password, displayName, deviceName: navigator.userAgent.slice(0, 200) }),
  });
  signal?.throwIfAborted();
  assertSession(identity);
  saveTokens(response, true); verifiedSession = sessionIdentity(); return response.user;
}

/** Sign in or sign up with a Google ID token (credential from Google Identity Services). */
export async function loginWithGoogle(idToken: string, signal?: AbortSignal): Promise<ApiUser> {
  const identity = sessionIdentity();
  const response = await apiRequest<AuthResponse>('/auth/google', {
    method: 'POST', signal, body: JSON.stringify({ idToken, deviceName: navigator.userAgent.slice(0, 200) }),
  });
  signal?.throwIfAborted();
  assertSession(identity);
  saveTokens(response, true); verifiedSession = sessionIdentity(); return response.user;
}

/** Sign in with a Discord OAuth code from the Activity; create=true makes a new account when Discord is not linked yet. */
export async function loginWithDiscord(code: string, create: boolean, signal?: AbortSignal): Promise<ApiUser> {
  const identity = sessionIdentity();
  const response = await apiRequest<AuthResponse>('/auth/discord', {
    method: 'POST', signal, body: JSON.stringify({ code, create, deviceName: 'Discord Activity' }),
  });
  signal?.throwIfAborted();
  assertSession(identity);
  saveTokens(response, true); verifiedSession = sessionIdentity(); return response.user;
}

/** Sign-in on another screen: the Discord Activity shows `code`, the user approves it on the web. */
export async function startHandoff(): Promise<{ code: string; secret: string; expiresIn: number }> {
  return apiRequest('/auth/handoff', { method: 'POST' });
}

/** The approving web user's session, or null while the code still waits. */
export async function claimHandoff(code: string, secret: string, signal?: AbortSignal): Promise<ApiUser | null> {
  const identity = sessionIdentity();
  const { response } = await apiFetch('/auth/handoff/claim', { method: 'POST', signal, body: JSON.stringify({ code, secret, deviceName: 'Discord Activity' }) }, false);
  if (response.status === 202) return null;
  const tokens = await response.json() as AuthResponse;
  signal?.throwIfAborted();
  assertSession(identity);
  saveTokens(tokens, true); verifiedSession = sessionIdentity(); return tokens.user;
}

export async function approveHandoff(code: string): Promise<void> {
  await apiRequest<void>('/users/me/handoff', { method: 'POST', body: JSON.stringify({ code }) });
}

export async function linkDiscord(code: string): Promise<ApiUser> {
  return apiRequest<ApiUser>('/users/me/discord', { method: 'POST', body: JSON.stringify({ code }) });
}

/** Link a Google account to the signed-in account. Outside /auth/ so an expired access token is refreshed. */
export async function linkGoogle(idToken: string): Promise<ApiUser> {
  return apiRequest<ApiUser>('/users/me/google', { method: 'POST', body: JSON.stringify({ idToken }) });
}

export async function currentUser(): Promise<ApiUser> { const identity = sessionIdentity(); const user = await apiRequest<ApiUser>('/auth/me'); assertSession(identity); verifiedSession = identity; return user; }
export async function logout(): Promise<void> {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  // Clear synchronously; a late refresh cannot resurrect this session.
  clearSession();
  if (refreshToken) {
    const response = await fetch(`${API_URL}/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
    if (!response.ok) throw await parseError(response);
  }
}

export async function getRemoteSettings(): Promise<AppSettings> { return apiRequest('/users/me/settings'); }
export async function patchRemoteSettings(updates: Partial<AppSettings>): Promise<AppSettings> {
  return apiRequest('/users/me/settings', { method: 'PATCH', body: JSON.stringify(updates) });
}

export type ApiCardKind = 'VOCABULARY' | 'KANJI' | 'GRAMMAR' | 'GENERAL';
export interface ApiDeckSummary { id: string; name: string; description: string | null; sourceType: string; sourceName: string | null; importFormat: string | null; visibility: string; cardCount: number; position: number; templateConfig: Record<string, unknown>; createdAt: string; updatedAt: string }
export interface ApiCard { id: string; deckId: string; front: string; back: string; reading: string | null; notes: string | null; kind: ApiCardKind; position: number; externalId: string | null; extraData: Record<string, unknown>; createdAt: string; updatedAt: string; noteType?: string | null; fields?: Record<string, unknown> | null }
export interface ApiDeck { deck: ApiDeckSummary; cards: ApiCard[] }
export interface ApiQueueCard { cardId: string; deckId: string; deckName: string; front: string; back: string; reading: string | null; notes: string | null; kind: ApiCardKind; extraData: Record<string, unknown>; progress: ApiProgress | null; noteType?: string | null; fields?: Record<string, unknown> | null }
export interface ApiProgress { state: 'NEW' | 'LEARNING' | 'REVIEW' | 'RELEARNING'; easeFactor: number; intervalMinutes?: number; intervalDays?: number; dueAt: string; repetitions: number; lapses: number; lastReviewedAt: string | null; algorithm?: 'fsrs-6'; stability?: number; difficulty?: number; elapsedDays?: number; scheduledDays?: number; learningSteps?: number; firstReviewedAt?: string | null; lastRating?: 'AGAIN' | 'HARD' | 'GOOD' | 'EASY' | null }

export const listDecks = () => apiRequest<ApiDeckSummary[]>('/decks');
export const getDeck = (id: string) => apiRequest<ApiDeck>(`/decks/${id}`);
export const createDeck = (body: unknown) => apiRequest<ApiDeck>('/decks', { method: 'POST', body: JSON.stringify(body) });
export const updateDeck = (id: string, body: unknown) => apiRequest<ApiDeckSummary>(`/decks/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const removeDeck = (id: string) => apiRequest<void>(`/decks/${id}`, { method: 'DELETE' });
export const reorderDecks = (deckIds: string[]) => apiRequest<ApiDeckSummary[]>('/decks/reorder', { method: 'PUT', body: JSON.stringify({ deckIds }) });
export const addCard = (deckId: string, body: unknown) => apiRequest<ApiCard>(`/decks/${deckId}/cards`, { method: 'POST', body: JSON.stringify(body) });
export const updateCard = (id: string, body: unknown) => apiRequest<ApiCard>(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const removeCard = (id: string) => apiRequest<void>(`/cards/${id}`, { method: 'DELETE' });
export const reorderCards = (deckId: string, cardIds: string[]) => apiRequest<ApiCard[]>(`/decks/${deckId}/cards/reorder`, { method: 'PUT', body: JSON.stringify({ cardIds }) });
export const moveCards = (cardIds: string[], targetDeckId: string, targetPosition?: number) => apiRequest<ApiCard[]>('/cards/move', { method: 'POST', body: JSON.stringify({ cardIds, targetDeckId, targetPosition }) });
export const getDeckProgress = (deckId: string) => apiRequest<ApiQueueCard[]>(`/anki/decks/${deckId}/cards`);
export async function reviewCard(cardId: string, rating: Rating, clientReviewId: string, responseTimeMs?: number,
  timing?: import('./reviewTiming').ReviewTimingData, expectedRepetitions?: number): Promise<SRSCard> {
  const result = await apiRequest<{ cardId: string; progress: ApiProgress }>(`/anki/cards/${cardId}/reviews`, {
    method: 'POST', body: JSON.stringify({ clientReviewId, rating: rating.toUpperCase(), responseTimeMs, ...timing, expectedRepetitions }),
  });
  return progressToSrs(cardId, result.progress);
}

export function progressToSrs(cardId: string, progress: ApiProgress): SRSCard {
  return { cardId, deckType: 'vocabulary', state: progress.state.toLowerCase() as SRSCard['state'],
    easeFactor: Number(progress.easeFactor), intervalMinutes: progress.intervalMinutes,
    intervalDays: progress.intervalDays, dueDate: progress.dueAt, reps: progress.repetitions,
    lapses: progress.lapses, lastReviewedAt: progress.lastReviewedAt,
    algorithm: progress.algorithm, stability: progress.stability, difficulty: progress.difficulty,
    elapsedDays: progress.elapsedDays, scheduledDays: progress.scheduledDays,
    learningSteps: progress.learningSteps, firstReviewedAt: progress.firstReviewedAt,
    lastRating: progress.lastRating?.toLowerCase() as SRSCard['lastRating'] };
}

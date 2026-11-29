import { apiRequest } from './api.ts';

// Mirrors AdminService records on the server (japanese-server: admin/AdminService.java).
export interface AdminTotals {
  users: number; newUsers: number; lockedUsers: number; activeLearners: number; guestVisitors: number; memberVisitors: number;
  views: number; reviews: number; retention: number | null; decks: number; publicDecks: number; underReview: number; removedDecks: number; openReports: number;
}
export interface AdminDay { date: string; views: number; guests: number; members: number; reviews: number; correct: number; learners: number; newUsers: number }
export interface AdminCount { key: string; count: number }
export interface AdminUserRow {
  id: string; email: string; displayName: string; role: 'USER' | 'ADMIN'; status: 'ACTIVE' | 'LOCKED' | 'DISABLED'; google: boolean;
  createdAt: string; lastLoginAt: string | null; lastSeenAt: string | null; lastReviewAt: string | null; decks: number; reviews30: number; retention30: number | null;
}
export interface AdminOverview { days: number; totals: AdminTotals; daily: AdminDay[]; hours: number[]; weekdays: number[]; sections: AdminCount[]; topLearners: AdminUserRow[] }
export interface AdminDeckRow {
  id: string; name: string; ownerId: string; owner: string; ownerEmail: string; sourceType: string; visibility: 'PRIVATE' | 'PUBLIC';
  moderation: 'ACTIVE' | 'UNDER_REVIEW' | 'REMOVED'; cardCount: number; downloads: number; level: string | null; shareToken: string | null;
  createdAt: string; updatedAt: string; publishedAt: string | null; removedReason: string | null; openReports: number;
}
export interface AdminUserDetail {
  user: AdminUserRow; totalReviews: number; activeDays30: number; streak: number; avgAnswerSeconds: number | null; visits30: number;
  daily: AdminDay[]; hours: number[]; weekdays: number[]; sections: AdminCount[]; decks: AdminDeckRow[];
}
export interface AdminUserPage { users: AdminUserRow[]; page: number; totalPages: number; total: number }
export interface AdminDeckPage { decks: AdminDeckRow[]; page: number; totalPages: number; total: number }

const query = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString();

export const getAdminOverview = (days: number) => apiRequest<AdminOverview>(`/admin/overview?days=${days}`);
export const listAdminUsers = (search: string, sort: string, page: number) => apiRequest<AdminUserPage>(`/admin/users?${query({ query: search, sort, page })}`);
export const getAdminUser = (id: string) => apiRequest<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`);
export const updateAdminUser = (id: string, change: { role?: string; status?: string }) =>
  apiRequest<AdminUserRow>(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(change) });
export const listAdminDecks = (search: string, filter: string, sort: string, page: number) =>
  apiRequest<AdminDeckPage>(`/admin/decks?${query({ query: search, filter, sort, page })}`);
export const unlistAdminDeck = (id: string) => apiRequest<void>(`/admin/decks/${encodeURIComponent(id)}/unlist`, { method: 'POST' });
export const deleteAdminDeck = (id: string) => apiRequest<void>(`/admin/decks/${encodeURIComponent(id)}`, { method: 'DELETE' });

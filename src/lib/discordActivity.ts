import { API_URL } from '@/lib/api';

const CLIENT_ID: string = import.meta.env?.VITE_DISCORD_CLIENT_ID || '';
/** Public address of the normal web app; inside Discord the page origin is discordsays.com. */
export const WEB_APP_URL: string = (import.meta.env?.VITE_APP_URL || '').replace(/\/$/, '');
const params = new URLSearchParams(window.location.search);

/** Discord opens an Activity with frame_id and instance_id; read them before the router rewrites the URL. */
export const inDiscordActivity = params.has('frame_id') && params.has('instance_id');

/** URL-mapping prefixes the Developer Portal must route: API on another origin, and the GitHub listening catalogue. */
export const DISCORD_URL_MAPPINGS = { api: '/backend', github: '/github' } as const;

type Sdk = InstanceType<typeof import('@discord/embedded-app-sdk').DiscordSDK>;
let sdk: Sdk | null = null;

/** Connects to the Discord client; loaded on demand so the normal web build does not ship the SDK. */
export async function startDiscordActivity(): Promise<void> {
  const { DiscordSDK, patchUrlMappings } = await import('@discord/embedded-app-sdk');
  const client = new DiscordSDK(CLIENT_ID, { disableConsoleLogOverride: true });
  // Discord's sandbox only allows its own origin: route other hosts through the portal's URL mappings.
  const api = new URL(API_URL, window.location.href);
  patchUrlMappings([
    ...(api.host !== window.location.host ? [{ prefix: DISCORD_URL_MAPPINGS.api, target: api.host }] : []),
    { prefix: DISCORD_URL_MAPPINGS.github, target: 'raw.githubusercontent.com' },
  ]);
  await Promise.race([
    client.ready(),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Discord không phản hồi.')), 15_000)),
  ]);
  sdk = client;
}

/** A one-time OAuth code for the backend; Discord shows its consent dialog only the first time. */
export async function discordCode(): Promise<string> {
  if (!sdk) throw new Error('Chưa kết nối được với Discord. Hãy đóng Activity rồi mở lại.');
  const { code } = await sdk.commands.authorize({ client_id: CLIENT_ID, response_type: 'code', state: '', prompt: 'none', scope: ['identify'] });
  return code;
}

/** Opens a page in the user's own browser (Discord asks them to confirm leaving). */
export async function openInBrowser(url: string): Promise<void> {
  if (!sdk) throw new Error('Chưa kết nối được với Discord. Hãy đóng Activity rồi mở lại.');
  await sdk.commands.openExternalLink({ url });
}

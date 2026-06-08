import { google } from 'googleapis';
import { requireEnv } from './env';

export const WORKSPACE_DOMAIN = 'tryarryve.com';

export const SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

export function makeOAuthClient() {
  return new google.auth.OAuth2(
    requireEnv('GOOGLE_CLIENT_ID'),
    requireEnv('GOOGLE_CLIENT_SECRET'),
    `${requireEnv('APP_BASE_URL')}/api/outreach/auth/google/callback`,
  );
}

export function consentUrl(state: string): string {
  return makeOAuthClient().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: true,
    scope: SCOPES,
    state,
    hd: WORKSPACE_DOMAIN,
  });
}

export type GoogleIdentity = { email: string; hd?: string; name?: string };

export async function exchangeAndIdentify(code: string) {
  const client = makeOAuthClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  const { data } = await google.oauth2({ version: 'v2', auth: client }).userinfo.get();
  const identity: GoogleIdentity = {
    email: data.email ?? '',
    hd: data.hd ?? undefined,
    name: data.name ?? undefined,
  };
  return { tokens, identity };
}

export function isWorkspaceUser(identity: GoogleIdentity): boolean {
  return identity.hd === WORKSPACE_DOMAIN && identity.email.endsWith(`@${WORKSPACE_DOMAIN}`);
}

import { google, type gmail_v1 } from 'googleapis';
import type { GmailAccount } from '@prisma/client';
import { makeOAuthClient } from './google';
import { decryptSecret } from './crypto';
import { prisma } from './prisma';

// Returns a Gmail client whose access token is fresh. Persists any refreshed
// access token; flips the account to REVOKED/ERROR if the refresh fails.
export async function authedGmail(account: GmailAccount): Promise<gmail_v1.Gmail> {
  const oauth2 = makeOAuthClient();
  oauth2.setCredentials({
    refresh_token: decryptSecret(account.refreshTokenEnc),
    access_token: account.accessToken ?? undefined,
    expiry_date: account.tokenExpiry ? account.tokenExpiry.getTime() : undefined,
  });

  try {
    const { token } = await oauth2.getAccessToken();
    const creds = oauth2.credentials;
    if (token && creds.expiry_date) {
      await prisma.gmailAccount.update({
        where: { id: account.id },
        data: { accessToken: token, tokenExpiry: new Date(creds.expiry_date), status: 'CONNECTED' },
      });
    }
  } catch (err) {
    const message = (err as Error).message ?? '';
    const status = /invalid_grant|revoked/i.test(message) ? 'REVOKED' : 'ERROR';
    await prisma.gmailAccount.update({ where: { id: account.id }, data: { status } });
    throw err;
  }

  return google.gmail({ version: 'v1', auth: oauth2 });
}

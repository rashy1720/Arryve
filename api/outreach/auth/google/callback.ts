import type { VercelRequest, VercelResponse } from '@vercel/node';
import { prisma } from '../../_lib/prisma';
import { exchangeAndIdentify, isWorkspaceUser } from '../../_lib/google';
import { encryptSecret } from '../../_lib/crypto';
import { sessionCookie, clearStateCookie, readState } from '../../_lib/session';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const expectedState = readState(req.headers.cookie);
  if (!code || !state || !expectedState || state !== expectedState) {
    return res.status(400).send('Invalid OAuth state');
  }

  try {
    const { tokens, identity } = await exchangeAndIdentify(code);
    if (!isWorkspaceUser(identity)) {
      return res.status(403).send('Only tryarryve.com Workspace accounts are allowed.');
    }

    const admin = await prisma.adminUser.upsert({
      where: { email: identity.email },
      create: { email: identity.email, name: identity.name },
      update: { name: identity.name },
    });

    const base = {
      accessToken: tokens.access_token ?? null,
      tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      scopes: tokens.scope ? tokens.scope.split(' ') : [],
      status: 'CONNECTED' as const,
    };

    await prisma.gmailAccount.upsert({
      where: { email: identity.email },
      create: {
        email: identity.email,
        ownerId: admin.id,
        // refresh_token is only returned on first consent; prompt=consent forces it
        refreshTokenEnc: encryptSecret(tokens.refresh_token ?? ''),
        ...base,
      },
      update: {
        ...base,
        ...(tokens.refresh_token ? { refreshTokenEnc: encryptSecret(tokens.refresh_token) } : {}),
      },
    });

    res.setHeader('Set-Cookie', [clearStateCookie(), sessionCookie(admin.id)]);
    res.redirect('/outreach');
  } catch (err) {
    res.status(500).send(`OAuth error: ${(err as Error).message}`);
  }
}

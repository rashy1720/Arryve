export function domainOf(email: string): string {
  const at = email.lastIndexOf('@');
  if (at === -1) return '';
  const domain = email.slice(at + 1).trim().toLowerCase();
  return /^[^\s@]+\.[^\s@]+$/.test(domain) ? domain : '';
}

export function displayNameParts(headerValue: string): {
  firstName: string | null;
  lastName: string | null;
} {
  const angle = headerValue.indexOf('<');
  const namePart = (angle === -1 ? '' : headerValue.slice(0, angle)).trim().replace(/^"|"$/g, '').trim();
  if (!namePart) return { firstName: null, lastName: null };
  const tokens = namePart.split(/\s+/);
  return {
    firstName: tokens[0] ?? null,
    lastName: tokens.length > 1 ? tokens.slice(1).join(' ') : null,
  };
}

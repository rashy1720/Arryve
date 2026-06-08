export type TemplateVars = Record<string, string | null | undefined>;

// Replace {{token}} (whitespace-tolerant) with the matching var, or '' if missing.
export function renderTemplate(template: string, vars: TemplateVars): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) => {
    const v = vars[key];
    return v == null ? '' : String(v);
  });
}

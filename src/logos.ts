const files = import.meta.glob('/assets/logos/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export interface LogoSet {
  color: string | null;
  white: string | null;
}

/** โลโก้จริงจาก assets/logos/ (id: samsung-finance-plus | rocketboost | sg-finance-plus) */
export function builtinLogo(key: string): LogoSet {
  const find = (name: string) => Object.entries(files).find(([p]) => p.endsWith(`/${name}.png`))?.[1] ?? null;
  return { color: find(key), white: find(`${key}-white`) };
}

export const LOGO_KEY: Record<string, string> = {
  samsung: 'samsung-finance-plus',
  rocketboost: 'rocketboost',
  sg: 'sg-finance-plus',
};

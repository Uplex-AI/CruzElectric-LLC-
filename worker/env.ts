export interface AssetBinding {
  fetch(request: Request): Promise<Response>;
}

export interface AppEnv {
  databaseUrl: string;
  sessionSecret: string;
  resendApiKey: string;
  emailFrom: string;
  notificationEmail: string;
  appUrl: string;
  adminEmail: string;
  adminPassword: string;
  assets?: AssetBinding;
}

export function normalizeDatabaseUrl(value: string | undefined): string {
  const url = (value || '').trim();
  if (!/^postgres(ql)?:\/\//i.test(url)) return '';
  return url;
}

export function appEnvFromProcess(fallbackUrl: string): AppEnv {
  return {
    databaseUrl: normalizeDatabaseUrl(process.env.DATABASE_URL),
    sessionSecret: process.env.SESSION_SECRET?.trim() || '',
    resendApiKey: process.env.RESEND_API_KEY?.trim() || '',
    emailFrom: process.env.EMAIL_FROM?.trim() || '',
    notificationEmail: process.env.NOTIFICATION_EMAIL?.trim() || '',
    appUrl: (process.env.APP_URL || fallbackUrl).trim().replace(/\/$/, ''),
    adminEmail: process.env.ADMIN_EMAIL?.trim() || '',
    adminPassword: process.env.ADMIN_PASSWORD || '',
  };
}

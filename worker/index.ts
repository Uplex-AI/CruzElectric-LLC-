import { createApp } from './app';
import { normalizeDatabaseUrl, type AppEnv, type AssetBinding } from './env';

export interface Env {
  ASSETS?: AssetBinding;
  DATABASE_URL?: string;
  SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  NOTIFICATION_EMAIL?: string;
  APP_URL?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
}

function toAppEnv(env: Env, request: Request): AppEnv {
  return {
    databaseUrl: normalizeDatabaseUrl(env.DATABASE_URL),
    sessionSecret: env.SESSION_SECRET?.trim() || '',
    resendApiKey: env.RESEND_API_KEY?.trim() || '',
    emailFrom: env.EMAIL_FROM?.trim() || '',
    notificationEmail: env.NOTIFICATION_EMAIL?.trim() || '',
    appUrl: (env.APP_URL || new URL(request.url).origin).trim().replace(/\/$/, ''),
    adminEmail: env.ADMIN_EMAIL?.trim() || '',
    adminPassword: env.ADMIN_PASSWORD || '',
    assets: env.ASSETS,
  };
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return Promise.resolve(createApp(toAppEnv(env, request)).fetch(request));
  },
};

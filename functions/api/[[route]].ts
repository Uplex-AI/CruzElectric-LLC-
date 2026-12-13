import { handle } from 'hono/cloudflare-pages';
import { pagesApp } from '../../worker/app';

export const onRequest = handle(pagesApp);

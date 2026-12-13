import { Hono } from 'hono';
import { SERVICE_AREAS_DATA } from '../src/shared/routesCatalog';
import { buildRobotsTxt, buildSitemapXml } from '../src/shared/seo';
import type {
  AdminUser,
  AnalyticsOverview,
  AuditLogEntry,
  BlogPost,
  ContentPage,
  Enquiry,
  EnquiryNote,
  EnquiryPhoto,
  FaqItem,
  IntegrationStatus,
  PromotionItem,
  ServiceItem,
  SiteSettings,
  UserRole,
} from '../src/shared/types';
import {
  ALL_STAFF_PERMISSIONS,
  MAX_PHOTO_SIZE_BYTES as MAX_PHOTO_BYTES,
  isValidEnquiryStatus,
  sanitizePermissions,
  validateContactEmailInput,
  validateEnquiryInput,
} from '../src/shared/validators';
import { hashPassword, resolveSessionSecret, signSession, verifyPassword, verifySession } from './auth';
import { acknowledgement, deliverEmail, enquiryEmails } from './email';
import { appEnvFromProcess, normalizeDatabaseUrl, type AppEnv } from './env';
import { getStore, type AdminRecord, type MediaRecord, type Store } from './store';

const SESSION_SECONDS = 60 * 60 * 24 * 7;

type Vars = { ctx: { env: AppEnv; store: Store } };

function publicUser(user: AdminRecord): AdminUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role || 'admin',
    permissions: (user.permissions?.length ? user.permissions : ALL_STAFF_PERMISSIONS) as AdminUser['permissions'],
    isActive: user.isActive !== false,
    createdAt: user.updatedAt,
    updatedAt: user.updatedAt,
  };
}

function integrationStatus(env: AppEnv, store: Store, settings: SiteSettings): IntegrationStatus {
  return {
    databaseConnected: true,
    databaseMode: store.mode === 'neon' ? 'neon' : 'local_preview_fallback',
    databaseMessage: store.message,
    resendConfigured: Boolean(env.resendApiKey && env.emailFrom),
    resendFromEmail: env.emailFrom || null,
    artisanNotificationEmail: env.notificationEmail || settings.email,
    ga4MeasurementConfigured: Boolean(settings.ga4MeasurementId),
    ga4DataApiConfigured: false,
    paviorConfigured: false,
    whatsappConfigured: Boolean(settings.whatsappNumber),
    monitoringConfigured: false,
  };
}

function emptyAnalytics(): AnalyticsOverview {
  return {
    configured: false,
    periodDays: 30,
    propertyId: null,
    message: 'Analytics is not connected for this site.',
    totals: {
      activeUsers: null,
      pageViews: null,
      phoneClicks: null,
      emailClicks: null,
      whatsappClicks: null,
      leadSubmissions: null,
    },
    dailySeries: [],
    topPages: [],
    trafficSources: [],
  };
}

function readCookie(header: string, name: string): string {
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function sessionCookie(token: string, secure: boolean, maxAge = SESSION_SECONDS): string {
  const parts = [`ce_session=${token}`, 'HttpOnly', 'Path=/', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function isSecure(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto');
  if (forwarded) return forwarded.split(',')[0]?.trim() === 'https';
  return new URL(request.url).protocol === 'https:';
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (!text) return {};
  const value = JSON.parse(text) as unknown;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 12 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function requireUser(request: Request, env: AppEnv, store: Store): Promise<AdminRecord | Response> {
  const secret = resolveSessionSecret(env.sessionSecret, env.databaseUrl);
  if (!secret) return Response.json({ error: 'SESSION_SECRET is not configured.' }, { status: 500 });
  const header = request.headers.get('authorization') || '';
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const token = bearer || readCookie(request.headers.get('cookie') || '', 'ce_session');
  const payload = token ? await verifySession(token, secret) : null;
  if (!payload) return Response.json({ error: 'Sign in required.' }, { status: 401 });
  const user = await store.findUserById(payload.sub);
  if (!user || user.updatedAt !== payload.pv || user.isActive === false) {
    return Response.json({ error: 'Sign in required.' }, { status: 401 });
  }
  return user;
}

async function issueSession(user: AdminRecord, env: AppEnv, request: Request): Promise<Response> {
  const secret = resolveSessionSecret(env.sessionSecret, env.databaseUrl);
  if (!secret) return Response.json({ error: 'SESSION_SECRET is not configured.' }, { status: 500 });
  const token = await signSession(
    { sub: user.id, email: user.email, name: user.displayName, pv: user.updatedAt, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS },
    secret,
  );
  return Response.json({ user: publicUser(user), token }, { headers: { 'Set-Cookie': sessionCookie(token, isSecure(request)) } });
}

function mount(app: Hono<{ Variables: Vars }>): void {
  app.use('/api/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.get('/api/health', async (c) => {
    const { env, store } = c.get('ctx');
    const settings = await store.getSettings();
    return c.json({ ok: true, ...integrationStatus(env, store, settings) });
  });

  app.get('/api/public/bootstrap', async (c) => {
    const { store } = c.get('ctx');
    const [settings, services, pages, blogPosts, faqs, promotions] = await Promise.all([
      store.getSettings(),
      store.listServices(),
      store.collection<ContentPage>('pages'),
      store.listPosts(),
      store.listFaqs(),
      store.collection<PromotionItem>('promotions'),
    ]);
    return c.json({
      settings,
      services: services.filter((item) => item.isPublished),
      pages: pages.filter((item) => item.isPublished),
      blogPosts: blogPosts.filter((item) => item.isPublished),
      faqs: faqs.filter((item) => item.isPublished),
      activePromotion: promotions.find((item) => item.isActive) ?? null,
      serviceAreas: SERVICE_AREAS_DATA,
    });
  });

  app.get('/sitemap.xml', async (c) => {
    const { env, store } = c.get('ctx');
    const [services, posts] = await Promise.all([store.listServices(), store.listPosts()]);
    const origin = env.appUrl || new URL(c.req.url).origin;
    return c.body(buildSitemapXml(origin, services, posts), 200, { 'Content-Type': 'application/xml; charset=utf-8' });
  });

  app.get('/robots.txt', (c) => {
    const { env } = c.get('ctx');
    const origin = env.appUrl || new URL(c.req.url).origin;
    return c.body(buildRobotsTxt(origin), 200, { 'Content-Type': 'text/plain; charset=utf-8' });
  });

  app.post('/api/enquiries', async (c) => {
    const { env, store } = c.get('ctx');
    try {
      const contentType = c.req.header('content-type') || '';
      let record: Record<string, unknown> = {};
      const files: File[] = [];
      if (contentType.includes('multipart/form-data')) {
        const form = await c.req.formData();
        for (const [key, value] of form.entries()) {
          if (typeof value === 'string') record[key] = value;
          else if (value instanceof File && value.size > 0) files.push(value);
        }
      } else {
        record = await readJson(c.req.raw);
      }
      const minDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const validation = validateEnquiryInput(record, { minDateYmd: minDate });
      if (!validation.valid || !validation.data) {
        return c.json({ error: 'Please check the highlighted fields.', fieldErrors: validation.errors }, 400);
      }
      const photos: EnquiryPhoto[] = [];
      for (const file of files.slice(0, 4)) {
        if (file.size > MAX_PHOTO_BYTES) return c.json({ error: 'Each photo must be 5 MB or smaller.', fieldErrors: { photos: 'Each photo must be 5 MB or smaller.' } }, 400);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const mimeType = sniffImage(bytes);
        if (!mimeType) return c.json({ error: 'Upload a JPEG, PNG, or WebP image.', fieldErrors: { photos: 'Upload a JPEG, PNG, or WebP image.' } }, 400);
        const id = crypto.randomUUID();
        const media: MediaRecord = { id, filename: file.name || 'upload', mimeType, sizeBytes: bytes.byteLength, dataBase64: bytesToBase64(bytes) };
        await store.saveMedia(media);
        photos.push({ id, originalName: media.filename, mimeType, sizeBytes: media.sizeBytes, createdAt: new Date().toISOString() });
      }
      const now = new Date().toISOString();
      const enquiry: Enquiry = {
        id: crypto.randomUUID(),
        ...validation.data,
        photos,
        status: 'New',
        internalNotes: [],
        customerEmailStatus: 'logged_preview',
        artisanEmailStatus: 'logged_preview',
        createdAt: now,
        updatedAt: now,
      };
      await store.saveEnquiry(enquiry);
      const settings = await store.getSettings();
      const [customerEmail, internalEmail] = enquiryEmails(env, settings, enquiry);
      const customer = await deliverEmail(env, store, customerEmail);
      const internal = await deliverEmail(env, store, internalEmail);
      enquiry.customerEmailStatus = customer.status;
      enquiry.artisanEmailStatus = internal.status;
      enquiry.emailError = [customer.error, internal.error].filter(Boolean).join(' ');
      enquiry.updatedAt = new Date().toISOString();
      await store.saveEnquiry(enquiry);
      return c.json({
        enquiryId: enquiry.id,
        enquiry,
        emailDelivery: { customerStatus: customer.status, artisanStatus: internal.status, error: enquiry.emailError || undefined },
        acknowledgement: acknowledgement(customer.status, settings.phoneDisplay),
      }, 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save the request.';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/api/contact', async (c) => {
    const { env, store } = c.get('ctx');
    const validation = validateContactEmailInput(await readJson(c.req.raw));
    if (!validation.valid || !validation.data) return c.json({ error: 'Please check the form.', fieldErrors: validation.errors }, 400);
    const settings = await store.getSettings();
    const now = new Date().toISOString();
    const enquiry: Enquiry = {
      id: crypto.randomUUID(),
      firstName: validation.data.name,
      lastName: 'Contact',
      email: validation.data.email,
      phone: validation.data.phone,
      address: 'Website contact form',
      serviceRequested: validation.data.subject,
      message: validation.data.message,
      status: 'New',
      internalNotes: [],
      customerEmailStatus: 'logged_preview',
      artisanEmailStatus: 'logged_preview',
      createdAt: now,
      updatedAt: now,
    };
    await store.saveEnquiry(enquiry);
    const [customerEmail, internalEmail] = enquiryEmails(env, settings, enquiry);
    const customer = await deliverEmail(env, store, customerEmail);
    const internal = await deliverEmail(env, store, internalEmail);
    enquiry.customerEmailStatus = customer.status;
    enquiry.artisanEmailStatus = internal.status;
    await store.saveEnquiry(enquiry);
    return c.json({
      contactId: enquiry.id,
      emailDelivery: { customerStatus: customer.status, artisanStatus: internal.status },
      acknowledgement: acknowledgement(customer.status, settings.phoneDisplay),
    });
  });

  app.get('/api/auth/status', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    return c.json({
      needsBootstrap: false,
      hasEnvPasscode: Boolean(env.adminPassword),
      user: user instanceof Response ? null : publicUser(user),
    });
  });

  app.post('/api/auth/login', async (c) => {
    const { env, store } = c.get('ctx');
    const body = await readJson(c.req.raw);
    const email = String(body.email || '').trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const user = await store.findUserByEmail(email);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return c.json({ error: 'Email or password is incorrect.' }, 401);
    }
    return issueSession(user, env, c.req.raw);
  });

  app.post('/api/auth/logout', (c) => c.json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', isSecure(c.req.raw), 0) }));

  app.get('/api/admin/overview', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const [enquiries, services, posts, faqs, promotions, settings] = await Promise.all([
      store.listEnquiries(),
      store.listServices(),
      store.listPosts(),
      store.listFaqs(),
      store.collection<PromotionItem>('promotions'),
      store.getSettings(),
    ]);
    const enquiriesByStatus = { New: 0, Contacted: 0, Scheduled: 0, Completed: 0 };
    for (const item of enquiries) enquiriesByStatus[item.status] += 1;
    return c.json({
      user: publicUser(user),
      integrations: integrationStatus(env, store, settings),
      counts: {
        enquiriesTotal: enquiries.length,
        enquiriesByStatus,
        servicesPublished: services.filter((item) => item.isPublished).length,
        servicesTotal: services.length,
        blogPostsPublished: posts.filter((item) => item.isPublished).length,
        faqsPublished: faqs.filter((item) => item.isPublished).length,
        activePromotions: promotions.filter((item) => item.isActive).length,
      },
      recentEnquiries: enquiries.slice(0, 8),
      analytics: emptyAnalytics(),
    });
  });

  app.get('/api/admin/integrations', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    return c.json({ status: integrationStatus(env, store, await store.getSettings()) });
  });

  app.get('/api/admin/content', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    return c.json({ settings: await store.getSettings(), pages: await store.collection<ContentPage>('pages') });
  });

  app.put('/api/admin/settings', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const current = await store.getSettings();
    const next = { ...current, ...(await readJson(c.req.raw)) } as SiteSettings;
    await store.saveSettings(next);
    return c.json({ settings: next });
  });

  app.put('/api/admin/pages/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const pages = await store.collection<ContentPage>('pages');
    const current = pages.find((item) => item.id === c.req.param('id'));
    if (!current) return c.json({ error: 'Page not found.' }, 404);
    const next = { ...current, ...(await readJson(c.req.raw)), id: current.id, updatedAt: new Date().toISOString(), updatedBy: user.displayName } as ContentPage;
    await store.saveDoc('pages', next);
    return c.json({ page: next });
  });

  app.get('/api/admin/services', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    return c.json({ services: await store.listServices() });
  });

  app.post('/api/admin/services', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const body = await readJson(c.req.raw);
    const service = { ...(body as unknown as ServiceItem), id: crypto.randomUUID(), updatedAt: new Date().toISOString(), updatedBy: user.displayName };
    await store.saveService(service);
    return c.json({ service });
  });

  app.put('/api/admin/services/reorder', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const body = await readJson(c.req.raw);
    const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds.map(String) : [];
    const services = await store.listServices();
    await Promise.all(services.map(async (service) => {
      const index = orderedIds.indexOf(service.id);
      if (index >= 0) await store.saveService({ ...service, sortOrder: index + 1 });
    }));
    return c.json({ services: await store.listServices() });
  });

  app.put('/api/admin/services/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const current = (await store.listServices()).find((item) => item.id === c.req.param('id'));
    if (!current) return c.json({ error: 'Service not found.' }, 404);
    const service = { ...current, ...(await readJson(c.req.raw)), id: current.id, updatedAt: new Date().toISOString(), updatedBy: user.displayName } as ServiceItem;
    await store.saveService(service);
    return c.json({ service });
  });

  app.delete('/api/admin/services/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    await store.deleteService(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/admin/blog', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    return c.json({ posts: await store.listPosts() });
  });

  app.post('/api/admin/blog', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const post = { ...(await readJson(c.req.raw)), id: crypto.randomUUID(), updatedAt: new Date().toISOString(), updatedBy: user.displayName } as BlogPost;
    await store.savePost(post);
    return c.json({ post });
  });

  app.put('/api/admin/blog/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const current = (await store.listPosts()).find((item) => item.id === c.req.param('id'));
    if (!current) return c.json({ error: 'Post not found.' }, 404);
    const post = { ...current, ...(await readJson(c.req.raw)), id: current.id, updatedAt: new Date().toISOString(), updatedBy: user.displayName } as BlogPost;
    await store.savePost(post);
    return c.json({ post });
  });

  app.delete('/api/admin/blog/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    await store.deletePost(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/admin/faqs', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    return c.json({ faqs: await store.listFaqs() });
  });

  app.post('/api/admin/faqs', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const faq = { ...(await readJson(c.req.raw)), id: crypto.randomUUID(), updatedAt: new Date().toISOString(), updatedBy: user.displayName } as FaqItem;
    await store.saveFaq(faq);
    return c.json({ faq });
  });

  app.put('/api/admin/faqs/reorder', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const body = await readJson(c.req.raw);
    const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds.map(String) : [];
    const faqs = await store.listFaqs();
    await Promise.all(faqs.map(async (faq) => {
      const index = orderedIds.indexOf(faq.id);
      if (index >= 0) await store.saveFaq({ ...faq, sortOrder: index + 1 });
    }));
    return c.json({ faqs: await store.listFaqs() });
  });

  app.put('/api/admin/faqs/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const current = (await store.listFaqs()).find((item) => item.id === c.req.param('id'));
    if (!current) return c.json({ error: 'Question not found.' }, 404);
    const faq = { ...current, ...(await readJson(c.req.raw)), id: current.id, updatedAt: new Date().toISOString(), updatedBy: user.displayName } as FaqItem;
    await store.saveFaq(faq);
    return c.json({ faq });
  });

  app.delete('/api/admin/faqs/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    await store.deleteFaq(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/admin/promotions', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    return c.json({ promotions: await store.collection<PromotionItem>('promotions') });
  });

  app.post('/api/admin/promotions', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const promotion = { ...(await readJson(c.req.raw)), id: crypto.randomUUID(), updatedAt: new Date().toISOString(), updatedBy: user.displayName } as PromotionItem;
    await store.saveDoc('promotions', promotion);
    return c.json({ promotion });
  });

  app.put('/api/admin/promotions/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const current = (await store.collection<PromotionItem>('promotions')).find((item) => item.id === c.req.param('id'));
    if (!current) return c.json({ error: 'Promotion not found.' }, 404);
    const promotion = { ...current, ...(await readJson(c.req.raw)), id: current.id, updatedAt: new Date().toISOString(), updatedBy: user.displayName } as PromotionItem;
    await store.saveDoc('promotions', promotion);
    return c.json({ promotion });
  });

  app.delete('/api/admin/promotions/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    await store.remove('promotions', c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/admin/inquiries', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    return c.json({ enquiries: await store.listEnquiries() });
  });

  app.get('/api/admin/inquiries/:id/photos/:photoId', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const media = await store.getMedia(c.req.param('photoId'));
    if (!media) return c.json({ error: 'Photo not found.' }, 404);
    return new Response(base64ToBytes(media.dataBase64) as unknown as BodyInit, {
      headers: { 'Content-Type': media.mimeType, 'Cache-Control': 'private, no-store' },
    });
  });

  app.patch('/api/admin/inquiries/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const current = (await store.listEnquiries()).find((item) => item.id === c.req.param('id'));
    if (!current) return c.json({ error: 'Request not found.' }, 404);
    const body = await readJson(c.req.raw);
    const status = typeof body.status === 'string' && isValidEnquiryStatus(body.status) ? body.status : current.status;
    const notes = [...(current.internalNotes || [])];
    if (typeof body.note === 'string' && body.note.trim()) {
      const note: EnquiryNote = { id: crypto.randomUUID(), authorId: user.id, authorName: user.displayName, note: body.note.trim(), createdAt: new Date().toISOString() };
      notes.push(note);
    }
    const next: Enquiry = { ...current, status, internalNotes: notes, attendedById: user.id, attendedByName: user.displayName, attendedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    await store.saveEnquiry(next);
    return c.json({ enquiry: next });
  });

  app.post('/api/admin/inquiries/:id/retry-email', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    const current = (await store.listEnquiries()).find((item) => item.id === c.req.param('id'));
    if (!current) return c.json({ error: 'Request not found.' }, 404);
    const settings = await store.getSettings();
    const [customerEmail, internalEmail] = enquiryEmails(env, settings, current);
    const customer = await deliverEmail(env, store, customerEmail);
    const internal = await deliverEmail(env, store, internalEmail);
    current.customerEmailStatus = customer.status;
    current.artisanEmailStatus = internal.status;
    current.emailError = [customer.error, internal.error].filter(Boolean).join(' ');
    current.updatedAt = new Date().toISOString();
    await store.saveEnquiry(current);
    return c.json({ enquiry: current, emailDelivery: { customerStatus: customer.status, artisanStatus: internal.status, error: current.emailError } });
  });

  app.get('/api/admin/analytics', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    return c.json(emptyAnalytics());
  });

  app.get('/api/admin/users', async (c) => {
    const { env, store } = c.get('ctx');
    const actor = await requireUser(c.req.raw, env, store);
    if (actor instanceof Response) return actor;
    if (actor.role !== 'admin') return c.json({ error: 'Sign in required.' }, 403);
    const self = publicUser(actor);
    return c.json({ users: [self] });
  });

  app.post('/api/admin/users', async (c) => {
    const { env, store } = c.get('ctx');
    const actor = await requireUser(c.req.raw, env, store);
    if (actor instanceof Response) return actor;
    if (actor.role !== 'admin') return c.json({ error: 'Sign in required.' }, 403);
    const body = await readJson(c.req.raw);
    const email = String(body.email || '').trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || password.length < 8) return c.json({ error: 'Enter an email and a password of at least 8 characters.' }, 400);
    const now = new Date().toISOString();
    const record: AdminRecord = {
      id: crypto.randomUUID(),
      email,
      displayName: String(body.displayName || email),
      passwordHash: await hashPassword(password),
      role: (body.role === 'staff' ? 'staff' : 'admin') as UserRole,
      permissions: sanitizePermissions(body.permissions),
      isActive: true,
      updatedAt: now,
    };
    await store.createUser(record);
    return c.json({ user: publicUser(record) });
  });

  app.patch('/api/admin/users/:id', async (c) => {
    const { env, store } = c.get('ctx');
    const actor = await requireUser(c.req.raw, env, store);
    if (actor instanceof Response) return actor;
    if (actor.role !== 'admin') return c.json({ error: 'Sign in required.' }, 403);
    const current = await store.findUserById(c.req.param('id'));
    if (!current) return c.json({ error: 'User not found.' }, 404);
    const body = await readJson(c.req.raw);
    const updatedAt = new Date().toISOString();
    const next: AdminRecord = {
      ...current,
      displayName: typeof body.displayName === 'string' ? body.displayName : current.displayName,
      role: body.role === 'staff' || body.role === 'admin' ? body.role : current.role,
      permissions: body.permissions === undefined ? current.permissions : sanitizePermissions(body.permissions),
      isActive: typeof body.isActive === 'boolean' ? body.isActive : current.isActive,
      passwordHash: typeof body.password === 'string' && body.password ? await hashPassword(body.password) : current.passwordHash,
      updatedAt,
    };
    await store.updatePassword(next.id, next.passwordHash, updatedAt);
    return c.json({ user: publicUser(next) });
  });

  app.get('/api/admin/audit-logs', async (c) => {
    const { env, store } = c.get('ctx');
    const user = await requireUser(c.req.raw, env, store);
    if (user instanceof Response) return user;
    return c.json({ logs: [] as AuditLogEntry[] });
  });

  app.all('*', (c) => {
    if (c.req.path.startsWith('/api/')) return c.json({ error: 'Not found.' }, 404);
    return c.text('Not found', 404);
  });
}

export function createApp(env: AppEnv, store: Store = getStore(env)): Hono<{ Variables: Vars }> {
  const app = new Hono<{ Variables: Vars }>();
  app.use('*', async (c, next) => {
    await store.init(env);
    c.set('ctx', { env, store });
    await next();
  });
  mount(app);
  return app;
}

export const pagesApp = new Hono<{ Variables: Vars; Bindings: Record<string, string | undefined> }>();
pagesApp.use('*', async (c, next) => {
  const bindings = c.env || {};
  const origin = new URL(c.req.url).origin;
  const env = appEnvFromProcess(origin);
  env.databaseUrl = normalizeDatabaseUrl(bindings.DATABASE_URL) || env.databaseUrl;
  env.sessionSecret = bindings.SESSION_SECRET?.trim() || env.sessionSecret;
  env.resendApiKey = bindings.RESEND_API_KEY?.trim() || env.resendApiKey;
  env.emailFrom = bindings.EMAIL_FROM?.trim() || env.emailFrom;
  env.notificationEmail = bindings.NOTIFICATION_EMAIL?.trim() || env.notificationEmail;
  env.appUrl = (bindings.APP_URL || env.appUrl || origin).replace(/\/$/, '');
  env.adminEmail = bindings.ADMIN_EMAIL?.trim() || env.adminEmail;
  env.adminPassword = bindings.ADMIN_PASSWORD || env.adminPassword;
  const store = getStore(env);
  await store.init(env);
  c.set('ctx', { env, store });
  await next();
});
mount(pagesApp as unknown as Hono<{ Variables: Vars }>);

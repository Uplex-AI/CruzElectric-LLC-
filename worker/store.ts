import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import {
  INITIAL_BLOG_POSTS,
  INITIAL_CONTENT_PAGES,
  INITIAL_FAQS,
  INITIAL_PROMOTION,
  INITIAL_SERVICES,
  INITIAL_SITE_SETTINGS,
} from '../src/shared/routesCatalog';
import type {
  BlogPost,
  EmailLogEntry,
  Enquiry,
  FaqItem,
  ServiceItem,
  SiteSettings,
} from '../src/shared/types';

interface ProjectItem {
  id: string;
  sortOrder: number;
}
type InsightPost = BlogPost;
import { hashPassword, LOCAL_ADMIN_EMAIL, LOCAL_ADMIN_PASSWORD } from './auth';
import type { AppEnv } from './env';
import { SCHEMA_STATEMENTS } from './schema';

export interface AdminRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: 'admin' | 'staff';
  permissions: string[];
  isActive: boolean;
  updatedAt: string;
}

export interface MediaRecord {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string;
}

export interface ResetRecord {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  usedAt: string;
}

export interface Store {
  readonly mode: 'neon' | 'memory';
  message: string;
  init(env: AppEnv): Promise<void>;
  getSettings(): Promise<SiteSettings>;
  saveSettings(settings: SiteSettings): Promise<void>;
  listServices(): Promise<ServiceItem[]>;
  saveService(service: ServiceItem): Promise<void>;
  deleteService(id: string): Promise<void>;
  listProjects(): Promise<ProjectItem[]>;
  saveProject(project: ProjectItem): Promise<void>;
  deleteProject(id: string): Promise<void>;
  listPosts(): Promise<InsightPost[]>;
  savePost(post: InsightPost): Promise<void>;
  deletePost(id: string): Promise<void>;
  listFaqs(): Promise<FaqItem[]>;
  saveFaq(faq: FaqItem): Promise<void>;
  deleteFaq(id: string): Promise<void>;
  listEnquiries(): Promise<Enquiry[]>;
  saveEnquiry(enquiry: Enquiry): Promise<void>;
  collection<T>(name: string): Promise<T[]>;
  saveDoc<T extends { id: string }>(name: string, item: T): Promise<void>;
  remove(name: string, id: string): Promise<void>;
  saveMedia(media: MediaRecord): Promise<void>;
  getMedia(id: string): Promise<MediaRecord | null>;
  findUserByEmail(email: string): Promise<AdminRecord | null>;
  findUserById(id: string): Promise<AdminRecord | null>;
  createUser(user: AdminRecord): Promise<void>;
  updatePassword(id: string, passwordHash: string, updatedAt: string): Promise<void>;
  saveEmailLog(entry: EmailLogEntry): Promise<void>;
  listEmailLogs(): Promise<EmailLogEntry[]>;
  saveReset(record: ResetRecord): Promise<void>;
  takeReset(tokenHash: string, nowIso: string): Promise<ResetRecord | null>;
}

type Sql = NeonQueryFunction<false, false>;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function sortBy<T extends { sortOrder: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.sortOrder - b.sortOrder || 0);
}

async function ensureSeed(store: Store, env: AppEnv): Promise<void> {
  await insertDocIfAbsent(store, 'settings', 'site', INITIAL_SITE_SETTINGS);
  for (const service of INITIAL_SERVICES) await insertDocIfAbsent(store, 'services', service.id, service);
  for (const page of INITIAL_CONTENT_PAGES) await insertDocIfAbsent(store, 'pages', page.id, page);
  for (const post of INITIAL_BLOG_POSTS) await insertDocIfAbsent(store, 'posts', post.id, post);
  for (const faq of INITIAL_FAQS) await insertDocIfAbsent(store, 'faqs', faq.id, faq);
  await insertDocIfAbsent(store, 'promotions', INITIAL_PROMOTION.id, INITIAL_PROMOTION);

  const email = (env.adminEmail || LOCAL_ADMIN_EMAIL).toLowerCase();
  const existing = await store.findUserByEmail(email);
  if (existing) return;
  const password = env.adminPassword || (env.databaseUrl ? '' : LOCAL_ADMIN_PASSWORD);
  if (!password) return;
  const now = new Date().toISOString();
    await store.createUser({
    id: crypto.randomUUID(),
    email,
    displayName: 'CruzElectric Admin',
    passwordHash: await hashPassword(password),
    role: 'admin',
    permissions: ['content', 'services', 'blog', 'faqs', 'promotions', 'inquiries', 'analytics'],
    isActive: true,
    updatedAt: now,
  });
}

async function insertDocIfAbsent(store: Store, collection: string, id: string, data: unknown): Promise<void> {
  if (store instanceof MemoryStore) {
    await store.insertIfAbsent(collection, id, data);
    return;
  }
  if (store instanceof NeonStore) {
    await store.insertIfAbsent(collection, id, data);
  }
}

class MemoryStore implements Store {
  readonly mode = 'memory' as const;
  message = 'In-memory store for local preview and tests. Content resets when the process stops.';
  private ready: Promise<void> | null = null;
  private docs = new Map<string, Map<string, unknown>>();
  private media = new Map<string, MediaRecord>();
  private users = new Map<string, AdminRecord>();
  private logs: EmailLogEntry[] = [];
  private resets = new Map<string, ResetRecord>();

  init(env: AppEnv): Promise<void> {
    if (!this.ready) {
      this.ready = ensureSeed(this, env).catch((error) => {
        this.ready = null;
        throw error;
      });
    }
    return this.ready;
  }

  private bucket(collection: string): Map<string, unknown> {
    let bucket = this.docs.get(collection);
    if (!bucket) {
      bucket = new Map();
      this.docs.set(collection, bucket);
    }
    return bucket;
  }

  async insertIfAbsent(collection: string, id: string, data: unknown): Promise<void> {
    const bucket = this.bucket(collection);
    if (!bucket.has(id)) bucket.set(id, clone(data));
  }

  private async put(collection: string, id: string, data: unknown): Promise<void> {
    this.bucket(collection).set(id, clone(data));
  }

  private async all<T>(collection: string): Promise<T[]> {
    return [...this.bucket(collection).values()].map((item) => clone(item as T));
  }

  async getSettings(): Promise<SiteSettings> {
    const settings = this.bucket('settings').get('site') as SiteSettings | undefined;
    if (!settings) throw new Error('Site settings are missing.');
    return clone(settings);
  }

  saveSettings(settings: SiteSettings): Promise<void> {
    return this.put('settings', 'site', settings);
  }

  async listServices(): Promise<ServiceItem[]> {
    return sortBy(await this.all<ServiceItem>('services'));
  }

  saveService(service: ServiceItem): Promise<void> {
    return this.put('services', service.id, service);
  }

  async deleteService(id: string): Promise<void> {
    this.bucket('services').delete(id);
  }

  async listProjects(): Promise<ProjectItem[]> {
    return sortBy(await this.all<ProjectItem>('projects'));
  }

  saveProject(project: ProjectItem): Promise<void> {
    return this.put('projects', project.id, project);
  }

  async deleteProject(id: string): Promise<void> {
    this.bucket('projects').delete(id);
  }

  async listPosts(): Promise<InsightPost[]> {
    const posts = await this.all<InsightPost>('posts');
    return posts.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  savePost(post: InsightPost): Promise<void> {
    return this.put('posts', post.id, post);
  }

  async deletePost(id: string): Promise<void> {
    this.bucket('posts').delete(id);
  }

  async listFaqs(): Promise<FaqItem[]> {
    return sortBy(await this.all<FaqItem>('faqs'));
  }

  saveFaq(faq: FaqItem): Promise<void> {
    return this.put('faqs', faq.id, faq);
  }

  async deleteFaq(id: string): Promise<void> {
    this.bucket('faqs').delete(id);
  }

  async listEnquiries(): Promise<Enquiry[]> {
    const enquiries = await this.all<Enquiry>('enquiries');
    return enquiries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  saveEnquiry(enquiry: Enquiry): Promise<void> {
    return this.put('enquiries', enquiry.id, enquiry);
  }

  collection<T>(name: string): Promise<T[]> {
    return this.all<T>(name);
  }

  saveDoc<T extends { id: string }>(name: string, item: T): Promise<void> {
    return this.put(name, item.id, item);
  }

  async remove(name: string, id: string): Promise<void> {
    this.bucket(name).delete(id);
  }

  async saveMedia(media: MediaRecord): Promise<void> {
    this.media.set(media.id, clone(media));
  }

  async getMedia(id: string): Promise<MediaRecord | null> {
    const media = this.media.get(id);
    return media ? clone(media) : null;
  }

  async findUserByEmail(email: string): Promise<AdminRecord | null> {
    const found = [...this.users.values()].find((user) => user.email === email.toLowerCase());
    return found ? clone(found) : null;
  }

  async findUserById(id: string): Promise<AdminRecord | null> {
    const user = this.users.get(id);
    return user ? clone(user) : null;
  }

  async createUser(user: AdminRecord): Promise<void> {
    if ([...this.users.values()].some((existing) => existing.email === user.email.toLowerCase())) return;
    this.users.set(user.id, clone({ ...user, email: user.email.toLowerCase() }));
  }

  async updatePassword(id: string, passwordHash: string, updatedAt: string): Promise<void> {
    const user = this.users.get(id);
    if (!user) return;
    user.passwordHash = passwordHash;
    user.updatedAt = updatedAt;
  }

  async saveEmailLog(entry: EmailLogEntry): Promise<void> {
    this.logs.unshift(clone(entry));
    this.logs = this.logs.slice(0, 200);
  }

  async listEmailLogs(): Promise<EmailLogEntry[]> {
    return clone(this.logs);
  }

  async saveReset(record: ResetRecord): Promise<void> {
    this.resets.set(record.tokenHash, clone(record));
  }

  async takeReset(tokenHash: string, nowIso: string): Promise<ResetRecord | null> {
    const record = this.resets.get(tokenHash);
    if (!record || record.usedAt || record.expiresAt < nowIso) return null;
    record.usedAt = nowIso;
    return clone(record);
  }
}

function parseData<T>(value: unknown): T {
  if (typeof value === 'string') return JSON.parse(value) as T;
  return value as T;
}

class NeonStore implements Store {
  readonly mode = 'neon' as const;
  message = 'Neon Postgres is not initialized.';
  private sql: Sql;
  private ready: Promise<void> | null = null;

  constructor(databaseUrl: string) {
    this.sql = neon(databaseUrl);
  }

  init(env: AppEnv): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        await this.sql`SELECT 1 AS ok`;
        for (const statement of SCHEMA_STATEMENTS) {
          await this.sql.query(statement);
        }
        await ensureSeed(this, env);
        this.message = 'Connected to Neon Postgres.';
      })().catch((error) => {
        this.ready = null;
        throw error;
      });
    }
    return this.ready;
  }

  async insertIfAbsent(collection: string, id: string, data: unknown): Promise<void> {
    await this.sql`INSERT INTO documents (collection, id, data) VALUES (${collection}, ${id}, ${JSON.stringify(data)}::jsonb) ON CONFLICT (collection, id) DO NOTHING`;
  }

  private async upsert(collection: string, id: string, data: unknown): Promise<void> {
    const json = JSON.stringify(data);
    await this.sql`INSERT INTO documents (collection, id, data, updated_at) VALUES (${collection}, ${id}, ${json}::jsonb, NOW()) ON CONFLICT (collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`;
  }

  private async listCollection<T>(collection: string): Promise<T[]> {
    const rows = await this.sql`SELECT data FROM documents WHERE collection = ${collection}`;
    return rows.map((row) => parseData<T>((row as { data: unknown }).data));
  }

  async getSettings(): Promise<SiteSettings> {
    const rows = await this.sql`SELECT data FROM documents WHERE collection = 'settings' AND id = 'site'`;
    const row = rows[0] as { data: unknown } | undefined;
    if (!row) throw new Error('Site settings are missing.');
    return parseData<SiteSettings>(row.data);
  }

  saveSettings(settings: SiteSettings): Promise<void> {
    return this.upsert('settings', 'site', settings);
  }

  async listServices(): Promise<ServiceItem[]> {
    return sortBy(await this.listCollection<ServiceItem>('services'));
  }

  saveService(service: ServiceItem): Promise<void> {
    return this.upsert('services', service.id, service);
  }

  async deleteService(id: string): Promise<void> {
    await this.sql`DELETE FROM documents WHERE collection = 'services' AND id = ${id}`;
  }

  async listProjects(): Promise<ProjectItem[]> {
    return sortBy(await this.listCollection<ProjectItem>('projects'));
  }

  saveProject(project: ProjectItem): Promise<void> {
    return this.upsert('projects', project.id, project);
  }

  async deleteProject(id: string): Promise<void> {
    await this.sql`DELETE FROM documents WHERE collection = 'projects' AND id = ${id}`;
  }

  async listPosts(): Promise<InsightPost[]> {
    const posts = await this.listCollection<InsightPost>('posts');
    return posts.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  savePost(post: InsightPost): Promise<void> {
    return this.upsert('posts', post.id, post);
  }

  async deletePost(id: string): Promise<void> {
    await this.sql`DELETE FROM documents WHERE collection = 'posts' AND id = ${id}`;
  }

  async listFaqs(): Promise<FaqItem[]> {
    return sortBy(await this.listCollection<FaqItem>('faqs'));
  }

  saveFaq(faq: FaqItem): Promise<void> {
    return this.upsert('faqs', faq.id, faq);
  }

  async deleteFaq(id: string): Promise<void> {
    await this.sql`DELETE FROM documents WHERE collection = 'faqs' AND id = ${id}`;
  }

  async listEnquiries(): Promise<Enquiry[]> {
    const enquiries = await this.listCollection<Enquiry>('enquiries');
    return enquiries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  saveEnquiry(enquiry: Enquiry): Promise<void> {
    return this.upsert('enquiries', enquiry.id, enquiry);
  }

  collection<T>(name: string): Promise<T[]> {
    return this.listCollection<T>(name);
  }

  saveDoc<T extends { id: string }>(name: string, item: T): Promise<void> {
    return this.upsert(name, item.id, item);
  }

  async remove(name: string, id: string): Promise<void> {
    await this.sql`DELETE FROM documents WHERE collection = ${name} AND id = ${id}`;
  }

  async saveMedia(media: MediaRecord): Promise<void> {
    await this.sql`INSERT INTO media_files (id, filename, mime_type, size_bytes, data_base64) VALUES (${media.id}, ${media.filename}, ${media.mimeType}, ${media.sizeBytes}, ${media.dataBase64}) ON CONFLICT (id) DO NOTHING`;
  }

  async getMedia(id: string): Promise<MediaRecord | null> {
    const rows = await this.sql`SELECT id, filename, mime_type, size_bytes, data_base64 FROM media_files WHERE id = ${id}`;
    const row = rows[0] as
      | { id: string; filename: string; mime_type: string; size_bytes: number; data_base64: string }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      filename: row.filename,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      dataBase64: row.data_base64,
    };
  }

  private mapUser(row: {
    id: string;
    email: string;
    display_name: string;
    password_hash: string;
    updated_at: string;
  }): AdminRecord {
    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      passwordHash: row.password_hash,
      role: 'admin',
      permissions: ['content', 'services', 'blog', 'faqs', 'promotions', 'inquiries', 'analytics'],
      isActive: true,
      updatedAt: row.updated_at,
    };
  }

  async findUserByEmail(email: string): Promise<AdminRecord | null> {
    const rows = await this.sql`SELECT id, email, display_name, password_hash, updated_at FROM admin_users WHERE email = ${email.toLowerCase()}`;
    const row = rows[0] as Parameters<NeonStore['mapUser']>[0] | undefined;
    return row ? this.mapUser(row) : null;
  }

  async findUserById(id: string): Promise<AdminRecord | null> {
    const rows = await this.sql`SELECT id, email, display_name, password_hash, updated_at FROM admin_users WHERE id = ${id}`;
    const row = rows[0] as Parameters<NeonStore['mapUser']>[0] | undefined;
    return row ? this.mapUser(row) : null;
  }

  async createUser(user: AdminRecord): Promise<void> {
    await this.sql`INSERT INTO admin_users (id, email, display_name, password_hash, updated_at) VALUES (${user.id}, ${user.email.toLowerCase()}, ${user.displayName}, ${user.passwordHash}, ${user.updatedAt}) ON CONFLICT (email) DO NOTHING`;
  }

  async updatePassword(id: string, passwordHash: string, updatedAt: string): Promise<void> {
    await this.sql`UPDATE admin_users SET password_hash = ${passwordHash}, updated_at = ${updatedAt} WHERE id = ${id}`;
  }

  async saveEmailLog(entry: EmailLogEntry): Promise<void> {
    await this.sql`INSERT INTO email_logs (id, kind, to_address, subject, status, preview, error, created_at) VALUES (${entry.id}, ${entry.kind}, ${entry.toAddress}, ${entry.subject}, ${entry.status}, ${entry.preview}, ${entry.error}, ${entry.createdAt})`;
  }

  async listEmailLogs(): Promise<EmailLogEntry[]> {
    const rows = await this.sql`SELECT id, kind, to_address, subject, status, preview, error, created_at FROM email_logs ORDER BY created_at DESC LIMIT 100`;
    return rows.map((row) => {
      const item = row as {
        id: string;
        kind: string;
        to_address: string;
        subject: string;
        status: EmailLogEntry['status'];
        preview: string;
        error: string;
        created_at: string;
      };
      return {
        id: item.id,
        kind: item.kind,
        toAddress: item.to_address,
        subject: item.subject,
        status: item.status,
        preview: item.preview,
        error: item.error || '',
        createdAt: item.created_at,
      };
    });
  }

  async saveReset(record: ResetRecord): Promise<void> {
    await this.sql`INSERT INTO password_resets (token_hash, user_id, expires_at, used_at) VALUES (${record.tokenHash}, ${record.userId}, ${record.expiresAt}, ${record.usedAt || null}) ON CONFLICT (token_hash) DO NOTHING`;
  }

  async takeReset(tokenHash: string, nowIso: string): Promise<ResetRecord | null> {
    const rows = await this.sql`UPDATE password_resets SET used_at = ${nowIso} WHERE token_hash = ${tokenHash} AND used_at IS NULL AND expires_at >= ${nowIso} RETURNING token_hash, user_id, expires_at, used_at`;
    const row = rows[0] as { token_hash: string; user_id: string; expires_at: string; used_at: string } | undefined;
    if (!row) return null;
    return { tokenHash: row.token_hash, userId: row.user_id, expiresAt: row.expires_at, usedAt: row.used_at };
  }
}

const stores = new Map<string, Store>();

export function createMemoryStore(): Store {
  return new MemoryStore();
}

export function getStore(env: AppEnv): Store {
  const key = env.databaseUrl ? `neon:${env.databaseUrl}` : 'memory';
  let store = stores.get(key);
  if (!store) {
    store = env.databaseUrl ? new NeonStore(env.databaseUrl) : new MemoryStore();
    stores.set(key, store);
  }
  return store;
}

export function resetStores(): void {
  stores.clear();
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app';
import { LOCAL_ADMIN_EMAIL, LOCAL_ADMIN_PASSWORD } from './auth';
import type { AppEnv } from './env';
import { createMemoryStore } from './store';

function testEnv(): AppEnv {
  return {
    databaseUrl: '',
    sessionSecret: 'test-secret',
    resendApiKey: '',
    emailFrom: '',
    notificationEmail: 'info@CruzElectricllc.com',
    appUrl: 'http://localhost:3000',
    adminEmail: '',
    adminPassword: '',
  };
}

test('CruzElectric admin edit and bid request use the Artisan workflows', async () => {
  const store = createMemoryStore();
  const app = createApp(testEnv(), store);
  const health = await (await app.request('http://localhost/api/health')).json() as { databaseMode: string; legalName?: string };
  assert.equal(health.databaseMode, 'local_preview_fallback');

  const boot = await (await app.request('http://localhost/api/public/bootstrap')).json() as { settings: { legalName: string; heroHeadline: string } };
  assert.equal(boot.settings.legalName, 'CruzElectric, LLC');

  const denied = await app.request('http://localhost/api/admin/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ heroHeadline: 'Nope' }),
  });
  assert.equal(denied.status, 401);

  const login = await (await app.request('http://localhost/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: LOCAL_ADMIN_EMAIL, password: LOCAL_ADMIN_PASSWORD }),
  })).json() as { token: string };
  const auth = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

  const saved = await app.request('http://localhost/api/admin/settings', {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ heroHeadline: 'Northern Virginia electrical work, confirmed live.' }),
  });
  assert.equal(saved.status, 200);
  const again = await (await app.request('http://localhost/api/public/bootstrap')).json() as { settings: { heroHeadline: string } };
  assert.equal(again.settings.heroHeadline, 'Northern Virginia electrical work, confirmed live.');

  const enquiry = await app.request('http://localhost/api/enquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      firstName: 'Luis',
      lastName: 'Ortega',
      email: 'luis@example.com',
      phone: '(202) 555-0148',
      street: '10 Wilson Blvd',
      city: 'Arlington',
      serviceCategory: 'Electrical',
      serviceRequested: 'Commercial lighting bid',
      preferredDate: '2026-12-20',
      message: 'Need a lighting bid for an occupied Arlington office.',
    }),
  });
  assert.equal(enquiry.status, 201);
  const body = await enquiry.json() as { emailDelivery: { customerStatus: string; artisanStatus: string }; acknowledgement: string };
  assert.equal(body.emailDelivery.customerStatus, 'logged_preview');
  assert.match(body.acknowledgement, /preview mode/i);

  const list = await (await app.request('http://localhost/api/admin/inquiries', { headers: auth })).json() as { enquiries: Array<{ email: string }> };
  assert.ok(list.enquiries.some((item) => item.email === 'luis@example.com'));
});

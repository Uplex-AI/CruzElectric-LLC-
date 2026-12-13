import type { EmailDeliveryStatus, EmailLogEntry, Enquiry, SiteSettings } from '../src/shared/types';
import type { AppEnv } from './env';
import type { Store } from './store';

export interface OutboundEmail {
  kind: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

export interface SendResult {
  status: EmailDeliveryStatus;
  error: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function paragraph(text: string): string {
  return `<p style="margin:0 0 12px;line-height:1.5">${escapeHtml(text)}</p>`;
}

export function renderEmail(subject: string, lines: string[]): { text: string; html: string } {
  return {
    text: [subject, '', ...lines].join('\n'),
    html: `<div style="font-family:Georgia,serif;color:#14181f;max-width:560px">${paragraph(subject)}${lines.map(paragraph).join('')}</div>`,
  };
}

const BIDS_EMAIL = 'bids@CruzElectricllc.com';

export function enquiryEmails(env: AppEnv, settings: SiteSettings, enquiry: Enquiry): OutboundEmail[] {
  const name = `${enquiry.firstName} ${enquiry.lastName}`;
  const estimating = /bid|estimat/i.test(`${enquiry.serviceRequested} ${enquiry.serviceCategory || ''}`);
  const customerLines = [
    `Hello ${name},`,
    'CruzElectric, LLC received your request. This note confirms that it is in the office. It is not a quote, and it is not a confirmed appointment.',
    enquiry.preferredDate
      ? `You asked about ${enquiry.preferredDate}. We will confirm any schedule by phone or email before a visit is booked.`
      : 'If we need a site visit, we will confirm the time with you before anyone is booked.',
    estimating
      ? `Estimating replies from ${BIDS_EMAIL}. You can also call ${settings.phoneDisplay}. Hablamos Español.`
      : `You can call ${settings.phoneDisplay} or email ${settings.email}. Hablamos Español.`,
    settings.legalName,
    settings.address,
  ];
  const customer = renderEmail('We received your request', customerLines);
  const internalTo = new Set<string>();
  const primary = env.notificationEmail || settings.email;
  if (primary) internalTo.add(primary);
  if (estimating) internalTo.add(BIDS_EMAIL);
  const internalLines = [
    'Website request',
    `Name: ${name}`,
    `Email: ${enquiry.email}`,
    `Phone: ${enquiry.phone}`,
    `Address: ${enquiry.address}`,
    `Service: ${enquiry.serviceRequested}`,
    enquiry.preferredDate ? `Preferred date (request only): ${enquiry.preferredDate}` : '',
    '',
    enquiry.message,
    '',
    `Review it in the admin panel: ${env.appUrl}/admin/inquiries`,
  ].filter((line) => line !== '');
  const internal = renderEmail(`[Request] ${name} — ${enquiry.serviceRequested}`, internalLines);
  return [
    {
      kind: 'customer-request',
      to: [enquiry.email],
      subject: 'CruzElectric received your request',
      ...customer,
      replyTo: estimating ? BIDS_EMAIL : settings.email,
    },
    {
      kind: 'internal-request',
      to: [...internalTo],
      subject: `[Request] ${name} — ${enquiry.serviceRequested}`,
      ...internal,
      replyTo: enquiry.email,
    },
  ];
}

export function resetEmail(env: AppEnv, settings: SiteSettings, to: string, token: string): OutboundEmail {
  const link = `${env.appUrl}/admin/reset?token=${encodeURIComponent(token)}`;
  const rendered = renderEmail('Reset your CruzElectric admin password', [
    'A password reset was requested for the CruzElectric website admin.',
    `Open this link within one hour: ${link}`,
    'If you did not ask for this, you can ignore the message. The link expires on its own.',
    settings.legalName,
  ]);
  return {
    kind: 'password-reset',
    to: [to],
    subject: 'Reset your CruzElectric admin password',
    ...rendered,
  };
}

export async function deliverEmail(env: AppEnv, store: Store, email: OutboundEmail): Promise<SendResult> {
  const preview = email.text.slice(0, 8000);
  const createdAt = new Date().toISOString();
  let status: EmailDeliveryStatus = 'logged_preview';
  let error = '';

  if (!env.resendApiKey || !env.emailFrom) {
    status = 'logged_preview';
    console.info(`[email:logged_preview] to=${email.to.join(', ')} subject=${email.subject}\n${preview}`);
  } else {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: env.emailFrom,
          to: email.to,
          subject: email.subject,
          html: email.html,
          text: email.text,
          reply_to: email.replyTo,
        }),
      });
      if (!response.ok) {
        status = 'failed';
        const body = (await response.json().catch(() => ({}))) as { message?: string };
        error = body.message || `Resend returned ${response.status}`;
      } else {
        status = 'sent';
      }
    } catch (cause) {
      status = 'failed';
      error = cause instanceof Error ? cause.message : 'Email request failed';
    }
  }

  const entry: EmailLogEntry = {
    id: crypto.randomUUID(),
    kind: email.kind,
    toAddress: email.to.join(', '),
    subject: email.subject,
    status,
    preview,
    error,
    createdAt,
  };
  await store.saveEmailLog(entry);
  return { status, error };
}

export function acknowledgement(customerStatus: EmailDeliveryStatus, phone: string): string {
  if (customerStatus === 'sent') {
    return 'Your request is in, and a confirmation email was sent. It is not a quote, and a preferred date is not a booked visit until the office confirms it.';
  }
  if (customerStatus === 'logged_preview') {
    return `Your request is saved. Email on this server is in preview mode, so it was logged for the office instead of delivered. Call ${phone} if you need a faster reply.`;
  }
  return `Your request is saved, but the confirmation email could not be sent. Please call ${phone}.`;
}

import nodemailer, { type Transporter } from 'nodemailer';

import { config } from './config.js';
import { logger } from './observability/logger.js';
import { sanitizeForLog } from '../shared/sanitize.js';

/**
 * Outbound mail (issue #103).
 *
 * SMTP is disabled by default: without `SMTP_URL` nothing is sent and the
 * caller gets `delivered: false` plus the one-time link to hand over. That
 * keeps a fresh self-hosted install working without a mail provider, and it is
 * the only path the smoke and visual suites exercise (they run with no SMTP).
 *
 * One transporter is created lazily and reused; `verify()` is not called at
 * boot so an unreachable mail server cannot stop the API from starting.
 */
let transporter: Transporter | null = null;

export function mailEnabled(): boolean {
  return Boolean(config.mail.smtpUrl);
}

/** Base URL used for links in mail and for the one-time invite link. */
export function appBaseUrl(): string {
  const base = config.mail.appBaseUrl ?? config.frontendOrigins[0];
  return (base ?? 'http://localhost:5173').replace(/\/+$/, '');
}

function getTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport(config.mail.smtpUrl as string);
  }
  return transporter;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Deliver one message. Never throws: a mail problem must not fail the database
 * mutation that triggered it, and the caller decides what to tell the user.
 */
export async function sendMail(
  message: MailMessage,
): Promise<{ delivered: boolean; error?: string }> {
  if (!mailEnabled()) return { delivered: false };
  try {
    await getTransporter().sendMail({
      from: config.mail.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
    return { delivered: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    // The address is the recipient we were explicitly given; the transport
    // error is sanitized because SMTP servers echo credentials back in it.
    logger.warn(
      { to: message.to, error: sanitizeForLog(error) },
      'mail delivery failed',
    );
    return { delivered: false, error };
  }
}

/** Test seam: drop the cached transporter after the configuration changes. */
export function resetMailTransport(): void {
  transporter = null;
}

import nodemailer from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';

export type MailDelivery = {
  mode: 'smtp' | 'log';
  delivered: boolean;
};

export async function sendInvitationEmail(input: {
  to: string;
  tenantName: string;
  acceptUrl: string;
}): Promise<MailDelivery> {
  const subject = `You're invited to ${input.tenantName}`;
  const text = [
    `You have been invited to ${input.tenantName}.`,
    `Accept the invitation: ${input.acceptUrl}`,
    'This link expires in 7 days.',
  ].join('\n');
  const from = env.SMTP_FROM ?? env.SMTP_USER ?? 'noreply@localhost';

  if (!env.SMTP_HOST) {
    const transport = nodemailer.createTransport({ jsonTransport: true });
    const info = await transport.sendMail({ from, to: input.to, subject, text });
    logger.info(
      { to: input.to, acceptUrl: input.acceptUrl, message: info.message },
      'Invitation email composed (set SMTP_HOST to deliver)'
    );
    return { mode: 'log', delivered: false };
  }

  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } : undefined,
  });

  try {
    await transport.sendMail({ from, to: input.to, subject, text });
    logger.info({ to: input.to }, 'Invitation email sent');
    return { mode: 'smtp', delivered: true };
  } catch (err) {
    logger.error({ err, to: input.to }, 'Invitation email failed');
    return { mode: 'smtp', delivered: false };
  }
}

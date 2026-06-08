import { prisma } from './prisma';
import { domainOf, displayNameParts } from './derive';
import { renderTemplate } from './personalize';
import { sendEmail } from './send';

const TICK_BATCH = 25;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function dueAtFromNow(waitDays: number, now: Date): Date {
  return new Date(now.getTime() + Math.max(0, waitDays) * MS_PER_DAY);
}

async function resolveContact(email: string): Promise<string> {
  const domain = domainOf(email);
  let prospect = domain ? await prisma.prospect.findFirst({ where: { domain } }) : null;
  if (!prospect) {
    prospect = await prisma.prospect.create({ data: { name: domain || email, domain: domain || null } });
  }
  const { firstName, lastName } = displayNameParts(email);
  const contact = await prisma.contact.upsert({
    where: { email },
    create: { email, prospectId: prospect.id, firstName, lastName },
    update: {},
  });
  return contact.id;
}

export async function enrollContact(
  sequenceId: string,
  contactId: string,
  now: Date = new Date(),
): Promise<{ enrollmentId: string; status: string }> {
  const sequence = await prisma.sequence.findUnique({
    where: { id: sequenceId },
    include: { steps: { orderBy: { order: 'asc' } } },
  });
  if (!sequence) throw new Error('sequence not found');
  if (sequence.steps.length === 0) throw new Error('sequence has no steps');

  const contact = await prisma.contact.findUnique({ where: { id: contactId } });
  if (!contact) throw new Error('contact not found');

  const suppressed = await prisma.suppression.findUnique({ where: { email: contact.email } });
  if (suppressed) throw new Error('recipient is suppressed');

  // Idempotent: one active enrollment per (sequence, contact).
  const existing = await prisma.sequenceEnrollment.findFirst({
    where: { sequenceId, contactId, status: 'ACTIVE' },
  });
  if (existing) return { enrollmentId: existing.id, status: existing.status };

  const enrollment = await prisma.sequenceEnrollment.create({
    data: { sequenceId, contactId, prospectId: contact.prospectId, status: 'ACTIVE', currentStep: 0 },
  });

  const first = sequence.steps[0];
  await prisma.scheduledSend.create({
    data: {
      enrollmentId: enrollment.id,
      stepOrder: first.order,
      dueAt: dueAtFromNow(first.waitDays, now),
      status: 'PENDING',
    },
  });

  return { enrollmentId: enrollment.id, status: enrollment.status };
}

export async function enrollByEmail(
  sequenceId: string,
  email: string,
  now: Date = new Date(),
): Promise<{ enrollmentId: string; status: string }> {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('invalid email');
  const contactId = await resolveContact(normalized);
  return enrollContact(sequenceId, contactId, now);
}

export async function tickSequences(
  now: Date = new Date(),
): Promise<{ sent: number; skipped: number; failed: number }> {
  const due = await prisma.scheduledSend.findMany({
    where: { status: 'PENDING', dueAt: { lte: now } },
    orderBy: { dueAt: 'asc' },
    take: TICK_BATCH,
    include: {
      enrollment: {
        include: {
          contact: true,
          sequence: { include: { steps: { orderBy: { order: 'asc' } } } },
        },
      },
    },
  });

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const send of due) {
    const enrollment = send.enrollment;

    if (enrollment.status !== 'ACTIVE') {
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'SKIPPED' } });
      skipped += 1;
      continue;
    }

    const suppressed = await prisma.suppression.findUnique({ where: { email: enrollment.contact.email } });
    if (suppressed) {
      await prisma.sequenceEnrollment.update({ where: { id: enrollment.id }, data: { status: 'STOPPED' } });
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'SKIPPED' } });
      skipped += 1;
      continue;
    }

    const steps = enrollment.sequence.steps;
    const step = steps.find((s) => s.order === send.stepOrder);
    if (!step) {
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'SKIPPED' } });
      skipped += 1;
      continue;
    }

    const vars = {
      firstName: enrollment.contact.firstName ?? '',
      lastName: enrollment.contact.lastName ?? '',
      email: enrollment.contact.email,
    };

    try {
      await sendEmail({
        accountId: enrollment.sequence.gmailAccountId,
        toEmail: enrollment.contact.email,
        subject: renderTemplate(step.subject, vars),
        html: renderTemplate(step.bodyHtml, vars),
        enrollmentId: enrollment.id,
      });
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'SENT' } });

      const next = steps.find((s) => s.order > step.order);
      if (next) {
        await prisma.scheduledSend.create({
          data: {
            enrollmentId: enrollment.id,
            stepOrder: next.order,
            dueAt: dueAtFromNow(next.waitDays, now),
            status: 'PENDING',
          },
        });
        await prisma.sequenceEnrollment.update({
          where: { id: enrollment.id },
          data: { currentStep: step.order },
        });
      } else {
        await prisma.sequenceEnrollment.update({
          where: { id: enrollment.id },
          data: { currentStep: step.order, status: 'COMPLETED' },
        });
      }
      sent += 1;
    } catch {
      await prisma.scheduledSend.update({ where: { id: send.id }, data: { status: 'FAILED' } });
      failed += 1;
    }
  }

  return { sent, skipped, failed };
}

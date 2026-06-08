export type Outcome = 'replied' | 'clicked' | 'opened' | 'delivered';

export function messageOutcome(events: { type: string }[]): Outcome {
  if (events.some((e) => e.type === 'REPLY')) return 'replied';
  if (events.some((e) => e.type === 'CLICK')) return 'clicked';
  if (events.some((e) => e.type === 'OPEN')) return 'opened';
  return 'delivered';
}

export type Funnel = {
  sent: number;
  opened: number;
  clicked: number;
  replied: number;
  openRate: number;
  clickRate: number;
  replyRate: number;
};

function pct(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

export function summarizeFunnel(messages: { events: { type: string }[] }[]): Funnel {
  const sent = messages.length;
  let opened = 0;
  let clicked = 0;
  let replied = 0;
  for (const m of messages) {
    if (m.events.some((e) => e.type === 'OPEN')) opened += 1;
    if (m.events.some((e) => e.type === 'CLICK')) clicked += 1;
    if (m.events.some((e) => e.type === 'REPLY')) replied += 1;
  }
  return {
    sent,
    opened,
    clicked,
    replied,
    openRate: pct(opened, sent),
    clickRate: pct(clicked, sent),
    replyRate: pct(replied, sent),
  };
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Check,
  Mail,
  Heart,
  Lock,
  Shield,
  Headphones,
  Zap,
  Phone,
  PlayCircle,
  FileText,
  Quote,
} from 'lucide-react';
import { SpeedInsights } from '@vercel/speed-insights/react';

/* Sales deck v2 — customer-facing. Arryve (company) presents Arvy (product),
   an AI phone agent for hotels. Optimized for demo conversion: money, missed
   bookings, staff relief, safe trial. NOT an investor deck.

   Placeholders that need real data before sending to a customer are marked
   on-slide with the <Tag>PLACEHOLDER</Tag> / footnote treatment AND with
   `PLACEHOLDER:` code comments. Do NOT ship with these unfilled. */

/* Same Google appointment schedule used by the landing page's "Book a
   Demo" CTA. Override via VITE_BOOK_DEMO_URL env var if needed. */
const DEFAULT_BOOK_DEMO_URL = 'https://calendar.app.google/eo9uCycR6vUZLAau8';
const BOOK_DEMO_URL = import.meta.env.VITE_BOOK_DEMO_URL || DEFAULT_BOOK_DEMO_URL;

const MAIN_SLIDES = 10;

export default function PitchDeckSalesV2() {
  const [current, setCurrent] = useState(0);
  const [isPrintMode, setIsPrintMode] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  const next = useCallback(
    () => setCurrent((c) => Math.min(c + 1, MAIN_SLIDES - 1)),
    [],
  );
  const prev = useCallback(() => setCurrent((c) => Math.max(c - 1, 0)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        prev();
      } else if (e.key === 'Home') {
        setCurrent(0);
      } else if (e.key === 'End') {
        setCurrent(MAIN_SLIDES - 1);
      } else if (e.key === 's' || e.key === 'S') {
        setShowNotes((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev]);

  useEffect(() => {
    const enablePrintMode = () => setIsPrintMode(true);
    const disablePrintMode = () => setIsPrintMode(false);
    window.addEventListener('beforeprint', enablePrintMode);
    window.addEventListener('afterprint', disablePrintMode);
    return () => {
      window.removeEventListener('beforeprint', enablePrintMode);
      window.removeEventListener('afterprint', disablePrintMode);
    };
  }, []);

  const slides = [
    SlideHook,
    SlideProblem,
    SlideSolution,
    SlideHowItWorks,
    SlideCallExamples,
    SlideROI,
    SlidePricing,
    SlideTrialIntegrations,
    SlideSafety,
    SlideCTA,
  ];

  /* Speaker / sales notes — how to pitch each slide in 20–30 seconds. */
  const NOTES = [
    'HOOK (20s): "Your phones ring all day. Every call you miss is a room someone else sells." One line: Arryve is us; Arvy is the AI that picks up. Don’t explain features yet — sell the lost-money idea.',
    'PROBLEM (25s): Walk the three numbers, then say "these are industry/illustrative figures — on our call we’ll plug in YOUR call volume." Honesty here builds trust for the ROI slide.',
    'SOLUTION (20s): Arvy does three things — answers every call, books into your PMS live, escalates to your team with context. Offer the 60-sec demo: "want to hear it?"',
    'HOW IT WORKS (20s): Kill the #1 objection — effort. "It’s one phone-line change. No hardware, no app for your staff. Forward your line, you’re live in 5 days."',
    'CALL EXAMPLES (30s): Pick the one that fits the prospect (independent = new booking; busy = escalation). Read the Arvy line out loud — it sells the realism.',
    'ROI (30s): This is the close-maker. "Here’s the math — your numbers go here. Even conservatively, Arvy pays for itself at ~10 recovered bookings a month." Make them do the arithmetic with you.',
    'PRICING (20s): Simple, one number: $1,799/mo, 30 days free. Immediately tie back: "remember — ~10 bookings and it’s paid for."',
    'TRIAL + INTEGRATIONS (25s): "Live in 5 days. We connect to your booking system — confirm yours on the call." Be honest about setup method; don’t over-promise depth.',
    'SAFETY (25s): For the cautious operator. Human fallback, full transcripts, you control escalation, SOC 2 in progress. "You stay in control; Arvy never goes rogue."',
    'CTA (20s): One ask: "Give me 30 minutes and we’ll run Arvy on your own property’s calls in a live sim." Book on the spot if you can.',
  ];

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    const SWIPE_THRESHOLD = 60;
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) next();
      else prev();
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  return (
    <div
      className="relative h-full w-full font-sans antialiased text-forest-950 bg-ivory-50 overflow-hidden"
      style={{ touchAction: 'pan-y' }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {slides.map((SlideComponent, i) => {
        const active = i === current;
        const shouldRender = isPrintMode || active;
        return (
          <div
            key={i}
            className="deck-slide absolute inset-0"
            style={{
              display: shouldRender ? 'block' : 'none',
              opacity: active ? 1 : 0,
              pointerEvents: active ? 'auto' : 'none',
              transition: isPrintMode ? undefined : 'opacity 280ms ease',
              WebkitOverflowScrolling: 'touch',
            }}
            aria-hidden={!active}
          >
            {shouldRender ? <SlideComponent /> : null}
          </div>
        );
      })}

      <DeckChrome
        current={current}
        total={MAIN_SLIDES}
        onJump={setCurrent}
        onPrev={prev}
        onNext={next}
        showNotes={showNotes}
        onToggleNotes={() => setShowNotes((v) => !v)}
      />

      {showNotes && (
        <div className="deck-chrome fixed bottom-20 left-1/2 -translate-x-1/2 z-40 w-[min(880px,92vw)] rounded-2xl bg-forest-950 text-ivory-50 px-6 py-4 shadow-[0_30px_80px_-30px_rgba(3,36,30,0.6)]">
          <div className="text-[10px] uppercase tracking-[0.24em] text-acid-400 font-semibold mb-1.5">
            Sales note · slide {current + 1}
          </div>
          <p className="text-[13px] leading-[1.55] text-ivory-100/90">
            {NOTES[current]}
          </p>
        </div>
      )}

      <SpeedInsights />
    </div>
  );
}

function DeckChrome({
  current,
  total,
  onJump,
  onPrev,
  onNext,
  showNotes,
  onToggleNotes,
}: {
  current: number;
  total: number;
  onJump: (i: number) => void;
  onPrev: () => void;
  onNext: () => void;
  showNotes: boolean;
  onToggleNotes: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onPrev}
        disabled={current === 0}
        className="deck-chrome fixed left-4 top-1/2 -translate-y-1/2 z-40 p-3 rounded-full bg-forest-950/10 hover:bg-forest-950/20 disabled:opacity-0 disabled:pointer-events-none transition backdrop-blur-sm"
        aria-label="Previous slide"
      >
        <ArrowLeft className="w-4 h-4 text-forest-950" />
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={current === total - 1}
        className="deck-chrome fixed right-4 top-1/2 -translate-y-1/2 z-40 p-3 rounded-full bg-forest-950/10 hover:bg-forest-950/20 disabled:opacity-0 disabled:pointer-events-none transition backdrop-blur-sm"
        aria-label="Next slide"
      >
        <ArrowRight className="w-4 h-4 text-forest-950" />
      </button>

      <div className="deck-chrome fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-ivory-50/90 backdrop-blur-md border border-forest-950/10 rounded-full px-4 py-2">
        <button
          type="button"
          onClick={onToggleNotes}
          className={`text-[10px] uppercase tracking-[0.18em] font-semibold rounded-full px-2.5 py-1 transition ${
            showNotes
              ? 'bg-forest-950 text-ivory-50'
              : 'text-forest-950/55 hover:text-forest-950 hover:bg-forest-950/[0.06]'
          }`}
          aria-label="Toggle sales notes (S)"
          title="Toggle sales notes — press S"
        >
          Notes
        </button>
        <span className="hidden sm:inline-block w-px h-4 bg-forest-950/15" />
        <span className="text-[10px] uppercase tracking-[0.22em] text-forest-950/60 font-medium tabular-nums">
          {String(current + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
        </span>
        <span className="hidden sm:inline-block w-px h-4 bg-forest-950/15" />
        <div className="hidden sm:flex items-center gap-1">
          {Array.from({ length: total }).map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onJump(i)}
              className={`h-1.5 rounded-full transition-all ${
                i === current ? 'w-5 bg-forest-900' : 'w-1.5 bg-forest-950/25 hover:bg-forest-950/45'
              }`}
              aria-label={`Go to slide ${i + 1}`}
            />
          ))}
        </div>
      </div>
    </>
  );
}

/* ─── Shared primitives (mirrors the v1 deck design system) ──────────── */

function Slide({
  tone = 'light',
  children,
}: {
  tone?: 'light' | 'dark' | 'warm' | 'white';
  children: React.ReactNode;
}) {
  const bg = {
    light: 'bg-ivory-50 text-forest-950',
    dark: 'bg-forest-950 text-ivory-50',
    warm: 'bg-ivory-100 text-forest-950',
    white: 'bg-white text-forest-950',
  }[tone];

  return (
    <section className={`${bg} h-full w-full flex items-start md:items-center overflow-y-auto md:overflow-hidden`}>
      <div className="max-w-7xl mx-auto w-full px-6 md:px-20 py-10 md:py-16 pb-28 md:pb-16">{children}</div>
    </section>
  );
}

function Eyebrow({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  const color = dark ? 'text-ivory-100/70' : 'text-forest-950/60';
  const line = dark ? 'bg-ivory-100/50' : 'bg-forest-950/40';
  return (
    <div className={`inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.24em] font-medium ${color} mb-8`}>
      <span className={`h-px w-8 ${line}`} />
      {children}
    </div>
  );
}

function SlideNumber({ n, dark = false }: { n: number; dark?: boolean }) {
  const color = dark ? 'text-ivory-100/45' : 'text-forest-950/35';
  return (
    <div className={`absolute top-8 right-10 text-[10px] uppercase tracking-[0.28em] ${color} font-mono tabular-nums`}>
      {String(n).padStart(2, '0')} / {String(MAIN_SLIDES).padStart(2, '0')}
    </div>
  );
}

function Highlight({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  const bg = dark ? 'rgba(242, 198, 44, 0.35)' : 'rgba(242, 198, 44, 0.45)';
  return (
    <span
      className="px-0.5"
      style={{
        backgroundImage: `linear-gradient(to bottom, transparent 58%, ${bg} 58%)`,
      }}
    >
      {children}
    </span>
  );
}

/* Clearly-labeled placeholder chip — visually unmistakable as "not final".
   Anything wrapped/tagged with this MUST be replaced with verified data
   before the deck goes to a customer. */
function Tag({ children = 'Placeholder' }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-amber-500/70 bg-amber-400/10 px-2 py-0.5 text-[9px] uppercase tracking-[0.18em] font-semibold text-amber-700 align-middle">
      {children}
    </span>
  );
}

function BrandLogo({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center px-2.5 py-1.5 rounded-md bg-white text-forest-950 font-serif text-[13px] tracking-tight border border-forest-950/10">
      {name}
    </span>
  );
}

function ArryveMark({ className = 'h-8', invert = false }: { className?: string; invert?: boolean }) {
  return (
    <img
      src="/arryve-logo.svg"
      alt="Arryve"
      className={`${className} ${invert ? 'brightness-0 invert' : ''}`}
    />
  );
}

/* ─── Slide 01 — Hook (+ Arryve/Arvy naming) ─────────────────────────── */

function SlideHook() {
  return (
    <section className="film-grain relative h-full w-full bg-forest-950 text-ivory-50 flex items-start md:items-center overflow-y-auto md:overflow-hidden">
      <div className="warm-wash absolute inset-0 z-[1] opacity-50" />
      <div className="relative z-[3] max-w-6xl mx-auto w-full px-6 md:px-20 py-10 md:py-0 pb-28 md:pb-0">
        <SlideNumber n={1} dark />
        <Eyebrow dark>Arryve presents Arvy · for hotel operators</Eyebrow>

        <ArryveMark className="h-14 md:h-16 mb-10" invert />

        <h1 className="font-serif text-[56px] md:text-[88px] lg:text-[100px] font-normal tracking-[-0.03em] leading-[0.96] text-ivory-50 max-w-[15ch] mb-6">
          Answer <em className="italic font-light">every</em> guest call.
        </h1>
        <p className="font-serif text-[22px] md:text-[30px] font-light italic text-ivory-100/85 max-w-[32ch] leading-[1.25] mb-8 text-pretty">
          <Highlight dark>Arvy</Highlight> is the AI phone agent that answers your hotel's line 24/7 — and books the room while the guest is still on the call.
        </p>

        <p className="text-[13px] text-ivory-100/60 mb-12 max-w-[44ch] leading-[1.6]">
          <span className="text-ivory-50/90 font-medium">Arryve</span> is the company.{' '}
          <span className="text-ivory-50/90 font-medium">Arvy</span> is the product — the voice your guests hear.
        </p>

        <div className="flex flex-wrap items-center gap-3 text-[11px] uppercase tracking-[0.24em] text-ivory-100/70 font-medium">
          {['Live in 5 days', '30-day free trial', 'Cancel anytime'].map((b) => (
            <span
              key={b}
              className="inline-flex items-center gap-2 rounded-full border border-ivory-100/25 bg-ivory-50/[0.06] px-3 py-1.5"
            >
              <Check className="w-3 h-3 text-acid-400" /> {b}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Slide 02 — Problem (with source/assumption footnotes) ──────────── */

function SlideProblem() {
  const stats = [
    {
      big: <>1 <span className="italic font-light text-forest-950/75">in</span> 3</>,
      label: 'calls go unanswered',
      body: 'Front desk is with a guest, it’s after hours, or the line is busy. The caller doesn’t leave a voicemail — they book elsewhere.',
      mark: '†',
    },
    {
      big: <>$12<span className="italic font-light text-forest-950/75 text-[0.6em] align-top ml-1">k</span></>,
      label: 'revenue lost / month',
      body: 'Illustrative for a small or mid-sized property. We replace this with your real call volume on the demo.',
      mark: '‡',
    },
    {
      big: <>2.5<span className="italic font-light text-forest-950/75 text-[0.5em] align-baseline ml-2">hrs</span></>,
      label: 'staff time / day on FAQs',
      body: 'Parking, breakfast, check-in, pets — the same questions, over and over, pulling staff off in-house guests.',
      mark: '†',
    },
  ];

  return (
    <Slide tone="light">
      <div className="relative">
        <SlideNumber n={2} />
        <Eyebrow>The cost of a missed call</Eyebrow>
        <h2 className="font-serif text-[44px] md:text-[62px] font-normal tracking-[-0.025em] leading-[1.02] text-forest-950 max-w-[22ch] mb-12 text-balance">
          Every missed call is a booking <em className="italic font-light">someone else takes.</em>
        </h2>

        <div className="grid md:grid-cols-3 gap-10 md:gap-14">
          {stats.map((s, i) => (
            <div key={i} className="border-t-2 border-forest-950/20 pt-6">
              <div className="font-serif text-[60px] md:text-[78px] font-normal tracking-[-0.035em] leading-[0.9] text-forest-950 mb-3">
                {s.big}
                <sup className="text-[0.28em] align-super text-forest-950/45 ml-1">{s.mark}</sup>
              </div>
              <div className="text-[11px] uppercase tracking-[0.22em] text-forest-950/75 font-semibold mb-3">
                {s.label}
              </div>
              <p className="text-sm md:text-[15px] text-forest-950/70 leading-[1.6] text-pretty">{s.body}</p>
            </div>
          ))}
        </div>

        {/* PLACEHOLDER: replace with a verified source / your own assumption basis before sending. */}
        <div className="mt-12 pt-5 border-t border-forest-950/10 flex items-start gap-3 text-[12px] text-forest-950/55 leading-[1.6] max-w-[80ch]">
          <Tag>Verify</Tag>
          <p>
            <span className="font-mono">†</span> Industry estimate — replace with a cited source. {' '}
            <span className="font-mono">‡</span> Illustrative assumption, not measured — we recalculate live with your numbers on slide 6.
          </p>
        </div>
      </div>
    </Slide>
  );
}

/* ─── Slide 03 — Solution (+ demo placeholder) ───────────────────────── */

function SlideSolution() {
  return (
    <Slide tone="warm">
      <div className="relative grid md:grid-cols-[1.1fr_1fr] gap-12 md:gap-16 items-center">
        <SlideNumber n={3} />
        <div>
          <Eyebrow>The fix, in one sentence</Eyebrow>
          <h2 className="font-serif text-[44px] md:text-[64px] font-normal tracking-[-0.03em] leading-[1.0] text-forest-950 mb-6 text-balance">
            Meet <em className="italic font-light">Arvy.</em>
          </h2>
          <p className="font-serif text-[20px] md:text-[26px] text-forest-950/85 leading-[1.25] max-w-[26ch] text-pretty mb-8">
            Your <Highlight>24/7 front desk voice</Highlight>.
          </p>
          <ul className="space-y-3.5 text-[15px] md:text-base text-forest-950/85 leading-[1.5]">
            {[
              <><strong className="font-medium">Answers</strong> every call, day or night, in your hotel's voice</>,
              <><strong className="font-medium">Books</strong> the room live — written straight into your booking system</>,
              <><strong className="font-medium">Escalates</strong> to your team when a human is needed, with the note already written</>,
            ].map((line, i) => (
              <li key={i} className="flex items-start gap-3">
                <Check className="w-4 h-4 text-forest-900 mt-1 flex-shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* PLACEHOLDER: wire to a real 60-sec demo recording / QR before sending. */}
        <div className="rounded-3xl bg-white border border-dashed border-forest-950/25 p-8 text-center">
          <div className="mx-auto mb-5 h-16 w-16 rounded-full bg-forest-950 text-ivory-50 grid place-items-center">
            <PlayCircle className="w-8 h-8" />
          </div>
          <div className="font-serif text-[22px] text-forest-950 mb-2">Hear Arvy take a call</div>
          <p className="text-[13px] text-forest-950/60 leading-[1.55] mb-4 max-w-[34ch] mx-auto">
            60 seconds: a real booking, captured start to finish.
          </p>
          <Tag>Add demo audio / QR link</Tag>
        </div>
      </div>
    </Slide>
  );
}

/* ─── Slide 04 — How it works ────────────────────────────────────────── */

function SlideHowItWorks() {
  const steps = [
    {
      title: 'Forward your line',
      body: 'Point your existing hotel number at Arvy. No new hardware, no app for your team.',
    },
    {
      title: 'Arvy answers, 24/7',
      body: 'Every call, in your hotel’s voice. Books rooms and answers the questions guests actually ask.',
    },
    {
      title: 'It lands in your PMS',
      body: 'Bookings written straight to your booking system; anything needing a person is transferred with context.',
    },
  ];

  return (
    <Slide tone="white">
      <div className="relative">
        <SlideNumber n={4} />
        <Eyebrow>How it works</Eyebrow>
        <h2 className="font-serif text-[44px] md:text-[62px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[20ch] mb-12 text-balance">
          It's <Highlight>one phone-line change</Highlight>.
        </h2>

        <div className="grid md:grid-cols-3 gap-5">
          {steps.map((s, i) => (
            <div key={s.title} className="relative rounded-2xl bg-ivory-50 border border-forest-950/10 p-7">
              <div className="flex items-center justify-between mb-5">
                <div className="h-9 w-9 rounded-full bg-forest-950 text-ivory-50 grid place-items-center font-mono text-[13px] tabular-nums">
                  {String(i + 1).padStart(2, '0')}
                </div>
                {i < steps.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-forest-950/30 hidden md:block" />
                )}
              </div>
              <h3 className="font-serif text-[22px] md:text-[24px] font-normal leading-[1.2] text-forest-950 mb-3 text-pretty">
                {s.title}
              </h3>
              <p className="text-[13px] md:text-[14px] text-forest-950/70 leading-[1.55] text-pretty">
                {s.body}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-12 pt-6 border-t border-forest-950/10 text-[15px] md:text-[17px] text-forest-950 italic font-serif font-light max-w-[52ch] text-pretty">
          <Highlight>If you can forward your phone line, you can run Arvy.</Highlight>
        </div>
      </div>
    </Slide>
  );
}

/* ─── Slide 05 — Real call examples ──────────────────────────────────── */

function SlideCallExamples() {
  const scenarios = [
    {
      n: '01',
      label: 'New booking',
      transcript: [
        { who: 'Guest', text: 'Do you have a king for two nights this Friday?' },
        {
          who: 'Arvy',
          text: 'We do — a King Deluxe at $189/night, breakfast included. Two nights is $378 plus tax. Shall I book it under your name?',
        },
      ],
      outcome: 'Booked · synced to PMS',
      meta: '0:48',
    },
    {
      n: '02',
      label: 'Returning guest',
      transcript: [
        { who: 'Guest', text: 'Hi, it’s Daniel Reyes — same suite as last month?' },
        {
          who: 'Arvy',
          text: 'Welcome back, Mr. Reyes. The Corner Suite, high floor, late checkout noted. Same card on file — confirm for the 14th?',
        },
      ],
      outcome: 'Confirmed · no transfer',
      meta: '0:31',
    },
    {
      n: '03',
      label: 'Escalation',
      transcript: [
        { who: 'Guest', text: 'I was double-charged for the resort fee on my last stay.' },
        {
          who: 'Arvy',
          text: 'I’m sorry about that — billing disputes go straight to our team. I’ve logged the details and I’m transferring you now.',
        },
      ],
      outcome: 'To front desk · note written',
      meta: '0:19',
    },
  ];

  return (
    <Slide tone="light">
      <div className="relative">
        <SlideNumber n={5} />
        <Eyebrow>Real calls, start to finish</Eyebrow>
        <h2 className="font-serif text-[42px] md:text-[58px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[22ch] mb-10 text-balance">
          Three kinds of calls. <em className="italic font-light">One steady voice.</em>
        </h2>

        <div className="grid md:grid-cols-3 gap-5">
          {scenarios.map((s) => (
            <div
              key={s.n}
              className="rounded-3xl border border-forest-950/10 bg-white p-6 shadow-[0_30px_80px_-40px_rgba(3,36,30,0.18)] flex flex-col"
            >
              <div className="flex items-center gap-2.5 mb-5 text-[11px] uppercase tracking-[0.2em] font-medium text-forest-950/65">
                <span className="font-mono tabular-nums">{s.n}</span>
                <span>{s.label}</span>
              </div>
              <div className="space-y-3.5 mb-6">
                {s.transcript.map((t, j) => (
                  <div key={j}>
                    <div className="text-[10px] uppercase tracking-[0.22em] text-forest-950/50 font-medium mb-1">
                      {t.who}
                    </div>
                    <p className="text-[13.5px] text-forest-950/90 leading-[1.5] text-pretty">{t.text}</p>
                  </div>
                ))}
              </div>
              <div className="mt-auto flex items-center justify-between">
                <div className="inline-flex items-center gap-2 rounded-full bg-forest-950 text-ivory-50 px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] font-medium">
                  <Check className="w-3 h-3" />
                  {s.outcome}
                </div>
                <div className="text-[11px] text-forest-950/55 tabular-nums">{s.meta}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Slide>
  );
}

/* ─── Slide 06 — ROI / payback (NEW) ─────────────────────────────────── */

function SlideROI() {
  /* PLACEHOLDER inputs — illustrative only. Replace with the prospect's
     real numbers live on the demo. Do not present as measured fact. */
  const missedCallsPerMonth = 200; // assumption
  const conversion = 0.25; // assumption — recovered calls that become bookings
  const avgBookingValue = 180; // assumption — property's ADR × nights
  const recovered = missedCallsPerMonth * conversion * avgBookingValue;
  const monthly = 1799;
  const breakevenBookings = Math.ceil(monthly / avgBookingValue);

  return (
    <Slide tone="warm">
      <div className="relative">
        <SlideNumber n={6} />
        <Eyebrow>Will it pay for itself?</Eyebrow>
        <h2 className="font-serif text-[42px] md:text-[58px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[22ch] mb-8 text-balance">
          The math, <em className="italic font-light">before you decide.</em>
        </h2>

        <div className="rounded-3xl bg-white border border-forest-950/10 p-7 md:p-9 shadow-[0_30px_80px_-40px_rgba(3,36,30,0.2)] max-w-5xl">
          <div className="text-[12px] uppercase tracking-[0.2em] text-forest-950/55 font-medium mb-5">
            Missed calls / mo &nbsp;×&nbsp; booking rate &nbsp;×&nbsp; avg booking value &nbsp;=&nbsp; recovered revenue
          </div>

          <div className="grid md:grid-cols-4 gap-4 mb-7">
            {[
              { v: missedCallsPerMonth.toString(), l: 'missed calls / mo' },
              { v: `${Math.round(conversion * 100)}%`, l: 'become bookings' },
              { v: `$${avgBookingValue}`, l: 'avg booking value' },
              { v: `$${recovered.toLocaleString()}`, l: 'recovered / mo', hot: true },
            ].map((c) => (
              <div
                key={c.l}
                className={`rounded-2xl p-5 ${c.hot ? 'bg-forest-950 text-ivory-50' : 'bg-ivory-50 border border-forest-950/10'}`}
              >
                <div
                  className={`font-serif text-[34px] md:text-[40px] leading-none tabular-nums mb-2 ${c.hot ? 'text-ivory-50' : 'text-forest-950'}`}
                >
                  {c.hot ? <Highlight dark>{c.v}</Highlight> : c.v}
                </div>
                <div
                  className={`text-[11px] uppercase tracking-[0.16em] font-medium ${c.hot ? 'text-ivory-100/70' : 'text-forest-950/55'}`}
                >
                  {c.l}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-5 border-t border-forest-950/10 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <Zap className="w-4 h-4 text-forest-900 self-center" />
            <span className="font-serif text-[19px] md:text-[22px] text-forest-950">
              Breakeven: Arvy pays for itself at{' '}
              <Highlight>~{breakevenBookings} recovered bookings / month</Highlight>
            </span>
            <span className="text-[13px] text-forest-950/55">
              (${monthly.toLocaleString()}/mo ÷ ${avgBookingValue} avg booking)
            </span>
          </div>
        </div>

        {/* PLACEHOLDER: these are assumptions, not customer data. */}
        <div className="mt-5 flex items-start gap-3 text-[12px] text-forest-950/55 leading-[1.6] max-w-[80ch]">
          <Tag>Assumptions</Tag>
          <p>
            Every number above is an illustrative placeholder, not a measured result. We rebuild this
            with the property's real call volume and ADR on the demo call.
          </p>
        </div>
      </div>
    </Slide>
  );
}

/* ─── Slide 07 — Pricing (paired with ROI framing) ───────────────────── */

function SlidePricing() {
  const rows = [
    { label: 'Free trial', value: '30 days · $0', note: 'No card. Cancel anytime.' },
    { label: 'Monthly', value: '$1,799 / mo', note: 'After the trial, per property' },
    { label: 'Annual', value: '$17,990 / yr', note: '2 months free' },
    { label: 'Overage', value: '$1.25 / call', note: 'Beyond 2,000 calls / month' },
  ];
  const included = [
    'Unlimited 24/7 call answering (to 2,000 calls/mo)',
    'Live booking into your PMS',
    'Custom knowledge base for your property',
    'Call transcripts + escalation rules',
    'Dedicated onboarding',
  ];

  return (
    <Slide tone="light">
      <div className="relative">
        <SlideNumber n={7} />
        <Eyebrow>Simple pricing</Eyebrow>
        <h2 className="font-serif text-[44px] md:text-[60px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[20ch] mb-10 text-balance">
          One plan, <em className="italic font-light">per property.</em>
        </h2>

        <div className="grid md:grid-cols-[1fr_1fr] gap-8 items-start">
          <div className="rounded-3xl bg-white border border-forest-950/10 overflow-hidden shadow-[0_30px_80px_-40px_rgba(3,36,30,0.18)]">
            {rows.map((r, i) => (
              <div
                key={r.label}
                className={`px-6 py-4 ${i < rows.length - 1 ? 'border-b border-ivory-200' : ''}`}
              >
                <div className="flex items-baseline justify-between gap-4 mb-0.5">
                  <div className="text-[11px] uppercase tracking-[0.22em] text-forest-950/60 font-medium">
                    {r.label}
                  </div>
                  <div className="font-serif text-[18px] md:text-[22px] text-forest-950 tabular-nums text-right">
                    {r.value}
                  </div>
                </div>
                <div className="text-[12px] text-forest-950/55">{r.note}</div>
              </div>
            ))}
          </div>

          <div>
            <div className="text-[11px] uppercase tracking-[0.22em] text-forest-950/60 font-medium mb-4">
              Everything included
            </div>
            <ul className="space-y-2.5 mb-6">
              {included.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[14px] text-forest-950/85 leading-[1.5]">
                  <Check className="w-4 h-4 text-forest-900 mt-0.5 flex-shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="rounded-2xl bg-forest-950 text-ivory-50 p-5">
              <p className="font-serif text-[16px] md:text-[18px] font-light leading-[1.35] text-pretty">
                Recover <Highlight dark>~10 bookings a month</Highlight> and Arvy has already paid for itself.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Slide>
  );
}

/* ─── Slide 08 — Trial + integrations ────────────────────────────────── */

function SlideTrialIntegrations() {
  /* PLACEHOLDER: confirm the true connection method per system before
     sending. Listing a name here is NOT a claim of deep certified
     integration — frame as "connection confirmed at onboarding". */
  const systems = ['HotelKey', 'Opera', 'Cloudbeds', 'Mews', 'Twilio', 'Stayntouch'];
  const tiers = [
    {
      title: 'Direct connection',
      body: 'For supported booking systems, Arvy reads availability and writes bookings via API.',
    },
    {
      title: 'Concierge setup',
      body: 'During the trial we configure and connect Arvy to your stack for you — no engineering on your side.',
    },
    {
      title: 'Custom integration',
      body: 'Running something niche? We scope a custom connector before your trial starts.',
    },
  ];

  return (
    <Slide tone="warm">
      <div className="relative">
        <SlideNumber n={8} />
        <Eyebrow>Trial &amp; integrations</Eyebrow>
        <h2 className="font-serif text-[42px] md:text-[58px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[20ch] mb-8 text-balance">
          Live on your line <em className="italic font-light">in 5 days.</em>
        </h2>

        <div className="mb-8">
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-forest-950/60 font-medium mb-4">
            Works with your booking system <Tag>Verify per system</Tag>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {systems.map((s) => (
              <BrandLogo key={s} name={s} />
            ))}
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {tiers.map((t, i) => (
            <div key={t.title} className="rounded-2xl bg-white border border-forest-950/10 p-6">
              <div className="font-mono text-[11px] text-forest-900 font-semibold tracking-wider mb-3">
                {String(i + 1).padStart(2, '0')}
              </div>
              <h3 className="font-serif text-[19px] md:text-[20px] font-normal leading-[1.2] text-forest-950 mb-2">
                {t.title}
              </h3>
              <p className="text-[13px] text-forest-950/70 leading-[1.5] text-pretty">{t.body}</p>
            </div>
          ))}
        </div>

        {/* PLACEHOLDER: integration depth/method per PMS must be verified. */}
        <p className="mt-6 text-[12px] text-forest-950/55 italic max-w-[78ch]">
          Logos indicate systems we connect with; the exact method (API / concierge / custom) is
          confirmed for your property at onboarding. Replace with verified per-system detail before sending.
        </p>
      </div>
    </Slide>
  );
}

/* ─── Slide 09 — Safety + control ────────────────────────────────────── */

function SlideSafety() {
  const items = [
    {
      icon: Headphones,
      title: 'Human fallback, always',
      body: 'You set the escalation rules. Anything Arvy shouldn’t handle goes to your team with the call context attached.',
    },
    {
      icon: FileText,
      title: 'Every call on record',
      body: 'Full transcripts of every conversation, searchable and exportable — you own the data.',
    },
    {
      icon: Lock,
      title: 'Payments & data',
      body: <>Card handling / PCI policy <Tag>Confirm</Tag> · data retention <Tag>Set policy</Tag> · PMS permission scope <Tag>Define</Tag></>,
    },
    {
      icon: Shield,
      title: 'Compliance',
      body: 'SOC 2 Type I in progress. Stated plainly, not buried — we’ll share status and roadmap on request.',
    },
  ];

  return (
    <Slide tone="light">
      <div className="relative">
        <SlideNumber n={9} />
        <Eyebrow>Safe to put in front of guests</Eyebrow>
        <h2 className="font-serif text-[42px] md:text-[58px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[22ch] mb-10 text-balance">
          You stay <em className="italic font-light">in control.</em>
        </h2>

        <div className="grid md:grid-cols-2 gap-5">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <div key={it.title} className="rounded-2xl bg-white border border-forest-950/10 p-6 flex items-start gap-4">
                <div className="h-10 w-10 rounded-full bg-forest-950/[0.05] border border-forest-950/10 grid place-items-center flex-shrink-0">
                  <Icon className="w-5 h-5 text-forest-900" />
                </div>
                <div>
                  <h3 className="font-serif text-[19px] md:text-[21px] font-normal leading-[1.2] text-forest-950 mb-1.5">
                    {it.title}
                  </h3>
                  <p className="text-[13px] md:text-[14px] text-forest-950/70 leading-[1.55] text-pretty">
                    {it.body}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-6 text-[12px] text-forest-950/55 italic">
          Items tagged <Tag>Confirm</Tag> / <Tag>Set policy</Tag> / <Tag>Define</Tag> need a verified
          answer from the team before this deck goes to a customer.
        </p>
      </div>
    </Slide>
  );
}

/* ─── Slide 10 — CTA (+ proof placeholder) ───────────────────────────── */

function SlideCTA() {
  return (
    <section className="film-grain relative h-full w-full bg-forest-950 text-ivory-50 flex items-start md:items-center overflow-y-auto md:overflow-hidden">
      <div className="warm-wash absolute inset-0 z-[1] opacity-50" />
      <div className="relative z-[3] max-w-6xl mx-auto w-full px-6 md:px-20 py-10 md:py-0 pb-28 md:pb-0">
        <SlideNumber n={10} dark />
        <ArryveMark className="h-8 mb-8 opacity-85" invert />
        <Eyebrow dark>Ready when you are</Eyebrow>

        <h2 className="font-serif text-[48px] md:text-[78px] font-normal tracking-[-0.03em] leading-[0.98] text-ivory-50 max-w-[18ch] mb-6">
          See Arvy on <em className="italic font-light">your own calls.</em>
        </h2>
        <p className="font-serif text-[20px] md:text-[26px] font-light italic text-ivory-100/85 max-w-[40ch] leading-[1.25] mb-10 text-pretty">
          Book 30 minutes. We run a live simulation on your property's real call types.
        </p>

        <div className="grid md:grid-cols-[1.1fr_1fr] gap-4 max-w-4xl mb-8">
          <a
            href={BOOK_DEMO_URL}
            target="_blank"
            rel="noreferrer"
            className="group flex items-center gap-5 rounded-3xl bg-ivory-50 text-forest-950 p-6 hover:bg-white transition-colors"
          >
            <div className="h-14 w-14 rounded-full bg-forest-950 text-ivory-50 grid place-items-center flex-shrink-0">
              <Calendar className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] uppercase tracking-[0.22em] text-forest-950/60 font-medium mb-1">
                Book a call
              </div>
              <div className="font-serif text-[22px] md:text-[26px] text-forest-950 leading-tight">
                30 min · live simulation
              </div>
            </div>
            <ArrowUpRight className="w-5 h-5 text-forest-950/50 group-hover:text-forest-950 transition-all flex-shrink-0" />
          </a>

          <a
            href="mailto:contact@tryarryve.com"
            className="group flex items-center gap-5 rounded-3xl bg-ivory-50/[0.06] border border-ivory-100/20 p-6 hover:bg-ivory-50/[0.12] transition-colors backdrop-blur-sm"
          >
            <div className="h-14 w-14 rounded-full bg-ivory-50 text-forest-950 grid place-items-center flex-shrink-0">
              <Mail className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] uppercase tracking-[0.22em] text-ivory-100/70 font-medium mb-1">
                Or email us
              </div>
              <div className="font-serif text-[19px] md:text-[22px] text-ivory-50 leading-tight break-all">
                contact@tryarryve.com
              </div>
            </div>
          </a>
        </div>

        {/* PLACEHOLDER: replace with a real, verifiable pilot result or
            customer quote. Do NOT fabricate. Remove this card if none yet. */}
        <div className="rounded-2xl border border-dashed border-ivory-100/30 bg-ivory-50/[0.04] p-5 max-w-4xl mb-8 flex items-start gap-3">
          <Quote className="w-5 h-5 text-acid-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-[14px] text-ivory-100/75 italic leading-[1.5]">
              "[Pilot result or customer quote goes here — e.g. calls answered, bookings recovered.]"
            </p>
            <div className="mt-1.5">
              <Tag>Add real proof before sending</Tag>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[12px] text-ivory-100/55">
          <Heart className="w-3.5 h-3.5 text-ivory-100/60 fill-ivory-100/60" />
          <span>Arryve · Made in Cincinnati · Arvy is the product · arryve.com</span>
        </div>
      </div>
    </section>
  );
}

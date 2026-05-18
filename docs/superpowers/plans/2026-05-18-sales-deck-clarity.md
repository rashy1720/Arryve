# Sales Deck Clarity Rework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restructure `src/PitchDeckSales.tsx` so a non-technical hotel owner understands what Arvy is and what's offered reading it cold (including as a PDF), with no verbal walkthrough.

**Architecture:** Single-file React presentational rework. Keep the 10-slide count, the slide-engine/chrome, and the design system. Sharpen copy on 6 retained slides, add a plain "how it plugs in" mechanism slide, de-tab the scenarios into a static slide, merge the two timeline slides into one, reposition Security as a plain-language "safe to try" beat, and add an "offer in a box" recap on the CTA. No automated tests (per stakeholder decision — codebase has no React test infra); verification is `tsc --noEmit` plus a manual/visual checklist per task.

**Tech Stack:** React 19, TypeScript (tsconfig `noEmit`, non-strict, no `noUnusedLocals`), Vite, Tailwind v4, lucide-react. Verify: `npm run lint` (= `tsc --noEmit`). View: `npm run dev` → `http://localhost:3000/pitchsales.html`.

**Spec:** `docs/superpowers/specs/2026-05-17-sales-deck-clarity-design.md`

**Branch:** `feat/sales-deck-clarity` (already created off `main`, isolated from booking work).

---

## Conventions for every task

- **Only file touched:** `src/PitchDeckSales.tsx` (unless a step says otherwise).
- **Lint step** — Run: `npm run lint`  ·  Expected: command exits 0 and prints nothing (a clean `tsc --noEmit`). Any TypeScript error prints `error TSxxxx` — if so, fix before continuing.
- **Visual step** — Run `npm run dev` (leave running across tasks). Open `http://localhost:3000/pitchsales.html` in a **real, focused browser window**. Navigate slides with the Right/Left arrow keys.
  - **Known non-bug:** under headless/background/automated tabs, motion + opacity transitions appear frozen because the hidden tab pauses `requestAnimationFrame`. A "blank" slide in an unfocused/automated tab is NOT a bug — verify in a foreground window before reporting any rendering issue.
- **Print check** (where called for): with the page open, press Cmd+P (or run `window.print()` in the console). `isPrintMode` renders all slides stacked — confirm the relevant slide reads as a complete argument with no interaction required.
- New slide functions added in Tasks 7–10 are intentionally **not visible yet** — the `slides` array is only rewritten in Task 11. They must still compile (`npm run lint` clean). Unused top-level functions do **not** fail this tsconfig.
- Commit after every task with the exact message given.

---

## Task 1: Sharpen the Hook subline

**Files:** Modify `src/PitchDeckSales.tsx` (function `SlideHook`)

The current subline ("Meet Arvy — the AI voice for your front desk") is vague for a non-technical owner. Make it concrete. The badges ("Live in 5 days", "14-day risk-free pilot", "Cancel anytime") already match the locked timeline — leave them.

- [ ] **Step 1: Replace the subline**

Edit — old:

```tsx
        <p className="font-serif text-[24px] md:text-[34px] font-light italic text-ivory-100/85 max-w-[24ch] leading-[1.2] mb-12 text-pretty">
          Meet Arvy — the <Highlight dark>AI voice for your front desk</Highlight>.
        </p>
```

new:

```tsx
        <p className="font-serif text-[22px] md:text-[30px] font-light italic text-ivory-100/85 max-w-[30ch] leading-[1.25] mb-12 text-pretty">
          Arvy is the AI that <Highlight dark>answers your hotel's phone</Highlight> — 24/7, in your hotel's voice — and books the room while the call is still live.
        </p>
```

- [ ] **Step 2: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 3: Visual** — Open `http://localhost:3000/pitchsales.html`. Slide 1 shows the new subline, fits the hero without overflowing, headline "Answer every guest call." unchanged, three badges intact.

- [ ] **Step 4: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): concrete Hook subline (what Arvy actually does)"
```

---

## Task 2: Problem slide — remove "OTA" jargon, add the ROI basis

**Files:** Modify `src/PitchDeckSales.tsx` (function `SlideProblem`, the `stats` array)

"OTA" is jargon the lead reader may not know; the "$12k" stat has no stated basis. Both are in the `stats` array `body` strings.

- [ ] **Step 1: Replace the "OTA" stat body**

Edit — old:

```tsx
      body: 'During peak hours and after 6 PM — and the caller books with an OTA instead.',
```

new:

```tsx
      body: 'During peak hours and after 6 PM — so the caller books somewhere else, and you pay the commission.',
```

- [ ] **Step 2: Replace the "$12k" stat body with one that states its basis**

Edit — old:

```tsx
      body: 'For an average small or mid-sized property. Compounds quickly.',
```

new:

```tsx
      body: 'For an average small or mid-sized property, on the conservative math shown on slide 6. It compounds fast.',
```

- [ ] **Step 3: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 4: Visual** — Slide 2: first stat body no longer says "OTA"; the "$12k" stat body now references "slide 6". Layout unchanged.

- [ ] **Step 5: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): de-jargon Problem slide, cite ROI basis"
```

---

## Task 3: Meet Arvy — plain "booking system", authenticity caption, audio reframed

**Files:** Modify `src/PitchDeckSales.tsx` (function `SlideMeetArvy`)

Three changes: (a) the bullet and the call-card footer must not say "PMS" (slide 3 precedes the slide-4 acronym gloss); (b) add a caption so a PDF reader trusts the static call card; (c) reframe the audio button as an optional bonus.

- [ ] **Step 1: Plain-language the booking bullet**

Edit — old:

```tsx
              <>Closes bookings <strong className="font-medium">live</strong> and writes them to your PMS</>,
```

new:

```tsx
              <>Closes bookings <strong className="font-medium">live</strong> and writes them to your booking system</>,
```

- [ ] **Step 2: Remove "PMS" from the call-card footer**

Edit — old:

```tsx
            <div className="text-[11px] text-ivory-600 tabular-nums">0:42 · synced to PMS</div>
```

new:

```tsx
            <div className="text-[11px] text-ivory-600 tabular-nums">0:42 · synced to your system</div>
```

- [ ] **Step 3: Add a helper line under the audio button (reframe as optional)**

Edit — old:

```tsx
            <span className="text-[15px] font-medium text-forest-950">
              {isSpeaking ? 'Arvy is speaking…' : 'Hear Arvy answer a call'}
            </span>
          </button>
        </div>
```

new:

```tsx
            <span className="text-[15px] font-medium text-forest-950">
              {isSpeaking ? 'Arvy is speaking…' : 'Hear Arvy answer a call'}
            </span>
          </button>
          <p className="mt-3 text-[12px] text-forest-950/55 italic max-w-[34ch]">
            Reading this as a PDF? The call on the right is real — press play on the live page to hear it.
          </p>
        </div>
```

- [ ] **Step 4: Wrap the call card so a caption can sit beneath it (open wrapper)**

Edit — old:

```tsx
        <div className="rounded-3xl bg-white border border-forest-950/10 shadow-[0_40px_120px_-40px_rgba(3,36,30,0.28)] overflow-hidden">
```

new:

```tsx
        <div>
        <div className="rounded-3xl bg-white border border-forest-950/10 shadow-[0_40px_120px_-40px_rgba(3,36,30,0.28)] overflow-hidden">
```

- [ ] **Step 5: Close the wrapper and add the authenticity caption**

Edit — old (this is the card footer's last row plus the two closing tags that end the card):

```tsx
            <div className="text-[11px] text-ivory-600 tabular-nums">0:42 · synced to your system</div>
          </div>
        </div>
```

new:

```tsx
            <div className="text-[11px] text-ivory-600 tabular-nums">0:42 · synced to your system</div>
          </div>
        </div>
        <p className="mt-4 text-[12px] text-forest-950/60 italic text-center">
          That's a real Arvy call, start to finish.
        </p>
        </div>
```

- [ ] **Step 6: Lint** — Run: `npm run lint` · Expected: exits 0, no output. (If a JSX-nesting error appears, re-check Steps 4–5 — the wrapper `<div>` opened in Step 4 must be closed by the final `</div>` added in Step 5.)

- [ ] **Step 7: Visual** — Slide 3: bullet reads "your booking system"; call card unchanged but now has the italic caption "That's a real Arvy call, start to finish." centered beneath it; the two-column layout is preserved (caption does not push the card into a new row); helper line sits under the "Hear Arvy" button.

- [ ] **Step 8: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): Meet Arvy reads cold — caption, plain wording, optional audio"
```

---

## Task 4: ROI slide — concrete worked example + slider affordance

**Files:** Modify `src/PitchDeckSales.tsx` (function `SlideROI`)

The slider is dead in a PDF. Label the default state as a concrete worked example (the existing `recovered`/`roi` formulas already compute real numbers at the default `calls = 40`; we only frame them) and tell the live reader the slider is adjustable. Do not change the formulas or the honest assumptions footnote.

- [ ] **Step 1: Add a worked-example caption above the numbers**

Edit — old:

```tsx
        <div className="rounded-3xl bg-white border border-forest-950/10 p-8 md:p-10 shadow-[0_30px_80px_-40px_rgba(3,36,30,0.2)] max-w-4xl">
          <div className="grid md:grid-cols-2 gap-10 mb-8">
```

new:

```tsx
        <div className="rounded-3xl bg-white border border-forest-950/10 p-8 md:p-10 shadow-[0_30px_80px_-40px_rgba(3,36,30,0.2)] max-w-4xl">
          <div className="text-[12px] uppercase tracking-[0.22em] text-forest-950/55 font-medium mb-6">
            Example — a mid-sized property taking <span className="tabular-nums">{calls}</span> calls a day
          </div>
          <div className="grid md:grid-cols-2 gap-10 mb-8">
```

- [ ] **Step 2: Add the slider affordance line under the min/max row**

Edit — old:

```tsx
            <div className="flex justify-between text-[10px] text-forest-950/45 font-mono mt-1.5 tabular-nums">
              <span>10</span>
              <span>150</span>
            </div>
```

new:

```tsx
            <div className="flex justify-between text-[10px] text-forest-950/45 font-mono mt-1.5 tabular-nums">
              <span>10</span>
              <span>150</span>
            </div>
            <p className="mt-3 text-[12px] text-forest-950/55 italic">
              On the live page, drag the slider to your own call volume.
            </p>
```

- [ ] **Step 3: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 4: Visual** — Slide 6 with no interaction shows "Example — a mid-sized property taking 40 calls a day", a non-zero dollar figure (≈ $8,910 at the default), an "≈ 5×" multiple, and the italic "drag the slider" line. Drag the slider — the caption's number and the figures update together.

- [ ] **Step 5: Print check** — Trigger print mode; slide 6 reads as a complete example without the slider being touched.

- [ ] **Step 6: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): ROI reads as a concrete example cold"
```

---

## Task 5: Pricing — reframe the "call center" line for independents

**Files:** Modify `src/PitchDeckSales.tsx` (function `SlidePricing`)

Most independent owners have no call center; the comparison misses. Reframe it.

- [ ] **Step 1: Replace the comparison line**

Edit — old:

```tsx
            <div className="mt-6 pt-5 border-t border-forest-950/10 text-[14px] italic font-serif text-forest-950/80 leading-[1.5]">
              <Highlight>Still cheaper than your call center</Highlight> — and captures bookings they can't.
            </div>
```

new:

```tsx
            <div className="mt-6 pt-5 border-t border-forest-950/10 text-[14px] italic font-serif text-forest-950/80 leading-[1.5]">
              <Highlight>Less than one extra front-desk hire</Highlight> — and it captures the bookings you're losing today.
            </div>
```

- [ ] **Step 2: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 3: Visual** — Slide 7: the closing line now reads the new copy; pricing table and included list unchanged.

- [ ] **Step 4: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): reframe pricing comparison for independents"
```

---

## Task 6: CTA — add the "offer in a box" recap

**Files:** Modify `src/PitchDeckSales.tsx` (function `SlideCTA`)

A skimmer who jumps to the end must still see what it is, what it costs, and how to start. Insert a 3-cell recap between the subhead and the two CTA cards.

- [ ] **Step 1: Insert the recap panel**

Edit — old:

```tsx
        <p className="font-serif text-[22px] md:text-[28px] font-light italic text-ivory-100/85 max-w-[36ch] leading-[1.2] mb-12 text-pretty">
          Book a 30-minute call. See your own property's calls in a live Arvy simulation.
        </p>
```

new:

```tsx
        <p className="font-serif text-[22px] md:text-[28px] font-light italic text-ivory-100/85 max-w-[36ch] leading-[1.2] mb-12 text-pretty">
          Book a 30-minute call. See your own property's calls in a live Arvy simulation.
        </p>

        <div className="grid sm:grid-cols-3 gap-px bg-ivory-100/15 rounded-2xl overflow-hidden border border-ivory-100/15 max-w-4xl mb-10">
          {[
            { k: 'What it is', v: "AI that answers your hotel's phone and books rooms, 24/7" },
            { k: 'What it costs', v: '$1,799 / month + $2,500 one-time setup' },
            { k: 'How to start', v: '14-day risk-free pilot · live in 5 days · cancel anytime' },
          ].map((c) => (
            <div key={c.k} className="bg-forest-950 p-5">
              <div className="text-[10px] uppercase tracking-[0.22em] text-ivory-100/55 font-medium mb-2">
                {c.k}
              </div>
              <div className="text-[14px] md:text-[15px] text-ivory-50 leading-snug">
                {c.v}
              </div>
            </div>
          ))}
        </div>
```

- [ ] **Step 2: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 3: Visual** — Slide 10: a 3-cell recap (What it is / What it costs / How to start) sits between the italic subhead and the Book/Email cards; numbers match the locked pricing and timeline.

- [ ] **Step 4: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): offer-in-a-box recap on CTA"
```

---

## Task 7: Add the new `SlideHowItPlugsIn` mechanism slide

**Files:** Modify `src/PitchDeckSales.tsx` (add a new function; not yet wired into the deck)

This is the missing plain "how it works" slide. It is the **first place "PMS" may appear** (glossed as "your booking system (PMS)"). Insert it just before the CTA section so all new slides group together.

- [ ] **Step 1: Insert the function before the CTA section comment**

Edit — old:

```tsx
/* ─── Slide 10 — Ready when you are (CTA) ────────────────────────── */
```

new:

```tsx
/* ─── Slide — How it plugs in ────────────────────────────────────── */

function SlideHowItPlugsIn() {
  const steps = [
    {
      title: 'Forward your line',
      body: "Point your hotel's existing phone number at Arvy. No new hardware, no app for your team — keep the phone you have.",
    },
    {
      title: 'Arvy answers, 24/7',
      body: "Every call, day or night, in your hotel's voice. It books rooms and answers the questions guests actually ask.",
    },
    {
      title: 'It lands in your system',
      body: 'Each booking is written straight into your booking system (PMS). Anything that needs a person is transferred to your front desk — with the note already written.',
    },
  ];

  return (
    <Slide tone="white">
      <div className="relative">
        <SlideNumber n={4} />
        <Eyebrow>How it works</Eyebrow>
        <h2 className="font-serif text-[44px] md:text-[64px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[20ch] mb-12 text-balance">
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

/* ─── Slide 10 — Ready when you are (CTA) ────────────────────────── */
```

- [ ] **Step 2: Lint** — Run: `npm run lint` · Expected: exits 0, no output. (The function is unused until Task 11 — that is expected and does not fail this tsconfig.)

- [ ] **Step 3: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): add How-it-plugs-in mechanism slide"
```

---

## Task 8: Add the static `SlideWhatArvyHandles` slide (de-tabbed scenarios)

**Files:** Modify `src/PitchDeckSales.tsx` (add a new function; not yet wired in)

Same three scenarios as the old tabbed slide, rendered all-visible with no tabs and no state.

- [ ] **Step 1: Insert the function before the CTA section comment**

Edit — old:

```tsx
/* ─── Slide 10 — Ready when you are (CTA) ────────────────────────── */
```

new:

```tsx
/* ─── Slide — What Arvy handles (static) ─────────────────────────── */

function SlideWhatArvyHandles() {
  const scenarios = [
    {
      n: '01',
      label: 'New booking',
      title: 'A reservation written straight into your system.',
      transcript: [
        { who: 'Guest', text: 'Hi, any chance you have a king tonight?' },
        { who: 'Arvy', text: 'One king at $189, breakfast included. Whose name?' },
      ],
      outcome: 'Booking captured',
      meta: '0:42 · synced',
    },
    {
      n: '02',
      label: 'Returning guest',
      title: "Your guest's profile pulled in real time.",
      transcript: [
        { who: 'Guest', text: 'Hi, this is Sarah Chen — confirming Saturday?' },
        { who: 'Arvy', text: 'Welcome back, Ms. Chen. King suite, 3 PM check-in. Shuttle again?' },
      ],
      outcome: 'Confirmed',
      meta: '0:28 · no transfer',
    },
    {
      n: '03',
      label: 'Escalation',
      title: 'Transferred to your team — note already written.',
      transcript: [
        { who: 'Guest', text: 'Can you split our bill three ways?' },
        { who: 'Arvy', text: "I'll note that on your reservation and put you through now." },
      ],
      outcome: 'Transferred',
      meta: '0:16 · to ext. 100',
    },
  ];

  return (
    <Slide tone="warm">
      <div className="relative">
        <SlideNumber n={5} />
        <Eyebrow>What it handles</Eyebrow>
        <h2 className="font-serif text-[42px] md:text-[60px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[22ch] mb-10 text-balance">
          Three kinds of calls. <em className="italic font-light">One steady voice.</em>
        </h2>

        <div className="grid md:grid-cols-3 gap-5">
          {scenarios.map((s) => (
            <div
              key={s.n}
              className="rounded-3xl border border-forest-950/10 bg-white p-6 md:p-7 shadow-[0_30px_80px_-40px_rgba(3,36,30,0.18)] flex flex-col"
            >
              <div className="flex items-center gap-2.5 mb-5 text-[11px] uppercase tracking-[0.2em] font-medium text-forest-950/65">
                <span className="font-mono tabular-nums">{s.n}</span>
                <span>{s.label}</span>
              </div>
              <h3 className="font-serif text-[20px] md:text-[22px] font-normal tracking-[-0.015em] leading-[1.2] text-forest-950 mb-5 text-pretty">
                {s.title}
              </h3>
              <div className="space-y-3 mb-6">
                {s.transcript.map((t, j) => (
                  <div key={j}>
                    <div className="text-[10px] uppercase tracking-[0.22em] text-forest-950/50 font-medium mb-1">
                      {t.who}
                    </div>
                    <p className="text-[14px] text-forest-950/90 leading-[1.5]">{t.text}</p>
                  </div>
                ))}
              </div>
              <div className="mt-auto flex items-center justify-between">
                <div className="inline-flex items-center gap-2 rounded-full bg-forest-950 text-ivory-50 px-3 py-1.5 text-[10px] uppercase tracking-[0.2em] font-medium">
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

/* ─── Slide 10 — Ready when you are (CTA) ────────────────────────── */
```

- [ ] **Step 2: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 3: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): add static What-Arvy-handles slide (no tabs)"
```

---

## Task 9: Add the merged `SlidePilotOnboarding` slide

**Files:** Modify `src/PitchDeckSales.tsx` (add a new function; not yet wired in)

Folds the old Integration slide (PMS logo strip + day-by-day) and the old Pilot slide into one timeline with the locked numbers (Days 1–5 onboarding, Days 5–19 live, Day 19 decide) and the guarantee.

- [ ] **Step 1: Insert the function before the CTA section comment**

Edit — old:

```tsx
/* ─── Slide 10 — Ready when you are (CTA) ────────────────────────── */
```

new:

```tsx
/* ─── Slide — Pilot & onboarding (merged) ────────────────────────── */

function SlidePilotOnboarding() {
  const steps = [
    {
      window: 'Days 1–5',
      title: 'We build Arvy for your property',
      body: "Kickoff call, your knowledge base, wiring to your booking system, your hotel's voice. Live on your line by day 5.",
    },
    {
      window: 'Days 5–19',
      title: 'Arvy takes calls on your real line',
      body: '14 days live on your forwarding number. You watch every transcript as it happens.',
    },
    {
      window: 'Day 19',
      title: 'Keep it, or walk away',
      body: 'Continue at $1,799/mo, or cancel. Your call, no pressure.',
    },
  ];

  return (
    <Slide tone="warm">
      <div className="relative">
        <SlideNumber n={8} />
        <Eyebrow>Try it risk-free</Eyebrow>
        <h2 className="font-serif text-[42px] md:text-[60px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[24ch] mb-10 text-balance">
          Live on your line in 5 days. <em className="italic font-light">14 days to decide.</em>
        </h2>

        <div className="mb-10">
          <div className="text-[10px] uppercase tracking-[0.22em] text-forest-950/60 font-medium mb-4">
            Works with your booking system on day one
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <BrandLogo domain="hotelkey.com" name="HotelKey" size="md" />
            <BrandLogo domain="oracle.com" name="Opera" size="md" />
            <BrandLogo domain="cloudbeds.com" name="Cloudbeds" size="md" />
            <BrandLogo domain="mews.com" name="Mews" size="md" />
            <BrandLogo domain="twilio.com" name="Twilio" size="md" />
            <BrandLogo domain="stayntouch.com" name="Stayntouch" size="md" />
          </div>
          <p className="mt-3 text-[13px] text-forest-950/60 italic">
            Running something else? Tell us — we'll build the integration for your pilot.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-4 mb-10">
          {steps.map((s, i) => (
            <div key={s.window} className="rounded-2xl bg-white border border-forest-950/10 p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="font-mono text-[11px] text-forest-900 font-semibold tracking-wider">
                  {s.window}
                </div>
                <div className="h-7 w-7 rounded-full bg-forest-950 text-ivory-50 grid place-items-center font-mono text-[11px] tabular-nums">
                  {String(i + 1).padStart(2, '0')}
                </div>
              </div>
              <h3 className="font-serif text-[19px] md:text-[20px] font-normal leading-[1.2] text-forest-950 mb-2 text-pretty">
                {s.title}
              </h3>
              <p className="text-[13px] text-forest-950/70 leading-[1.5] text-pretty">
                {s.body}
              </p>
            </div>
          ))}
        </div>

        <div className="rounded-3xl bg-forest-950 text-ivory-50 p-7 md:p-8 max-w-3xl">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 rounded-full bg-acid-400/20 border border-acid-400/40 grid place-items-center flex-shrink-0">
              <Zap className="w-5 h-5 text-acid-400" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-[0.22em] text-ivory-100/70 font-medium mb-2">
                The guarantee
              </div>
              <p className="font-serif text-[18px] md:text-[22px] font-light leading-[1.3] text-ivory-50 text-pretty">
                If Arvy doesn't capture <Highlight dark>at least one real booking</Highlight> in your 14 days, your onboarding fee is refunded.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Slide>
  );
}

/* ─── Slide 10 — Ready when you are (CTA) ────────────────────────── */
```

- [ ] **Step 2: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 3: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): add merged Pilot & onboarding slide"
```

---

## Task 10: Add the reworked `SlideSafeToTry` slide

**Files:** Modify `src/PitchDeckSales.tsx` (add a new function; not yet wired in)

Plain-language replacement for the technical Security slide: data safety, control, operator credibility (positioning only — no fabricated bio), guarantee restated, honest SOC-2 line.

- [ ] **Step 1: Insert the function before the CTA section comment**

Edit — old:

```tsx
/* ─── Slide 10 — Ready when you are (CTA) ────────────────────────── */
```

new:

```tsx
/* ─── Slide — Safe to try (reworked Security) ────────────────────── */

function SlideSafeToTry() {
  const items = [
    {
      icon: Lock,
      title: 'Your data stays safe',
      body: 'As protected as it already is in your booking system — encrypted in transit and at rest, and never sold.',
    },
    {
      icon: Headphones,
      title: 'You stay in control',
      body: 'You own every call transcript and can export them anytime. Sensitive calls — medical, payment disputes — always go to a human.',
    },
    {
      icon: Shield,
      title: 'Built by operators',
      body: 'Made by hotel people, in Cincinnati, for the calls hotels keep missing. We sweat the details because we lived them.',
    },
  ];

  return (
    <Slide tone="light">
      <div className="relative">
        <SlideNumber n={9} />
        <Eyebrow>Why it's safe to try</Eyebrow>
        <h2 className="font-serif text-[44px] md:text-[60px] font-normal tracking-[-0.025em] leading-[1.04] text-forest-950 max-w-[22ch] mb-12 text-balance">
          Nothing to lose <em className="italic font-light">by trying it.</em>
        </h2>

        <div className="grid md:grid-cols-3 gap-6 mb-10">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <div key={it.title} className="rounded-2xl bg-white border border-forest-950/10 p-7">
                <div className="h-10 w-10 rounded-full bg-forest-950/[0.05] border border-forest-950/10 grid place-items-center mb-5">
                  <Icon className="w-5 h-5 text-forest-900" />
                </div>
                <h3 className="font-serif text-[20px] md:text-[22px] font-normal leading-[1.2] text-forest-950 mb-3">
                  {it.title}
                </h3>
                <p className="text-[13px] md:text-[14px] text-forest-950/70 leading-[1.55] text-pretty">
                  {it.body}
                </p>
              </div>
            );
          })}
        </div>

        <div className="rounded-3xl bg-forest-950 text-ivory-50 p-7 md:p-8 max-w-3xl mb-6">
          <p className="font-serif text-[18px] md:text-[22px] font-light leading-[1.3] text-ivory-50 text-pretty">
            <Highlight dark>If Arvy doesn't capture at least one real booking in your 14 days, your onboarding fee is refunded.</Highlight> You risk a forwarded phone line — nothing else.
          </p>
        </div>

        <p className="text-[13px] text-forest-950/60 italic">
          SOC 2 Type I in progress, targeted Q3 2026 — stated plainly, not buried.
        </p>
      </div>
    </Slide>
  );
}

/* ─── Slide 10 — Ready when you are (CTA) ────────────────────────── */
```

- [ ] **Step 2: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 3: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): add plain-language Safe-to-try slide"
```

---

## Task 11: Wire the new order — rewrite the `slides` array

**Files:** Modify `src/PitchDeckSales.tsx` (the `slides` array in `PitchDeckSales`)

This is the only structural switch. After it, the deck renders the new 10-slide flow. Every retained/new slide already carries the correct `SlideNumber n={…}` for its new position (Hook 1, Problem 2, MeetArvy 3, HowItPlugsIn 4, WhatArvyHandles 5, ROI 6, Pricing 7, PilotOnboarding 8, SafeToTry 9, CTA 10) — no `SlideNumber` edits are needed. `MAIN_SLIDES` stays `10`.

- [ ] **Step 1: Replace the array**

Edit — old:

```tsx
  const slides = [
    SlideHook,
    SlideProblem,
    SlideMeetArvy,
    SlideHowItWorks,
    SlideIntegration,
    SlideROI,
    SlidePricing,
    SlidePilot,
    SlideSecurity,
    SlideCTA,
  ];
```

new:

```tsx
  const slides = [
    SlideHook,
    SlideProblem,
    SlideMeetArvy,
    SlideHowItPlugsIn,
    SlideWhatArvyHandles,
    SlideROI,
    SlidePricing,
    SlidePilotOnboarding,
    SlideSafeToTry,
    SlideCTA,
  ];
```

- [ ] **Step 2: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 3: Visual — full pass** — Open `http://localhost:3000/pitchsales.html`, arrow through all 10. Confirm order: 1 Hook → 2 Problem → 3 Meet Arvy → 4 How it plugs in → 5 What Arvy handles → 6 ROI → 7 Pricing → 8 Pilot & onboarding → 9 Safe to try → 10 CTA. The bottom-right slide number on each matches its position. The progress dots/counter in the chrome show "01 / 10" … "10 / 10".

- [ ] **Step 4: Print check** — Trigger print mode; all 10 slides render in order, each a complete cold read.

- [ ] **Step 5: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "feat(deck): switch to the restructured 10-slide flow"
```

---

## Task 12: Remove dead slide functions + final verification

**Files:** Modify `src/PitchDeckSales.tsx` (delete four now-unused functions)

`SlideHowItWorks`, `SlideIntegration`, `SlidePilot`, and `SlideSecurity` are no longer referenced (Task 11 removed them from the array). Delete each one's section-comment header through its closing brace. After Task 11 these are the only four `function Slide…` definitions never named in the `slides` array — confirm with the grep in Step 2 before deleting.

- [ ] **Step 1: Identify the four dead blocks**

Each is a top-level function whose body ends with a single `}` at column 0, preceded by a unique decorative section comment. Delete, for each, the section-comment line through the function's closing `}` (inclusive), plus the trailing blank line:

- `/* ─── Slide 04 — How it works (3 scenarios) ──────────────────────── */` → `function SlideHowItWorks() { … }`
- `/* ─── Slide 05 — Integration timeline ────────────────────────────── */` → `function SlideIntegration() { … }`
- `/* ─── Slide 08 — 14-day pilot ────────────────────────────────────── */` → `function SlidePilot() { … }`
- `/* ─── Slide 09 — Security & trust ────────────────────────────────── */` → `function SlideSecurity() { … }`

Delete them one at a time. After **each** deletion run `npm run lint` — a clean exit confirms you didn't over-delete into an adjacent function (which would throw a parse/type error immediately).

- [ ] **Step 2: Verify the names are gone and nothing else references them**

Run:

```bash
grep -nE "SlideHowItWorks|SlideIntegration|SlideSecurity|SlidePilot\b" src/PitchDeckSales.tsx
```

Expected: **no output** (`SlidePilot\b` uses a word boundary so it must NOT match `SlidePilotOnboarding`; if `SlidePilotOnboarding` is the only "pilot" hit, the regex is wrong — there should be zero matches for the dead names).

- [ ] **Step 3: Lint** — Run: `npm run lint` · Expected: exits 0, no output.

- [ ] **Step 4: Jargon & consistency greps (spec verification)**

Run each; confirm expected result:

```bash
grep -n "AI voice for your front desk" src/PitchDeckSales.tsx   # expect: no output
grep -nE "\bOTA\b" src/PitchDeckSales.tsx                        # expect: no output
grep -n "call center" src/PitchDeckSales.tsx                     # expect: no output
grep -n "Still cheaper than" src/PitchDeckSales.tsx              # expect: no output
grep -n "PMS" src/PitchDeckSales.tsx                             # first hit MUST be the "(PMS)" gloss inside SlideHowItPlugsIn; no earlier occurrence
```

For the last one: confirm the lowest line number returned belongs to `SlideHowItPlugsIn` ("your booking system (PMS)"). The only other acceptable hit is the Pricing included list ("PMS integration …"), which is slide 7 (after slide 4) and is intentionally kept.

- [ ] **Step 5: Timeline consistency check**

Run:

```bash
grep -nE "5 days|14[ -]day|Day 19|Days 5|Days 1" src/PitchDeckSales.tsx
```

Confirm by eye that the surviving references agree: Hook badges ("Live in 5 days", "14-day risk-free pilot"), `SlideHowItPlugsIn` (no timeline numbers — fine), `SlidePilotOnboarding` ("Days 1–5", "Days 5–19", "Day 19", "14 days"), `SlideSafeToTry` ("14 days"), CTA recap ("live in 5 days", "14-day risk-free pilot"). No "Day 18", no "under a week", no "Live in 5 days" contradicted elsewhere.

- [ ] **Step 6: Full visual + print pass** — Arrow through all 10 slides in a focused browser window, then trigger print mode. Every slide delivers its message with **zero clicks**; the printed/PDF view reads as a complete argument end to end.

- [ ] **Step 7: Commit**

```bash
git add src/PitchDeckSales.tsx
git commit -m "refactor(deck): remove dead slide functions; final clarity pass"
```

---

## Self-Review (performed against the spec)

**1. Spec coverage:**

| Spec item | Task |
|---|---|
| Global rule: cold-readable (no click required) | Tasks 4, 8, 11 + every visual/print step |
| Global rule: plain language / jargon glossed | Tasks 2 (OTA), 3 (PMS pre-slide-4), 5 (call center), 7 (PMS gloss), 12 (grep gate) |
| Global rule: one timeline / consistent numbers | Tasks 1, 6, 9, 10, 12 (Step 5) |
| Global rule: honest proof only | Task 10 (positioning, no bio; honest SOC-2) |
| Global rule: preserve design system | All tasks reuse existing primitives/tokens; no visual redesign |
| Slide 1 Hook sharpen | Task 1 |
| Slide 2 Problem + basis | Task 2 |
| Slide 3 Meet Arvy sharpen | Task 3 |
| Slide 4 How it plugs in (NEW) | Task 7 |
| Slide 5 What Arvy handles (rebuilt, no tabs) | Task 8 |
| Slide 6 ROI worked example + affordance | Task 4 |
| Slide 7 Pricing reframe | Task 5 |
| Slide 8 Pilot & onboarding (merge) | Task 9 |
| Slide 9 Safe to try (reworked Security) | Task 10 |
| Slide 10 CTA + offer-in-a-box | Task 6 |
| Order/`SlideNumber` resequenced | Task 11 (numbers pre-set in Tasks 7–10) |
| Old Integration/Security/Pilot/HowItWorks removed | Task 12 |
| Verification checklist (lint, visual, print, greps) | Every task + Task 12 |

No spec requirement is unmapped.

**2. Placeholder scan:** No "TBD/TODO/handle appropriately". Every code step shows the full literal JSX. The ROI "$8,910 / ≈ 5×" are the existing formulas' outputs at the default (`calls = 40`), explicitly noted as computed — not placeholders.

**3. Type/name consistency:** New function names (`SlideHowItPlugsIn`, `SlideWhatArvyHandles`, `SlidePilotOnboarding`, `SlideSafeToTry`) are defined in Tasks 7–10 and referenced verbatim in the Task 11 array and the Task 12 grep. Deleted names (`SlideHowItWorks`, `SlideIntegration`, `SlidePilot`, `SlideSecurity`) match the original file and the Task 12 regex (word-boundary guard on `SlidePilot`). All primitives (`Slide`, `Eyebrow`, `Highlight`, `SlideNumber`, `BrandLogo`) and icons (`ArrowRight`, `Check`, `Zap`, `Lock`, `Headphones`, `Shield`) used by new slides are already imported in the file — no import changes required.

Plan is internally consistent and spec-complete.

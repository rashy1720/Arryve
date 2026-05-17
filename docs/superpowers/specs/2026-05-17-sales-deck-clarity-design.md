# Sales Deck Clarity Rework — Design

**Date:** 2026-05-17
**Topic:** Restructure `PitchDeckSales` so a hotel owner understands what Arvy is and what's offered without anyone explaining it
**Status:** Approved (brainstorming complete) — ready for implementation plan
**Target file:** `src/PitchDeckSales.tsx` (rendered by `pitchsales.html` → `src/pitchsales.tsx`)

## Context

`PitchDeckSales` is a 10-slide product deck sent to hotel operators. It is visually polished and shares the investor deck's design system (forest/ivory/acid palette, Fraunces serif display, film-grain hero, slide chrome). The content and structure, however, under-deliver in the exact scenario that matters most: a hotel owner reading it cold, with no one walking them through it.

Audit findings (agreed with stakeholder):

- **Interaction-locked content.** ~3 of 10 slides hide their core message behind a click a cold/PDF reader never makes: the tabbed "How it works" scenarios (only 1 of 3 visible), the ROI slider (shows an unexplained default), and the "Hear Arvy" audio button (dead in PDF).
- **No plain mechanism.** The deck never states simply how Arvy plugs in (you forward your phone line → Arvy answers → booking is written to your system). Slide 4 is titled "How it works" but shows call *types*, not the mechanism.
- **Two overlapping timelines.** Integration (Day 1/3/5) and Pilot (Day 0/1–4/5–18/19) tell near-duplicate stories with inconsistent numbers; the Hook badge ("Live in 5 days") matches neither cleanly.
- **Buried proof.** With no product track record, credibility rests on the founder being a hotel operator, the live demo, and the risk-free guarantee — yet "built by hotel operators" is a one-line footer on the final slide.
- **Jargon for the lead audience.** "PMS", "OTA", "select-service", "call center" assume knowledge the primary reader (non-technical independent owner) may not have.

## Goal

A hotel owner who opens the deck cold — possibly as a static PDF — understands, with zero verbal explanation:

1. **What it is** — AI that answers the hotel's phone 24/7 and books rooms.
2. **Why it matters** — missed calls are lost revenue.
3. **How it plugs in** — forward your line; nothing to install.
4. **Whether it pays** — a concrete ROI example.
5. **What it costs** — transparent pricing.
6. **How to try it safely** — risk-free pilot with a guarantee.
7. **Why trust it** — honest data-safety + operator credibility + risk reversal.
8. **How to start** — book a call / email, with the offer recapped in one glance.

### Success criteria

- Every slide delivers its core message **without any click** (interactive bits are enhancements only).
- The deck reads as a complete argument when exported via the existing print/PDF mode.
- No unexplained jargon; first use of "PMS" is glossed as "your booking system (PMS)".
- One internally consistent timeline and one consistent set of numbers across all slides.
- A reader who skims only each slide's eyebrow + headline still gets the full narrative arc.
- A skimmer who jumps straight to the end sees what it is, what it costs, and how to start in one panel.
- No fabricated proof of any kind.

## Constraints & non-goals

**Delivery:** Mixed — sometimes sent cold (incl. as PDF), sometimes presented live. Must work in all modes; cold is the binding constraint.

**Audience:** Range of buyers; write so a **non-technical independent owner** gets it instantly. Savvier buyers (branded/franchise, management groups) are not harmed by clarity.

**Proof posture:** No live pilot, no real metrics, no testimonials. Credibility carried only by: concrete demonstration (transcripts/voice), transparent pricing, the risk-free guarantee, and the honestly-stated "built by hotel operators / Made in Cincinnati" positioning. **No invented testimonials, logos, customer counts, or metrics. No fabricated founder biography.** The honest "SOC 2 in progress" tone is retained.

**Non-goals:**

- No visual redesign. Fonts, palette, film-grain, chrome, slide transitions, and component primitives (`Slide`, `Eyebrow`, `Highlight`, `SlideNumber`, `BrandLogo`, `ArryveMark`) are preserved.
- No second deck / two-track build.
- No new founder-story content this pass (stakeholder chose "use what's implied today").
- No changes to the investor deck (`PitchDeck.tsx`) or the other locale decks.
- No backend/booking-flow changes.

## Global design rules (approved)

1. **Cold-readable first.** No slide's core message may depend on a click. Interactive elements layer on top of a complete static state.
2. **Plain language.** Jargon is glossed inline on first use or removed.
3. **One timeline, one set of numbers** (locked below).
4. **Honest proof only.** No fabrication; demonstration + transparency + risk reversal + honest status carry trust.
5. **Preserve the design system.** Content/structure rework only.
6. **Each slide's eyebrow answers one question** so the eyebrow+headline scan tells the whole story.

## Locked facts

**Timeline (use verbatim everywhere — Hook badges, Pilot slide, guarantee):**

- **Days 1–5 — Onboarding:** kickoff call, we learn the property, build Arvy's knowledge base, wire to the booking system, go live on day 5.
- **Days 5–19 — Live:** 14 days live on the hotel's real forwarded line; owner watches every transcript.
- **Day 19 — Decision:** continue at $1,799/mo, or walk away.
- **Guarantee:** if Arvy does not capture at least one real booking during the 14 days, the onboarding fee is refunded.

**Pricing (unchanged):** $1,799/mo per property · $17,990/yr (2 months free) · $2,500 one-time onboarding · $1.25/call beyond 2,000 calls/mo.

**Proof:** founder-operator positioning + demo + guarantee + transparency only.

## Slide-by-slide specification

The deck stays at **10 slides**. Slide array order in `PitchDeckSales`:
`Hook → Problem → MeetArvy → HowItPlugsIn → WhatArvyHandles → ROI → Pricing → PilotOnboarding → SafeToTry → CTA`.

### 1. Hook — *sharpen*

- Eyebrow: "For hotel owners & operators".
- Headline unchanged in spirit: "Answer **every** guest call."
- Subline replaced with a concrete, jargon-free statement: *"Arvy is the AI that answers your hotel's phone — 24/7, in your hotel's voice — and books the room while the call is still live."*
- Badges synced to locked timeline: "Live in 5 days" · "14-day risk-free pilot" · "Cancel anytime".
- Keep film-grain dark hero treatment.

### 2. Problem — *keep + one line*

- Keep the three stats (1-in-3 to voicemail; revenue lost/month; staff hours/day on FAQ) and the closing "Every missed ring is a room someone else sold."
- Add one line tying the revenue-lost figure to the ROI assumptions: e.g., *"Based on the same conservative math on slide 6."* Removes the "says who?" doubt and links the narrative.

### 3. Meet Arvy — *sharpen*

- Keep the live-call card; it is the static demonstration and must fully convey meaning with audio off.
- Add a caption establishing authenticity: *"That's a real Arvy call, start to finish."*
- Keep the three capability bullets, but the booking bullet uses plain **"your booking system"** (no "PMS" acronym), because slide 3 precedes slide 4 and slide 4 is the designated first gloss of the acronym. Acronym discipline: "PMS" must not appear before slide 4.
- Reframe the audio control as an optional enhancement (e.g., label/secondary helper text making clear the card already tells the story; pressing play is a bonus on the live page).

### 4. How it plugs in — *NEW (replaces the mistitled "How it works")*

- Eyebrow: "How it works".
- Headline: *"It's one phone-line change."*
- Three-step horizontal diagram (all visible, no interaction):
  1. **Forward your line** — point your hotel's existing phone number at Arvy. No new hardware, no app for your team, keep your phone.
  2. **Arvy answers 24/7** — books rooms and answers questions in your hotel's voice.
  3. **Booking lands in your system** — written straight to your booking system (PMS); anything needing a person is transferred to your front desk with the note already written.
- Footnote: *"If you can forward your phone line, you can run Arvy."*
- First gloss of PMS happens here: "your booking system (PMS)".

### 5. What Arvy handles — *rebuilt from old tabbed slide 4*

- Eyebrow: "What it handles".
- Headline: "Three kinds of calls. One steady voice."
- The three scenarios (New booking / Returning guest / Escalation) rendered **statically, all visible at once**, each a compact card: 2-line transcript + outcome chip + meta. No tabs, no state.
- Content reused from the existing `scenarios` array.

### 6. ROI — *sharpen*

- Eyebrow: "Your return".
- Headline: "See the money Arvy brings back."
- **Static default is a labeled worked example**, not a bare slider output. `$X` and `Y×` here mean the values the existing `recovered`/`roi` formulas already compute at the default slider position (40 calls/day) — not literals to fill in; the change is to *label and frame* that default as a concrete property example, e.g., *"A 60-room property taking ~40 calls/day recovers ≈ $\<recovered\>/month — about \<roi\>× the $1,799 subscription."* Assumptions stated inline (existing honest footnote retained: 33% miss, 15% recovery, $150 ADR).
- Slider retained as a **live-only enhancement** with explicit affordance text: *"On the live page, drag to your own call volume."* The displayed numbers must be correct and self-explanatory at the default without touching the slider.

### 7. Pricing — *keep + reframe one line*

- Keep the pricing table and the "everything included" list verbatim (transparency is a deliberate trust asset).
- Reframe the comparison line from "Still cheaper than your call center" to: *"Less than one extra front-desk hire — and it captures the bookings you're losing today."* (Works for independents with no call center.)

### 8. Pilot & onboarding — *merge old Integration (5) + Pilot (8)*

- Eyebrow: "Try it risk-free".
- Headline: *"Live on your line in 5 days. 14 days to decide."*
- One unified timeline using the locked numbers:
  - **Days 1–5 — Onboarding:** kickoff, knowledge base, wire to booking system, go live day 5.
  - **Days 5–19 — Live:** 14 days on the real forwarded line; watch every transcript.
  - **Day 19 — Decision:** keep at $1,799/mo or walk away.
- The PMS/partner logo strip moves here, labeled in plain words: *"Works with your booking system on day one"* + the existing "running something else? we'll build it for your pilot" reassurance. `BrandLogo` set unchanged (HotelKey, Opera, Cloudbeds, Mews, Twilio, Stayntouch).
- Keep the guarantee box, wording aligned to locked guarantee.
- Old standalone Integration slide is removed (absorbed here).

### 9. Safe to try — *reworked Security slide, repositioned (NOT a founder bio)*

- Eyebrow: "Why it's safe to try".
- Headline: *"Nothing to lose by trying it."*
- Three plain-language reassurance items (replacing the TLS/AES technical grid):
  - **Your data is safe** — as protected as it already is in your booking system; encrypted, never sold.
  - **You stay in control** — you own every transcript and can export anytime; sensitive calls (medical, payment disputes) always route to a human.
  - **Built by operators** — made by hotel people, in Cincinnati, for the calls hotels keep missing. (Positioning line only — no fabricated biography.)
- Restate the guarantee as the closing risk-reversal: *"If Arvy doesn't capture at least one real booking in your 14 days, your onboarding fee is refunded. You risk a forwarded phone line — nothing else."*
- Honest status line retained: *"SOC 2 in progress, targeted Q3 2026."*

### 10. CTA — *sharpen*

- Eyebrow: "Ready when you are".
- Headline unchanged: "Let's get Arvy on **your line**."
- Add an **"offer in a box"** recap panel above/with the CTAs — three cells:
  - **What it is:** AI that answers your hotel's phone and books rooms, 24/7.
  - **What it costs:** $1,799/mo + $2,500 one-time setup.
  - **How to start:** 14-day risk-free pilot, live in 5 days, cancel anytime.
- Keep "Book a 30-min call" (primary, `BOOK_DEMO_URL`) and the email CTA. "Made in Cincinnati · Built by hotel operators" remains as reinforcement, no longer the only proof.

## Implementation notes

- Single file: `src/PitchDeckSales.tsx`. `MAIN_SLIDES` stays `10`; the `slides` array is re-ordered/renamed per the spec; `DeckChrome`, navigation, touch-swipe, print-mode logic unchanged.
- Reuse existing primitives (`Slide`, `Eyebrow`, `Highlight`, `SlideNumber`, `BrandLogo`, `ArryveMark`) and design tokens. New slides compose these, not new visual language.
- Interactive elements (`SlideROI` slider, `SlideMeetArvy` audio button) keep their handlers but the **static render must be complete and correct** before any interaction; default state shows the labeled example.
- `SlideHowItWorks` (tabbed) is split: mechanism content → new `SlideHowItPlugsIn`; the `scenarios` data → new static `SlideWhatArvyHandles` (no `useState`/tabs).
- `SlideIntegration` is removed; its timeline + `BrandLogo` strip fold into the merged `SlidePilotOnboarding`.
- `SlideSecurity` is reworked into `SlideSafeToTry` (plain language, guarantee restated, honest SOC-2 line).
- `SlideCTA` gains the offer-in-a-box panel.
- Keep `SlideNumber` indices sequential 1–10 after re-order.
- Verify the print path (`isPrintMode` renders all slides) reads as a complete static argument.

## Verification

- `npm run lint` (tsc `--noEmit`) and `npm run test` pass.
- Manual: load `/pitchsales.html`, advance all 10 slides; confirm each delivers its message with **no clicks**.
- Trigger print preview (print mode renders all slides); confirm the deck reads as a complete cold argument with no dead interactive affordances presented as required.
- Grep the file for "PMS", "OTA", "call center", "select-service"; confirm each surviving instance is glossed or removed.
- Confirm timeline numbers (5 / 14 / day 19) and pricing are identical on every slide that mentions them.

## Open items (slot later, not blocking)

- Real founder story can replace the "Built by operators" positioning line in slide 9 if/when the stakeholder provides it.
- ROI worked-example property size (60 rooms / 40 calls) is illustrative; adjust if a more representative profile is preferred.

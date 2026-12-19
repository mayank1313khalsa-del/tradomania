# Design plugins: what is installed, what works here, what was used

Checked 19 Dec 2026 on the owner's Mac, by reading each plugin's own files (its manifest and its
SKILL.md), not by guessing commands. The Mac has no Node.js, npm or Homebrew; Python 3.9 and
macOS JavaScriptCore are available. That decides most of what follows.

| Plugin | Installed | What it is | Can it run here | Decision |
| --- | --- | --- | --- | --- |
| 21st.dev (`21st`, magic-mcp 1.0.1) | yes | an MCP server at `https://21st.dev/api/mcp` for a catalogue of React + Tailwind (shadcn) components | **no**: its tools are not connected in this session; the server needs an `API_KEY_21ST` that is not set | not used; see below |
| Astryx (`astryx`) | yes | a design system with a CLI (`astryx build`, `astryx template`, `astryx component`) and `@astryxdesign/core` components | **no**: the `astryx` command is not on this Mac and needs `npm i -g @astryxdesign/cli` | its rules used as a reference only; see below |
| Hairline Create (`hairline-create`, MIT, Lucas Marques) | yes | a kernel (`kernel.js`) and rules for isometric line figures that answer the pointer | **yes**: the kernel is plain browser JavaScript; the Node build and look scripts are not available, so the skill's own no-Node path is followed | used for the Intelligence Centre figure |
| Hairline Adopt (`hairline-adopt`) | yes | rebuilds an existing SVG as a Hairline figure, through Hairline Create | yes, same limits | considered for the old logo; see below |
| Unslop (`unslop`, CC BY 4.0, Damir Sokolovsky) | yes | a review method: direction, then spacing, colour, icons, copy, type, layout, details, visuals, motion | yes (its scripts need Node; the method does not) | used for the interface review (phase G) |
| Hallmark (`hallmark`) | yes | a design method for new pages and, when named, a redesign and critique | yes (its scripts need Node; the method does not) | used for identity and the final critique (phase G) |

## Why 21st.dev is not used

Its components are React and Tailwind. Tradomania is plain JavaScript with its own CSS and no build
step, so every component would be rewritten rather than installed, and the MCP server cannot be
reached without a key. Nothing from 21st.dev is in the code. To use it later: get a free key at
21st.dev/mcp, set `API_KEY_21ST` in the plugin's settings, and treat what it returns as a reference
to rewrite, never as code to paste (licence, dependencies and accessibility checked first). No
project code or asset is ever sent to it.

## Why Astryx is a reference, not a dependency

Astryx's own instructions say: in an existing app that does not use Astryx, keep the current UI stack
unless asked, and its workflow needs its CLI and its React package. The brief says not to migrate the
vanilla JavaScript app for a plugin. Its principles that fit (tokens for every colour and size,
booleans named `is…`, inputs with a value and a change handler, every page from a template frame)
are applied in Tradomania's own CSS tokens and components.

## Hairline in Tradomania

`site/vendor/hairline/kernel.js` is Hairline's kernel, copied byte for byte (same sha256 as the
plugin's copy) with its MIT notice beside it. The figure is Tradomania's own file,
`site/js/figures/sieve.js`, and `site/js/ui/figure.js` hosts it the way the plugin's bench page does.

- **The figure.** Five plates stepping up and back, each with fewer holes than the one below: data,
  context, gates, decision, and what happened afterwards. The plate under the pointer slides out
  towards the reader and its holes light; the read-out names the stage in the reader's language.
  It sits at the top of the Intelligence Centre, above the real network of fifteen stages.
- **What it is not.** Decoration only. It reads no market data, no number on any page depends on
  it, and it never moves by itself: no autoplay, no ambient loop. Under reduced motion (the
  browser's setting or Tradomania's own) it lands at once.
- **Rules it leans on:** 01 hit (the pointer is tested against each plate's resting top, highest
  first, so a sliding plate cannot flip the choice), 02 order (45 ms stagger by distance),
  03 reach (followers move 32%, 12%, then 6% of the slide; the slide is clamped), 05 rest (a
  slight fan with the gates plate furthest out, one lit hole on the top plate).
- **Colours.** The kernel's five palette variables are set from Tradomania's own tokens
  (`.sigfig` in `site/css/app.css`), so it follows the light and dark themes; the figure itself
  sets no colour.
- **How it was checked.** Node is not installed on this Mac, so `build.mjs`, `validate.mjs` and
  `look.mjs` could not run. Instead: the bench page was assembled by hand (kernel and figure put in
  its two slots, nothing else changed); the validator's pattern list was ported line for line and
  passes on the figure (and on the plugin's own riffle example, as a check of the port); the figure
  was looked at in the in-app browser at rest, answering, at 240 px, at both slider ends and in both
  themes; every plate's read-out was checked; the drawing's box stays inside the 400 x 320 frame at
  the slider's far end (44 to 352 across, 52 to 282 down) and covers 46% of it at rest.
- **Not verified:** the eight-picture sheet that `look.mjs` makes, and whether the tour (data, gates,
  outcome, then leave) tells the figure's story to a person who presses play. The site does not
  play the tour.

Hairline Adopt was not used: the brief asks for one signature illustration, and the brand mark
stays as it is.

## Unslop in Tradomania

Unslop is by Damir Sokolovsky (@heydamir), CC BY 4.0. It was run as a review pass on the whole site,
with the brief's order of priority on top of it: nothing that carries a number, a risk control or an
honesty note was changed.

**Direction.** Product: a practice desk where beginners in India research NSE stocks and crypto and
paper-trade them, with the maths of every number shown and losses never hidden. Character: exact,
candid, patient. World: a trading desk at night, ink-navy screens and instrument readouts. Moments:
the price chart on Market analysis (opening range, entry, stop and target lines) and the Hairline
plates on the Intelligence Centre. Signature: every price carries its source and age in small text,
such as "Delayed, 25 h ago".

**Signs found and what changed.**

- Colour washes behind the page and in the Home hero: removed; plain surfaces.
- The logo, a sparkle in a cyan-to-violet tile with a coloured glow (and the same favicon): now a flat
  tile with the product's own glyph, a candlestick, in cyan.
- Primary buttons in emerald-to-cyan and violet-to-teal gradients with coloured glows: one calm button,
  the primary text colour as its fill with dark text, the same in both themes.
- A pulsing "live" dot, a breathing glow on the running analysis step, and a scan line sweeping the
  pipeline: static. The loading skeleton keeps its shimmer, which only runs while data is loading.
- Uppercase, widely tracked labels (page eyebrows, evidence lists): sentence case. Headings 700 to 600.
- Cards, analysis states and tiles washed in a hue: plain surfaces; the meaning stays in the hairline
  colour, the title and the icon. Gradient progress bars and glowing pipeline wires: solid colours
  that mean something (cyan running, amber warning, red failed).
- Emoji used as icons (twelve lessons, nine badges, the onboarding choices, a flag in the market
  switch): line icons from the site's own set, five of them new in the same style, all at a 1.5 stroke.
- The greeting headline "Good afternoon": the day, in IST. The quiz's "Right!": "Right".
- Pills everywhere: radius by size (tags 6, controls 8, tiles 12, cards 16, panels 20).
- Cards lifting on hover, scaling nav icons, a toast with an overshoot, `transition: all`: colour and
  border changes on one ease curve, with the properties named.
- Shadows under dark cards: hairlines only (a small neutral shadow in the light theme). The floating
  "Explain simply" button lost its violet glow and glass.

**Kept.** The layout, every section and its order, the content, and the brief's palette (navy,
graphite, emerald, cyan, violet, amber, red), now used one hue at a time. No images were generated
and no story video was made.

(Filled in as each phase lands: where each plugin was used and why.)

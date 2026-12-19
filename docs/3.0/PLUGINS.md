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

`site/vendor/hairline/kernel.js` is Hairline's kernel, copied unchanged with its MIT notice. The
figure that uses it is Tradomania's own file. The Node scripts (`build.mjs`, `validate.mjs`,
`look.mjs`) could not run here; the figure was checked against the ten rules and the validator's
list by reading, and looked at in the in-app browser, as the skill's no-Node path says.

(Filled in as each phase lands: where each plugin was used and why.)

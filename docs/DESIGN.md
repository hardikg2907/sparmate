# Sparmate: design guide

How the web app looks, behaves and is put together. Read it before you change anything under `src/web`.

## 1. What the design is for

One backend developer trains here for the level picked in Settings, often after a full work day. The rounds go wrong in
four known ways, and every screen helps with at least one of them:

| What goes wrong | What the app does |
|---|---|
| Time runs away in the first steps | A quiet clock that knows the step, one soft sound and one line from the interviewer when a step's time is used |
| The candidate waits to be led | The goal of the current step sits next to the work; the move to the next step stays with the candidate |
| The answer has no structure | The five-step and seven-step methods stay visible, one frame or file section per step |
| Gaps come back | After the score, one gap to fix first, and the lesson for it |

| Screen | Its one job |
|---|---|
| Today | Start today's round |
| Practice | Choose what to practise next |
| Progress | See what gets better and what does not |
| Room | Work, and talk to the interviewer |
| Debrief | Learn how it went, then fix the gaps |
| Drill | Train one skill for 10 to 15 minutes |
| Usage, Settings | Look something up, or set it once |

## 2. Principles

1. **The work is the loud thing.** The question, the board and the code get the size and the space. Time, status and
   controls stay quiet until they need attention.
2. **No boxes by default.** A section is a heading and its content on the page, with space around it. A border means
   "this reads as one object". Lists are rows with hairlines between them.
3. **Colour is a word's colour.** It always means something: blue for links, focus and a paused round, green for good,
   amber for needs attention, red for bad. A state has an icon and words as well, so colour is never read alone. There
   are no coloured dots or squares without text.
4. **The main action is ink.** Black on white, white on black. One per area.
5. **One gradient.** A thin blue to aqua wash, behind the next thing to do or at the top of a page with one job. At most
   one on a page.
6. **Say it once.** A number or a label that another element on the screen already shows is left out.

## 3. Foundations

All tokens are in `src/web/styles.css`. Both themes define the same names; dark is the default for a new install.

- **Colour.** White or pure black page, neutral greys, the four meanings above. `--faint` is the lightest text allowed
  and still has a contrast of 4.5:1 on the page. The room's board and editor read the same tokens
  (`src/web/board/board.css`, `src/web/monaco-setup.ts`).
- **Type.** Geist for the interface, Geist Mono for code and file paths. Weights: 400 text, 500 controls, 550 and 600
  headings. Numbers that change use `tabular-nums`.

| Token | Size / line | Used for |
|---|---|---|
| `text-meta` | 13 / 18 | dates, labels, help |
| `text-ui` | 14 / 20 | controls and rows |
| `text-body` | 15 / 24 | reading text |
| `text-lead` | 17 / 24 | section titles |
| `text-title` | 24 / 30 | a problem or a type name |
| `text-display` | 32 / 38 | page titles |
| `text-mega` | 52 / 56 | the one large thing on Today and a total |

- **Space.** A 4 px grid. Rows are 38 to 44 px high; targets on a phone are at least 40 px.
- **Radius.** 6 px pills, 8 px controls, 10 px floating layers, 14 px panels.
- **Depth.** Only floating layers (menus, popovers, dialogs, toasts) have a shadow.
- **Icons.** Lucide at one stroke weight, through `src/web/components/icons.tsx`. An icon stands beside words, or its
  control has a name and a tooltip.

### Motion

Motion answers an action or marks an arrival, and it is small: sections fade in and rise 10 px once per page, controls
change colour in 150 ms, floating layers grow from their trigger, pages cross-fade. Nothing loops except the typing dots,
the spinner and the skeleton. The room never moves by itself, because the board measures its own position. With
`prefers-reduced-motion` nothing moves.

## 4. Components

`src/web/components/ui/` follows shadcn/ui on Radix, and `components.json` describes it for the shadcn tool. Use these
before writing a new one: button, badge, card (`flat`, `sunken`, `wash`), segmented switch, tabs, popover, menu, dialog,
alert dialog, tooltip, select, switch, checkbox, input, command list, disclosure, empty state, skeleton, banner, alert.

Shared pieces that keep screens in step:

| Piece | Rule |
|---|---|
| `StandingPill` with `standingOf` | The only way to show where a problem stands: "18 min left" (blue), "Redo due" (amber), "Pass, 22 Oct" (green). A problem nobody tried shows nothing. |
| `SkillMeter` | A skill score as four short bars. Only the weakest skill in a list is amber. |
| `ROUND_TYPES` in `src/shared/roundTypes.ts` | Pages loop over the round types. They never name one. |
| `src/web/lib/verdict.ts` | The words for a result. The judge's stored terms never reach the screen. |

| Stored value | On screen |
|---|---|
| `strong_hire` | Strong pass |
| `hire` | Pass |
| `lean_no_hire` | Close, not yet |
| `no_hire` | Not yet |

### Adding a round type

Add its ID and definition in `src/shared/roundTypes.ts`. The compiler then asks for what else it needs: durations,
problem sections, scoring dimensions, gap rules, prompts and names. Practice, Progress, Settings and the jump palette
list it by themselves. A type is not shown before it works.

## 5. Screens

```
 Today ──Start──► Room ──End or time up──► Debrief ──► coach
   │                ▲
   ├─ Practice ─────┘  round types, DSA log, drills, any question
   └─ Progress         this week, skills, history
```

| Address | Shows |
|---|---|
| `/` | Today |
| `/practice`, `/practice/<type>` | One round type: the next problem, all problems, skills, drills due |
| `/practice/dsa` | The DSA log |
| `/practice/drills`, `/practice/drills/<id>` | All drills, the history of one drill |
| `/practice/new` | Practise any question |
| `/progress` | This week, skills, history (`#history`) |
| `/settings`, `/usage` | Settings, model usage |
| `/session/<id>`, `/gym/drill/…` | A room or its debrief, a drill |

Old addresses redirect in place (`LEGACY_PATHS` in `src/web/router.tsx`).

### Today

The date and the week on one line, then one panel in the wash: an icon tile with the type, the difficulty and the
length, the problem as the largest text, the opening question, Start, and the switch between Interview and Guided. The
steps of the round with their minutes stand on the right, or under the actions on a narrow screen. A second try adds the
minutes of the last one, and a paused round ticks the steps worked on and marks where it stopped. The panel also handles
a DSA day (what was solved this week), a rest day (the next planned days) and the first run. "Also waiting" lists at most
three rows, each with an icon tile: an unfinished round, drills, redos. More waiting work changes the numbers in a row
and never adds one. Everything else belongs to Practice or Progress.

### Practice

A rail of round types with what is due, then DSA and "Practise any question". A type shows the next problem in the
wash panel, its problems in groups (Pick up again, Not tried, Passed) and beside them the skills and the drills due. A
row shows its action on hover, on focus and always on a touch screen. The DSA page is a log, not a scored round.

### Progress

The week in numbers and its focus skill, skills over time per round type, then every past round.

### Room

```
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ ←  URL Shortener  Interview      9:24 High-level design   20:08 left   ⟨⋯⟩   │ 52 px
 ├━━━━━━━━━━━━━━━━━━━━━━━━━━━─────────────────────────────────────────────────  │  3 px
 │ The step's goal                          Next: Deep dives         ⟨views⟩    │ 46 px
 ├───┬──────────────────────────────────────────────────────┬───────────────────┤
 │ ▢ │                                                      │ older messages    │
 │ ▢ │                  board, or code and console          │ the newest        │
 │ ▢ │                                                      │ question, larger  │
 │ ▢ │                                                      │ ⟨reply⟩           │
 └───┴──────────────────────────────────────────────────────┴───────────────────┘
```

- **Time is one small item.** The time left in the step and the step's name sit in the middle of the header, and the time
  left in the round is small grey text at the right. The 3 px line under the header repeats the plan in grey and is
  decoration. A press on the time opens the list of steps with used and planned minutes, and a press on a step moves there.
  An arrow after the step's name shows that it opens.
- **The next step is always in sight.** The sub bar holds a quiet "Next: <next step>" button during the whole step.
- **Pacing in a timed round.** When a step's planned time is used, the time turns amber and counts over ("+0:12"), two
  soft tones play once, and that button becomes a filled "Go to <next step>" beside the time that step has left. The interviewer says
  one short line at the next pause. Nothing moves the candidate, each step gets one nudge, and minutes saved early roll
  forward. The speaker button turns the sound off and the browser remembers it. Guided and gap-practice rounds count up
  and have no nudge.
- **The problem** opens in a pane that pushes the board, so it never covers the work.
- **The conversation** puts the newest question in large text and mutes the older ones. The candidate's own replies sit
  in grey boxes. The composer always says whether the microphone is on.
- **A pause** covers the work and leaves one large Resume. Ending asks first; holding the button ends at once.
- The hidden pane of a code round stays mounted, because the board and the editor take seconds to start.

### Drill

Header with a quiet countdown, the task as the largest text at the left, the answer at the right. The result names the
outcome in words, then what to improve, and offers one next action.

### Debrief

```
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ ←  URL Shortener  HLD interview, date, time used    What the judge saw  Ref… │ 52 px
 ├───────────────────────────────────────────────────────┬──────────────────────┤
 │ Pass at mid-level                                     │ Scores   Coach       │
 │ Two sentences of the summary. Read the full summary   │ Technical depth  2/4 │
 │ ┌ Fix this first ───────────────────────────────────┐ │ …weakest first       │
 │ │ the gap, why it matters            Teach me this  │ │                      │
 │ └───────────────────────────────────────────────────┘ │                      │
 │ the other gaps, one row each                          │                      │
 │ Step by step, one row each          time   coverage   │ ⟨Ask the coach…⟩     │
 └───────────────────────────────────────────────────────┴──────────────────────┘
```

- **One screen says the result, the one thing to fix and how each step went.** Everything behind them opens in place or
  in a wide side panel.
- **The result is in ink.** It is a few words at 44 px, never coloured.
- **The one card is the wash.** It holds the only primary button on the page.
- **Rows open in place**, several at a time, and are at least 44 px high. Their columns follow the width of the column,
  not of the window, and wrap under the name when it is narrow.
- **The right column has two tabs**, Scores and Coach, and is 400 px wide until it is dragged. The chat stays mounted
  behind the scores, inert, so its place, draft and voice settings survive, and it neither listens nor speaks there. A
  reply that arrives meanwhile turns the tab into "Coach, new reply".
- **On a phone** it is one scrolling page without tabs: the scores follow the card and the coach is the last section.

## 6. Labels and hooks that stay frozen

Scripts and tests depend on these.

- Text "Sparmate" on Today (`scripts/smoke-ui.mjs`).
- A button whose text contains "End interview" in the room, and a confirm button whose text is "End interview"
  (`scripts/e2e/ui-tour.mjs`).
- Text "What the judge saw", "Strengths" or "Teach me" on the debrief (`ui-tour.mjs`).
- The room's back link `a[aria-label="Back to Today"]`, its leave confirm button "Leave", and Ctrl+M for the
  microphone (`scripts/e2e/voice-lifecycle.mjs`).
- The room root keeps `flex h-full`, the room never scrolls as a whole, and no scroller sits inside another
  (`scripts/e2e/layout-check.mjs`).
- The frame (`html`, `body`, `#root` and the room and debrief roots) uses `overflow: clip`, so it cannot scroll even from code. A page
  jumps to a section with `scrollToInScroller` (`src/web/lib/scrollInScroller.ts`), never `scrollIntoView`, so only its own
  scroller moves (`scripts/e2e/layout-check.mjs`).
- Selectors that `layout-check.mjs` reads: `ol[aria-label="This week's plan"] > li`, `header nav[aria-label="Main"] a`,
  `[role="group"][aria-label="Scores by dimension"] button > span:first-child`, `.progress-subnav a`, `[role="log"]`,
  one `main` and one `header` per page, "Jump to" and "Skip to main content".
- `window.__irBoard` and `window.__irShell` with `?testhooks=1`, and the `__fixtureLog` in fixture mode.
- Fixture names: `home` (Today), `library` (Practice at the first round type), `library-new`, `gym` (all drills),
  `drill-detail` (the history of one drill), `drill-dialogue` (a dialogue drill after its first question), `dsa` (the DSA
  log), `progress`, `history` (Progress at History), `settings`, `usage`, and the room and debrief fixtures. URL
  parameters: `fixture`, `theme`, `mode`, `status`, `error`, `reason`, `offline`, `timeup`, `preparing`, `now`
  (a date), `unfinished=0`, `username`, `plan`, `testmode=0`, and for Today `today=first` (no rounds yet, no drills) and
  `today=rest` (today's slot of the plan becomes rest).

## 7. Dependencies of the interface

| Package | Licence | Why it is needed |
|---|---|---|
| `@fontsource-variable/geist`, `@fontsource-variable/geist-mono` | SIL Open Font License 1.1 | The typefaces, served by the app itself |
| `radix-ui` | MIT | Accessible dialog, menu, select, tabs, tooltip, popover and form behaviour |
| `cmdk` | MIT | The keyboard list of the jump palette |
| `lucide-react` | ISC | One icon set; only the icons in use are bundled |
| `class-variance-authority`, `clsx`, `tailwind-merge` | Apache 2.0, MIT, MIT | Variants and class names |
| `sonner` | MIT | Toasts |
| `tw-animate-css` (dev) | MIT | Enter and exit animations of the floating layers |

Versions are pinned exactly in `package.json`. Nothing loads from the network, and the content security policy allows
what these packages do (`font-src 'self' data:`, `style-src 'self' 'unsafe-inline'`).

## 8. Checking a change

- `npm run verify`, which includes the layout and scroll check.
- Look at the screen in both themes, at 1440 and at 390 px, with the fixtures above.
- Contrast of 4.5:1, a name on every control, visible focus, headings in order, and reduced motion.
- `node scripts/capture-docs-screens.mjs` after a visible change, for the images in `docs/screens/`.

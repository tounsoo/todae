# @tounsoo/todae

## 0.13.3

### Patch Changes

- - `usePopover`: fall back to `triggerRef` when restoring focus on close after opening while focus is on `document.body`, and guard closed `Popover.Root` elements against consumer `display` overrides. ([#602](https://github.com/tounsoo/todae/pull/602))
  - `Drilldown.Root`: snap controlled stack resets without sliding when the enclosing overlay is closed, clear view memory on surface close, and support persistent `Drilldown.Trigger` buttons outside `Drilldown.Viewport`.
  - `Menu.Root`: add an optional `restoreFocusRef` prop and restore focus when an open menu unmounts after removing its row.
  - `useHotkey`: skip page-level shortcuts while a modal dialog is open unless `allowInModal` is `true`.

- - `Field.NumberInput`: commit the typed draft before calling the consumer `onBlur` handler. ([#601](https://github.com/tounsoo/todae/pull/601))
  - `Contents.Root`: add `scroll="container"` so `Contents.Link` clicks scroll an overflowing ancestor container directly to the heading's scroll-padding and scroll-margin line without jumping the outer page.

## 0.13.2

### Patch Changes

- Ship the official consumer Agent Skill (`skills/todae/SKILL.md`, exported at `@tounsoo/todae/SKILL.md`) covering Todae composition rules, Tailwind CSS v4 layer setup, MCP lookup/check workflow, and company token layering. ([#578](https://github.com/tounsoo/todae/pull/578))

- Export `@tounsoo/todae/eslint`, a dependency-free ESLint v9+ flat-config plugin (`recommended` and `rsc` presets) covering `no-bare-namespace`, `no-invalid-render-prop`, `no-field-typed-input`, `prop-naming`, and `prefer-server-entry`. ([#579](https://github.com/tounsoo/todae/pull/579))

- Export `@tounsoo/todae/stylelint`, a dependency-free Stylelint plugin and `createConfig` helper (`no-raw-value`, `disabled-state`, `focus-ring-token`, `known-token-var`, and `tailwind-layer-order`) parameterized against Todae and company token catalogs. ([#580](https://github.com/tounsoo/todae/pull/580))

- Add `onContextOpen` to `Menu.ContextTrigger`, ignore modified `ContextMenu` keypresses, allow `as="span"` on `Stack.Root`, and space direct `<form>` children inside `Dialog.Root` with `dialog.gap`. ([#600](https://github.com/tounsoo/todae/pull/600))

- Document `@tounsoo/todae/field`, `--tailwind`/`--figma` exports, linting plugins, `useStreamingStatus`, and recent recipes in the package README and shipped `SKILL.md`. ([#597](https://github.com/tounsoo/todae/pull/597))

- Added the `@tounsoo/todae/field` subpath entry so `import * as Field from '@tounsoo/todae/field'` tree-shakes unused `Field` controls while keeping the same `Field.*` JSX. ([#590](https://github.com/tounsoo/todae/pull/590))

- `Contents.Root` now releases a clicked link's current state reliably when its section scrolls out of view. ([#589](https://github.com/tounsoo/todae/pull/589))

- Refresh scroll-edge arrows before and after `revealRing` on `focusin` so focus-driven scrolls update arrow visibility and scroll padding immediately (fixing stale arrows in right-to-left tab lists in Firefox). ([#587](https://github.com/tounsoo/todae/pull/587))

- Add an `orientation` prop (`"horizontal" | "vertical"`, default `"horizontal"`) to `Separator.Root` so a native `<hr>` can draw a vertical rule with `aria-orientation="vertical"` and inline separator spacing. ([#585](https://github.com/tounsoo/todae/pull/585))

- Move focus into the shown panel when `Splitter.Root` hides the focused panel or handle via `show`, and resolve `useFocusHandoff` to its latest `to` target when the target changes on the same commit as unmount. ([#599](https://github.com/tounsoo/todae/pull/599))

- Add `@tounsoo/todae/strings/ko` with Korean strings for `StringsProvider`. ([#574](https://github.com/tounsoo/todae/pull/574))

- Add `--figma <file>` to `todae-tokens build` and export `exportFigmaVariables` from `@tounsoo/todae/tokens-builder` to emit Figma Variables JSON with collections, modes, variable aliases, scopes, and web CSS custom property syntax. ([#581](https://github.com/tounsoo/todae/pull/581))

- Export `@tounsoo/todae/tailwind.css` with Tailwind CSS v4 `@theme inline` mappings for Todae's foundation tokens, and add `--tailwind <file>` to `todae-tokens build` (plus `tailwind` on `CompanyTokensResult`). ([#572](https://github.com/tounsoo/todae/pull/572))

- Added `useStreamingStatus` for throttled, screen-reader-accessible lifecycle and milestone announcements during streaming AI responses and tool calls. ([#593](https://github.com/tounsoo/todae/pull/593))

## 0.13.1

### Patch Changes

- Export `DEFAULT_STRINGS`, augmentable `TextVariants` (emitting `data-variant` on `Text.Root`), and runner-agnostic jsdom polyfills at `@tounsoo/todae/test-setup`. ([#568](https://github.com/tounsoo/todae/pull/568))

- Add asymptotic rubber-band overdrag to `BottomSheet` and pointer swipe-to-dismiss (`swipeDirection`) to `Toast.Region`. ([#569](https://github.com/tounsoo/todae/pull/569))

- Add `api-check` and `consumers` subcommands to `todae-tokens`, optional `--api` snapshot output on `todae-tokens build`, and programmatic `checkTokenApi` and `reportTokenConsumers` exports on `@tounsoo/todae/tokens-builder`. ([#567](https://github.com/tounsoo/todae/pull/567))

- Add opt-in `tooltip.motion.scale` for `Tooltip` cold-open growth and `togglegroup.motion.duration` / `togglegroup.motion.easing` for a sliding active thumb in horizontal single-select `ToggleGroup`. ([#570](https://github.com/tounsoo/todae/pull/570))

## 0.13.0

### Minor Changes

- The token build and ThemeProvider's override check now hold `calendar.day.fg.range` on `calendar.day.bg.range` to APCA Lc 60 over `popover.bg` and each page surface, as they already did for a selected option's text. ([#531](https://github.com/tounsoo/todae/pull/531))
  
  - If your theme's calendar range text misses Lc 60 on its tint, `todae-tokens build` now fails and names the nearest lightness that passes. Set that lightness, or retune the pair in your resolver's contrast list.

- Calendar.Grid days and OptionList options with an OptionList.OptionDetail are named by everything they show, so they pass WCAG 2.5.3 Label in Name. ([#526](https://github.com/tounsoo/todae/pull/526))
  
  - A Calendar.Grid day with `renderDay` content is named by its date and then that content, such as "Tuesday, October 13, 2026 Review", and has no description. Find it by that name, or by a name that starts with the date.
  - A day button is named by its content, not `aria-label`, and shows its number in the locale's digits. Read a day's date from its accessible name, not `aria-label`.
  - An OptionList.Option with an OptionList.OptionDetail is named by its title and then its detail, such as "Apple Crisp and sweet", through `aria-labelledby`, and the detail is no longer its `aria-describedby`.

- Add motion presets, `MotionProvider` and `useMotion` on `data-motion` (`standard`, `snappy`, `expressive` and `calm`), and the `linearEasing` token type for springs, written as CSS `linear()` with a `cubicBezier` fallback and the plain enter curve under reduced motion. A spring set through ThemeProvider `overrides` follows reduced motion in CSS too. ([#540](https://github.com/tounsoo/todae/pull/540))
  
  - A company token package that sets a motion role (`motion.<role>.duration.*`), a component's `motion.easing.enter` or `exit`, `popover.motion.scale` or `dialog.motion.offset` in its `contract` set moves it to a context of a `motion` modifier, such as `standard`, whose `dev.todae` extension is `{ "layer": "motion", "attribute": "data-motion", "inputs": true }`, as `examples/fernway` does.
  - A ThemeProvider override of one of those tokens no longer reaches inside a nested `MotionProvider`; set it inside the provider, or set the preset's token in your token package.

- The token build and ThemeProvider's override check now hold the selected tab's `tabs.indicator.color` on `tabs.border` and the Contents marker `contents.marker.color` on `contents.rule.color` to APCA Lc 30, as they already did for progress fills on `progress.track`. ([#546](https://github.com/tounsoo/todae/pull/546))
  
  - If your theme's tab indicator or contents marker is about as light as the line it lies on, `todae-tokens build` now fails and names the nearest lightness that passes. Set that lightness, give `tabs.border` and `contents.rule.color` a color of their own, or retune the pair in your resolver's contrast list.

- Tree's child groups grow and shrink as a branch opens and closes, with a fade, on `tree.motion.*`, in every engine, by CSS alone, and only fade under reduced motion. ([#543](https://github.com/tounsoo/todae/pull/543))
  
  - `Tree.Group` no longer takes `aria-hidden` or `inert`: a closed group sets both itself, with `hidden`, so remove them from your `Tree.Group`.
  - A branch `Tree.Item` is now a grid and its closed `Tree.Group` keeps a box at no height instead of `display: none`, so drop a stylesheet rule that sets `display` on either, or that counts on a closed group having no box, and expect anything an item holds besides its `Tree.Label` and `Tree.Group` to sit after the group.

### Patch Changes

- Add `button.base.motion.press.scale`, an opt-in press scale for `Button.Root` that is 1 by default, so nothing moves until a theme sets it; a pressed button then shrinks by a transform and grows back on `control.motion`, keeps its hit area and moves nothing around it, and never scales under reduced motion. ([#538](https://github.com/tounsoo/todae/pull/538))

- Scroll edge arrows now scroll when the pointer rests on the part of an arrow that a macOS overlay scrollbar lies over in Safari. ([#533](https://github.com/tounsoo/todae/pull/533))

- Scroll edge arrows now stop when a press in a macOS overlay scrollbar under an arrow starts a thumb drag in Safari, so the drag scrolls the list instead of fighting the arrow. ([#534](https://github.com/tounsoo/todae/pull/534))

- Add `control.motion.extended.duration` (0ms by default, so nothing moves until a theme sets it), which fades the hover colors of Calendar, Contents, Field, Form's summary buttons, Mention, Nav, Splitter, Tabs and Tree on `control.motion.easing`, as Button, Chip, Link and Pagination already fade theirs. ([#539](https://github.com/tounsoo/todae/pull/539))

- Add opt-in motion tokens that start at 0 (`popover.motion.offset`, `tooltip.motion.offset`, `tabs.motion.panel.duration`), a `variant="shimmer"` for `Skeleton.Root` with `skeleton.shimmer.color`, and a Steps status color fade (`steps.motion.duration`) and Menu and OptionList check marks that grow in (`menu.item.check.motion.duration`, `option.check.motion.duration`), each 0ms by default so nothing moves until a theme sets it. ([#525](https://github.com/tounsoo/todae/pull/525))

- With `popover.motion.offset` or `tooltip.motion.offset` set, Popover, Menu, the field pickers and Tooltip now slide in Safari too, and a closing Popover slides back toward its trigger instead of jumping onto it and fading there. ([#529](https://github.com/tounsoo/todae/pull/529))

- The package README's For AI agents section says that `get_docs_page` returns example stubs, and that `get_example` returns an example's code. ([#520](https://github.com/tounsoo/todae/pull/520))

- Tabs: the indicator now slides every time a tab is selected in Chrome, including a later tab chosen by a click or an arrow key while focus is on another tab, where it used to jump. ([#548](https://github.com/tounsoo/todae/pull/548))

## 0.12.1

### Patch Changes

- OptionList.OptionDetail adds a second line under an option title. ([#498](https://github.com/tounsoo/todae/pull/498))

- CodeBlock wraps long lines when asked, and Menu.Item can show a leading icon and a trailing shortcut. ([#502](https://github.com/tounsoo/todae/pull/502))

- A modal Dialog, Drawer, BottomSheet, or a dialog opened with useModalLayer no longer narrows a page that had no scrollbar. ([#501](https://github.com/tounsoo/todae/pull/501))

- ToggleGroup wraps onto more than one line, keeps a single selection when required, and styles an unpressed segment border with togglegroup.item.border.default. ([#499](https://github.com/tounsoo/todae/pull/499))

- Button.Root accepts variant="critical", a filled irreversible action colored from the danger and status critical tokens. ([#496](https://github.com/tounsoo/todae/pull/496))

## 0.12.0

### Minor Changes

- useLaneDrag can drag out a new place on empty lane space when you pass onCreate. ([#487](https://github.com/tounsoo/todae/pull/487))
  
  - `useLaneDragState` reads `LaneDragChange | LaneCreateDrag | null`. A create is `{ kind: 'create', id: null, from: null, to, verdict: null }`. `onDrop` still receives only `LaneDragChange`. A switch over every kind, or code that reads `state.id` as a string, has to handle the create, where `id` is null.
  - A press on `[role="button"]` or a tab stop (`tabindex` of 0 or more) inside an item's handle does not start a move. Those controls keep the press.

### Patch Changes

- Calendar.Grid takes renderDay to draw content inside each day, read as that day's description, and showOutsideDays to draw the leading and trailing days. ([#483](https://github.com/tounsoo/todae/pull/483))

## 0.11.3

### Patch Changes

- Slider.Root can take two thumbs for a range, paints a disabled thumb and fill with GrayText, and draws a single filled track in Chrome 135 and later, Safari, and Firefox. ([#477](https://github.com/tounsoo/todae/pull/477))

## 0.11.2

### Patch Changes

- useReorder: the handlers in the props from getItemProps, getHandleProps and getListProps now keep their identity from render to render when you pass no handler of your own, so a memoized row that takes getItemProps(index) spread renders only when its own item props change, not on every drag step of a long list. ([#462](https://github.com/tounsoo/todae/pull/462))

- OptionList no longer renders a whole list a second time when its option labels change. ([#454](https://github.com/tounsoo/todae/pull/454))

- useLaneDrag counts the board's `scroll-padding` as a strip that sticky parts, such as lane names, cover. The board scrolls while the pointer is near that strip or over it, and a drop over it lands wholly in view where the item fits, so an item reaches the start of a lane under its name. The edge now counts from inside the board's border and scrollbars, and a board that already has `scroll-padding` starts scrolling that far in. ([#466](https://github.com/tounsoo/todae/pull/466))

- Add the `useLaneDrag` hook, which lets people drag items along lanes that share one axis, such as talks on a conference's stages, with snapping, resizing and a conflict check you supply, and `useLaneDragState` to show the drag without rendering the board on every move. ([#463](https://github.com/tounsoo/todae/pull/463))

## 0.11.1

### Patch Changes

- useReorder takes items from other lists that share a group from the new useReorderGroup, and its new getListProps lets a drop land in a gap, below the last item or in an empty list. ([#455](https://github.com/tounsoo/todae/pull/455))

## 0.11.0

### Minor Changes

- Every package entry now loads with `require()` as well as `import`, `@tounsoo/todae/package.json` is exported, and the repo-only token scripts and files no longer ship. ([#437](https://github.com/tounsoo/todae/pull/437))
  
  - `engines.node` is now `^20.19.0 || >=22.12.0`. Use Node 20.19, 22.12 or later.
  - `todae-tokens self` is gone. It rebuilt Todae's own files inside the installed package; use `todae-tokens build --resolver <file>` for your tokens.

### Patch Changes

- Repeated parts cost less each: number inputs, step and close buttons, Disclosure, OptionList, scroll areas, chip inputs and Toolbar share their observers and page listeners, a highlighted Field.Textarea batches its style reads, and ThemeProvider leaves its development contrast check out of production builds. ([#438](https://github.com/tounsoo/todae/pull/438))

- Button.Root now mounts its tooltip only when one can show, the first time the pointer or keys reach an icon-only button or find a label cut, so a Button the person never reaches holds no tooltip state; its tip is hidden from screen readers and no longer joins aria-describedby, so the name is read once. ([#449](https://github.com/tounsoo/todae/pull/449))

- Tree and Toast.Region render less as they are used. A click or key in a Tree renders each item once, and only the group of an item that opens or closes. A new or changed toast renders only that toast. ([#445](https://github.com/tounsoo/todae/pull/445))

- Calendar makes each date formatter once per locale instead of on every render, and in development `Calendar.Root` logs an error when a new `isDateDisabled` on each render keeps a range's far days out of reach. ([#435](https://github.com/tounsoo/todae/pull/435))

- Popover, Menu, Tooltip and Coachmark stay open on an Escape that cancels an IME composition; Dialog, Drawer and BottomSheet log a development error when open with no name, and a blank `aria-labelledby` falls back to the Title; OptionList gets typeahead, leaves modified keys to the page and leaves keys pressed in a field inside it to that field; useCombobox leaves Shift, Ctrl and Meta with the arrow, Home and End keys to the input; Tree keeps two toggles made before a render; Splitter drags when pointer capture fails. ([#439](https://github.com/tounsoo/todae/pull/439))

- Table.SortButton no longer shows an arrow on an unsorted column on touch screens. ([#451](https://github.com/tounsoo/todae/pull/451))

- `parseDateTime`, `parseDate` and `parseTime` are faster: they work out each digit's value only once, and `parseDateTime` splits each part of the text into words once, however many ways it tries to cut it. ([#448](https://github.com/tounsoo/todae/pull/448))

## 0.10.1

### Patch Changes

- Field.Root uses about 1 kB less memory per field: its internal registry keeps its methods on a shared prototype and makes each collection only when a part needs it. ([#430](https://github.com/tounsoo/todae/pull/430))

## 0.10.0

### Minor Changes

- Field gets typed inputs for dates and times, and one Field.Picker that opens any panel. ([#425](https://github.com/tounsoo/todae/pull/425))
  
  - New: Field.DateInput, Field.TimeInput, Field.DateTimeInput and Field.DateRangeInput. Each is a text input the person types into in the locale's own formats. It reads the text on blur, Enter or a submit, sends the value as HTML writes it, and blocks a submit while the text says no value.
  - New: Field.Picker, a button in the field that opens a popover around a Calendar.Root, an OptionList.Root, a ColorPicker.Root or a panel of your own. A pick in a Calendar or OptionList closes it, unless `closeOnPick` is false. Beside a typed input it takes its name and glyph from that input, and with `swatch` it is a color swatch.
  - Field.Picker's popover opens under the whole field. Where the panel is taller than the room above and below the field, as a calendar with times under it can be on a phone, it fits the room on one side and scrolls, in browsers with CSS `position-area`.
  - New: `timeOptions`, the times for an OptionList of times.
  - Breaking: Field.DatePicker, Field.TimePicker, Field.DateTimePicker, Field.DateRangePicker and Field.ColorPicker are removed. Use a typed input with a Field.Picker beside it, or for a color, a Field.TextInput beside a Field.Picker with `swatch`. Field.Picker sends no form value of its own.
  - Breaking: the `field.date-time.gap` and `field.date-time.list.max-height` tokens are removed. The date and time picker is now a docs recipe.
  - Breaking: Strings has a new `picker` string, Field.Picker's name with no typed input beside it and no `swatch`. A full Strings object of your own needs it; StringsProvider's partial strings don't.

- The shipped prop schema now matches the TypeScript types, and RadioGroup.Root takes `defaultValue={null}`. ([#423](https://github.com/tounsoo/todae/pull/423))
  
  - Progress.Root, Meter.Root and Slider.Root take a number or string `value`, not a string list, and so does Slider.Root's `defaultValue`.
  - themeOverrideStyle takes an object of override values, null or undefined, instead of `unknown`. Cast input you haven't checked.
  - `schema/components.json` and the docs MCP named two hook options wrongly. They now list useHotkey's `options.enabled` and useAnnouncer's `options.politeness`; the hooks themselves haven't changed.

### Patch Changes

- The package README has a For AI agents section: where the MCP server and the installed props schema are, and five rules for composing Todae's parts. ([#418](https://github.com/tounsoo/todae/pull/418))

- Field.Picker: a popover too tall for the room on either side of its field keeps its scroll in Chromium and Safari, so the end of a long panel can be reached. Before, those engines placed it again whenever a style on it changed, such as a scroll arrow showing, and its scroll jumped back to the top. ([#428](https://github.com/tounsoo/todae/pull/428))

- Text.Root with lines opens no tip when a tap or click focuses editable text, which browsers ring for any focus; keys still open it. ([#421](https://github.com/tounsoo/todae/pull/421))

## 0.9.0

### Minor Changes

- Field.OneTimeCode's caret blink reads field.code.caret.motion.duration, and Conversation.ScrollButton's glide reads the new conversation.motion.duration.glide and keeps the same pace at any refresh rate. ([#411](https://github.com/tounsoo/todae/pull/411))
  
  - Rename the `field.code.caret.blink-duration` theme override to `field.code.caret.motion.duration`, and `--todae-field-code-caret-blink-duration` to `--todae-field-code-caret-motion-duration`.

- The overlay motion tokens are simpler: Dialog, Drawer, BottomSheet, Toast, Popover and Coachmark now point their own `motion.easing.enter` and `exit` straight at the core `motion.easing.*`, Toast's rise is `toast.motion.offset`, and Coachmark's popup times its fades with `coachmark.motion.*`, as its scrim does. Nothing looks different. ([#410](https://github.com/tounsoo/todae/pull/410))
  
  - `overlay.motion.easing.enter` and `overlay.motion.easing.exit` are gone. A theme that set them sets the core `motion.easing.enter` and `exit` to change every curve, or a component's own `<component>.motion.easing.*` to change one.
  - `toast.enter-offset` is now `toast.motion.offset`, and `--todae-toast-enter-offset` is now `--todae-toast-motion-offset`.

- useHighlight hooks that share a name now paint together into one Highlight, so one `::highlight(name)` rule styles them all, such as every combobox on a page; the name goes when the last hook holding it unmounts, and the hook mounted last sets its priority and type. Before, only the hook mounted last painted and the others lost their marks. ([#409](https://github.com/tounsoo/todae/pull/409))

### Patch Changes

- Conversation: a message added at the end fades in and grows into place, so the messages above slide up, and Conversation.ScrollButton fades in and out, timed by the new conversation.motion tokens. ([#403](https://github.com/tounsoo/todae/pull/403))

- Disclosure, Message, Toast, Drawer, BottomSheet, Drilldown and scroll edge arrows now keep their opacity and color fades under prefers-reduced-motion, dropping only slides and shifts. ([#401](https://github.com/tounsoo/todae/pull/401))

- Tooltip fades in when it opens cold, timed by the new tooltip.motion.duration.enter and tooltip.motion.easing.enter tokens; a warm tip inside the skipDelay window still shows at once, and useTooltip's tooltip props gain warm. ([#399](https://github.com/tounsoo/todae/pull/399))

- Progress and Meter fills glide to a new value with the new progress.motion.fill tokens, and Alert and ErrorMessage fade in as they appear with the new alert.motion and field.error.motion enter tokens. ([#400](https://github.com/tounsoo/todae/pull/400))

- Disclosure and Nav.Branch content now opens and closes by its height in Chrome, and a Toast leaving a list slides the others into its place. ([#404](https://github.com/tounsoo/todae/pull/404))

- Button, Chip, Link and Pagination now fade between their resting and hover colors, timed by the new `control.motion.duration` and `control.motion.easing` tokens; presses, keyboard focus and other states still change at once. ([#402](https://github.com/tounsoo/todae/pull/402))

- Disclosure and Nav.Branch now lay out their content on the frame they open, instead of up to a few frames later while the fade in starts. ([#408](https://github.com/tounsoo/todae/pull/408))

## 0.8.0

### Minor Changes

- Menu.Content and Menu.SubmenuContent now mount their items on the first open and keep them mounted after it, so a page of closed row menus renders no items until one opens. ([#385](https://github.com/tounsoo/todae/pull/385))
  
  - A menu's items are no longer in the DOM before it first opens. Code or tests that find an item, or read a ref to one, before the menu opens should open it first, or pass `defaultOpen` to `Menu.Root` (and to `Menu.Submenu` for a submenu's items).

- Popover.Root, Coachmark.Root and the ChipList panel now mount their content on the first open and keep it mounted after it, so a page of closed comboboxes, chip lists and coachmarks renders none of their content until one opens. ([#393](https://github.com/tounsoo/todae/pull/393))
  
  - What a popover holds is no longer in the DOM before it first opens, though the popover element and its id are. Code or tests that find content inside a closed popover, such as a combobox's listbox and options, a coachmark's title, or ChipList's folded chips, or that read a ref to it, should open it first: pass `open` or `defaultOpen` to the hook that drives it, or press ChipList's +N button.
  - `useCombobox` sets `aria-controls` on its input, and on its trigger in a sheet or dialog, only while the list is open, since the listbox is no longer in the page before the first open.
  - Form fields placed inside a `Popover.Root` that never opened are not in the page, so until it has opened once a form around it neither submits their values nor checks them, and a `required` field there no longer blocks the submit. Keep fields a form needs outside the popover, or validate them yourself.

- Tabs.List: a horizontal list that holds more tabs than fit now scrolls sideways in one row, with scroll arrows at its cut-off edges on by default (`arrows={false}` leaves them out), and scrolls a selected tab past its edge into view. ([#374](https://github.com/tounsoo/todae/pull/374))
  
  - If your CSS set `border-bottom` on a horizontal `Tabs.List`, the line under the tabs is now a background at the foot of the list: change its color and thickness with the `tabs.border` and `tabs.border-width` tokens instead.

### Patch Changes

- Button.Root and a clamped Text.Root no longer watch themselves. They read whether a label or text is cut only when the pointer enters it or keyboard focus reaches it (for Text, also focus on a link, row or other holder around it), so a page of 1,000 Buttons or clamped Texts runs no observer instead of 2,000, and a clamped Text mounts its tip only once it is needed. Two things change: `data-todae-cut` now marks a clamped Text only while its tip is on, after a hover or keyboard focus found it cut, rather than whenever it is cut; and a Button child that swaps an icon for text from its own state, without the Button rendering again, changes the Button's icon-only look at the Button's next render rather than at once. ([#394](https://github.com/tounsoo/todae/pull/394))

- A closed Popover, Menu, Menu submenu or Coachmark no longer does open-state work: its scroll-edge arrows mount on the first open and measure and watch only while it is open, and a popover reads its anchor's position only as it opens or closes, so pages with many closed menus or popovers mount faster. ([#377](https://github.com/tounsoo/todae/pull/377))

- A Dialog, Drawer or BottomSheet that opens under an open Coachmark.Root, such as a combobox's dialog its target opens, now takes focus as it opens and stays usable wherever it sits, even when the target names nothing in `aria-controls`; before, it opened inert and focus stayed on the trigger. A page's own `<dialog>` is lifted the same way where the browser sends `beforetoggle`. With `dismissOnBackdrop`, a press in such a dialog no longer closes the coachmark. A closed dialog, and one that was already open without being modal before a coachmark opened, is still dimmed with the page. ([#396](https://github.com/tounsoo/todae/pull/396))

- Button.Root and a clamped Text.Root no longer rebuild their observers or read layout when they render again unchanged. Button now measures again when a variant, class or style change cuts its label, and a clamped Text measures again when an attribute or inline style around it, including a shadow host's, cuts it. ([#380](https://github.com/tounsoo/todae/pull/380))

- Menu no longer resizes itself from a resize callback when it opens, which laid the frame out twice and made Chromium report a ResizeObserver loop. ([#382](https://github.com/tounsoo/todae/pull/382))

- New `Coachmark`: `Coachmark.Root` dims the page around one element, which stays usable through a hole in the dim page, makes the rest inert, and points a dialog popup with `Coachmark.Title`, `Coachmark.Description`, `Coachmark.Footer` and `Coachmark.Close` at it; new tokens `coachmark.max-width`, `coachmark.cutout.padding` and `coachmark.motion.*`, whose `move` pair slides the hole and the popup to a tour's next target. The multi-step tour is a new Product tour recipe in the docs. ([#376](https://github.com/tounsoo/todae/pull/376))

- `useRovingFocus` and `useHighlight` now share one page-wide MutationObserver with each other and with Tabs and scroll arrows, instead of building one per copy, so a page of 1,000 tab lists or toolbars has one MutationObserver in place of 1,001. What each hook notices is unchanged. ([#391](https://github.com/tounsoo/todae/pull/391))

- A Popover, Menu or Coachmark lined up with its trigger's right edge, as it is in right-to-left text, and about as wide as the trigger now grows open from that right corner instead of the left one, because it measures where it sits with its opening scale taken out. ([#390](https://github.com/tounsoo/todae/pull/390))

- Arrows at a scroller's cut-off edges. `ScrollArea.Root` takes `arrows` to show an arrow at each edge where its content is cut off, and resting a mouse or pen on one scrolls that way, faster the longer it rests (one even speed under reduced motion). Popover (`arrows`, on by default), Menu and its submenus, and the DateTimePicker time list show them when they scroll. New tokens `scroll.arrow.size`, `scroll.arrow.fg` and `scroll.arrow.bg`. ([#372](https://github.com/tounsoo/todae/pull/372))

- Tabs.List, scroll-edge arrows and useRovingFocus now share one ResizeObserver and one child-list MutationObserver for the whole page, and the arrows and tab lists measure together before paint instead of one at a time, so a page of many tab lists mounts without laying the page out again for each one. ([#386](https://github.com/tounsoo/todae/pull/386))
  
  Code that reads a tab list's scroll position in its own layout effect now sees it before the list scrolls to a newly selected tab; the scroll is still in place before the browser paints.

## 0.7.0

### Minor Changes

- BottomSheet comes back to its snap height when the owner turns down a drag-to-dismiss, instead of staying open with no height while the page stays blocked, and its grabber now resizes the sheet on a press, so screen reader, switch and touch users can change its height too. ([#338](https://github.com/tounsoo/todae/pull/338))
  
  - A press on `BottomSheet.Grabber` toggles between `mid` and `full`, and the button reports `aria-expanded` (true at `full`). Tests that click the grabber and expect nothing to change need updating.
  - With a single entry in `snapPoints`, the grabber is a decorative mark, not a focusable button, so it is no longer the sheet's first tab stop and ArrowDown on it no longer closes a `mid`-only sheet. Escape, the backdrop and `BottomSheet.Close` still close it.
  - `onSnapChange` no longer fires when the snap doesn't change, such as ArrowUp on a sheet already at `full`.
  - A drag-dismiss the owner accepts now slides off from where the drag let go, and a drag that ends on the grabber or a close part in the header no longer also presses it.

- useCombobox and useMentions triggers replace `filter` with `filterOptions(options, query)`, which returns the rows to show in order, so it can rank or cap them, and each change of the trimmed text starts the highlight at the first row. ([#349](https://github.com/tounsoo/todae/pull/349))
  
  - Rename `filter` to `filterOptions` and return the rows instead of a yes or no per row: `filterOptions: (options, query) => options.filter((option) => yourTest(option, query))`.
  - `filterOptions` and `loadOptions` get the text trimmed, so drop your own `trim()`, and a loader no longer runs again for added spaces.
  - `filterOptions` gets `''` while nothing is typed; return what the open list should show.

- Fixes found by running the browser tests in Firefox and WebKit as well as Chromium. ([#347](https://github.com/tounsoo/todae/pull/347))
  
  - `Field.OneTimeCode`'s input no longer has `maxLength`. Safari cut a key typed at a caret inside a full code to nothing before the component saw it; the component keeps the code to `length` itself, as before. Code that read `maxLength` from the input gets -1.
  - `Button`: in forced colors the focus ring is `Highlight`. Firefox drew a pressed toggle's ring in `HighlightText`, which can't be seen on the page; Chrome's ring may change color too.
  - `useSelection`: Shift+Space on a row checkbox selects a range in Firefox too. Firefox's click from Space carries no Shift, so `getCheckboxProps` now also returns an `onKeyUp` that notes it.
  - `Field.OneTimeCode` inside a shadow root: the box that shows the caret follows arrow keys in Firefox and Safari, which don't send the input's `selectionchange` out of the shadow root.
  - `ColorPicker`: a press in the area still picks a color when the browser refuses pointer capture, instead of throwing. The thumb's focus ring comes from a sibling selector rather than `:has()`, so Safari has it in place when a scroll container brings the ring into view.
  - `ChipList`: the +N panel stays on screen when neither its start nor its end can line up with +N.
  - A Popover or Menu whose anchor went away as it closed, such as the mention list after a pick, now goes at once in Firefox and Safari, as it does in Chrome.
  - A picker that fails the browser's own check outside a `Form.Root` takes the focus in Safari too, instead of leaving it in the hidden date input.
  - A focus ring that a scroll container brings into view is no longer cut by a pixel in Safari.
  - Toasts start timing again in Firefox when the toast under a resting pointer is removed.

- Popover padding drops two steps to the new density token `space.popover.padding` (12px comfortable, 8px compact, 16px spacious), so Popover.Root and the field pickers sit two steps tighter than dialogs and cards. ([#278](https://github.com/tounsoo/todae/pull/278))
  
  - A company token build with its own density context must declare `space.popover.padding` in it.

- Every component that animates as it opens and closes now has `motion.duration.enter`, `motion.duration.exit`, `motion.easing.enter` and `motion.easing.exit` tokens, and the core `motion.easing.exit` curve speeds up as it leaves (`cubic-bezier(0.4, 0, 1, 1)`), so Dialog, Drawer, BottomSheet, Toast, Disclosure, Nav, Tree and Message close faster at the end. ([#337](https://github.com/tounsoo/todae/pull/337))
  
  - Rename `dialog.motion.enter` and `exit`, `drawer.motion.enter` and `exit`, `sheet.motion.enter`, `exit` and `resize`, and `toast.motion.enter` and `exit` to `<component>.motion.duration.enter`, `exit` and `resize`, in token packages, `ThemeProvider` overrides and `--todae-*` reads.
  - Replace `disclosure.motion.duration`, `nav.motion.duration`, `tree.motion.duration` and `message.actions.motion.duration` with their `.enter` and `.exit` tokens.
  - Dialog, Drawer, BottomSheet and Toast now read their own `<component>.motion.easing.enter` and `exit`, which point at `overlay.motion.easing.*`. CSS that read `--todae-overlay-motion-easing-*` to match them still works.

- Focus ring, Link, Disclosure, Form summary link and ColorPicker thumb tokens no longer name a sub-property where a state goes: a width, offset, radius or thickness joins its property with a hyphen (`focus.ring-width`), and a ring or border color is the bare property (`focus.ring`). ([#341](https://github.com/tounsoo/todae/pull/341))
  
  - Rename `focus.ring.color` to `focus.ring`, and read `--todae-focus-ring` instead of `--todae-focus-ring-color`.
  - Rename `focus.ring.width` and `focus.ring.offset` to `focus.ring-width` and `focus.ring-offset`. Their `--todae-*` names don't change.
  - Rename `link.ring.radius`, `disclosure.ring.radius` and `form.summary.link.ring.radius` to `link.ring-radius`, `disclosure.ring-radius` and `form.summary.link.ring-radius`. Their `--todae-*` names don't change.
  - Rename `link.decoration.thickness` to `link.decoration-thickness.default` and `link.decoration.current-thickness` to `link.decoration-thickness.current`, and read `--todae-link-decoration-thickness-default` and `--todae-link-decoration-thickness-current`.
  - Rename `link.decoration.offset`, `form.summary.link.decoration.thickness` and `form.summary.link.decoration.offset` to `link.decoration-offset`, `form.summary.link.decoration-thickness` and `form.summary.link.decoration-offset`. Their `--todae-*` names don't change.
  - Rename `picker.thumb.border.color` to `picker.thumb.border`, and read `--todae-picker-thumb-border` instead of `--todae-picker-thumb-border-color`. Rename `picker.thumb.border.width` to `picker.thumb.border-width`; its `--todae-*` name doesn't change.
  - Make each rename in token packages and `ThemeProvider` overrides too. A token package now fails to build when it declares a token under another token, such as the old `focus.ring.color` under `focus.ring`, or two tokens that write one `--todae-*` variable, such as `brand.gap.x` and `brand.gap-x`.

- Menu gets nested submenus: Menu.Submenu, Menu.SubmenuTrigger and Menu.SubmenuContent, opened by the arrow toward the line end, Enter, Space, a click or the pointer resting on the trigger, with a safe path toward the submenu timed by the new menu.submenu.delay.show and menu.submenu.delay.hide tokens. ([#358](https://github.com/tounsoo/todae/pull/358))

### Patch Changes

- useMentions' suggestion list and its caret peek now fade out where they sat as they close, as Popover and Menu do, instead of vanishing at once. ([#370](https://github.com/tounsoo/todae/pull/370))
  A closed list keeps its last rows, and its `loading` and `error`, until the next word, so it fades out showing what it showed.

- Popover and Menu now fade and grow from their trigger (popover.motion.* tokens, scale 0.96, 240ms in and 200ms out) and shrink back as they close, in Safari too, and Dialog's panel rises into place (dialog.motion.offset) while Dialog slows from 200ms in and 160ms out to 280ms in and 200ms out; under reduced motion Dialog keeps its fades, and a tooltip inside a growing popover waits for it to settle. ([#343](https://github.com/tounsoo/todae/pull/343))

- A `Mention.Root` peek keeps what it showed once it closes, so the card fades out with its content instead of as an empty box. Before its first open the peek still renders nothing, so server HTML holds an empty span. ([#371](https://github.com/tounsoo/todae/pull/371))

- Switch: the thumb now has an edge, from the new `selection.thumb.border` token (default `color.border.default`), so it shows on the off track, and a contrast pair checks that edge against `selection.track.bg`. ([#340](https://github.com/tounsoo/todae/pull/340))

- Add the motion role tokens `motion.reveal`, `motion.popup`, `motion.window`, `motion.panel` and `motion.notice` `.duration.enter` and `.duration.exit`, and point the enter and exit durations of Disclosure, Nav, Tree, Message's action row, Popover, Dialog, Drawer, BottomSheet and Toast at them, with every timing unchanged. ([#345](https://github.com/tounsoo/todae/pull/345))

- Card.Body now grows into the card's free height, so the footers of equal-height cards in a row line up at the bottom. ([#364](https://github.com/tounsoo/todae/pull/364))

- Popover and Menu no longer dip and fade in a second time in Safari as they finish opening. Once the opening fade ends, the popover takes `data-todae-settled` and drops its transition until it closes, so Safari's re-resolution of the position fallbacks has nothing to run again. ([#355](https://github.com/tounsoo/todae/pull/355))

- Mention.Root no longer ships the caret peek code that no public API could reach, and MentionPeekContext says that `mode: 'caret'` is for a caret peek you build, as the chat composer recipe does. ([#339](https://github.com/tounsoo/todae/pull/339))

- `ScrollArea.Root` is positioned, so a `VisuallyHidden` or other absolute box inside it scrolls and clips with its content instead of widening the page. ([#371](https://github.com/tounsoo/todae/pull/371))

- A Menu submenu that closes with its menu now hides with it, never a moment after, since a popover still fading inside one that hides ends its fade then too. ([#368](https://github.com/tounsoo/todae/pull/368))

- Switch's thumb now slides, Checkbox's check and Radio's dot grow in, and the Tabs indicator slides between tabs, timed by the new selection.motion.duration, selection.motion.easing, tabs.motion.duration and tabs.motion.easing tokens; under reduced motion nothing slides or grows, but colors still fade. ([#342](https://github.com/tounsoo/todae/pull/342))

- A tooltip opens on focus only when the focus came from keys. Focus that follows a press, such as a click on the trigger or a menu closed by a click handing focus back to its trigger, no longer opens the trigger's tip and holds it there. Hover still shows the tip, and keyboard focus still opens it at once. On a coarse pointer, which has no hover, a tap no longer opens a tip; only keyboard focus does. ([#371](https://github.com/tounsoo/todae/pull/371))

## 0.6.0

### Minor Changes

- Add `chip.min-height`, `chip.font.weight` and `chip.dismiss.*` tokens, apply `option.leading` and `option.font.weight` to Field.Select options, and recolor the option check from `option.fg.selected`, so overriding `option.fg.selected` recolors the check in existing themes. ([#276](https://github.com/tounsoo/todae/pull/276))

- Checkbox.Root, Switch.Root and RadioGroup.Root now follow a form reset, so `data-checked` and the stored value match what the form put back, `onCheckedChange` or `onValueChange` reports the value the reset put back, and the first change after it is reported again. ([#330](https://github.com/tounsoo/todae/pull/330))
  
  - RadioGroup.Root's `onValueChange` now takes `string | null`, and gets `null` when a form reset leaves no radio selected. Replace a callback typed `(value: string) => void`, such as a `useState<string>` setter, with one that takes `string | null`, or map `null` to your own empty value.

- BREAKING: Remove Composer, including its send and stop strings and glyphs. ([#293](https://github.com/tounsoo/todae/pull/293))
  
  - Build the chat composer from the recipe at /recipes/chat-composer-mentions, with Field, Button, Attachment, and useMentions. Pass that same mention source to MentionText.
  - Delete `send` and `stop` from Strings and Glyphs.

- Todae's controlled-state hooks and components now share one model, the public `useControlledState`, which takes the change callback and replaces `useControlledValue`. ([#317](https://github.com/tounsoo/todae/pull/317))
  
  - Replace `useControlledValue(value, defaultValue, onChange)` with `useControlledState(value, defaultValue, onChange)`. Its setter builds on the latest write, so a value set twice in one event calls `onChange` once.
  - Where you called `useControlledState(value, defaultValue)` and then your callback yourself, pass the callback as the third argument and drop your own call. The setter now calls it, and a controlled value with no callback stays read-only.
  - `useControlledState` returns a third item, `latest()`. Code that spreads or checks the tuple's length sees three items.
  - A toggle Button and Menu.CheckboxItem pressed twice before a render now toggle twice, and the second press no longer reports the first value again.
  - useCombobox reports each change only after every change of a pick or edit is stored, and drops a report that the owner's own later request from a change callback has replaced. So an owner that keeps the list open or sets its own text from onValueChange gets what it asked for.
  - A controlled value with no change callback is read-only, so a press, Escape or an outside press doesn't render Menu.RadioGroup, Menu.Root, ToggleGroup, a Field picker or a useCombobox popover again. A Menu.Trigger click also drops a context request the owner turned down.
  - Checkbox.Root, Switch.Root and RadioGroup.Root report taking both the controlled and the default prop once, not on every render.
  - Slider.Root from `@tounsoo/todae` reads the nearest Fieldset: a disabled Fieldset disables it, and an invalid one sets `aria-invalid`, which the slider's own `aria-invalid` overrides. It also asks its validation scope to recheck as it renders, like the other controls. The server entry, `@tounsoo/todae/slider`, is unchanged.

- BREAKING: useCombobox and useMentions now share one option-list engine, so their async loading, active row and arrow keys behave the same way. ([#323](https://github.com/tounsoo/todae/pull/323))
  
  - useCombobox shows the options `loadOptions` returns as they are, and `filter` now applies only to sync `options`. If you relied on the label filter to narrow loaded options, match them in your loader.
  - useCombobox loads the full list, `loadOptions('')`, while the input shows the selected label in single mode, as it already shows sync options. It no longer loads the label's text.
  - With no active row, ArrowUp moves to the last row in both hooks. useCombobox used to move to the first.
  - useMentions keeps the trigger's last suggestions on show while the next query loads, and Enter picks nothing until the new list is in, as useCombobox already did. Text changing before the word no longer reloads its suggestions.
  - While the next query loads, no row is active in either hook unless the user highlights one during that load. useCombobox used to keep a row highlighted on the last list.
  - A row the user highlights stays active in useCombobox while the list changes around it, instead of jumping back to the selected value. In both hooks, a highlight whose row leaves the list is forgotten and does not come back with the row.

- usePopover takes an `anchorName` option that places the popover at a CSS anchor other than its trigger, such as useMentions' `caretPeekAnchorName`, and a modal now recognizes a moved-in layer by `data-todae-guest-layer`. ([#319](https://github.com/tounsoo/todae/pull/319))
  
  - Toast.Region's host now carries `data-todae-guest-layer` instead of `data-todae-toast-host`; update any selector that targets the old attribute.
  - To show a peek at the caret's mention, pass `anchorName: useMentions().caretPeekAnchorName` to `usePopover`. Both are new, so there is nothing to migrate.

- Todae's contract set now checks indicator and pill contrast: progress and meter fills on `progress.track` and the switch thumb and check on `selection.bg.checked` need Lc 30, and primary button text on each of its four fills and `mention.fg.default` on `mention.bg.hover` need Lc 60. ([#292](https://github.com/tounsoo/todae/pull/292))
  
  - A company token build inherits these pairs, so a resolver that built on 0.5.2 can now stop with "contrast: N pair(s) fail APCA", for example a primary button on `color.red.500` with Todae's dark text. Set the token to the lightness the error names, or lower that pair's `min` with an entry of the same `fg` and `bg` in your resolver's `$extensions["dev.todae"].contrast`. In development, `ThemeProvider` overrides now also warn on these pairs.

- Move Button's token shape into `tokens/resolver.json` as `slots` and cut `@tounsoo/todae/tokens-builder` down to what a company build needs. ([#324](https://github.com/tounsoo/todae/pull/324))
  
  - `@tounsoo/todae/tokens-builder` now exports only `buildCompanyTokens`, `cli`, `contrastResults`, `apcaContrast`, `oklchToSrgb`, `resolveEntries`, `parseScope` and the resolver types (`ContrastPair`, `ContrastResult`, `CompanyTokensResult`, `EntryToken`, `FlatToken`, `Layer`, `ResolvedEntry`, `Rule`, `SlotRules`, `TodaeExtension`, `TokenEntry`, `TokenRef`). Import nothing else from it; the build internals, such as `validatePaintPacks`, `emitCss`, `loadResolver` and `buildTokensGraph`, are gone.
  - The `button` value of `$extensions["dev.todae"].rules` is gone, and a resolver that lists it fails. Delete `"rules": ["button"]` from your `buttonVariant` and `button` entries; they keep Todae's button `slots`, so the build still checks a variant's shape.
  - A `slots` group now lists every child its group may have, subgroups included, so a token in a subgroup the slot doesn't list fails the build. Add the subgroup's name to the slot's list, or declare its own slot group for it.
  - A company resolver can no longer change one of Todae's `slots` groups or declare a `button.<variant>.*` token outside its `buttonVariant` context. Add slot groups of your own instead, and move such tokens into the variant's context.
  - A company build now rejects a `button.*` token that is neither in a `buttonVariant` context nor under `button.base`, a `button.base` token outside the `button` set, and a second alias modifier on the `button` root. Move such tokens into a variant's context or the `button` set.

- Field.Root keeps one registry of its controls, so `useField`, the pickers, Field.Counter and the step buttons share how a field decides which control owns its id, name and focus. ([#322](https://github.com/tounsoo/todae/pull/322))
  
  - `data-todae-field-control` is now always empty on a control from `useField().getControlProps()`; it no longer reads `"name"` for the control that took the field's name. Don't select on its value, and `FieldControlWire['data-todae-field-control']` is typed `''`.
  - Field pickers' buttons no longer carry `data-todae-field-picker`. Find a picker by its role and name instead.
  - Field.Counter outside Field.Root now throws "Field parts must be rendered inside Field.Root", like the other Field parts.
  - Field.Counter counts the Field.TextInput or Field.Textarea that mounted last, and the one before it once that one unmounts. With none left it shows nothing, instead of the last count.
  - A press on a Field.Root's shell focuses the control that mounted last, else the picker that mounted last. Before, once that control unmounted, the press went to the first control in the shell.

- Toast takes Escape through Todae's Escape stack instead of stopping the key, so a layer inside a toast, such as a button's tooltip, closes first, and Toast.Region's code is split into focused hooks with no other change in behavior. ([#321](https://github.com/tounsoo/todae/pull/321))
  
  - Escape in a toast or on the region no longer stops propagation: it reaches your own `keydown` listeners with `defaultPrevented` set, so a listener of yours that should leave a key Todae took alone checks `event.defaultPrevented`.
  - A toast and the region join the Escape stack when focus comes into the region, so an overlay shown after that, such as a popover, now closes on Escape before the toasts showing then; press Escape again to dismiss the toast.
  - A `keydown` handler of yours above `Toast.Region` that stops Escape's propagation now keeps the key from the toasts, as it already does from Todae's popovers and menus.
  - A control inside a toast that prevents Escape's default, such as a field of yours that uses the key, now keeps the toast open, as a key a control already took passes the Escape stack by.

- Todae's token resolver now declares each component's own state words, such as `option.bg.selected` and `tabs.fg.selected`, as `slots` on that component's stateful properties, so the token build holds those groups to exactly the words listed. ([#325](https://github.com/tounsoo/todae/pull/325))
  
  - A company resolver can no longer add a new child under one of these groups (for example `option.bg.pressed` or `focus.ring.style`), whether in its own set or in an extension of Todae's `contract` or `focus` set. Put a new state in a token group of your own, such as `brand.*`, or set the existing tokens' values instead.

### Patch Changes

- Keep a one-time code's caret when its label is clicked. ([#313](https://github.com/tounsoo/todae/pull/313))

- Add Mention.Root, MentionText and defineMentionSource, with their prop and source types: one `defineMentionSource` object feeds both `useMentions` while composing and `MentionText` in a sent message, which draws each mention as a Mention.Root button or link with a peek card from the source's `renderPeek`, styled by the new `mention.*` tokens. ([#327](https://github.com/tounsoo/todae/pull/327))

- BottomSheet now runs on the same modal shell as Dialog and Drawer, every close part (Dialog, Drawer and BottomSheet Close, Toast.Close, Alert.Close and Attachment.Remove) renders one shared close button, and a Dialog, Drawer or BottomSheet Title, Description or Close outside its Root throws one message that names all three. ([#320](https://github.com/tounsoo/todae/pull/320))

- ThemeProvider's development contrast check and the tokens-builder APCA helpers now share one copy of the OKLCH and APCA math, with the same results as before. ([#316](https://github.com/tounsoo/todae/pull/316))

- Publish `tokens/api.json`, a list of every public token path and its type, and an empty `tokens/api-approved-removals.json`. ([#279](https://github.com/tounsoo/todae/pull/279))

- useTooltip opens a hover tip immediately while another hover tip is open, and for that tip's `skipDelay` milliseconds after the last hover tip closes. A `skipDelay` of 0 or less turns skipping off, so that tip always waits its show delay. ([#299](https://github.com/tounsoo/todae/pull/299))

- Add `togglegroup.*` tokens for the track and for the segment properties that differ from Button, so a theme can restyle ToggleGroup as a segmented control. ([#276](https://github.com/tounsoo/todae/pull/276))

## 0.5.2

### Patch Changes

- useReorder drags with a finger or a pen through pointer events, Escape cancels that drag, and a handle also arms on mousedown, which WebKit sends without pointerdown after a drag. ([#272](https://github.com/tounsoo/todae/pull/272))

## 0.5.1

### Patch Changes

- Contents paints the current link with native CSS scrollspy in Chromium. ([#269](https://github.com/tounsoo/todae/pull/269))

## 0.5.0

### Minor Changes

- Avatar drops `size` and `Avatar.Group`; stacked avatars are the Avatar group recipe. ([#258](https://github.com/tounsoo/todae/pull/258))
  
  - `Avatar.Group` is removed, along with `AvatarGroupProps` and the `avatar.group.overlap`, `avatar.group.ring.width` and `avatar.group.ring.color` tokens. The ring color is now `--avatar-group-ring` in the recipe's CSS, set on the stack and falling back to the surface color. Build the stack from `Avatar.Root` and the Avatar group recipe.
  - Remove `size` and `AvatarSize` from `Avatar.Root`, and remove the `avatar.size.sm`, `avatar.size.md` and `avatar.size.lg` scale. The avatar draws at `avatar.size` (2rem). Set `--todae-avatar-size`, or `inline-size` and `block-size`, on the avatar or an ancestor. A ThemeProvider or a DensityProvider between that ancestor and the avatar declares the token again, as does a scoped theme root. Or override `avatar.size` in the theme.
  - `data-size` is no longer rendered.

- Add Splitter.Root, Splitter.Panel and Splitter.Handle for resizable panes. ([#227](https://github.com/tounsoo/todae/pull/227))
  
  - `Strings` has a new `resizePanel` key; add it to a `StringsProvider` `strings` object you type as a full `Strings`.

- Text and Prose drop their component type-scale size tokens and use `font.size.*`. ([#261](https://github.com/tounsoo/todae/pull/261))
  
  - Remove `text.size.2` through `text.size.6` and `--todae-text-size-*`. Set the size from `font.size.*` (`--todae-font-size-*`). Body stays step 3. Headings stay h1 on 6, h2 on 5, h3 on 4, h4 and h5 on 3, and h6 on 2.
  - Remove `prose.size` and `prose.h1.size` through `prose.h6.size`, plus `--todae-prose-size` and `--todae-prose-h1-size` through `--todae-prose-h6-size`. Prose uses the same steps.

- Text.Root drops `size` and takes `variant="label"` for the label role. ([#257](https://github.com/tounsoo/todae/pull/257))
  
  - Remove `size`. Body text stays the medium scale, and a heading's `as` still picks its scale.
  - Use `variant="label"` where you passed `size="label"`.
  - Set `font-size` from a `font.size.*` variable (`--todae-font-size-*`) in your own CSS for any other scale. Changing the token resizes every use of that step.

### Patch Changes

- Add `formatRelativeTime`, which writes a time relative to a `now` you pass, such as "3 minutes ago". ([#222](https://github.com/tounsoo/todae/pull/222))

- Add `lines` to `Text.Root`, which clamps text to that many lines and shows the whole text in a tooltip when it is cut. ([#226](https://github.com/tounsoo/todae/pull/226))

- Add useInlineEdit for editing a value in place. ([#225](https://github.com/tounsoo/todae/pull/225))

- Docs name `CATEGORY_TONES`, `CategoryTone`, and `THEME_OVERRIDE_KEYS`. ([#265](https://github.com/tounsoo/todae/pull/265))

- A Contents pick lapses when its heading remounts with the same id. ([#256](https://github.com/tounsoo/todae/pull/256))

- CI checks the shipped JavaScript and CSS size. ([#260](https://github.com/tounsoo/todae/pull/260))

- Add `useReorder`, a hook that lets a list be reordered by dragging a handle. ([#221](https://github.com/tounsoo/todae/pull/221))

- Fix focus on close when `restoreFocusRef` changes while an overlay that takes it is open, such as `Dialog.Root`, `Drawer.Root`, `BottomSheet.Root` or `usePopover`. ([#231](https://github.com/tounsoo/todae/pull/231))

- Add Field.OneTimeCode, one input drawn as boxes for sign-in and verification codes. ([#229](https://github.com/tounsoo/todae/pull/229))

- Prose body and headings draw at `prose.font.size` and `prose.h1.font.size` through `prose.h6.font.size`. ([#268](https://github.com/tounsoo/todae/pull/268))

- CI checks the published tarball. ([#259](https://github.com/tounsoo/todae/pull/259))

- A Contents pick lapses when its section leaves the page. ([#233](https://github.com/tounsoo/todae/pull/233))

- Add `show` to `Splitter.Root`, which can show one panel across the root and keep the other panel mounted. ([#231](https://github.com/tounsoo/todae/pull/231))

- An icon-only Button.Root in a Field.Root (not a Field.Textarea) is one field line tall on its first line (new field.action.size token) and a press on it leaves focus where it is in the field; an Icon, Affix or icon-only button beside a Field.Select is centered on it; and Field.TextInput keeps its caret when its type changes. ([#233](https://github.com/tounsoo/todae/pull/233))

- Add Steps.Root variant="progress" for where a person is in a form of several steps. ([#223](https://github.com/tounsoo/todae/pull/223))

- Add `Menu.ContextTrigger`, which opens a menu at the pointer on a right click or an Android long press, or below the focused element on Shift+F10 or the ContextMenu key. ([#224](https://github.com/tounsoo/todae/pull/224))

- Text body draws at `text.font.size`. ([#264](https://github.com/tounsoo/todae/pull/264))

- Text headings draw at `text.h1.font.size` through `text.h6.font.size`. ([#266](https://github.com/tounsoo/todae/pull/266))

## 0.4.0

### Minor Changes

- Add `Contents`, an "On this page" list that marks the section being read with `aria-current="location"`. ([#218](https://github.com/tounsoo/todae/pull/218))
  
  - `Strings` has a new key, `contents`, the name of `Contents.Root` without a label; add it to an object you type as a complete `Strings`.

- CodeBlock.Root no longer has the browser's default `pre` margin. ([#212](https://github.com/tounsoo/todae/pull/212))
  
  - A `CodeBlock.Root` outside Prose now touches what is above and below it; space it with a `Stack.Root` or a margin of your own.

- Button.Root with `aria-disabled="true"` now looks disabled, keeps focus, and ignores clicks. ([#214](https://github.com/tounsoo/todae/pull/214))
  
  - `Button.Root` with `aria-disabled="true"` no longer calls `onClick`, flips a toggle, submits a form or follows a link, and `Composer.Root` sends nothing on Enter while its send button has it; drop guards in your own handlers.

- DataList.Root takes `minItemSize` to lay its items out in columns, spaced by the new `datalist.gap.between-columns` token. ([#208](https://github.com/tounsoo/todae/pull/208))
  
  - Grid.Root's inline custom properties are now the private `--_column-count` and `--_min-item-size`, so CSS that set `--todae-grid-column-count` or `--todae-grid-min-item-size` no longer applies; set the `columns` or `minItemSize` prop instead.

- Add Drilldown, a stack of views with focus, Escape and back-gesture handling inside Dialog, Drawer, BottomSheet and Popover. ([#216](https://github.com/tounsoo/todae/pull/216))
  
  - `Strings` has two new keys, `back` and `backTo` (`(label: string) => string`); add them to an object you type as a complete `Strings`.

- Calendar.Root takes mode="range", and Field.DateRangePicker, formatDateRange and parseDateRange pick and type a range of dates. ([#205](https://github.com/tounsoo/todae/pull/205))
  
  - `CalendarRootProps` is a union on `mode`; narrow it by `mode` before reading `value`, `defaultValue` or `onValueChange` in a wrapper's own types.
  - `Strings` has two new keys, `dateRangePicker` and `pickEndDate`; add them to an object you type as a complete `Strings`.

- `Tooltip.Root` renders a `<span>` instead of a `<div>`, so a trigger and its tip can sit inside a paragraph, and logs a development error for block content in a tip. ([#210](https://github.com/tounsoo/todae/pull/210))
  
  - `Tooltip.Root` and its tip are `<span>` elements, and its props and ref are a span's; retype an `HTMLDivElement` ref as `HTMLSpanElement`, and move CSS that selects them as `div`.
  - A tip that holds block content, such as a `<p>` or `<div>`, logs a development error; keep a tip's content to phrasing content.

### Patch Changes

- Add `todae-tokens build --scope <selector>` for themes that apply to part of a page, and have failed token builds name the fix, including the nearest lightness that passes an APCA pair. ([#213](https://github.com/tounsoo/todae/pull/213))

- `Disclosure.Summary` from the main entry takes focus when code closes its disclosure while the content holds focus. ([#211](https://github.com/tounsoo/todae/pull/211))

- Text.Root takes `size="label"` for eyebrows and metadata, styled by the new `text.label.*` tokens. ([#209](https://github.com/tounsoo/todae/pull/209))

- Add useFocusHandoff, which moves focus to a given element when the element it watches unmounts while holding focus. ([#212](https://github.com/tounsoo/todae/pull/212))

- `Tooltip.Root` no longer logs the same content error on every render. ([#217](https://github.com/tounsoo/todae/pull/217))

- Escape goes to the innermost open Popover, Menu or Tooltip by DOM nesting, not only to the one opened last, and a Dialog, Drawer or BottomSheet's close requests, such as the Android back gesture, go to the innermost open Popover or Menu inside it first. ([#216](https://github.com/tounsoo/todae/pull/216))

## 0.3.0

### Minor Changes

- Adds Field.NumberInput with Field.Increment and Field.Decrement, and removes Field.TextInput type="number". ([#202](https://github.com/tounsoo/todae/pull/202))
  
  - `Field.TextInput type="number"` is gone; use `Field.NumberInput`, whose value is a `number | null`, and which reads and writes the locale's format. A JavaScript caller that still passes `type="number"` gets a development warning and a native number input.
  - `Strings` has two new keys, `increment` and `decrement`, which are given the text of the field's label (`(field: string) => string`, with `field` empty without a label); add them to an object you type as a complete `Strings`.
  - `Glyphs` has two new keys, `plus` and `minus`; add them to an object you type as `Required<Glyphs>`.

- Chip.Overflow is removed; a +N count is a plain `Chip.Root`. ([#194](https://github.com/tounsoo/todae/pull/194))
  
  - Replace `<Chip.Overflow overflowCount={n} />` with a `Chip.Root` holding the text, such as `<Chip.Root aria-hidden>+4</Chip.Root>`, and a `VisuallyHidden.Root` holding its name, such as `moreChips(n)` from `useStrings`. `ChipOverflowProps` is gone, and a +N chip no longer has a dashed border.

- Code.Block is now its own component, `CodeBlock.Root`, with a server entry at `@tounsoo/todae/code-block`. ([#192](https://github.com/tounsoo/todae/pull/192))
  
  - Replace `<Code.Block>` with `<CodeBlock.Root>`, and the `CodeBlockProps` type with `CodeBlockRootProps`.

- Field.DatePicker, Field.TimePicker, Field.DateTimePicker and Field.ChipInput carry their value in a validated input, with required, min and max, and useField().getValueInputProps with notifyValueChange does so for custom controls. ([#197](https://github.com/tounsoo/todae/pull/197))
  
  - A picker with `min` or `max` now blocks a submit, and shows a problem in `Form.Root`, when its value is outside them; give a value in range, or drop the bound.
  - `required` on `Field.ChipInput` now needs at least one chip, not text in the input.
  - `Strings` has three new keys, `required`, `dateRangeUnderflow` and `dateRangeOverflow`; add them to an object you type as a complete `Strings`.

- Add `role="alertdialog"` to `Dialog.Root`, which keeps backdrop clicks from closing it and focuses its `Dialog.Close` on open. ([#196](https://github.com/tounsoo/todae/pull/196))
  
  - `Dialog.Root role="alertdialog"` no longer closes on a backdrop click and focuses its first `Dialog.Close`; pass `dismissOnBackdrop` or `initialFocusRef` to keep the old behavior.
  - `Dialog.Root`'s `role` takes only `'dialog'` or `'alertdialog'`.
  - `Drawer.Root` no longer takes `role`; remove it.

- A nested ThemeProvider or DensityProvider that sets no value keeps the enclosing provider's. ([#187](https://github.com/tounsoo/todae/pull/187))
  
  - A nested ThemeProvider that relied on resetting its subtree to `system` now needs `appearance="system"`.
  - A nested DensityProvider that relied on resetting its subtree to `comfortable` now needs `density="comfortable"`.

### Patch Changes

- useCombobox passes onCreate an AbortSignal, reads a falsy failure, or a load that throws, as an Error (useMentions loads too), reports a throw after an async create with reportError, and leaves Escape on a closed list with nothing to clear to the page; overlay initial focus matches Tab: a named radio group has one stop, and a checked radio of that name outside the overlay takes the group out of it. ([#191](https://github.com/tounsoo/todae/pull/191))

- Adds Form.Root and Form.Summary for native form validation. ([#195](https://github.com/tounsoo/todae/pull/195))

- Field.TextInput and Field.Textarea take `onValueChange` without `onChange`, and are `readOnly` with neither. ([#187](https://github.com/tounsoo/todae/pull/187))

- todae-tokens names the Todae set, modifier or variant context that a misplaced company token belongs in. ([#187](https://github.com/tounsoo/todae/pull/187))

- The token catalog's `entry` has a `context` field for a button variant's tokens, such as `"primary"`. ([#193](https://github.com/tounsoo/todae/pull/193))

- ThemeProvider overrides accept oklch components held in a readonly array, such as an `as const` constant. ([#187](https://github.com/tounsoo/todae/pull/187))

- Add DataList: a dl of terms and details, beside each other or stacked. ([#200](https://github.com/tounsoo/todae/pull/200))

- Add `Table.SortButton`, `Table.HeaderCell` `sort`, `Table.Row` `selected`, `Checkbox.Root` `indeterminate` and the `useSelection` hook. ([#201](https://github.com/tounsoo/todae/pull/201))

- Each tokens.json row names the set or modifier that declares the token in `entry`. ([#187](https://github.com/tounsoo/todae/pull/187))

- Add Avatar.Group, a group of Avatar.Root avatars that overlap and share one size. ([#199](https://github.com/tounsoo/todae/pull/199))

- Add EmptyState: what a list, table or search shows when it has nothing, with an icon, title, description and actions. ([#198](https://github.com/tounsoo/todae/pull/198))

## 0.2.0

### Minor Changes

- useCombobox names its listbox by the field's Label. ([#184](https://github.com/tounsoo/todae/pull/184))
  
  - Spread `getLabelProps()` on the Label, or pass `aria-label` to `getListboxProps()`.
  - `getTriggerProps().ref` is a callback ref; read `cb.triggerRef` for the element.
  - Enter with nothing to pick now reaches the form and creates nothing; handle it there if you relied on it creating.
  - `Field.ChipInput`'s `onCommit` returns `boolean | void`; return nothing, or `false` to let the key through.
  - `ComboboxCloseReason` adds `'reset'`; add a case to a `switch` that checks every reason.
  - An `OptionList.Option` with `aria-disabled` stays reachable but can't be selected; remove the attribute from options people should pick.

- A `preventDefault()` in a trigger's handler now stops what the trigger does. ([#179](https://github.com/tounsoo/todae/pull/179))
  
  - A `preventDefault()` in the `onClick` on a `usePopover` trigger or a `Field` picker button stops the toggle; drop it where the toggle should still happen.
  - A `preventDefault()` in the `onPointerEnter` or `onFocus` on a `useTooltip` trigger or `Button.Root` stops the tip; drop it where the tip should still show.
  - Make an `<a href>` trigger whose `onClick` calls `preventDefault()` a `<button>`.

### Patch Changes

- useCombobox reports async creates with `creating` and `createError`, and `reset()` runs the change callbacks, giving a controlled owner the `default*` props. ([#184](https://github.com/tounsoo/todae/pull/184))

- Change callbacks run only when their part changes, so picking the selected option again no longer calls `onValueChange`. A held Enter commits once. ([#184](https://github.com/tounsoo/todae/pull/184))

- useCombobox and `Field.ChipInput` leave IME composition keys to the input, and useMentions and Composer no longer ignore arrows, Escape or Backspace that carry `keyCode` 229 outside a composition. ([#184](https://github.com/tounsoo/todae/pull/184))

- A sheet or dialog trigger is named by its Label and its text. ([#184](https://github.com/tounsoo/todae/pull/184))

- Dialog, Drawer and BottomSheet focus `initialFocusRef` when opened after mount. Without it, first focus skips hidden and negative-`tabindex` controls and can land on an iframe, a media player or a contenteditable. ([#181](https://github.com/tounsoo/todae/pull/181))

- A slow BottomSheet drag to the bottom dismisses it. ([#181](https://github.com/tounsoo/todae/pull/181))

- ScrollArea and Conversation.Viewport take a Tab stop when no control inside can take focus, and Toolbar's arrow keys skip controls under `aria-hidden`. ([#181](https://github.com/tounsoo/todae/pull/181))

- `Button.Root` keeps your `aria-describedby` with its automatic tooltip, and it and `useTooltip` add the tip's id while the tip is open. ([#179](https://github.com/tounsoo/todae/pull/179))

- Button.Root, Menu.Item and Toast.Action take a `render` prop, so a link can look like a button or be a menu item. ([#180](https://github.com/tounsoo/todae/pull/180))

- Keys choose a menu item through a click, so its `onClick` runs for Enter and Space and `preventDefault()` stops them. ([#180](https://github.com/tounsoo/todae/pull/180))

- A disabled Menu.Item runs no `onClick`, and Ctrl, Cmd or Shift with Enter reaches a menu item's click. ([#185](https://github.com/tounsoo/todae/pull/185))

- A link in a Button.Group gets the group's corners, and a wrapper typed with `ToastActionProps` can pass its props to Toast.Action. ([#185](https://github.com/tounsoo/todae/pull/185))

## 0.1.0

### Minor Changes

- First public release: React components, headless hooks, DTCG design tokens with the `todae-tokens` builder, the `todae.css` stylesheet and a component schema. ([#171](https://github.com/tounsoo/todae/pull/171))

/**
 * The docs sections, in order. The sidebar and the home page both list these.
 * Foundations reads as a path, so it keeps its own order; every other section is alphabetical by name.
 * A link's optional third element lists its child pages, which the sidebar nests under it.
 */
export const SITE_GROUPS = [
  {
    id: 'foundations',
    label: 'Foundations',
    links: [
      ['/guides/get-started', 'Get started'],
      ['/guides/build-on-todae', 'Build on Todae'],
      ['/composition', 'Composition'],
      ['/tokens', 'Tokens'],
      ['/guides/css-layers', 'CSS layers'],
      ['/platform', 'Native platform'],
      ['/guides/performance', 'Performance'],
      ['/guides/a2ui', 'Using Todae with A2UI'],
    ],
  },
  {
    id: 'components',
    label: 'Components',
    links: [
      ['/alert', 'Alert'],
      ['/attachment', 'Attachment'],
      ['/avatar', 'Avatar'],
      ['/badge', 'Badge'],
      ['/bottomsheet', 'BottomSheet'],
      ['/breadcrumbs', 'Breadcrumbs'],
      ['/button', 'Button'],
      ['/calendar', 'Calendar'],
      ['/card', 'Card'],
      ['/checkbox', 'Checkbox'],
      ['/chip', 'Chip'],
      ['/chip-list', 'ChipList'],
      ['/coachmark', 'Coachmark'],
      ['/code', 'Code and Kbd'],
      ['/color-picker', 'ColorPicker'],
      ['/contents', 'Contents'],
      ['/conversation', 'Conversation'],
      ['/data-list', 'DataList'],
      ['/description', 'Description'],
      ['/dialog', 'Dialog'],
      ['/disclosure', 'Disclosure'],
      ['/drawer', 'Drawer'],
      ['/drilldown', 'Drilldown'],
      ['/empty-state', 'EmptyState'],
      ['/errormessage', 'ErrorMessage'],
      [
        '/field',
        'Field',
        [
          ['/field/chip-input', 'ChipInput'],
          ['/field/date-input', 'DateInput'],
          ['/field/date-range-input', 'DateRangeInput'],
          ['/field/date-time-input', 'DateTimeInput'],
          ['/field/number-input', 'NumberInput'],
          ['/field/one-time-code', 'OneTimeCode'],
          ['/field/picker', 'Picker'],
          ['/field/select', 'Select'],
          ['/field/textarea', 'Textarea'],
          ['/field/text-input', 'TextInput'],
          ['/field/time-input', 'TimeInput'],
        ],
      ],
      ['/fieldset', 'Fieldset'],
      ['/form', 'Form'],
      ['/grid', 'Grid'],
      ['/label', 'Label'],
      ['/link', 'Link'],
      ['/loader', 'Loader and Skeleton'],
      ['/mention', 'Mention'],
      ['/menu', 'Menu'],
      ['/message', 'Message'],
      ['/nav', 'Nav'],
      ['/optionlist', 'OptionList'],
      ['/pagination', 'Pagination'],
      ['/popover', 'Popover'],
      ['/progress', 'Progress and Meter'],
      ['/prose', 'Prose'],
      ['/radio', 'Radio'],
      ['/scroll-area', 'ScrollArea'],
      ['/separator', 'Separator'],
      ['/slider', 'Slider'],
      ['/splitter', 'Splitter'],
      ['/stack', 'Stack'],
      ['/steps', 'Steps'],
      ['/switch', 'Switch'],
      ['/table', 'Table'],
      ['/tabs', 'Tabs'],
      ['/text', 'Text'],
      ['/toast', 'Toast'],
      ['/toggle-group', 'ToggleGroup'],
      ['/toolbar', 'Toolbar'],
      ['/tooltip', 'Tooltip'],
      ['/tree', 'Tree'],
      ['/visually-hidden', 'VisuallyHidden'],
    ],
  },
  {
    id: 'utilities',
    label: 'Utilities',
    links: [
      ['/utilities/category-tone', 'categoryTone'],
      ['/utilities/compose-refs', 'composeRefs'],
      ['/utilities/format-date', 'formatDate, parseDate'],
      ['/utilities/format-date-range', 'formatDateRange, parseDateRange'],
      ['/utilities/format-date-time', 'formatDateTime, parseDateTime'],
      ['/utilities/format-number', 'formatNumber, parseNumber'],
      ['/utilities/format-relative-time', 'formatRelativeTime'],
      ['/utilities/format-time', 'formatTime, parseTime'],
      ['/utilities/glyphs-provider', 'GlyphsProvider'],
      ['/utilities/normalize-hex', 'normalizeHex'],
      ['/utilities/pagination-range', 'paginationRange'],
      ['/utilities/strings-provider', 'StringsProvider'],
      ['/utilities/theme-override-style', 'themeOverrideStyle'],
      ['/utilities/time-options', 'timeOptions'],
      ['/utilities/use-announcer', 'useAnnouncer'],
      ['/utilities/use-chip-field', 'useChipField'],
      ['/utilities/use-chip-list', 'useChipList'],
      ['/utilities/use-clipboard', 'useClipboard'],
      ['/utilities/use-combobox', 'useCombobox'],
      ['/utilities/use-controlled-state', 'useControlledState'],
      ['/utilities/use-dropzone', 'useDropzone'],
      ['/utilities/use-field', 'useField'],
      ['/utilities/use-focus-handoff', 'useFocusHandoff'],
      ['/utilities/use-highlight', 'useHighlight'],
      ['/utilities/use-hotkey', 'useHotkey'],
      ['/utilities/use-inline-edit', 'useInlineEdit'],
      ['/utilities/use-lane-drag', 'useLaneDrag'],
      ['/utilities/use-mentions', 'useMentions'],
      ['/utilities/use-modal-layer', 'useModalLayer'],
      ['/utilities/use-popover', 'usePopover'],
      ['/utilities/use-reorder', 'useReorder'],
      ['/utilities/use-roving-focus', 'useRovingFocus'],
      ['/utilities/use-selection', 'useSelection'],
      ['/utilities/use-sheet-presentation', 'useSheetPresentation'],
      ['/utilities/use-streaming-status', 'useStreamingStatus'],
      ['/utilities/use-tooltip', 'useTooltip'],
    ],
  },
  {
    id: 'recipes',
    label: 'Recipes',
    links: [
      ['/recipes/ai-workspace', 'AI workspace'],
      ['/recipes/app-shell', 'App shell'],
      ['/recipes/avatar-group', 'Avatar group'],
      ['/recipes/chat-composer-mentions', 'Chat composer mentions'],
      ['/recipes/citations', 'Citations'],
      ['/recipes/combobox', 'Combobox'],
      ['/recipes/command-palette', 'Command palette'],
      ['/recipes/data-table', 'Data table'],
      ['/recipes/date-time-picker', 'Date and time picker'],
      ['/recipes/date-range-presets', 'Date range with presets'],
      ['/recipes/diff-review', 'Diff review'],
      ['/recipes/event-calendar', 'Event calendar'],
      ['/recipes/file-explorer', 'File explorer'],
      ['/recipes/file-upload', 'File upload'],
      ['/recipes/filter-bar', 'Filter bar'],
      ['/recipes/inline-edit', 'Inline edit'],
      ['/recipes/kanban', 'Kanban'],
      ['/recipes/master-detail', 'Master-detail'],
      ['/recipes/message-actions', 'Message actions'],
      ['/recipes/message-parts', 'Message parts'],
      ['/recipes/notification-center', 'Notification center'],
      ['/recipes/product-tour', 'Product tour'],
      ['/recipes/reasoning', 'Reasoning'],
      ['/recipes/reorder', 'Reorder'],
      ['/recipes/scheduler', 'Scheduler'],
      ['/recipes/sign-in', 'Sign-in and sign-up'],
      ['/recipes/suggestions', 'Suggestions'],
      ['/recipes/tool-call', 'Tool call'],
      ['/recipes/virtualization', 'Virtualization'],
      ['/recipes/wizard', 'Wizard'],
      ['/recipes/workspace-settings', 'Workspace settings'],
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    links: [
      ['/mcp', 'MCP server'],
      ['/playground', 'Playground'],
    ],
  },
] as const;

export type SiteGroupId = (typeof SITE_GROUPS)[number]['id'];

export type NavScope = 'guides' | 'components' | 'recipes';

export const RECIPES_INDEX = '/recipes' as const;

export const SCOPE_GROUP_IDS: Record<NavScope, readonly SiteGroupId[]> = {
  guides: ['foundations', 'tools'],
  components: ['components', 'utilities'],
  recipes: ['recipes'],
};

type SiteGroupLink = (typeof SITE_GROUPS)[number]['links'][number];
type ParentLink = Extract<SiteGroupLink, readonly [string, string, unknown]>;

/** Every href in the sidebar, child pages included. */
export type SiteHref = SiteGroupLink[0] | ParentLink[2][number][0];

/** A link's child pages, or none. */
export function childLinks(link: SiteGroupLink): readonly (readonly [SiteHref, string])[] {
  return link.length === 3 ? link[2] : [];
}

/** A group's links in sidebar order, each followed by its child pages. */
export function flatLinks(links: readonly SiteGroupLink[]): (readonly [SiteHref, string])[] {
  return links.flatMap((link) => [[link[0], link[1]] as const, ...childLinks(link)]);
}

const COMPONENT_UTILITY_HREFS = new Set<string>(
  SITE_GROUPS.filter((group) => group.id === 'components' || group.id === 'utilities').flatMap((group) =>
    flatLinks(group.links).map(([href]) => href),
  ),
);

const GUIDES_HREFS = new Set<string>(
  SITE_GROUPS.filter((group) => group.id === 'foundations' || group.id === 'tools')
    .flatMap((group) => flatLinks(group.links).map(([href]) => href))
    .filter((href) => href !== '/playground'),
);

export function isGuidesPath(pathname: string | null | undefined): boolean {
  const bare = (pathname ?? '/').replace(/^\/ko(?=\/|$)/, '') || '/';
  return GUIDES_HREFS.has(bare);
}

export function scopeOfPath(pathname: string | null | undefined): NavScope {
  const bare = (pathname ?? '/').replace(/^\/ko(?=\/|$)/, '') || '/';
  if (bare === RECIPES_INDEX || bare.startsWith(`${RECIPES_INDEX}/`)) return 'recipes';
  if (COMPONENT_UTILITY_HREFS.has(bare)) return 'components';
  return 'guides';
}

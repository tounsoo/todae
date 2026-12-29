import { childLinks, SITE_GROUPS, type SiteHref } from '../../components/siteGroups';
import type { PackageNameProblem } from '../token-package/packageName';
import { localizePath, type Locale } from './config';

type GroupId = (typeof SITE_GROUPS)[number]['id'];

/** The site's own words: everything around the page content. Page text lives in each page's MDX. */
export type Dictionary = {
  /** Accessible name of the sidebar. */
  siteNav: string;
  /** Name of the sidebar toggle that shows or hides a page's child pages. `{name}` is the page's link text. */
  subpages: string;
  /** Accessible name of the top bar's links. */
  mainNav: string;
  /** The top bar's links. */
  topLinks: Record<'start' | 'components' | 'recipes' | 'playground', string>;
  /** Site-wide documentation search dialog copy. */
  search: Record<'button' | 'input' | 'placeholder' | 'empty' | 'recipesBrowse', string>;
  /** The /recipes catalog page and Recipes sidebar overview link copy. */
  recipesCatalog: {
    title: string;
    allRecipes: string;
    description: string;
    lead: string;
    filterLabel: string;
    filterPlaceholder: string;
    categoryLabel: string;
    primitiveLabel: string;
    allPrimitives: string;
    clearFilters: string;
    count: string;
    countAll: string;
    emptyTitle: string;
    emptyBody: string;
    usesLabel: string;
    morePrimitives: string;
    categories: Record<'all' | 'layouts' | 'forms' | 'data' | 'scheduling' | 'ai', string>;
  };
  /** First link on every page, shown on focus. */
  skipToContent: string;
  /** Title and accessible name of a page's list of its own sections. */
  onThisPage: string;
  /** The button that opens the sidebar on narrow screens, and the drawer's close button. */
  openMenu: string;
  closeMenu: string;
  /** The light and dark switch in the top bar. */
  theme: Record<'label' | 'system' | 'light' | 'dark', string>;
  /** Accessible name of the GitHub link. */
  github: string;
  /** The footer's license line; `{license}` is where the link to the license goes, and `licenseName` is its text. */
  license: string;
  licenseName: string;
  /** The footer's release line; `{version}` is the package version, `{changelog}` is where the link to the changelog goes, and `changelog` is its text. */
  release: string;
  changelog: string;
  /** The home page's opening section. */
  /** `description` is the home page's description in search results and link previews: `lead` runs too wide for one. */
  hero: Record<'eyebrow' | 'title' | 'lead' | 'description' | 'start' | 'playground' | 'showcase', string>;
  /** Copy inside the live panel on the home page. Component names in `docs` stay in English. */
  homeShowcase: {
    workspace: string;
    members: string;
    active: string;
    settings: string;
    general: string;
    billing: string;
    name: string;
    nameValue: string;
    weeklyDigest: string;
    mentionAlerts: string;
    people: Record<'ada' | 'grace' | 'alan', { name: string; initials: string; team: string }>;
    pending: string;
    plan: string;
    seats: string;
    seatsUsage: string;
    cancel: string;
    save: string;
    saved: string;
    /** Accessible name of the links under the panel. */
    docsLabel: string;
    docs: Record<'card' | 'tabs' | 'field' | 'switch', string>;
  };
  /** One line under each section on the home page. */
  groupBlurbs: Record<GroupId, string>;
  /** Pages in a section; `{count}` is the number. */
  groupCount: string;
  groupCountOne: string;
  /** Accessible name of the language switcher. */
  languageNav: string;
  /** Shown above a page that has no translation yet. */
  untranslated: string;
  contribute: string;
  /** The 404 page, which shows every language. */
  notFound: string;
  home: string;
  /** Accessible name of each live example. */
  example: string;
  /** The playground's interface. */
  playground: Record<
    | 'appearance'
    | 'density'
    | 'motion'
    | 'icons'
    | 'direction'
    | 'rail'
    | 'title'
    | 'lead'
    | 'presets'
    | 'tokens'
    | 'editTheme'
    | 'closeSheet'
    | 'resizeSheet'
    | 'tokenLayer'
    | 'filter'
    | 'noMatch'
    | 'changed'
    | 'color'
    | 'reset'
    | 'export'
    | 'exportHint'
    | 'code'
    | 'copyCode'
    | 'copied'
    | 'copyFailed'
    | 'downloadPackage'
    | 'packageName'
    | 'downloaded'
    | 'downloadFailed'
    | 'importTheme'
    | 'importTitle'
    | 'importLead'
    | 'importFiles'
    | 'importPaste'
    | 'importPlaceholder'
    | 'importApply'
    | 'importCancel'
    | 'imported'
    | 'importedOne'
    | 'importedWithSkipped'
    | 'importedOneWithSkipped'
    | 'importEmpty'
    | 'importMissingFiles'
    | 'importFailed'
    | 'contrast'
    | 'contrastAllPass'
    | 'contrastFailing'
    | 'contrastOn'
    | 'contrastMeter'
    | 'contrastFix'
    | 'contrastFixDetail'
    | 'contrastFixed'
    | 'contrastShowAll'
    | 'contrastShowPassing'
    | 'compare'
    | 'compareOff'
    | 'compareCustom'
    | 'compareStop'
    | 'compareStage'
    | 'stage',
    string
  >;
  /** Why npm would refuse the Playground's package name, one sentence per rule `packageNameProblem` checks. */
  packageNameProblems: Record<PackageNameProblem, string>;
  /** The Playground stage's motion replay. Todae's part names in the readout stay in English. The label lists name the replay's tabs, steps and options. */
  motionLab: Record<
    | 'title'
    | 'lead'
    | 'play'
    | 'stop'
    | 'slow'
    | 'slowNote'
    | 'optIn'
    | 'optInHint'
    | 'reduced'
    | 'playDialog'
    | 'dialogNote'
    | 'menuHint'
    | 'readout'
    | 'part'
    | 'enter'
    | 'exit'
    | 'none'
    | 'off'
    | 'popover'
    | 'popoverBody'
    | 'tooltip'
    | 'tip'
    | 'tabs'
    | 'steps'
    | 'options'
    | 'dialogTitle'
    | 'dialogBody'
    | 'toast',
    string
  > &
    Record<'tabLabels' | 'stepLabels' | 'optionLabels', readonly string[]>;
  /** Accessible names of scrollable code examples and tables, before the nearest heading. */
  regions: Record<'code' | 'table', string>;
  a2uiSandbox: Record<
    | 'region'
    | 'sample'
    | 'samplesWelcome'
    | 'samplesDeploy'
    | 'samplesReview'
    | 'preset'
    | 'appearance'
    | 'density'
    | 'editor'
    | 'reset'
    | 'preview'
    | 'emptySurface'
    | 'warnings'
    | 'actions'
    | 'actionsEmpty'
    | 'clearActions'
    | 'actionRecorded'
    | 'unknownComponent'
    | 'cycleDetected',
    string
  >;
  /** The button under a long code block that shows the rest of it, and hides it again. */
  codeFold: Record<'show' | 'hide', string>;
  /** Token catalog headings. */
  tokensTable: Record<'path' | 'context' | 'cssVar' | 'value' | 'ref', string>;
  /** Props table caption and column headings; `required` labels a badge on the name and `default` labels a line under the description. `{name}` in the caption is the component name. */
  propsTable: Record<'caption' | 'name' | 'type' | 'required' | 'default' | 'description', string>;
  /** Section names; a missing one keeps its English name from `siteGroups.ts`. */
  groups: Partial<Record<GroupId, string>>;
  /** Link text by href; a missing one keeps its English text. Component, hook and pattern names (Button, useField, Combobox, ChipList) stay in English. */
  links: Partial<Record<SiteHref, string>>;
};

const en: Dictionary = {
  siteNav: 'Site',
  subpages: '{name} pages',
  mainNav: 'Main',
  topLinks: { start: 'Guides', components: 'Components', recipes: 'Recipes', playground: 'Playground' },
  search: {
    button: 'Search',
    input: 'Search documentation',
    placeholder: 'Search guides, components, utilities, recipes…',
    empty: 'No matching pages.',
    recipesBrowse: 'Browse all recipes',
  },
  recipesCatalog: {
    title: 'Recipes',
    allRecipes: 'All recipes',
    description: 'Browse composable Todae recipes by category or by the components and hooks they use.',
    lead: 'Complete interface patterns built from Todae components, headless hooks, and tokens. Filter by category or by the primitives each recipe exercises.',
    filterLabel: 'Filter recipes',
    filterPlaceholder: 'Search by title, description, or primitive…',
    categoryLabel: 'Recipe category',
    primitiveLabel: 'Uses primitive',
    allPrimitives: 'All components and hooks',
    clearFilters: 'Clear filters',
    count: '{shown} of {total} recipes',
    countAll: '{total} recipes',
    emptyTitle: 'No matching recipes',
    emptyBody: 'Try another keyword, category, or component filter.',
    usesLabel: 'Uses',
    morePrimitives: '+{count}',
    categories: { all: 'All', layouts: 'Layouts', forms: 'Forms', data: 'Data', scheduling: 'Scheduling', ai: 'AI' },
  },
  skipToContent: 'Skip to content',
  onThisPage: 'On this page',
  openMenu: 'Open navigation',
  closeMenu: 'Close',
  theme: { label: 'Theme', system: 'System', light: 'Light', dark: 'Dark' },
  github: 'Todae on GitHub',
  license: 'Todae is released under the {license}.',
  licenseName: 'MIT License',
  release: 'Version {version} · {changelog}',
  changelog: 'Changelog',
  hero: {
    eyebrow: 'Todae (토대) means foundation',
    title: 'The foundation your design system builds on.',
    lead: 'Todae gives you accessible components, headless hooks and DTCG tokens built on native HTML. Rename, restyle and extend them into your own system without forking.',
    description: 'Accessible components, headless hooks and DTCG tokens built on native HTML, to rename, restyle and extend into your own system without forking.',
    start: 'Get started',
    playground: 'Open the playground',
    showcase: 'Todae components, live',
  },
  homeShowcase: {
    workspace: 'Workspace',
    members: 'Members',
    active: 'Active',
    settings: 'Workspace settings',
    general: 'General',
    billing: 'Billing',
    name: 'Name',
    nameValue: 'Acme Inc.',
    weeklyDigest: 'Weekly digest',
    mentionAlerts: 'Mention alerts',
    people: {
      ada: { name: 'Ada Lovelace', initials: 'AL', team: 'Design' },
      grace: { name: 'Grace Hopper', initials: 'GH', team: 'Platform' },
      alan: { name: 'Alan Turing', initials: 'AT', team: 'Research' },
    },
    pending: '12 members, 3 pending invites.',
    plan: 'Pro plan, renews 2027-01-04.',
    seats: 'Seats used',
    seatsUsage: '12 of 20 seats used',
    cancel: 'Cancel',
    save: 'Save changes',
    saved: 'Saved',
    docsLabel: 'Components in this example',
    docs: { card: 'Card', tabs: 'Tabs', field: 'Field', switch: 'Switch' },
  },
  groupBlurbs: {
    foundations: 'How Todae is put together, its tokens, and how to build on it.',
    components: 'Accessible parts with one root each, styled from tokens.',
    utilities: 'The behavior under the components, for your own markup.',
    recipes: 'Copyable glue for flows that depend on your product data.',
    tools: 'Try a theme on live components before you write one.',
  },
  groupCount: '{count} pages',
  groupCountOne: '1 page',
  languageNav: 'Language',
  untranslated: 'This page is not translated yet, so it is shown in English.',
  contribute: 'Help translate it',
  example: 'Example',
  playground: {
    appearance: 'Appearance',
    density: 'Density',
    motion: 'Motion',
    icons: 'Icons',
    direction: 'Direction',
    rail: 'Theme controls',
    title: 'Playground',
    lead: 'Start from a preset or import tokens, check APCA contrast, compare brands in LTR/RTL, and export overrides or a package.',
    presets: 'Presets',
    tokens: 'Tokens',
    editTheme: 'Edit theme',
    closeSheet: 'Close theme controls',
    resizeSheet: 'Resize theme controls',
    tokenLayer: 'Token layer',
    filter: 'Filter tokens',
    noMatch: 'No token matches.',
    changed: '{count} changed',
    color: 'color',
    reset: 'Reset',
    export: 'Copy JSON',
    exportHint:
      'Edits apply to the appearance you make them in. When light and dark differ, the JSON holds both; pass the one that matches the appearance. The token package is the same theme as DTCG token files and a resolver, which todae-tokens build turns into your theme CSS.',
    code: 'Overrides',
    copyCode: 'Copy overrides',
    copied: 'Copied theme override JSON.',
    copyFailed: 'Could not copy. Clipboard permission was denied.',
    downloadPackage: 'Download token package',
    packageName: 'Package name',
    downloaded: 'Downloaded {file}. Its README says how to build it.',
    downloadFailed: 'Could not make the token package. Reload the page and try again.',
    importTheme: 'Import',
    importTitle: 'Import tokens',
    importLead: 'Load a downloaded token package (.zip), select a resolver.json with its token files, or paste override JSON.',
    importFiles: 'Files (.zip or .json)',
    importPaste: 'Or paste JSON',
    importPlaceholder: 'Paste resolver.json or ThemeProvider override JSON…',
    importApply: 'Apply theme',
    importCancel: 'Cancel',
    imported: 'Imported {count} tokens.',
    importedOne: 'Imported 1 token.',
    importedWithSkipped: 'Imported {count} tokens ({skipped} skipped).',
    importedOneWithSkipped: 'Imported 1 token ({skipped} skipped).',
    importEmpty: 'No Todae theme overrides were found.',
    importMissingFiles: 'Missing referenced files: {files}. Select them together with resolver.json, or upload a .zip package.',
    importFailed: 'Could not read that theme file. Check the JSON and try again.',
    contrast: 'Contrast (APCA)',
    contrastAllPass: 'All pass',
    contrastFailing: '{count} failing',
    contrastOn: 'on',
    contrastMeter: '{pair}: Lc {lc}, minimum {min}',
    contrastFix: 'Fix {path} → L {to}',
    contrastFixDetail: ' (from L {from}, Lc {lc})',
    contrastFixed: 'Set {path} lightness to {to} (Lc {lc}).',
    contrastShowAll: 'All {count} pairs',
    contrastShowPassing: 'Passing {count} pairs',
    compare: 'Compare brand',
    compareOff: 'Off',
    compareCustom: 'Imported theme',
    compareStop: 'Stop comparing',
    compareStage: 'Compare: {name}',
    stage: 'Preview',
  },
  packageNameProblems: {
    empty: 'Enter a package name, such as acme-tokens or @acme/tokens.',
    'too-long': 'npm takes at most 214 characters. Shorten the name.',
    uppercase: 'npm takes lowercase names only. Use lowercase letters.',
    spaces: 'npm takes no spaces in a name. Remove them, or use a hyphen.',
    'leading-dot-or-underscore': 'npm takes no name that starts with a dot or an underscore. Start it with a letter or digit.',
    'special-character': "npm takes none of ~ ' ! ( ) * in a name. Remove them.",
    'bad-scope': 'Write a scoped name as @scope/name, with one slash. An unscoped name has no slash.',
    'not-url-safe': 'npm takes only lowercase letters, digits, hyphens, dots and underscores. Remove the other characters.',
    reserved: 'npm keeps this name for Node itself. Pick another, such as acme-tokens.',
  },
  motionLab: {
    title: 'Motion replay',
    lead: 'Plays a popover, a tip, a tab, a step and a check together, then a toast, with the Motion feel and theme you picked. It plays once per press, and focus stays on the button.',
    play: 'Play motion',
    stop: 'Stop',
    slow: 'Slow motion (×4)',
    slowNote: 'Slow motion plays each one four times as long as listed. It is for watching, so the JSON keeps the listed values.',
    optIn: 'Opt-in motion',
    optInHint: 'Turns on the motions Todae ships at 0: popover and tip slides, the tab panel and step fades, checks that grow in, and the hover fade of Tabs, Nav, Field and the other controls beyond Button, Chip, Link and Pagination. While it is on, the copied JSON and the downloaded token package include them.',
    reduced: 'Your device asks for reduced motion, so everything here only fades: nothing slides, rises or grows.',
    playDialog: 'Play dialog',
    dialogNote: 'A dialog takes focus while it shows, so it has its own button: Play dialog opens it, closes it, and gives focus back to the button. Escape closes it sooner.',
    menuHint: 'To see the menu check, open More at the top of the preview and toggle Show drafts.',
    readout: 'What each part plays',
    part: 'Part',
    enter: 'Enter',
    exit: 'Exit',
    none: 'None',
    off: 'off',
    popoverBody: 'A popover, anchored to its button.',
    popover: 'Popover',
    tooltip: 'Tooltip',
    tip: 'A tooltip',
    tabs: 'Range',
    tabLabels: ['Day', 'Week', 'Month'],
    steps: 'Release',
    stepLabels: ['Draft', 'Review', 'Send'],
    options: 'Plan',
    optionLabels: ['Monthly', 'Yearly'],
    dialogTitle: 'Replaying motion',
    dialogBody: 'This dialog closes by itself.',
    toast: 'Motion replayed.',
  },
  regions: { code: 'Code example', table: 'Table' },
  a2uiSandbox: {
    region: 'Interactive A2UI sandbox',
    sample: 'Sample surface',
    samplesWelcome: 'Welcome card',
    samplesDeploy: 'Release form',
    samplesReview: 'Tabs and modal',
    preset: 'Brand preset',
    appearance: 'Appearance',
    density: 'Density',
    editor: 'A2UI v1.0 messages (JSON)',
    reset: 'Reset',
    preview: 'Live Todae preview',
    emptySurface: 'No active surface to render.',
    warnings: 'Warnings: {list}',
    actions: 'Action log',
    actionsEmpty: 'Click a button in the preview to inspect its A2UI action event.',
    clearActions: 'Clear',
    actionRecorded: 'Recorded action {name} on surface {surface}.',
    unknownComponent: 'Unsupported component: {name}',
    cycleDetected: 'Cycle detected at component "{id}".',
  },
  codeFold: { show: 'Show all code', hide: 'Show less code' },
  tokensTable: { path: 'Path', context: 'Context', cssVar: 'CSS variable', value: 'Value', ref: 'Ref' },
  propsTable: {
    caption: '{name} props',
    name: 'Name',
    type: 'Type',
    required: 'Required',
    default: 'Default',
    description: 'Description',
  },
  notFound: 'Page not found.',
  home: 'Todae home',
  groups: {},
  links: {},
};

const ko: Dictionary = {
  siteNav: '사이트',
  subpages: '{name} 하위 페이지',
  mainNav: '주요 메뉴',
  topLinks: { start: '가이드', components: '컴포넌트', recipes: '레시피', playground: '플레이그라운드' },
  search: {
    button: '검색',
    input: '문서 검색',
    placeholder: '가이드, 컴포넌트, 유틸리티, 레시피 검색…',
    empty: '일치하는 페이지가 없습니다.',
    recipesBrowse: '전체 레시피 보기',
  },
  recipesCatalog: {
    title: '레시피',
    allRecipes: '전체 레시피',
    description: 'Todae 컴포넌트와 훅을 조합한 레시피를 카테고리나 사용된 요소별로 찾아봅니다.',
    lead: 'Todae 컴포넌트, 헤드리스 훅, 토큰으로 조합한 화면 패턴입니다. 카테고리나 사용된 컴포넌트와 훅으로 걸러 볼 수 있습니다.',
    filterLabel: '레시피 검색',
    filterPlaceholder: '이름, 설명 또는 컴포넌트로 검색…',
    categoryLabel: '레시피 카테고리',
    primitiveLabel: '사용된 요소',
    allPrimitives: '모든 컴포넌트 및 훅',
    clearFilters: '필터 초기화',
    count: '전체 {total}개 중 {shown}개 레시피',
    countAll: '레시피 {total}개',
    emptyTitle: '일치하는 레시피가 없습니다',
    emptyBody: '다른 검색어나 카테고리, 컴포넌트 필터를 선택해 보세요.',
    usesLabel: '사용 요소',
    morePrimitives: '+{count}',
    categories: { all: '전체', layouts: '레이아웃', forms: '폼', data: '데이터', scheduling: '일정', ai: 'AI' },
  },
  skipToContent: '본문으로 건너뛰기',
  onThisPage: '이 페이지의 내용',
  openMenu: '탐색 메뉴 열기',
  closeMenu: '닫기',
  theme: { label: '테마', system: '시스템', light: '라이트', dark: '다크' },
  github: 'GitHub의 Todae',
  license: 'Todae는 {license}로 배포됩니다.',
  licenseName: 'MIT 라이선스',
  release: '버전 {version} · {changelog}',
  changelog: '변경 내역',
  hero: {
    eyebrow: '디자인 시스템의 토대',
    title: '회사의 디자인 시스템을 그 위에 세우세요.',
    lead: 'Todae는 네이티브 HTML 위에 만든 접근성 있는 컴포넌트, 헤드리스 훅, DTCG 토큰을 제공합니다. 포크하지 않고도 이름을 바꾸고, 스타일을 입히고, 확장해 자신만의 시스템으로 만들 수 있습니다.',
    description: '네이티브 HTML 위에 만든 접근성 있는 컴포넌트, 헤드리스 훅, DTCG 토큰입니다. 포크하지 않고 자신만의 시스템으로 확장할 수 있습니다.',
    start: '시작하기',
    playground: '플레이그라운드 열기',
    showcase: '실제로 동작하는 Todae 컴포넌트',
  },
  homeShowcase: {
    workspace: '작업 공간',
    members: '구성원',
    active: '활성',
    settings: '작업 공간 설정',
    general: '일반',
    billing: '결제',
    name: '이름',
    nameValue: 'Acme Inc.',
    weeklyDigest: '주간 요약',
    mentionAlerts: '멘션 알림',
    people: {
      ada: { name: 'Ada Lovelace', initials: 'AL', team: '디자인' },
      grace: { name: 'Grace Hopper', initials: 'GH', team: '플랫폼' },
      alan: { name: 'Alan Turing', initials: 'AT', team: '연구' },
    },
    pending: '구성원 12명, 대기 중인 초대 3건.',
    plan: 'Pro 요금제, 2027-01-04에 갱신됩니다.',
    seats: '사용 중인 좌석',
    seatsUsage: '20석 중 12석 사용 중',
    cancel: '취소',
    save: '변경 사항 저장',
    saved: '저장됨',
    docsLabel: '이 예시의 컴포넌트',
    docs: { card: 'Card', tabs: 'Tabs', field: 'Field', switch: 'Switch' },
  },
  groupBlurbs: {
    foundations: 'Todae의 구조와 토큰, 그리고 그 위에 시스템을 만드는 방법.',
    components: '토큰으로 스타일을 입힌, 루트가 하나인 접근성 있는 부품.',
    utilities: '컴포넌트 아래의 동작을 직접 만든 마크업에 쓰는 훅.',
    recipes: '제품 데이터에 따라 달라지는 흐름을 위한 복사용 코드.',
    tools: '코드를 쓰기 전에 실제 컴포넌트에 테마를 입혀 보세요.',
  },
  groupCount: '{count}개 페이지',
  groupCountOne: '1개 페이지',
  languageNav: '언어',
  untranslated: '이 페이지는 아직 한국어로 번역되지 않아 영어 원문으로 보여 드립니다.',
  contribute: '번역에 참여하기',
  example: '예시',
  playground: {
    appearance: '외관 (appearance)',
    density: '밀도 (density)',
    motion: '모션 (motion)',
    icons: '아이콘',
    direction: '방향 (dir)',
    rail: '테마 컨트롤',
    title: '플레이그라운드',
    lead: '프리셋이나 resolver.json·.zip을 불러와 APCA 대비·자동 보정, LTR·RTL 브랜드 비교 후 오버라이드나 토큰 패키지로 내보내세요.',
    presets: '프리셋',
    tokens: '토큰',
    editTheme: '테마 편집',
    closeSheet: '테마 컨트롤 닫기',
    resizeSheet: '테마 컨트롤 크기 조절',
    tokenLayer: '토큰 레이어',
    filter: '토큰 필터',
    noMatch: '일치하는 토큰이 없습니다.',
    changed: '{count}개 변경됨',
    color: '색상',
    reset: '초기화',
    export: 'JSON 복사',
    exportHint:
      '수정은 그때의 외관(라이트 또는 다크)에만 적용됩니다. 라이트와 다크가 다르면 JSON에 둘 다 담기니, 현재 외관에 맞는 쪽을 전달하세요. 토큰 패키지는 같은 테마를 DTCG 토큰 파일과 리졸버로 담은 것으로, todae-tokens build가 테마 CSS로 만들어 줍니다.',
    code: '오버라이드',
    copyCode: '오버라이드 복사',
    copied: '테마 오버라이드 JSON을 복사했습니다.',
    copyFailed: '복사하지 못했습니다. 클립보드 권한이 거부되었습니다.',
    downloadPackage: '토큰 패키지 다운로드',
    packageName: '패키지 이름',
    downloaded: '{file}을(를) 내려받았습니다. 빌드하는 방법은 README에 있습니다.',
    downloadFailed: '토큰 패키지를 만들지 못했습니다. 페이지를 새로 고친 뒤 다시 시도하세요.',
    importTheme: '가져오기',
    importTitle: '토큰 가져오기',
    importLead: '내려받은 토큰 패키지(.zip)나 resolver.json과 토큰 파일을 고르거나, 오버라이드 JSON을 붙여 넣으세요.',
    importFiles: '파일 (.zip 또는 .json)',
    importPaste: '또는 JSON 붙여 넣기',
    importPlaceholder: 'resolver.json 또는 ThemeProvider 오버라이드 JSON을 붙여 넣으세요…',
    importApply: '테마 적용',
    importCancel: '취소',
    imported: '{count}개 토큰을 가져왔습니다.',
    importedOne: '1개 토큰을 가져왔습니다.',
    importedWithSkipped: '{count}개 토큰을 가져왔습니다 ({skipped}개 건너뜀).',
    importedOneWithSkipped: '1개 토큰을 가져왔습니다 ({skipped}개 건너뜀).',
    importEmpty: 'Todae 테마 오버라이드를 찾지 못했습니다.',
    importMissingFiles: '참조한 파일이 없습니다: {files}. resolver.json과 함께 고르거나 .zip 패키지를 올리세요.',
    importFailed: '테마 파일을 읽지 못했습니다. JSON을 확인한 뒤 다시 시도하세요.',
    contrast: '대비 (APCA)',
    contrastAllPass: '모두 통과',
    contrastFailing: '{count}개 미달',
    contrastOn: '/',
    contrastMeter: '{pair}: Lc {lc}, 최소 {min}',
    contrastFix: '{path} 자동 보정 → L {to}',
    contrastFixDetail: ' (현재 L {from}, Lc {lc})',
    contrastFixed: '{path} 명도를 {to}(으)로 맞췄습니다 (Lc {lc}).',
    contrastShowAll: '전체 {count}개 쌍 보기',
    contrastShowPassing: '통과한 {count}개 쌍 보기',
    compare: '브랜드 비교',
    compareOff: '끄기',
    compareCustom: '가져온 테마',
    compareStop: '비교 닫기',
    compareStage: '비교: {name}',
    stage: '미리보기',
  },
  packageNameProblems: {
    empty: '패키지 이름을 입력하세요. 예: acme-tokens, @acme/tokens.',
    'too-long': 'npm 이름은 214자까지입니다. 이름을 줄이세요.',
    uppercase: 'npm 이름은 소문자만 받습니다. 소문자로 쓰세요.',
    spaces: 'npm 이름에는 공백을 쓸 수 없습니다. 공백을 빼거나 하이픈으로 바꾸세요.',
    'leading-dot-or-underscore': 'npm 이름은 점이나 밑줄로 시작할 수 없습니다. 글자나 숫자로 시작하세요.',
    'special-character': "npm 이름에는 ~ ' ! ( ) * 를 쓸 수 없습니다. 빼 주세요.",
    'bad-scope': '스코프가 있는 이름은 @scope/name처럼 슬래시 하나로 씁니다. 스코프가 없는 이름에는 슬래시가 없습니다.',
    'not-url-safe': 'npm 이름에는 소문자, 숫자, 하이픈, 점, 밑줄만 쓸 수 있습니다. 다른 문자를 빼세요.',
    reserved: 'Node가 쓰는 이름이라 npm에서 쓸 수 없습니다. acme-tokens 같은 다른 이름을 쓰세요.',
  },
  motionLab: {
    title: '모션 재생',
    lead: '고른 모션 느낌과 테마로 팝오버, 툴팁, 탭, 단계, 체크를 함께 재생한 뒤 토스트를 재생합니다. 한 번 누르면 한 번만 재생되고, 포커스는 버튼에 그대로 있습니다.',
    play: '모션 재생',
    stop: '정지',
    slow: '슬로 모션 (×4)',
    slowNote: '슬로 모션에서는 각각 표의 네 배 길이로 재생됩니다. 보기 위한 기능이라 JSON에는 표의 값이 그대로 들어갑니다.',
    optIn: '옵트인 모션',
    optInHint: 'Todae가 0으로 내보내는 모션을 켭니다. 팝오버와 툴팁의 슬라이드, 탭 패널과 단계의 페이드, 커지며 나타나는 체크, 그리고 Button, Chip, Link, Pagination 외의 Tabs, Nav, Field 같은 다른 컨트롤의 호버 페이드입니다. 켜져 있는 동안에는 복사한 JSON과 내려받은 토큰 패키지에도 들어갑니다.',
    reduced: '기기가 동작 줄이기를 요청하고 있어, 여기서는 모두 페이드만 합니다. 미끄러지거나 떠오르거나 커지는 동작은 없습니다.',
    playDialog: '다이얼로그 재생',
    dialogNote: '다이얼로그는 보이는 동안 포커스를 가져가므로 버튼을 따로 둡니다. 다이얼로그 재생을 누르면 열었다가 닫고, 포커스를 버튼에 돌려줍니다. Escape를 누르면 더 일찍 닫힙니다.',
    menuHint: '메뉴 체크를 보려면 미리보기 맨 위의 더 보기를 열고 임시 저장 보기를 켜고 끄세요.',
    readout: '각 부분이 재생하는 모션',
    part: '부분',
    enter: '등장',
    exit: '퇴장',
    none: '없음',
    off: '꺼짐',
    popoverBody: '버튼에 붙어 열리는 팝오버입니다.',
    popover: '팝오버',
    tooltip: '툴팁',
    tip: '툴팁입니다',
    tabs: '기간',
    tabLabels: ['일', '주', '월'],
    steps: '배포',
    stepLabels: ['초안', '검토', '발송'],
    options: '요금제',
    optionLabels: ['월간', '연간'],
    dialogTitle: '모션 재생 중',
    dialogBody: '이 다이얼로그는 저절로 닫힙니다.',
    toast: '모션을 재생했습니다.',
  },
  regions: { code: '코드 예시', table: '표' },
  a2uiSandbox: {
    region: '대화형 A2UI 샌드박스',
    sample: '예제 표면',
    samplesWelcome: '환영 카드',
    samplesDeploy: '배포 폼',
    samplesReview: '탭과 모달',
    preset: '브랜드 프리셋',
    appearance: '외관',
    density: '밀도',
    editor: 'A2UI v1.0 메시지 (JSON)',
    reset: '초기화',
    preview: 'Todae 실시간 미리보기',
    emptySurface: '그릴 활성 표면이 없습니다.',
    warnings: '경고: {list}',
    actions: '액션 기록',
    actionsEmpty: '미리보기에서 버튼을 눌러 A2UI 액션 이벤트를 확인합니다.',
    clearActions: '지우기',
    actionRecorded: '{surface} 표면에서 {name} 액션을 기록했습니다.',
    unknownComponent: '지원하지 않는 컴포넌트: {name}',
    cycleDetected: '"{id}" 컴포넌트에서 순환 참조를 감지했습니다.',
  },
  codeFold: { show: '코드 전체 보기', hide: '코드 접기' },
  tokensTable: { path: '경로', context: '컨텍스트', cssVar: 'CSS 변수', value: '값', ref: '참조' },
  propsTable: {
    caption: '{name} props',
    name: '이름',
    type: '타입',
    required: '필수',
    default: '기본값',
    description: '설명',
  },
  notFound: '페이지를 찾을 수 없습니다.',
  home: 'Todae 홈',
  groups: {
    components: '컴포넌트',
    utilities: '유틸리티',
    recipes: '레시피',
    foundations: '기초',
    tools: '도구',
  },
  links: {
    '/composition': '조합',
    '/tokens': '토큰',
    '/guides/get-started': '시작하기',
    '/guides/build-on-todae': 'Todae로 디자인 시스템 만들기',
    '/guides/css-layers': 'CSS 레이어',
    '/platform': '네이티브 플랫폼',
    '/guides/performance': '성능',
    '/guides/a2ui': 'A2UI와 함께 Todae 사용하기',
    '/mcp': 'MCP 서버',
    '/playground': '플레이그라운드',
  },
};

export const DICTIONARIES: Record<Locale, Dictionary> = { en, ko };

/** SITE_GROUPS with section names, link text and hrefs in `locale`. Each link's third element is its child pages, localized the same way. */
export function localizedGroups(locale: Locale) {
  const dict = DICTIONARIES[locale];
  const localize = ([href, label]: readonly [SiteHref, string, ...unknown[]]) => [localizePath(href, locale), dict.links[href] ?? label] as const;
  return SITE_GROUPS.map((group) => ({
    id: group.id,
    label: dict.groups[group.id] ?? group.label,
    links: group.links.map((link) => [...localize(link), childLinks(link).map(localize)] as const),
  }));
}

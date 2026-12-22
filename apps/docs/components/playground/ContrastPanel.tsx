'use client';

import {
  Badge,
  Button,
  Code,
  Disclosure,
  Meter,
  Stack,
  VisuallyHidden,
  type ThemeColorValue,
  type ThemeOverride,
  type ThemeOverrideKey,
} from '@tounsoo/todae';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Dictionary } from '../../lib/i18n/dictionaries';
import {
  KEY_CONTRAST_KEYS,
  evaluateContrast,
  formatLc,
  formatLightness,
  pairKey,
  type ContrastMode,
  type ContrastResult,
} from './contrastAudit';
import type { ContrastData } from './contrastData';

const FEATURED = new Set(KEY_CONTRAST_KEYS);

type FixAnnouncement = {
  expectedKey: string;
  appearance: ContrastMode;
  text: string;
};

function overridesKeyOf(overrides: ThemeOverride): string {
  const sorted = Object.keys(overrides)
    .sort()
    .map((key) => [key, overrides[key as ThemeOverrideKey]]);
  return JSON.stringify(sorted);
}

function ContrastRowView({
  result,
  copy,
  onApplyFix,
}: {
  result: ContrastResult;
  copy: Dictionary['playground'];
  onApplyFix: (path: ThemeOverrideKey, value: ThemeColorValue, lc: number, to: number) => void;
}) {
  const { pair, lc, pass, fgCss, bgCss, fix } = result;
  const lcText = formatLc(lc, pass);
  const meterValue = Math.min(108, lc);
  const scoreText = `Lc ${lcText} / ${pair.min}`;
  const pairLabel = pair.over ? `${pair.fg} / ${pair.bg} (${pair.over})` : `${pair.fg} / ${pair.bg}`;
  const meterLabel = copy.contrastMeter
    .replace('{pair}', pairLabel)
    .replace('{lc}', lcText)
    .replace('{min}', String(pair.min));
  return (
    <div className="pg-contrast-row" data-pass={pass || undefined}>
      <div className="pg-contrast-top">
        <span
          className="pg-contrast-swatch"
          aria-hidden="true"
          style={{ color: fgCss, backgroundColor: bgCss }}
        >
          Aa
        </span>
        <div className="pg-contrast-names">
          <Code.Root>{pair.fg}</Code.Root>
          <span className="pg-contrast-on">{copy.contrastOn}</span>
          <Code.Root>{pair.bg}</Code.Root>
          {pair.over ? <span className="pg-contrast-over">{pair.over}</span> : null}
        </div>
        <span className="pg-contrast-score" data-pass={pass || undefined}>
          {scoreText}
        </span>
      </div>
      <Meter.Root
        min={0}
        max={108}
        low={pair.min}
        high={Math.min(108, pair.min + 10)}
        optimum={108}
        value={meterValue}
        aria-label={meterLabel}
      >
        {scoreText}
      </Meter.Root>
      {!pass && fix ? (
        <div className="pg-contrast-fix">
          <Button.Root
            variant="secondary"
            onClick={() => onApplyFix(fix.path, fix.value, fix.lc, fix.to)}
          >
            {copy.contrastFix
              .replace('{path}', fix.path)
              .replace('{to}', formatLightness(fix.to))}
            <VisuallyHidden.Root>
              {copy.contrastFixDetail
                .replace('{from}', formatLightness(fix.from))
                .replace('{lc}', fix.lc.toFixed(1))}
            </VisuallyHidden.Root>
          </Button.Root>
        </div>
      ) : null}
    </div>
  );
}

export function ContrastPanel({
  appearance,
  overrides,
  copy,
  onApplyFix,
}: {
  appearance: ContrastMode;
  overrides: ThemeOverride;
  copy: Dictionary['playground'];
  onApplyFix: (path: ThemeOverrideKey, value: ThemeColorValue) => void;
}) {
  const headingId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pendingFocusRef = useRef(false);
  const [data, setData] = useState<ContrastData | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [announcement, setAnnouncement] = useState<FixAnnouncement | null>(null);

  useEffect(() => {
    let active = true;
    void import('./contrastData').then(({ loadContrastData }) => {
      if (active) setData(loadContrastData());
    });
    return () => {
      active = false;
    };
  }, []);

  const results = useMemo(() => {
    if (!data) return null;
    return evaluateContrast(data.pairs, appearance, overrides, data.index);
  }, [data, appearance, overrides]);

  const failing = useMemo(() => {
    if (!results) return [];
    return results.filter((item) => !item.pass).sort((a, b) => b.pair.min - b.lc - (a.pair.min - a.lc));
  }, [results]);

  const passing = useMemo(() => {
    if (!results) return [];
    return results.filter((item) => item.pass);
  }, [results]);

  const featured = useMemo(() => {
    if (!results) return [];
    return results.filter((item) => FEATURED.has(pairKey(item.pair)));
  }, [results]);

  useLayoutEffect(() => {
    if (!pendingFocusRef.current) return;
    pendingFocusRef.current = false;
    const nextFix = sectionRef.current?.querySelector<HTMLButtonElement>('.pg-contrast-fix button');
    const target = nextFix ?? headingRef.current;
    target?.focus({ preventScroll: true });
  }, [results]);

  const overridesKey = useMemo(() => overridesKeyOf(overrides), [overrides]);

  if (
    announcement &&
    (announcement.appearance !== appearance || announcement.expectedKey !== overridesKey)
  ) {
    setAnnouncement(null);
  }

  function handleFix(path: ThemeOverrideKey, value: ThemeColorValue, lc: number, to: number) {
    pendingFocusRef.current = true;
    onApplyFix(path, value);
    setAnnouncement({
      expectedKey: overridesKeyOf({ ...overrides, [path]: value }),
      appearance,
      text: copy.contrastFixed
        .replace('{path}', path)
        .replace('{to}', formatLightness(to))
        .replace('{lc}', lc.toFixed(1)),
    });
  }

  const activeAnnouncement =
    announcement &&
    announcement.appearance === appearance &&
    announcement.expectedKey === overridesKey
      ? announcement.text
      : '';

  const visible = failing.length > 0 ? failing : featured;
  const disclosureRows = failing.length > 0 ? passing : (results ?? []);
  const disclosureSummary =
    failing.length > 0
      ? copy.contrastShowPassing.replace('{count}', String(passing.length))
      : copy.contrastShowAll.replace('{count}', String(results?.length ?? 0));

  return (
    <section ref={sectionRef} className="pg-section pg-contrast" aria-labelledby={headingId}>
      <div className="pg-contrast-head">
        <Stack.Root direction="row" justify="between" align="center">
          <h2 ref={headingRef} className="pg-heading" id={headingId} tabIndex={-1}>
            {copy.contrast}
          </h2>
          {results ? (
            <Badge.Root tone={failing.length > 0 ? 'critical' : 'success'}>
              {failing.length > 0
                ? copy.contrastFailing.replace('{count}', String(failing.length))
                : copy.contrastAllPass}
            </Badge.Root>
          ) : null}
        </Stack.Root>
        <p className="pg-contrast-status" role="status" aria-live="polite">
          {activeAnnouncement}
        </p>
      </div>
      {results ? (
        <>
          <div className="pg-contrast-list">
            {visible.map((item) => (
              <ContrastRowView key={pairKey(item.pair)} result={item} copy={copy} onApplyFix={handleFix} />
            ))}
          </div>
          {disclosureRows.length > 0 ? (
            <Disclosure.Root
              className="pg-contrast-all"
              open={showAll}
              onToggle={(event) => setShowAll(event.currentTarget.open)}
            >
              <Disclosure.Summary>{disclosureSummary}</Disclosure.Summary>
              {showAll ? (
                <div className="pg-contrast-list pg-contrast-all-list">
                  {disclosureRows.map((item) => (
                    <ContrastRowView key={pairKey(item.pair)} result={item} copy={copy} onApplyFix={handleFix} />
                  ))}
                </div>
              ) : null}
            </Disclosure.Root>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

'use client';

import { Avatar, Badge, Button, Card, categoryTone, Field, Label, Progress, Stack, Switch, Tabs, Text, type CategoryTone } from '@tounsoo/todae';
import { useId, useState, type CSSProperties } from 'react';
import { localizePath, type Locale } from '../lib/i18n/config';
import { DICTIONARIES } from '../lib/i18n/dictionaries';
import { SiteLink } from './SiteLink';

const smallAvatar = { '--todae-avatar-size': '1.75rem' } as CSSProperties;

const MEMBERS: readonly { id: 'ada' | 'grace' | 'alan'; teamTone: CategoryTone }[] = [
  { id: 'ada', teamTone: 'category-7' },
  { id: 'grace', teamTone: 'category-6' },
  { id: 'alan', teamTone: 'category-2' },
];

const SHOWCASE_DOCS = [
  { id: 'card', href: '/card' },
  { id: 'tabs', href: '/tabs' },
  { id: 'field', href: '/field' },
  { id: 'switch', href: '/switch' },
] as const;

type ShowcaseSettings = {
  name: string;
  weeklyDigest: boolean;
  mentionAlerts: boolean;
};

/** A small settings panel built only from Todae parts, so the home page shows the real thing. */
export function HomeShowcase({ locale }: { locale: Locale }) {
  const copy = DICTIONARIES[locale].homeShowcase;
  const nameId = useId();
  const [tab, setTab] = useState('general');
  const [saved, setSaved] = useState<ShowcaseSettings>({
    name: copy.nameValue,
    weeklyDigest: true,
    mentionAlerts: false,
  });
  const [draft, setDraft] = useState<ShowcaseSettings>(saved);
  const [status, setStatus] = useState<'idle' | 'saved'>('idle');

  const dirty =
    draft.name !== saved.name ||
    draft.weeklyDigest !== saved.weeklyDigest ||
    draft.mentionAlerts !== saved.mentionAlerts;

  function updateDraft(patch: Partial<ShowcaseSettings>) {
    setDraft((prev) => ({ ...prev, ...patch }));
    setStatus('idle');
  }

  function handleCancel() {
    setDraft(saved);
    setStatus('idle');
  }

  function handleSave() {
    setSaved(draft);
    setStatus('saved');
  }

  return (
    <>
      <Card.Root className="showcase-card">
        <Card.Header>
          <Stack.Root className="showcase-title" direction="row" wrap align="center" justify="between">
            <Text.Root as="span" weight="bold">
              {copy.workspace}
            </Text.Root>
            <Stack.Root className="showcase-meta" direction="row" align="center">
              <Stack.Root direction="row" gap="condensed" role="group" aria-label={copy.members} style={smallAvatar}>
                {MEMBERS.map((member) => (
                  <Avatar.Root key={member.id} label={copy.people[member.id].name} tone={categoryTone(member.id)}>
                    <Avatar.Fallback>{copy.people[member.id].initials}</Avatar.Fallback>
                  </Avatar.Root>
                ))}
              </Stack.Root>
              <Badge.Root tone="success">{copy.active}</Badge.Root>
            </Stack.Root>
          </Stack.Root>
        </Card.Header>
        <Card.Body>
          <Tabs.Root value={tab} onValueChange={setTab}>
            <Tabs.List aria-label={copy.settings}>
              <Tabs.Tab value="general">{copy.general}</Tabs.Tab>
              <Tabs.Tab value="members">{copy.members}</Tabs.Tab>
              <Tabs.Tab value="billing">{copy.billing}</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="general" className="showcase-panel">
              <Field.Group>
                <Label.Root htmlFor={nameId}>{copy.name}</Label.Root>
                <Field.Root id={nameId}>
                  <Field.TextInput
                    value={draft.name}
                    onChange={(event) => updateDraft({ name: event.target.value })}
                  />
                </Field.Root>
              </Field.Group>
              <Switch.Root
                checked={draft.weeklyDigest}
                onCheckedChange={(weeklyDigest) => updateDraft({ weeklyDigest })}
              >
                {copy.weeklyDigest}
              </Switch.Root>
              <Switch.Root
                checked={draft.mentionAlerts}
                onCheckedChange={(mentionAlerts) => updateDraft({ mentionAlerts })}
              >
                {copy.mentionAlerts}
              </Switch.Root>
            </Tabs.Panel>
            <Tabs.Panel value="members" className="showcase-panel">
              {MEMBERS.map((member) => (
                <div key={member.id} className="showcase-member" style={smallAvatar}>
                  <Avatar.Root tone={categoryTone(member.id)}>
                    <Avatar.Fallback>{copy.people[member.id].initials}</Avatar.Fallback>
                  </Avatar.Root>
                  <Text.Root as="span">{copy.people[member.id].name}</Text.Root>
                  <Badge.Root tone={member.teamTone}>{copy.people[member.id].team}</Badge.Root>
                </div>
              ))}
              <Text.Root tone="muted">{copy.pending}</Text.Root>
            </Tabs.Panel>
            <Tabs.Panel value="billing" className="showcase-panel">
              <Text.Root>{copy.plan}</Text.Root>
              <div className="showcase-usage">
                <Stack.Root direction="row" justify="between" align="baseline">
                  <Text.Root as="span" weight="bold">
                    {copy.seats}
                  </Text.Root>
                  <Text.Root as="span" tone="muted">
                    {copy.seatsUsage}
                  </Text.Root>
                </Stack.Root>
                <Progress.Root value={12} max={20} aria-label={copy.seats} />
              </div>
            </Tabs.Panel>
          </Tabs.Root>
        </Card.Body>
        {tab === 'general' && (
          <Card.Footer className="showcase-footer">
            <Text.Root as="span" tone="muted" role="status" className="showcase-status">
              {status === 'saved' ? copy.saved : ''}
            </Text.Root>
            <Button.Root variant="ghost" disabled={!dirty} onClick={handleCancel}>
              {copy.cancel}
            </Button.Root>
            <Button.Root disabled={!dirty && status === 'saved'} onClick={handleSave}>
              {copy.save}
            </Button.Root>
          </Card.Footer>
        )}
      </Card.Root>
      <nav className="showcase-docs" aria-label={copy.docsLabel}>
        {SHOWCASE_DOCS.map((piece) => (
          <SiteLink key={piece.id} href={localizePath(piece.href, locale)}>
            {copy.docs[piece.id]}
          </SiteLink>
        ))}
      </nav>
    </>
  );
}

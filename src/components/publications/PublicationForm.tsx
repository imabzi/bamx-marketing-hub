'use client';

import { useEffect, useRef, useState } from 'react';
import adminStyles from '@/app/admin/admin.module.css';
import { Button } from '@/components/ui/Button';
import { Field, Input, PrefixedInput, Select, Switch, Textarea } from '@/components/ui/Field';
import { apiRequest } from '@/lib/clientApi';
import { LANGUAGES, SLUG_MAX, SLUG_PATTERN, slugify } from '@/lib/domain';

export interface PublicationFormValues {
  title: string;
  subtitle: string;
  issue: string;
  collectionId: string;
  publicationDate: string;
  language: string;
  description: string;
  slug: string;
  allowDownload: boolean;
  listed: boolean;
}

export type FormErrors = Partial<Record<keyof PublicationFormValues, string>>;

interface Props {
  values: PublicationFormValues;
  onChange: (values: PublicationFormValues) => void;
  errors: FormErrors;
  collections: { id: string; name: string }[];
  publicBaseUrl: string;
  /** Publication being edited (excluded from the slug check). */
  publicationId?: string;
  /** Generate the slug from title + issue until the user edits it. */
  autoSlug?: boolean;
  /** The slug of a published publication is part of shared links. */
  slugWarning?: string;
}

type SlugState = { status: 'idle' | 'checking' | 'available' | 'invalid' } | { status: 'taken'; suggestion: string | null };

export function validatePublicationForm(values: PublicationFormValues): FormErrors {
  const errors: FormErrors = {};
  if (!values.title.trim()) errors.title = 'Title is required.';
  if (!values.slug) errors.slug = 'URL slug is required.';
  else if (!SLUG_PATTERN.test(values.slug)) errors.slug = 'Use lowercase letters, numbers and single hyphens only.';
  return errors;
}

export function toPayload(values: PublicationFormValues) {
  return {
    title: values.title,
    subtitle: values.subtitle || null,
    issue: values.issue || null,
    collectionId: values.collectionId || null,
    publicationDate: values.publicationDate || null,
    language: values.language,
    description: values.description || null,
    slug: values.slug,
    allowDownload: values.allowDownload,
    listed: values.listed,
  };
}

export function PublicationForm({ values, onChange, errors, collections, publicBaseUrl, publicationId, autoSlug = false, slugWarning }: Props) {
  const slugTouched = useRef(!autoSlug);
  // Server answers are kept together with the slug they belong to; everything
  // else (empty, invalid, still checking) is derived from the current value.
  const [slugCheck, setSlugCheck] = useState<{ key: string; state: SlugState } | null>(null);
  const slugKey = `${values.slug}|${publicationId ?? ''}`;
  const slugState: SlugState =
    !values.slug ? { status: 'idle' }
    : !SLUG_PATTERN.test(values.slug) ? { status: 'invalid' }
    : slugCheck?.key === slugKey ? slugCheck.state
    : { status: 'checking' };
  const set = <K extends keyof PublicationFormValues>(key: K, value: PublicationFormValues[K]) => {
    const next = { ...values, [key]: value };
    if ((key === 'title' || key === 'issue') && !slugTouched.current) next.slug = slugify(next.title, next.issue);
    onChange(next);
  };

  // Live slug availability check (debounced).
  useEffect(() => {
    const slug = values.slug;
    if (!slug || !SLUG_PATTERN.test(slug)) return;
    const key = `${slug}|${publicationId ?? ''}`;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams({ slug, ...(publicationId ? { excludeId: publicationId } : {}) });
        const result = await apiRequest<{ available: boolean; suggestion: string | null }>(`/api/publications/slug?${query}`);
        if (!controller.signal.aborted) setSlugCheck({ key, state: result.available ? { status: 'available' } : { status: 'taken', suggestion: result.suggestion } });
      } catch {
        if (!controller.signal.aborted) setSlugCheck({ key, state: { status: 'idle' } });
      }
    }, 300);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [values.slug, publicationId]);

  const slugHint =
    slugState.status === 'checking' ? 'Checking availability…'
    : slugState.status === 'available' ? `✓ Available — ${publicBaseUrl}/publications/${values.slug}`
    : slugWarning ?? `${publicBaseUrl}/publications/${values.slug || 'your-publication'}`;
  const slugError =
    errors.slug ??
    (slugState.status === 'taken' ? 'This URL is already used by another publication.' : slugState.status === 'invalid' ? 'Use lowercase letters, numbers and single hyphens only.' : undefined);

  return (
    <div className={adminStyles.formGrid}>
      <Field label="Title" error={errors.title} hint="e.g. BAMX Horizon">
        {(props) => <Input {...props} value={values.title} maxLength={160} onChange={(event) => set('title', event.target.value)} autoFocus={autoSlug} />}
      </Field>
      <Field label="Issue" optional error={errors.issue} hint="e.g. October 2026 or Issue 03">
        {(props) => <Input {...props} value={values.issue} maxLength={120} onChange={(event) => set('issue', event.target.value)} />}
      </Field>
      <div className={adminStyles.formGridFull}>
        <Field label="Subtitle" optional error={errors.subtitle}>
          {(props) => <Input {...props} value={values.subtitle} maxLength={200} onChange={(event) => set('subtitle', event.target.value)} />}
        </Field>
      </div>
      <Field label="Collection" optional error={errors.collectionId} hint={collections.length === 0 ? 'Create collections under Collections.' : undefined}>
        {(props) => (
          <Select {...props} value={values.collectionId} onChange={(event) => set('collectionId', event.target.value)}>
            <option value="">No collection</option>
            {collections.map((collection) => (
              <option key={collection.id} value={collection.id}>{collection.name}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Publication date" optional error={errors.publicationDate}>
        {(props) => <Input {...props} type="date" value={values.publicationDate} onChange={(event) => set('publicationDate', event.target.value)} />}
      </Field>
      <Field label="Language" error={errors.language}>
        {(props) => (
          <Select {...props} value={values.language} onChange={(event) => set('language', event.target.value)}>
            {LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>{language.label}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Public URL slug" error={slugError} hint={slugHint}>
        {(props) => (
          <PrefixedInput
            {...props}
            prefix="/publications/"
            value={values.slug}
            maxLength={SLUG_MAX}
            spellCheck={false}
            autoCapitalize="off"
            onChange={(event) => {
              slugTouched.current = true;
              set('slug', event.target.value.toLowerCase().replace(/\s+/g, '-'));
            }}
          />
        )}
      </Field>
      {slugState.status === 'taken' && slugState.suggestion && (
        <div className={adminStyles.formGridFull}>
          <Button size="sm" onClick={() => { slugTouched.current = true; set('slug', slugState.suggestion!); }}>
            Use “{slugState.suggestion}”
          </Button>
        </div>
      )}
      <div className={adminStyles.formGridFull}>
        <Field label="Description" optional error={errors.description} hint="Shown in link previews (e.g. when shared on WhatsApp or e-mail).">
          {(props) => <Textarea {...props} value={values.description} maxLength={4000} rows={3} onChange={(event) => set('description', event.target.value)} />}
        </Field>
      </div>
      <Switch
        label="Allow public PDF download"
        description="Shows a Download button on the public viewer."
        checked={values.allowDownload}
        onChange={(checked) => set('allowDownload', checked)}
      />
      <Switch
        label="List in public directory"
        description="Unlisted publications are only reachable by their link."
        checked={values.listed}
        onChange={(checked) => set('listed', checked)}
      />
    </div>
  );
}

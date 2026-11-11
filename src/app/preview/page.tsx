'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fetchDraftBundle } from '@/content/source';
import type { Bundle } from '@/content/types';
import { Card, PageTitle } from '@/components/ui';
import { VoicePicker } from '@/features/audio/VoicePicker';

/** Draft preview (FR-062): try lessons before the teacher approves them. Nothing here is saved. */
export default function PreviewPage() {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchDraftBundle().then(setBundle, (e: Error) => setError(e.message));
  }, []);
  return (
    <>
      <PageTitle lead="These lessons are drafts that your teacher has not approved yet. Try them to check how they feel; answers here are not saved and never count as progress.">Draft preview</PageTitle>
      {error ? <p role="alert">{error}</p> : null}
      {!bundle && !error ? <p className="text-muted">Loading drafts…</p> : null}
      {bundle ? (
        <p className="mb-4">
          <Link href="/notes/?mode=preview" className="inline-flex min-h-11 items-center rounded-xl border border-accent px-4 font-medium text-accent">
            Draft notes
          </Link>{' '}
          <span className="text-muted">Letters, grammar, words and lesson summaries as written so far.</span>
        </p>
      ) : null}
      {bundle?.voices?.length ? (
        <Card className="mb-4">
          <h2 className="font-serif text-xl font-semibold">Voice</h2>
          <p className="mt-2 text-muted">Hear each voice and choose the one you like. The lessons use it, and so does the app once lessons are approved.</p>
          <VoicePicker voices={bundle.voices} />
        </Card>
      ) : null}
      {bundle ? (
        <ol className="space-y-3">
          {bundle.units
            .filter((u) => u.lessons.length)
            .map((u) => (
              <li key={u.id}>
                <Card>
                  <p className="text-sm text-muted">{u.title.en}</p>
                  <ul className="mt-2 space-y-2">
                    {u.lessons.map((ref) => {
                      const l = bundle.lessons.find((x) => x.id === ref.id);
                      if (!l) return null;
                      return (
                        <li key={l.id}>
                          <Link href={`/lesson/?id=${encodeURIComponent(l.id)}&mode=preview`} className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-line px-3 hover:border-accent">
                            <span>
                              <span className="font-medium">{l.title.en}</span>
                              <span className="ml-2 text-sm text-muted">{l.steps.length} steps</span>
                            </span>
                            <span className="rounded-full border border-draft px-2 py-0.5 text-[12px] text-draft">{ref.status === 'available' ? 'Approved' : 'Draft'}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              </li>
            ))}
        </ol>
      ) : null}
    </>
  );
}

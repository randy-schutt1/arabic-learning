import Link from 'next/link';
import { Card, PageTitle } from '@/components/ui';
import { approvedBundle } from '@/content/source';
import { VoicePicker } from '@/features/audio/VoicePicker';
import { BackupCard, YouCard } from '@/features/learner/SettingsCards';
import { AccountCard } from '@/features/account/AccountCard';
import { REVIEW_GATE } from '@/lib/review-rules.mjs';

const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? 'unknown';
const BUILD = process.env.NEXT_PUBLIC_BUILD ?? 'development';

export default function SettingsPage() {
  return (
    <>
      <PageTitle lead="Your account, profile, voice and backup.">Settings</PageTitle>
      <AccountCard />
      <YouCard />
      <Card className="mb-4">
        <h2 className="font-serif text-xl font-semibold">Voice</h2>
        <p className="mt-2 text-muted">Choose the voice you like best. You can change it any time.</p>
        <VoicePicker
          voices={approvedBundle.voices ?? []}
          sampleNote={(approvedBundle.voices ?? []).some((v) => v.sample) ? undefined : 'To hear them, open the draft preview: it has a sample of each.'}
        />
      </Card>
      <BackupCard />
      {/* With the review gate suspended every lesson is already open, so the draft preview isn't offered here. */}
      {REVIEW_GATE ? (
        <Card className="mb-4">
          <h2 className="font-serif text-xl font-semibold">Draft preview</h2>
          <p className="mt-2 text-muted">Try lessons that are waiting for your teacher&rsquo;s approval. Nothing you answer there is saved.</p>
          <Link href="/preview/" className="mt-4 inline-flex min-h-12 items-center rounded-xl border border-accent px-5 font-medium text-accent">
            Open draft preview
          </Link>
        </Card>
      ) : null}
      <Card>
        <h2 className="font-serif text-xl font-semibold">About this app</h2>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted">Version</dt>
          <dd data-testid="app-version">{VERSION}</dd>
          <dt className="text-muted">Build</dt>
          <dd data-testid="app-build">{BUILD}</dd>
          <dt className="text-muted">Updates</dt>
          <dd>Automatic. The app checks for a newer build each time you return to it, and never interrupts a lesson.</dd>
        </dl>
      </Card>
    </>
  );
}

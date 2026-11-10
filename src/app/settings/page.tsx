import { Card, PageTitle } from '@/components/ui';

const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? 'unknown';
const BUILD = process.env.NEXT_PUBLIC_BUILD ?? 'development';

export default function SettingsPage() {
  return (
    <>
      <PageTitle lead="Profiles, daily goal, audio, sync and backup arrive in later milestones.">Settings</PageTitle>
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

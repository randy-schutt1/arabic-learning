import { Card, PageTitle } from '@/components/ui';

export default function TodayPage() {
  return (
    <>
      <PageTitle lead="Your daily session will start here: reviews that are due first, then your next lesson.">Today</PageTitle>
      <Card>
        <h2 className="font-serif text-xl font-semibold">Nothing to study yet</h2>
        <p className="mt-2 text-muted">
          This is the app&rsquo;s first build: the frame, the navigation and the automatic updates. Lessons arrive once the
          content pipeline and the lesson player are built, and only after your teacher approves them.
        </p>
      </Card>
    </>
  );
}

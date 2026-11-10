import { Card, PageTitle } from '@/components/ui';

export default function ProgressPage() {
  return (
    <>
      <PageTitle lead="What you have truly retained, by lesson, word and skill.">Progress</PageTitle>
      <Card>
        <h2 className="font-serif text-xl font-semibold">No progress yet</h2>
        <p className="mt-2 text-muted">
          A lesson counts as mastered only after you get it right again at least two days later. Your progress will show
          here once lessons are available.
        </p>
      </Card>
    </>
  );
}

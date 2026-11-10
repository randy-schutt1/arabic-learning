import { Card, PageTitle } from '@/components/ui';

// Planned v0.1 units (docs/curriculum/03-level1-syllabus.md § 2). English titles only:
// Arabic titles arrive with the approved content, never typed into the shell.
const PLANNED = [
  { id: 'F1', title: 'Letters & short vowels', lessons: 8 },
  { id: 'F2', title: 'Reading mechanics', lessons: 7 },
  { id: 'F3', title: 'Articulation', lessons: 5 },
  { id: 'F4', title: 'Reading fluency', lessons: 4, extra: '+ Foundations checkpoint' },
  { id: 'U1', title: 'Greetings & introductions', lessons: 7, extra: '+ unit test' },
];

export default function PathPage() {
  return (
    <>
      <PageTitle lead="The units of the first release. Each opens when the one before it is mastered.">Path</PageTitle>
      <ol className="space-y-3">
        {PLANNED.map((unit) => (
          <li key={unit.id}>
            <Card className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-muted">{unit.id}</p>
                <p className="font-serif text-lg font-semibold">{unit.title}</p>
                <p className="text-sm text-muted">
                  {unit.lessons} lessons {unit.extra ?? ''}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-line px-3 py-1 text-xs text-muted">Not built yet</span>
            </Card>
          </li>
        ))}
      </ol>
    </>
  );
}

import { Suspense } from 'react';
import { NotesScreen } from '@/features/teaching/NotesScreen';

/** Notes (curriculum 05 § 9, T3). */
export default function NotesPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <NotesScreen />
    </Suspense>
  );
}

import { Suspense } from 'react';
import { LessonRoute } from './LessonRoute';

export default function LessonPage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted">Opening the lesson…</p>}>
      <LessonRoute />
    </Suspense>
  );
}

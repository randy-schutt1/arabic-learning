import { Suspense } from 'react';
import { CheckpointRoute } from './CheckpointRoute';

export default function CheckpointPage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted">Opening the test…</p>}>
      <CheckpointRoute />
    </Suspense>
  );
}

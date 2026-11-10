// Where the app gets its content. Learners: the approved bundle, built into the app.
// Draft preview (FR-062): the draft bundle, fetched at runtime and never imported into code.

import approvedJson from './approved.generated.json';
import type { Bundle } from './types';

export const approvedBundle = approvedJson as unknown as Bundle;

export async function fetchDraftBundle(): Promise<Bundle> {
  const res = await fetch('/content/draft.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Draft content could not be loaded (${res.status}).`);
  return (await res.json()) as Bundle;
}

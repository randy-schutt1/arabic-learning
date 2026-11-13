import type { Metadata } from 'next';
import { Gallery } from './Gallery';

// The design gallery (docs/design-system.md § 3): every component in every state, light and dark.
// Built for development and previews; scripts/build-app.mjs removes it from production builds.

export const metadata: Metadata = { title: 'Design system · Arabic Learning' };

export default function DesignPage() {
  return <Gallery />;
}

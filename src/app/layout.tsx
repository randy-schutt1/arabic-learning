import type { Metadata, Viewport } from 'next';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-serif/500.css';
import '@fontsource/ibm-plex-serif/600.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/600.css';
import './globals.css';
import { AppShell } from '@/components/AppShell';
import { LearnerProvider } from '@/features/learner/LearnerProvider';
import { AccountProvider } from '@/features/account/AccountProvider';
import { AccountGate } from '@/features/account/AccountGate';

export const metadata: Metadata = {
  title: 'Arabic Learning',
  description: 'A private, mastery-based course in Modern Standard Arabic.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Arabic', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f3ea' },
    { media: '(prefers-color-scheme: dark)', color: '#15130f' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LearnerProvider>
          <AccountProvider>
            <AccountGate>
              <AppShell>{children}</AppShell>
            </AccountGate>
          </AccountProvider>
        </LearnerProvider>
      </body>
    </html>
  );
}

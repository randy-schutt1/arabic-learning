'use client';

// The bank items of the bundle a screen is showing (approved for learners, draft in preview), so
// teaching steps can be drawn from them (curriculum 05 § 9, T1–T4).

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { BankItem, Bundle } from '@/content/types';

export type BankKind = 'vocab' | 'grammar' | 'sound';
export type Bank = Map<string, BankItem & { kind: BankKind }>;

export function bankOf(bundle: Pick<Bundle, 'vocab' | 'grammar' | 'sounds'>): Bank {
  const out: Bank = new Map();
  for (const it of bundle.vocab) out.set(it.id, { ...it, kind: 'vocab' });
  for (const it of bundle.grammar) out.set(it.id, { ...it, kind: 'grammar' });
  for (const it of bundle.sounds) out.set(it.id, { ...it, kind: 'sound' });
  return out;
}

const BankContext = createContext<Bank>(new Map());

export function BankProvider({ bundle, children }: { bundle: Pick<Bundle, 'vocab' | 'grammar' | 'sounds'>; children: ReactNode }) {
  const bank = useMemo(() => bankOf(bundle), [bundle]);
  return <BankContext.Provider value={bank}>{children}</BankContext.Provider>;
}

export const useBank = () => useContext(BankContext);

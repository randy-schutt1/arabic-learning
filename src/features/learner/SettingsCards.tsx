"use client";

// Settings → You, and Settings → Backup (requirements FR-002, FR-081). Until sync (M9), a learner's
// progress lives only on their device, so a backup file is how it survives a lost or reset phone.

import { useRef, useState, type ReactNode } from "react";
import { Card } from "@/components/ui";
import {
  BackupError,
  exportBackup,
  importBackup,
  inspectBackup,
  type Backup,
} from "@/services/backup";
import type { SettingsRow } from "@/storage/db";
import { deviceStore, useLearner } from "./LearnerProvider";
import { WelcomeCard } from "./screens";

const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "unknown";
const BUILD = process.env.NEXT_PUBLIC_BUILD ?? "development";
const GOALS: SettingsRow["dailyGoalMinutes"][] = [10, 15, 20];

export function YouCard() {
  const l = useLearner();
  const [adding, setAdding] = useState(false);
  if (l.status !== "ready" || !l.profile || !l.settings) return null;
  const others = l.profiles.filter((p) => p.id !== l.profile!.id);
  return (
    <Card className="mb-4">
      <h2 className="font-serif text-xl font-semibold">You</h2>
      <p className="mt-2 text-[17px]" data-testid="profile-name">
        {l.profile.name}
      </p>
      <fieldset className="mt-4">
        <legend className="mb-2 text-[15px] text-muted">Minutes a day</legend>
        <div className="grid grid-cols-3 gap-2">
          {GOALS.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={l.settings!.dailyGoalMinutes === g}
              onClick={() => void l.updateSettings({ dailyGoalMinutes: g })}
              className={`min-h-12 rounded-xl border ${l.settings!.dailyGoalMinutes === g ? "border-accent ring-2 ring-accent" : "border-line"}`}
            >
              {g}
            </button>
          ))}
        </div>
      </fieldset>
      {others.length ? (
        <div className="mt-4">
          <p className="mb-2 text-[15px] text-muted">Also on this device:</p>
          {others.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => l.choose(p.id)}
              className="mb-2 min-h-12 w-full rounded-xl border border-line px-4 text-left"
            >
              Switch to {p.name}
            </button>
          ))}
        </div>
      ) : null}
      {adding ? (
        <div className="mt-4">
          <WelcomeCard />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-4 min-h-11 px-1 text-[15px] text-accent underline"
        >
          Add another person on this device
        </button>
      )}
    </Card>
  );
}

function download(text: string, fileName: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BackupCard({ restoreOnly = false }: { restoreOnly?: boolean } = {}) {
  const l = useLearner();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{
    text: string;
    backup: Backup;
  } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  if (l.status === "loading" || l.status === "error") return null;
  const hasProfile = !restoreOnly && l.status === "ready" && !!l.profile;
  // On the sign-in screen it sits inside a disclosure, so it drops its own frame and heading.
  const Frame = restoreOnly ? Plain : Card;
  return (
    <Frame className="mb-4">
      {restoreOnly ? null : <h2 className="font-serif text-xl font-semibold">Backup</h2>}
      <p className={`${restoreOnly ? "" : "mt-2 "}text-muted`}>
        {restoreOnly
          ? "Restore the backup you saved from this app, then put that profile in your account."
          : hasProfile
          ? "Your progress is kept on this device only. Save a backup now and then, and keep the file somewhere safe (Files, iCloud Drive, email to yourself)."
          : "New phone? Restore your progress from a backup file you saved before."}
      </p>
      <div
        className={`mt-4 grid gap-2 ${hasProfile ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {hasProfile ? (
          <button
            type="button"
            data-action="export"
            onClick={async () => {
              try {
                const { text, fileName } = await exportBackup(
                  deviceStore().db,
                  l.profile!.id,
                  Date.now(),
                  { version: VERSION, build: BUILD },
                );
                download(text, fileName);
                setMessage({ ok: true, text: `Saved ${fileName}.` });
              } catch {
                setMessage({
                  ok: false,
                  text: "The backup could not be made.",
                });
              }
            }}
            className="min-h-12 rounded-xl bg-accent font-medium text-accent-ink"
          >
            Save a backup
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="min-h-12 rounded-xl border border-accent font-medium text-accent"
        >
          Restore from a file
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        data-testid="backup-file"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const text = await file.text();
          try {
            setPending({ text, backup: inspectBackup(text) });
            setMessage(null);
          } catch (err) {
            setMessage({
              ok: false,
              text:
                err instanceof BackupError
                  ? `That file can’t be restored: ${err.message}`
                  : "That file can’t be read.",
            });
          }
        }}
      />
      {pending ? (
        <div
          className="mt-4 rounded-xl border border-accent p-3"
          data-testid="restore-confirm"
        >
          <p className="text-[15px]">
            Restore {pending.backup.profile.name}&rsquo;s backup from{" "}
            {new Date(pending.backup.exportedAt).toLocaleDateString()} (
            {pending.backup.events.length} answers)? It only adds: nothing on
            this device is removed or replaced.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPending(null)}
              className="min-h-12 rounded-xl border border-line"
            >
              Cancel
            </button>
            <button
              type="button"
              data-action="restore"
              onClick={async () => {
                try {
                  const r = await importBackup(deviceStore().db, pending.text);
                  deviceStore().store.invalidate();
                  l.choose(pending.backup.profile.id);
                  await l.refresh();
                  setMessage({
                    ok: true,
                    text: `Restored: ${r.eventsAdded} answers added.`,
                  });
                } catch (err) {
                  setMessage({
                    ok: false,
                    text:
                      err instanceof BackupError
                        ? `Nothing was changed: ${err.message}`
                        : "Nothing was changed: the restore failed.",
                  });
                } finally {
                  setPending(null);
                }
              }}
              className="min-h-12 rounded-xl bg-accent font-medium text-accent-ink"
            >
              Restore
            </button>
          </div>
        </div>
      ) : null}
      {message ? (
        <p
          role="status"
          className={`mt-3 text-[15px] ${message.ok ? "text-correct" : "text-wrong"}`}
        >
          {message.text}
        </p>
      ) : null}
    </Frame>
  );
}

function Plain({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

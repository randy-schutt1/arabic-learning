// Records the learner for speaking steps (FR-053). Adapted from apps/99-names-memorization
// web/src/ui/speech.ts (Recorder), which has the same rules:
//   - the microphone is asked for only when the learner presses Record;
//   - it is closed as soon as recording stops, is cancelled, or the step is left;
//   - the recording lives in the page's memory as a blob address, is let go of when replaced
//     or when the step is left, and is never saved or sent anywhere;
//   - a capture that fails says why, and is never treated as an answer.
// Every browser part comes in through RecordPlatform, so these rules are tested without one.

export interface Track { stop(): void }
export interface Stream { getTracks(): Track[] }
export interface MediaRec {
  readonly mimeType: string;
  ondataavailable: ((event: { data: unknown }) => void) | null;
  onstop: (() => void) | null;
  start(): void;
  stop(): void;
}
export interface RecordPlatform {
  getUserMedia?: () => Promise<Stream>;
  recorder?: (stream: Stream, mimeType: string | undefined) => MediaRec;
  canRecord?: (mimeType: string) => boolean;
  hold?: (parts: unknown[], mimeType: string) => string;
  release?: (url: string) => void;
}

export type CaptureFailure = 'denied' | 'noMicrophone' | 'unsupported' | 'silence' | 'interrupted' | 'failed';

export function browserRecordPlatform(): RecordPlatform {
  if (typeof window === 'undefined') return {};
  const w = window as unknown as Record<string, unknown>;
  const Recording = w.MediaRecorder as ((new (stream: Stream, options?: { mimeType: string }) => MediaRec) & { isTypeSupported?: (type: string) => boolean }) | undefined;
  const devices = navigator.mediaDevices as MediaDevices | undefined;
  return {
    getUserMedia: devices?.getUserMedia ? () => devices.getUserMedia({ audio: true }) as unknown as Promise<Stream> : undefined,
    recorder: Recording ? (stream, mimeType) => (mimeType ? new Recording(stream, { mimeType }) : new Recording(stream)) : undefined,
    canRecord: (type) => Recording?.isTypeSupported?.(type) ?? false,
    hold: (parts, mimeType) => URL.createObjectURL(new Blob(parts as BlobPart[], mimeType ? { type: mimeType } : undefined)),
    release: (url) => URL.revokeObjectURL(url),
  };
}

/** Safari records mp4; Chromium and Firefox record webm or ogg. */
const RECORDING_TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];

export class Recorder {
  private stream: Stream | undefined;
  private recorder: MediaRec | undefined;
  private parts: unknown[] = [];
  private held: string | undefined;
  private asking = 0;

  constructor(private readonly platform: RecordPlatform) {}

  get supported(): boolean {
    return !!this.platform.getUserMedia && !!this.platform.recorder && !!this.platform.hold;
  }
  get active(): boolean {
    return this.recorder !== undefined;
  }
  /** The address of the last recording, while the page holds it. */
  get url(): string | undefined {
    return this.held;
  }

  async start(): Promise<CaptureFailure | undefined> {
    if (!this.supported) return 'unsupported';
    this.cancel();
    const asked = ++this.asking;
    let stream: Stream;
    try {
      stream = await this.platform.getUserMedia!();
    } catch (error) {
      const name = (error as { name?: string } | null)?.name;
      return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'noMicrophone' : 'failed';
    }
    // Cancelled (the step was left) while the browser was asking: close the microphone at once.
    if (asked !== this.asking) {
      close(stream);
      return 'interrupted';
    }
    try {
      const type = RECORDING_TYPES.find((t) => this.platform.canRecord?.(t));
      const recorder = this.platform.recorder!(stream, type);
      this.parts = [];
      recorder.ondataavailable = (event) => {
        if (event.data) this.parts.push(event.data);
      };
      recorder.start();
      this.stream = stream;
      this.recorder = recorder;
      return undefined;
    } catch {
      close(stream);
      return 'failed';
    }
  }

  /** Ends the recording, closes the microphone, and gives the address it can be played from. */
  stop(): Promise<{ url: string } | { failure: CaptureFailure }> {
    const recorder = this.recorder;
    const stream = this.stream;
    if (!recorder) return Promise.resolve({ failure: 'interrupted' });
    return new Promise((resolve) => {
      recorder.onstop = () => {
        if (this.recorder === recorder) {
          this.recorder = undefined;
          this.stream = undefined;
        }
        close(stream);
        if (this.parts.length === 0) {
          resolve({ failure: 'silence' });
          return;
        }
        this.discard();
        this.held = this.platform.hold!(this.parts, recorder.mimeType);
        this.parts = [];
        resolve({ url: this.held });
      };
      try {
        recorder.stop();
      } catch {
        recorder.onstop?.();
      }
    });
  }

  /** Abandons a recording under way (or being asked for) and closes the microphone. */
  cancel(): void {
    this.asking += 1;
    const recorder = this.recorder;
    const stream = this.stream;
    this.recorder = undefined;
    this.stream = undefined;
    this.parts = [];
    if (recorder) {
      recorder.onstop = null;
      recorder.ondataavailable = null;
      try {
        recorder.stop();
      } catch {
        /* already stopped */
      }
    }
    close(stream);
  }

  /** Lets go of the last recording. */
  discard(): void {
    if (this.held !== undefined) this.platform.release?.(this.held);
    this.held = undefined;
  }
}

function close(stream: Stream | undefined): void {
  for (const track of stream?.getTracks() ?? []) {
    try {
      track.stop();
    } catch {
      /* already closed */
    }
  }
}

export function captureMessage(f: CaptureFailure): string {
  switch (f) {
    case 'denied':
      return 'The microphone is turned off for this app. You can allow it in your browser settings, or just say it aloud.';
    case 'noMicrophone':
      return 'No microphone was found. You can still say it aloud and rate yourself.';
    case 'unsupported':
      return "This browser can't record. You can still say it aloud and rate yourself.";
    case 'silence':
      return 'Nothing was recorded. Try again, a little closer to the microphone.';
    case 'interrupted':
      return 'Recording stopped.';
    default:
      return "Recording didn't work this time. Try again, or just say it aloud.";
  }
}

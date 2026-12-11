import type { TripSettings } from "@/lib/settings";
import type { DateWindow } from "@/lib/board";

export type Sections = Omit<TripSettings, "saved">;

// The trip row columns the wizard reads and writes (besides settings).
export type TripRow = { id: string; name: string; tagline: string; max_golfers: number; min_golfers: number | null; locked_window_id: string | null; settings: Record<string, unknown> };

export type StepProps = {
  s: TripSettings;
  trip: TripRow;
  windows: DateWindow[];
  // Saves the given sections (and any trip columns). Resolves false and shows the error if it didn't work.
  save: (patch: Partial<Sections>, cols?: Record<string, unknown>) => Promise<boolean>;
  // Runs any other change (adding or removing dates), then reloads.
  run: (change: PromiseLike<{ error: { message: string } | null }>, done: string) => Promise<boolean>;
  next: () => void;
  saving: boolean;
  fail: (message: string) => void;
  preview?: boolean; // dev-only ?preview: nothing is saved
};

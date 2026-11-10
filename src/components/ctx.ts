import type { Saved, TrendsArgs } from "@/lib/client";
import type { Trend, TrendsResponse } from "@/lib/types";

export type Screen = "welcome" | "home" | "detail" | "share" | "place" | "settings";
export type Sheet = "area" | "report" | "rank" | "perm";

/** Everything a screen needs from the app shell. */
export interface Ctx {
  saved: Saved;
  update: (patch: Partial<Saved>) => void;
  args: TrendsArgs | null;
  data: TrendsResponse | undefined;
  loading: boolean; // first load, nothing to show yet
  fetching: boolean; // any fetch in flight, including refresh
  error: boolean;
  refetch: () => void;
  trends: Trend[]; // after hidden and content-type filters
  selected: Trend | null;
  select: (id: string) => void;
  shareMode: "list" | "one";
  denied: boolean;
  widen: boolean;
  setWiden: (v: boolean) => void;
  go: (s: Screen) => void;
  back: () => void;
  openSheet: (s: Sheet) => void;
  closeSheet: () => void;
  startShare: (mode: "list" | "one") => void;
  toast: (msg: string, undoId?: string) => void;
  locate: () => void; // opens our explanation sheet, then asks the browser for permission
  pickPlace: (lat: number, lon: number) => void;
}

"use client";

import { createContext, useContext } from "react";
import type { AppUserDTO, InteractionResponse, TrackDTO } from "@/types/music";

export interface UserContextValue {
  user: AppUserDTO | null;
  invertSwipe: boolean;
  togglingInvert: boolean;
  setInvertSwipe: (value: boolean) => Promise<void>;
}

export interface TrackModalContextValue {
  track: TrackDTO | null;
  openTrack: (track: TrackDTO, onResolved?: (result: InteractionResponse) => void) => void;
  closeTrack: () => void;
}

export const UserContext = createContext<UserContextValue | null>(null);
export const TrackModalContext = createContext<TrackModalContextValue | null>(null);

export function useAppUser(): UserContextValue {
  const context = useContext(UserContext);
  if (!context) throw new Error("useAppUser debe usarse dentro de <AppProvider>");
  return context;
}

export function useTrackModal(): TrackModalContextValue {
  const context = useContext(TrackModalContext);
  if (!context) throw new Error("useTrackModal debe usarse dentro de <AppProvider>");
  return context;
}

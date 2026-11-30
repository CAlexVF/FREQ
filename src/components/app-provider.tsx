"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { apiSend } from "@/lib/client-api";
import { TrackModal } from "@/components/track-modal";
import {
  TrackModalContext,
  UserContext,
  type TrackModalContextValue,
  type UserContextValue,
} from "@/components/user-context";
import type { AppUserDTO, InteractionResponse, TrackDTO } from "@/types/music";

export function AppProvider({
  user: initialUser,
  children,
}: {
  user: AppUserDTO | null;
  children: ReactNode;
}) {
  const [user, setUser] = useState<AppUserDTO | null>(initialUser);
  const [togglingInvert, setTogglingInvert] = useState(false);
  const [track, setTrack] = useState<TrackDTO | null>(null);
  const resolvedRef = useRef<((result: InteractionResponse) => void) | null>(null);

  // La sesión del servidor manda cuando navegamos o hacemos refresh.
  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  const setInvertSwipe = useCallback(
    async (value: boolean) => {
      const previous = user;
      setUser((current) => (current ? { ...current, invertSwipe: value } : current));
      setTogglingInvert(true);
      try {
        const response = await apiSend<{ user: AppUserDTO }>("/api/me", "PATCH", {
          invertSwipe: value,
        });
        setUser(response.user);
      } catch {
        setUser(previous);
      } finally {
        setTogglingInvert(false);
      }
    },
    [user],
  );

  const openTrack = useCallback(
    (next: TrackDTO, onResolved?: (result: InteractionResponse) => void) => {
      resolvedRef.current = onResolved ?? null;
      setTrack(next);
    },
    [],
  );

  const closeTrack = useCallback(() => {
    resolvedRef.current = null;
    setTrack(null);
  }, []);

  const handleResolved = useCallback((result: InteractionResponse) => {
    const callback = resolvedRef.current;
    resolvedRef.current = null;
    setTrack(null);
    callback?.(result);
  }, []);

  const userValue = useMemo<UserContextValue>(
    () => ({
      user,
      invertSwipe: user?.invertSwipe ?? false,
      togglingInvert,
      setInvertSwipe,
    }),
    [user, togglingInvert, setInvertSwipe],
  );

  const modalValue = useMemo<TrackModalContextValue>(
    () => ({ track, openTrack, closeTrack }),
    [track, openTrack, closeTrack],
  );

  return (
    <UserContext.Provider value={userValue}>
      <TrackModalContext.Provider value={modalValue}>
        {children}
        <TrackModal
          track={track}
          invertSwipe={user?.invertSwipe ?? false}
          onClose={closeTrack}
          onResolved={handleResolved}
        />
      </TrackModalContext.Provider>
    </UserContext.Provider>
  );
}

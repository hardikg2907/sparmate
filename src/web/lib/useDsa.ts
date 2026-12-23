import { useCallback, useEffect, useRef, useState } from "react";
import type { DsaResponse } from "../../shared/dsa";
import { api } from "../backend";
import { useLocalDay } from "./useNow";

export interface DsaData {
  /** Null until the first answer arrives, or when the server could not be reached. */
  response: DsaResponse | null;
  loading: boolean;
  /** The server itself could not be reached, which differs from LeetCode failing. */
  unreachable: boolean;
  refreshing: boolean;
  refresh: () => void;
}

/** The DSA numbers. Pass `enabled: false` to skip the request, and the username so a changed name is read again. */
export function useDsa(enabled = true, username?: string): DsaData {
  const [response, setResponse] = useState<DsaResponse | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const alive = useRef(true);
  // The server counts the week of the day it is asked on, so a page open across midnight asks again. The numbers it
  // already shows stay up while it does.
  const day = useLocalDay();

  useEffect(() => {
    alive.current = true;
    if (!enabled) {
      return () => {
        alive.current = false;
      };
    }
    api.dsa().then(
      (value) => {
        if (!alive.current) return;
        setResponse(value);
        setUnreachable(false);
      },
      () => {
        if (!alive.current) return;
        setUnreachable(true);
      },
    );
    return () => {
      alive.current = false;
    };
  }, [enabled, username, day]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    api.refreshDsa().then(
      (value) => {
        if (!alive.current) return;
        setResponse(value);
        setUnreachable(false);
        setRefreshing(false);
      },
      () => {
        if (!alive.current) return;
        setUnreachable(true);
        setRefreshing(false);
      },
    );
  }, []);

  // Derived, so a page that turns the read on never shows a frame with neither numbers nor a wait.
  const loading = enabled && response === null && !unreachable;

  return { response, loading, unreachable, refreshing, refresh };
}

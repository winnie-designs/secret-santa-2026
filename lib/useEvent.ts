"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, act as postAction, api, clearKey, getKey, remember, setKey } from "./client";
import type { EventView, PublicEvent } from "./types";

type State =
  | { status: "loading" }
  | { status: "missing"; error: string }
  | { status: "public"; pub: PublicEvent; keyRejected: boolean }
  | { status: "view"; view: EventView };

/**
 * Loads an exchange with whatever private link key this browser holds,
 * and keeps it fresh while the tab is open.
 */
export function useEvent(id: string, opts: { poll?: boolean } = {}) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [key, setKeyState] = useState<string | null>(null);
  const keyRef = useRef<string | null>(null);
  // Opened from an invite link (?join): show the sign-up screen, whoever this device is signed in as.
  const joiningRef = useRef(false);
  const [alreadyIn, setAlreadyIn] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<{ view?: EventView; public?: PublicEvent; keyRejected?: boolean }>(`/api/events/${id}`, {
        key: joiningRef.current ? null : keyRef.current,
      });
      if (r.view) {
        setState({ status: "view", view: r.view });
        remember({ id, name: r.view.name, role: r.view.me.role });
      } else if (r.public) {
        if (r.keyRejected) {
          clearKey(id);
          keyRef.current = null;
          setKeyState(null);
        }
        setState({ status: "public", pub: r.public, keyRejected: !!r.keyRejected });
      }
    } catch (e) {
      setState({ status: "missing", error: (e as Error).message });
    }
  }, [id]);

  // A private link (?k=…) is saved on this device, then tidied out of the address bar.
  useEffect(() => {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get("k");
    if (fromUrl) {
      setKey(id, fromUrl);
      url.searchParams.delete("k");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    keyRef.current = getKey(id);
    setKeyState(keyRef.current);
    joiningRef.current = url.searchParams.has("join");
    setAlreadyIn(joiningRef.current && !!keyRef.current);
    load();
  }, [id, load]);

  const live = state.status === "view";
  useEffect(() => {
    if (!opts.poll || !live) return;
    const t = setInterval(() => document.visibilityState === "visible" && load(), 7000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [opts.poll, live, load]);

  const signIn = useCallback(
    (newKey: string) => {
      // Joined: from now on this device opens their own dashboard.
      if (joiningRef.current) {
        joiningRef.current = false;
        setAlreadyIn(false);
        const url = new URL(window.location.href);
        url.searchParams.delete("join");
        window.history.replaceState(null, "", url.pathname + url.search);
      }
      setKey(id, newKey);
      keyRef.current = newKey;
      setKeyState(newKey);
      return load();
    },
    [id, load],
  );

  const act = useCallback(
    async (body: { type: string } & Record<string, unknown>) => {
      if (!keyRef.current) throw new Error("You’re not signed in to this exchange.");
      try {
        const view = await postAction(id, keyRef.current, body);
        setState({ status: "view", view });
        return view;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) load();
        throw e;
      }
    },
    [id, load],
  );

  return { state, key, load, act, signIn, alreadyIn };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, act as postAction, api, clearKey, getKey, isHomeScreenApp, keepsLinkInAddress, remember, setKey } from "./client";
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

  // Keeps the address bar in step with the sign-in: drops ?join once it no longer applies, and on iPhone
  // Safari shows the private link (?k=…) so Add to Home Screen saves an icon that opens signed in.
  const showAddress = useCallback((k: string | null) => {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    let changed = false;
    if (!joiningRef.current && params.has("join")) {
      params.delete("join");
      changed = true;
    }
    const wanted = k && !joiningRef.current && keepsLinkInAddress() ? k : null;
    if (wanted && params.get("k") !== wanted) {
      params.set("k", wanted);
      changed = true;
    } else if (!wanted && params.has("k")) {
      params.delete("k");
      changed = true;
    }
    if (changed) window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await api<{ view?: EventView; key?: string; public?: PublicEvent; keyRejected?: boolean }>(`/api/events/${id}`, {
        key: joiningRef.current ? null : keyRef.current,
        restore: !joiningRef.current && !keyRef.current,
      });
      // Safari had forgotten this device's key; the server's cookie still had it.
      if (r.key && !keyRef.current) {
        setKey(id, r.key);
        keyRef.current = r.key;
        setKeyState(r.key);
        showAddress(r.key);
      }
      if (r.view) {
        setState({ status: "view", view: r.view });
        remember({ id, name: r.view.name, role: r.view.me.role });
      } else if (r.public) {
        if (r.keyRejected) {
          clearKey(id);
          keyRef.current = null;
          setKeyState(null);
          showAddress(null);
        }
        setState({ status: "public", pub: r.public, keyRejected: !!r.keyRejected });
      }
    } catch (e) {
      setState({ status: "missing", error: (e as Error).message });
    }
  }, [id, showAddress]);

  // A private link (?k=…) is saved on this device. Outside iPhone Safari it's then tidied out of the address bar.
  useEffect(() => {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get("k");
    if (fromUrl) setKey(id, fromUrl);
    keyRef.current = getKey(id);
    setKeyState(keyRef.current);
    // A home-screen icon saved from the invite link keeps ?join forever; once signed in, it opens the dashboard.
    joiningRef.current = url.searchParams.has("join") && !(isHomeScreenApp() && keyRef.current);
    setAlreadyIn(joiningRef.current && !!keyRef.current);
    showAddress(keyRef.current);
    load();
  }, [id, load, showAddress]);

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
      joiningRef.current = false;
      setAlreadyIn(false);
      setKey(id, newKey);
      keyRef.current = newKey;
      setKeyState(newKey);
      showAddress(newKey);
      return load();
    },
    [id, load, showAddress],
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

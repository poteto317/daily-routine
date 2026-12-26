"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  getCurrentUserId,
  getTodayString,
  LOCAL_DATA_UPDATED_AT_EVENT,
} from "@/lib/storage/core";
import {
  SHOPPING_UPDATED_EVENT,
  parseShopping,
  shoppingSnapshot,
} from "./storage";

function subscribe(onChange: () => void) {
  const events = [
    SHOPPING_UPDATED_EVENT,
    LOCAL_DATA_UPDATED_AT_EVENT,
    "storage",
    "focus",
    "pageshow",
  ];
  for (const name of events) window.addEventListener(name, onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    for (const name of events) window.removeEventListener(name, onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

function subscribeDay(onChange: () => void) {
  let timer: number;
  function refresh() {
    window.clearTimeout(timer);
    const midnight =
      Date.parse(getTodayString() + "T00:00:00+09:00") + 86_400_000;
    timer = window.setTimeout(refresh, Math.max(1, midnight - Date.now()));
    onChange();
  }
  refresh();
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("pageshow", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}

export function useShopping() {
  const uid = useSyncExternalStore(subscribe, getCurrentUserId, () => null);
  const raw = useSyncExternalStore(subscribe, shoppingSnapshot, () => null);
  const today = useSyncExternalStore(subscribeDay, getTodayString, () => "");
  const items = useMemo(() => parseShopping(raw), [raw]);
  return { items, uid, today };
}

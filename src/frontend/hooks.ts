"use client";

import { useEffect, useRef, useState } from "react";
import {
  useInfiniteQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import type { Page } from "@/frontend/api/types";
import { ClientError } from "@/frontend/api/errors";

export function usePaged<T>(
  key: QueryKey,
  load: (cursor: string | undefined, signal: AbortSignal) => Promise<Page<T>>,
  enabled = true,
) {
  const query = useInfiniteQuery({
    queryKey: key,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => load(pageParam, signal),
    getNextPageParam: (last) => last.pagination.nextCursor ?? undefined,
    enabled,
  });
  const denied =
    query.error instanceof ClientError &&
    [401, 403, 404].includes(query.error.status);
  return {
    ...query,
    isError: query.isError && (!query.data || denied),
    pageError: query.isFetchNextPageError ? query.error : null,
    items: denied ? [] : (query.data?.pages.flatMap((page) => page.data) ?? []),
  };
}

/** No optimistic success or automatic mutation replay; discard late UI effects on unmount. */
export function useAction<A extends unknown[], R>(
  action: (...args: A) => Promise<R>,
  success?: (result: R) => void | Promise<void>,
) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function run(...args: A) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await action(...args);
      if (mounted.current) await success?.(result);
      return result;
    } catch (failure) {
      if (mounted.current) setError(failure);
      return undefined;
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
    }
  }
  return { run, pending, error, clearError: () => setError(null) };
}

export function useInvalidateWorkspace(workspaceId: string) {
  const client = useQueryClient();
  return async () => {
    await client.cancelQueries({ queryKey: ["workspace", workspaceId] });
    await client.invalidateQueries({ queryKey: ["workspace", workspaceId] });
  };
}

export function dateTime(value: string | null | undefined) {
  if (!value) return "Not set";
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "Unknown date"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  return now;
}

export function shortDate(value: string | null | undefined) {
  if (!value) return "No due date";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

export function dateInput(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  const pad = (number: number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const shortId = (value: string) => value.slice(0, 8);
export const label = (value: string) =>
  (
    ({ todo: "To do", manual_blocked: "Manually blocked" }) as Record<
      string,
      string
    >
  )[value] ??
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^\w/, (char) => char.toUpperCase())
    .replace(/^Ai\b/, "AI");

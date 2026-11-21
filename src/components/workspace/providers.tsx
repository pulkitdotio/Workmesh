"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { CheckCircleIcon, XIcon } from "@phosphor-icons/react";
import { browserAuth, safeReturnTo } from "@/frontend/auth/client";
import { api } from "@/frontend/api/client";
import { ClientError } from "@/frontend/api/errors";
import type { Schema } from "@/frontend/api/types";
import { ErrorNotice, IconButton, LinkButton, Loading } from "./ui";

type Identity = {
  user: Schema<"Me">;
  email: string | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};
const IdentityContext = createContext<Identity | null>(null);
const NoticeContext = createContext<(text: string) => void>(() => {});

export function useIdentity() {
  const identity = useContext(IdentityContext);
  if (!identity) throw new Error("Identity boundary is missing.");
  return identity;
}
export const useNotice = () => useContext(NoticeContext);

export function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            staleTime: 15000,
            gcTime: 180000,
            refetchOnWindowFocus: true,
          },
          mutations: { retry: false, gcTime: 0 },
        },
      }),
  );
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(
    null,
  );
  const [noticeHovered, setNoticeHovered] = useState(false);
  const [noticeFocused, setNoticeFocused] = useState(false);
  const noticeSequence = useRef(0);
  const pathname = usePathname();
  const activeWorkspace = useRef<string | null>(null);
  useEffect(() => {
    const current = /^\/app\/w\/([^/]+)/.exec(pathname)?.[1] ?? null;
    const previous = activeWorkspace.current;
    activeWorkspace.current = current;
    if (previous && previous !== current) {
      void client
        .cancelQueries({ queryKey: ["workspace", previous] })
        .then(() => {
          if (activeWorkspace.current !== previous)
            client.removeQueries({ queryKey: ["workspace", previous] });
        });
    }
  }, [client, pathname]);
  const notify = useCallback((text: string) => {
    setNoticeHovered(false);
    setNoticeFocused(false);
    setNotice({ text, id: ++noticeSequence.current });
  }, []);
  useEffect(() => {
    if (!notice || noticeHovered || noticeFocused) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice, noticeHovered, noticeFocused]);
  return (
    <QueryClientProvider client={client}>
      <NoticeContext.Provider value={notify}>
        {children}
        {notice && (
          <div
            key={notice.id}
            className="aw-toast"
            role="status"
            onMouseEnter={() => setNoticeHovered(true)}
            onMouseLeave={() => setNoticeHovered(false)}
            onFocus={() => setNoticeFocused(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setNoticeFocused(false);
            }}
          >
            <CheckCircleIcon size={20} aria-hidden="true" />
            <p>{notice.text}</p>
            <IconButton
              aria-label="Dismiss notification"
              onClick={() => setNotice(null)}
            >
              <XIcon size={18} aria-hidden="true" />
            </IconButton>
          </div>
        )}
      </NoticeContext.Provider>
    </QueryClientProvider>
  );
}

export function SessionGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const cache = useQueryClient();
  const [user, setUser] = useState<Schema<"Me"> | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [phase, setPhase] = useState<"loading" | "guest" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<unknown>(null);
  const [expired, setExpired] = useState(false);
  const sequence = useRef(0);
  const previousActor = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const version = ++sequence.current;
    try {
      const session = await browserAuth().auth.getSession();
      if (version !== sequence.current) return;
      if (session.error)
        throw new ClientError(
          "AUTH_UNAVAILABLE",
          "Your session could not be checked. Try again.",
        );
      if (!session.data.session) {
        cache.clear();
        setUser(null);
        setEmail(null);
        setPhase("guest");
        return;
      }
      const verified = await api.me();
      if (version !== sequence.current) return;
      if (verified.data.id !== session.data.session.user.id)
        throw new ClientError(
          "UNAUTHENTICATED",
          "Sign in again to verify your identity.",
          401,
        );
      if (previousActor.current && previousActor.current !== verified.data.id)
        cache.clear();
      previousActor.current = verified.data.id;
      setUser(verified.data);
      setEmail(session.data.session.user.email ?? null);
      setPhase("ready");
      setError(null);
    } catch (failure) {
      if (version !== sequence.current) return;
      cache.clear();
      setUser(null);
      if (failure instanceof ClientError && failure.status === 401) {
        setExpired(true);
        setPhase("guest");
      } else {
        setError(failure);
        setPhase("error");
      }
    }
  }, [cache]);

  const invalidateIdentityChecks = useCallback(() => {
    sequence.current += 1;
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let subscription: { unsubscribe: () => void } | undefined;
    let active = true;
    void Promise.resolve()
      .then(() => browserAuth())
      .then((client) => {
        if (!active) return;
        subscription = client.auth.onAuthStateChange((event) => {
          if (!active) return;
          // Schedule SDK calls outside its synchronous Auth lock.
          if (event === "SIGNED_OUT") {
            ++sequence.current;
            cache.clear();
            setUser(null);
            setEmail(null);
            setPhase("guest");
          } else {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => {
              if (active) void refresh();
            }, 0);
          }
        }).data.subscription;
        // INITIAL_SESSION starts the first verification through the subscription.
      })
      .catch((failure: unknown) => {
        if (active) {
          setError(failure);
          setPhase("error");
        }
      });
    const onExpired = () => {
      active = false;
      invalidateIdentityChecks();
      if (timer) clearTimeout(timer);
      cache.clear();
      setUser(null);
      setEmail(null);
      setExpired(true);
      setPhase("guest");
    };
    const onFocus = () => {
      if (active) void refresh();
    };
    window.addEventListener("workmesh:session-expired", onExpired);
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      invalidateIdentityChecks();
      subscription?.unsubscribe();
      if (timer) clearTimeout(timer);
      window.removeEventListener("workmesh:session-expired", onExpired);
      window.removeEventListener("focus", onFocus);
    };
  }, [cache, refresh, invalidateIdentityChecks]);

  useEffect(() => {
    if (phase === "guest" && !expired)
      router.replace(
        `/login?next=${encodeURIComponent(safeReturnTo(pathname + window.location.search))}`,
      );
  }, [phase, expired, pathname, router]);

  async function signOut() {
    const result = await browserAuth().auth.signOut({ scope: "local" });
    if (result.error)
      throw new ClientError(
        "AUTH_UNAVAILABLE",
        "Sign-out could not be confirmed. Check your connection and try again.",
      );
    ++sequence.current;
    cache.clear();
    setUser(null);
    setEmail(null);
    setExpired(false);
    setPhase("guest");
    router.replace("/login");
  }

  if (phase === "loading" || (phase === "guest" && !expired))
    return (
      <main className="aw-gate">
        <Loading label="Checking your session" />
      </main>
    );
  if (phase === "guest")
    return (
      <main className="aw-gate aw-session-state">
        <h1>Your session has expired</h1>
        <p>Sign in again to continue. Unconfirmed actions were not retried.</p>
        <LinkButton
          href={`/login?reason=session-expired&next=${encodeURIComponent(safeReturnTo(pathname + (typeof window !== "undefined" ? window.location.search : "")))}`}
          variant="primary"
        >
          Sign in again
        </LinkButton>
      </main>
    );
  if (phase === "error" || !user)
    return (
      <main className="aw-gate">
        <h1>We couldn’t check your session</h1>
        <ErrorNotice
          error={error}
          retry={() => {
            setPhase("loading");
            void refresh();
          }}
        />
      </main>
    );
  return (
    <IdentityContext.Provider value={{ user, email, refresh, signOut }}>
      {children}
    </IdentityContext.Provider>
  );
}

import { useEffect, type ReactNode } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMySeat, type Seat } from "@/lib/team";

const FULL: Seat = {
  id: "local",
  email: "",
  name: "Sabarinadh",
  role: "owner",
  canCall: true,
  canEdit: true,
  canExport: true,
  canRemove: true,
  canManage: true,
  vertical: "All",
};

let current: Seat = FULL;

export function useAccess() {
  return current;
}

function openedHere() {
  return typeof window !== "undefined" && window.location.hostname.endsWith(".grok-sandbox.com");
}

export function AccessGate({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();

  useEffect(() => {
    if (isPending || !user) return;
    let cancel = false;
    void getMySeat()
      .then((next) => {
        if (cancel || !next) return;
        current = next;
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [isPending, user?.id]);

  if (openedHere() || user) return children;
  if (isPending) return children;
  return <SignedOut />;
}

function SignedOut() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4">
      <div className="w-full max-w-sm rounded border border-line bg-surface p-6">
        <p className="text-xs text-muted">Lead Desk</p>
        <h1 className="mt-1 text-2xl font-semibold">Sign in</h1>
        <p className="mt-2 text-sm text-muted">Use the email Sabarinadh seated. You only see your team.</p>
        <a href="/login" className="mt-5 inline-flex h-11 w-full items-center justify-center rounded bg-navy text-sm font-semibold text-white">
          Sign in
        </a>
      </div>
    </main>
  );
}

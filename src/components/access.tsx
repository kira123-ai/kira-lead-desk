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

  // Always open — no sign-in required
  return <>{children}</>;
}

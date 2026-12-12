import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AccessGate, useAccess } from "@/components/access";
import { UserButton } from "@/lib/auth/gates";
import { listSeats, removeSeat, saveSeat, SEAT_CAP, DEFAULT_TEAM, type Seat, type TeamRole } from "@/lib/team";

export const Route = createFileRoute("/team")({
  component: () => (
    <AccessGate>
      <TeamPage />
    </AccessGate>
  ),
});

const EMPTY = {
  email: "",
  name: "",
  role: "stm" as TeamRole,
  vertical: DEFAULT_TEAM,
  canCall: true,
  canEdit: true,
  canExport: false,
  canRemove: false,
};

function TeamPage() {
  const access = useAccess();
  const [seats, setSeats] = useState<Seat[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [notice, setNotice] = useState("");

  function refresh() {
    void listSeats().then(setSeats).catch(() => setNotice("Could not load the team."));
  }

  useEffect(() => {
    refresh();
  }, []);

  function setRole(role: TeamRole) {
    const preset =
      role === "viewer"
        ? { canCall: false, canEdit: false, canExport: false, canRemove: false }
        : { canCall: true, canEdit: true, canExport: false, canRemove: false };
    setForm({ ...form, role, ...preset });
  }

  return (
    <div className="min-h-dvh bg-bg">
      <header className="flex h-12 items-center gap-3 bg-navy px-3 text-white">
        <Link to="/" className="text-sm font-semibold">
          Leads
        </Link>
        <p className="text-base font-semibold">Permissions</p>
        <div className="ml-auto">
          <UserButton />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-3 py-4">
        <h1 className="text-xl font-semibold">Team access</h1>
        <p className="mt-1 text-sm text-muted">
          {seats.length} of {SEAT_CAP} seats. Your team. A seat only sees the book you name.
        </p>
        {notice ? <p className="mt-3 text-sm text-gold">{notice}</p> : null}
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded border border-line bg-surface">
          {seats.map((seat) => (
            <li key={seat.id} className="grid gap-2 px-3 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <p className="font-semibold">{seat.name}</p>
                <p className="text-sm text-muted">
                  {seat.email || "Email hidden"} · {seat.role === "stm" ? "Member" : seat.role} · {seat.role === "owner" ? "All books" : seat.vertical}
                </p>
                <p className="mt-1 text-sm">
                  {[
                    seat.canCall ? "Call" : null,
                    seat.canEdit ? "Edit" : null,
                    seat.canExport ? "Export" : null,
                    seat.canRemove ? "Remove" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "View only"}
                </p>
              </div>
              {access.canManage && seat.role !== "owner" ? (
                <button
                  type="button"
                  onClick={() => {
                    void removeSeat({ data: seat.id }).then((result) => {
                      setNotice(result.ok ? "Seat removed." : result.reason);
                      if (result.ok) refresh();
                    });
                  }}
                  className="h-11 rounded border border-line px-3 text-sm"
                >
                  Remove
                </button>
              ) : null}
            </li>
          ))}
        </ul>

        {access.canManage && seats.length < SEAT_CAP ? (
          <form
            className="mt-4 grid gap-3 rounded border border-line bg-surface p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void saveSeat({ data: form }).then((result) => {
                setNotice(result.ok ? "Seat saved." : result.reason);
                if (result.ok) {
                  setForm(EMPTY);
                  refresh();
                }
              });
            }}
          >
            <p className="text-sm font-semibold">Add a seat</p>
            <label className="field">
              <span>Name</span>
              <input className="control" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                className="control"
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Role</span>
              <select className="control" value={form.role} onChange={(event) => setRole(event.target.value as TeamRole)}>
                <option value="stm">Member — their book only</option>
                <option value="caller">Caller — call and update</option>
                <option value="viewer">Viewer — look only</option>
              </select>
            </label>
            <label className="field">
              <span>Team</span>
              <input
                className="control"
                value={form.vertical}
                onChange={(event) => setForm({ ...form, vertical: event.target.value })}
                placeholder="Desk"
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {(
                [
                  ["canCall", "Call"],
                  ["canEdit", "Edit"],
                  ["canExport", "Export"],
                  ["canRemove", "Remove"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form[key]}
                    onChange={(event) => setForm({ ...form, [key]: event.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>
            <button type="submit" className="h-11 rounded bg-gold font-semibold text-ink">
              Save seat
            </button>
          </form>
        ) : null}
      </main>
    </div>
  );
}

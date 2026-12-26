import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import * as Dialog from "@radix-ui/react-dialog";
import { Download, MessageCircle, Phone, Plus, Search, X } from "lucide-react";
import { useAccess } from "@/components/access";
import { UserButton } from "@/lib/auth/gates";
import { loadBook, saveBook, leadInVertical, tenantOf } from "@/lib/team";
import {
  OWNER,
  STATUSES,
  TASK_TYPES,
  TERRITORY,
  isClosed,
  seedLeads,
  telHref,
  toCsv,
  todayStamp,
  waHref,
  type Lead,
  type LeadInput,
  type Status,
  type TaskType,
} from "@/lib/leads";
import { useLeadStore } from "@/lib/lead-store";

const PATH: Status[] = ["Open", "Active", "Qualified", "Proposal", "Site Visit"];
const VERTICALS = ["Pre-sales", "Closing manager", "CEO"] as const;
const FILTERS = ["All", "Due", ...STATUSES] as const;
type Filter = (typeof FILTERS)[number];
const QUEUES = [
  { id: "all", label: "All" },
  { id: "call", label: "To call" },
  { id: "fup", label: "FUP" },
  { id: "site", label: "Site" },
] as const;
type Queue = (typeof QUEUES)[number]["id"];
type SortKey = "name" | "due" | "recent";

function needsCall(lead: Lead) {
  return !isClosed(lead.status) && !(lead.tasks ?? []).some((task) => task.type === "Contacted");
}

function hasFup(lead: Lead, today: string) {
  return Boolean(lead.followUp && lead.followUp <= today) || (lead.tasks ?? []).some((task) => task.type === "Follow-up" && !task.done);
}

function hasSite(lead: Lead) {
  return lead.status === "Site Visit" || (lead.tasks ?? []).some((task) => task.type === "Site Visit" && !task.done);
}

const EMPTY: LeadInput = {
  name: "",
  phone: "",
  project: "",
  vertical: "Desk",
  requirement: "",
  status: "Open",
  notes: "",
  followUp: "",
};

export function Desk() {
  const leads = useLeadStore((s) => s.leads);
  const add = useLeadStore((s) => s.add);
  const update = useLeadStore((s) => s.update);
  const logTask = useLeadStore((s) => s.logTask);
  const toggleTask = useLeadStore((s) => s.toggleTask);
  const remove = useLeadStore((s) => s.remove);
  const mergeSeed = useLeadStore((s) => s.mergeSeed);
  const runAutomations = useLeadStore((s) => s.runAutomations);
  const replaceAll = useLeadStore((s) => s.replaceAll);
  const access = useAccess();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [queue, setQueue] = useState<Queue>("all");
  const [sort, setSort] = useState<SortKey>("name");
  const [project, setProject] = useState("All projects");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");
  const [wide, setWide] = useState(false);
  const [call, setCall] = useState<{ id: string; started: number; ended: number | null } | null>(null);

  const ready = useRef(false);

  useEffect(() => {
    let cancel = false;
    void (async () => {
      await useLeadStore.persist.rehydrate();
      const remote = await loadBook().catch(() => []);
      if (cancel) return;
      if (remote.length) replaceAll(remote);
      else if (access.canEdit && access.role === "owner") {
        await saveBook({ data: useLeadStore.getState().leads }).catch(() => undefined);
      }
      ready.current = true;
    })();
    return () => {
      cancel = true;
    };
  }, [access.canEdit, replaceAll]);

  useEffect(() => {
    let timer = 0;
    const unsub = useLeadStore.subscribe((state, prev) => {
      if (!ready.current || !access.canEdit || state.leads === prev.leads) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const all = useLeadStore.getState().leads;
        const mine =
          access.role === "owner"
            ? all
            : all.filter((lead) => tenantOf(lead) === access.vertical);
        void saveBook({ data: mine }).catch(() => undefined);
      }, 500);
    });
    return () => {
      unsub();
      window.clearTimeout(timer);
    };
  }, [access.canEdit]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const book = useMemo(() => {
    if (access.role !== "owner" && access.vertical === "All") return [];
    return leads.filter((lead) => leadInVertical(lead, access.vertical));
  }, [leads, access.vertical, access.role]);

  const projects = useMemo(() => {
    const set = new Set<string>();
    for (const lead of book) {
      for (const part of lead.project.split(",")) {
        const name = part.trim();
        if (name) set.add(name);
      }
    }
    return ["All projects", ...Array.from(set).sort()];
  }, [book]);

  const today = todayStamp();

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return book
      .filter((lead) => {
        if (filter === "Due" && !(lead.followUp && lead.followUp <= today)) return false;
        if (filter !== "All" && filter !== "Due" && lead.status !== filter) return false;
        if (queue === "call" && !needsCall(lead)) return false;
        if (queue === "fup" && !hasFup(lead, today)) return false;
        if (queue === "site" && !hasSite(lead)) return false;
        if (project !== "All projects" && !lead.project.includes(project)) return false;
        if (!q) return true;
        const hay = `${lead.name} ${lead.project} ${lead.requirement} ${lead.notes} ${lead.status}`.toLowerCase();
        if (hay.includes(q)) return true;
        return qDigits.length >= 3 && lead.phone.replace(/\D/g, "").includes(qDigits);
      })
      .sort((a, b) => {
        if (sort === "recent") return b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name);
        if (sort === "due") {
          const ad = a.followUp || "9999-99-99";
          const bd = b.followUp || "9999-99-99";
          if (ad !== bd) return ad.localeCompare(bd);
        }
        return a.name.localeCompare(b.name);
      });
  }, [book, query, filter, project, queue, sort, today]);

  const counts = useMemo(() => {
    const by = Object.fromEntries(STATUSES.map((status) => [status, 0])) as Record<Status, number>;
    let due = 0;
    let toCall = 0;
    let fup = 0;
    let site = 0;
    let contactedToday = 0;
    for (const lead of book) {
      by[lead.status] += 1;
      if (lead.followUp && lead.followUp <= today) due += 1;
      if (needsCall(lead)) toCall += 1;
      if (hasFup(lead, today)) fup += 1;
      if (hasSite(lead)) site += 1;
      if ((lead.tasks ?? []).some((task) => task.type === "Contacted" && task.due === today)) contactedToday += 1;
    }
    return { by, due, total: book.length, toCall, fup, site, contactedToday };
  }, [book, today]);

  const queueCount: Record<Queue, number> = {
    all: counts.total,
    call: counts.toCall,
    fup: counts.fup,
    site: counts.site,
  };
  const queueTitle = { all: "All leads", call: "To call", fup: "Follow-ups", site: "Site visits" }[queue];
  const selected = book.find((lead) => lead.id === openId) ?? null;

  function exportCsv() {
    const blob = new Blob([toCsv(visible)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "lead-desk.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function onMerge() {
    const added = mergeSeed();
    setNotice(added ? `Added ${added} missing imported leads.` : "Imported book is already in.");
  }

  function arm(lead: Lead) {
    setOpenId(null);
    setCall({ id: lead.id, started: Date.now(), ended: null });
  }

  function startCall(lead: Lead) {
    if (!access.canCall) return;
    arm(lead);
    const link = document.createElement("a");
    link.href = telHref(lead.phone);
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  const nextUp = visible.find((lead) => !isClosed(lead.status)) ?? visible[0];

  const calling = book.find((lead) => lead.id === call?.id) ?? null;

  return (
    <div className="min-h-dvh pb-16">
      <header className="sticky top-0 z-20 flex h-12 items-center gap-3 bg-navy px-3 text-white">
        
        <p className="text-base font-semibold">Sterlite Demo CRM</p>
        {access.role !== "owner" ? <span className="text-sm">{access.vertical}</span> : null}
        <a className="text-sm text-white" href="/thrive">Thrive</a>
        <Link to="/team" className="text-sm text-white">
          Team
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <UserButton />
          
          <button
            type="button"
            onClick={() => {
              const r = runAutomations();
              setNotice(r.scheduled ? `Automations: scheduled ${r.scheduled} follow-ups · ${r.due} due` : "Automations: book is current");
            }}
            className="inline-flex h-9 items-center gap-1 rounded px-2 text-sm text-white"
          >
            Auto
          </button>
          <button
            type="button"
            onClick={() => {
              const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
              const due = book.filter((l) => !isClosed(l.status) && l.followUp && l.followUp <= today);
              const lines = due.slice(0, 25).map((l) => `• ${l.name} (${l.phone}) — ${l.project || "—"} · due ${l.followUp}`);
              const text = `Sterlite Demo CRM — ${due.length} due follow-ups\n\n${lines.join("\n") || "None due."}\n\nhttps://sterlite-demo-crm.vercel.app`;
              navigator.clipboard.writeText(text).then(() => setNotice(`Due list copied (${due.length}). Paste into email.`));
            }}
            className="inline-flex h-9 items-center gap-1 rounded px-2 text-sm text-white"
          >
            Notify
          </button>
{access.canExport ? (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex h-9 items-center gap-1 rounded px-2 text-sm text-white"
            >
              <Download className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Export</span>
            </button>
          ) : null}
          {access.canEdit ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const n = book.length;
                  book.forEach((lead) => update(lead.id, { status: "Cold" as Status }));
                  setNotice(`All ${n} leads set to Cold`);
                }}
                className="inline-flex h-9 items-center gap-1 rounded px-2 text-sm text-white"
              >
                Cold all
              </button>
              <select
                className="h-9 rounded border border-white/20 bg-navy px-2 text-sm text-white"
                defaultValue=""
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  const n = book.length;
                  book.forEach((lead) => update(lead.id, { vertical: v }));
                  setNotice(`Assigned ${n} leads to ${v}`);
                  e.target.value = "";
                }}
              >
                <option value="">Assign…</option>
                {VERTICALS.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="inline-flex h-9 items-center gap-1 rounded bg-gold px-3 text-sm font-semibold text-ink"
              >
                <Plus className="size-4" aria-hidden="true" />
                New
              </button>
            </>
          ) : null}
        </div>
      </header>
      <div className="bg-gold/10 border-b border-gold/30 px-3 py-1.5 text-xs text-gold text-center">
        Confidential · Manager evaluation only · Dates shown in IST
      </div>

      <div className="lg:grid lg:grid-cols-3">
      <main className="mx-auto w-full max-w-6xl px-3 py-3 lg:col-span-2 lg:max-w-none">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{queueTitle}</h1>
            <p className="text-sm text-muted">
              {visible.length} items · Confidential · Manager evaluation
              {visible.length !== leads.length ? ` of ${leads.length}` : ""} · {OWNER} · {TERRITORY}
              {counts.contactedToday ? ` · ${counts.contactedToday} contacted today` : ""}
            </p>
          </div>
          <div className="grid grid-cols-4 overflow-hidden rounded border border-line bg-line text-center">
            {QUEUES.map((item) => {
              const on = queue === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setQueue(item.id)}
                  className={"min-w-16 px-3 py-2 " + (on ? "bg-gold text-ink" : "bg-surface text-fg")}
                >
                  <p className="text-lg font-semibold tabular-nums">{queueCount[item.id]}</p>
                  <p className={"text-xs " + (on ? "text-ink/80" : "text-muted")}>{item.label}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search leads</span>
            <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search this list"
              className="control pl-10"
            />
          </label>
          <label className="sm:w-56">
            <span className="sr-only">List view</span>
            <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)} className="control">
              {FILTERS.map((item) => {
                const count = item === "All" ? counts.total : item === "Due" ? counts.due : counts.by[item];
                return (
                  <option key={item} value={item}>
                    {item} ({count})
                  </option>
                );
              })}
            </select>
          </label>
          <label className="sm:w-40">
            <span className="sr-only">Sort</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className="control">
              <option value="name">Sort by name</option>
              <option value="due">Sort by due date</option>
              <option value="recent">Sort by latest</option>
            </select>
          </label>
          <label className="sm:w-56">
            <span className="sr-only">Project</span>
            <select value={project} onChange={(event) => setProject(event.target.value)} className="control">
              {projects.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {notice ? <p className="mt-3 text-sm text-gold">{notice}</p> : null}

        {visible.length === 0 ? (
          <p className="mt-6 rounded border border-dashed border-line bg-surface px-4 py-10 text-center text-muted">
            No leads match this list view.
          </p>
        ) : (
          <>
            <div className="mt-3 hidden overflow-hidden rounded border border-line bg-surface sm:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-raised text-xs font-semibold tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Name</th>
                    <th className="px-3 py-2 font-semibold">Phone</th>
                    <th className="px-3 py-2 font-semibold">Project</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Task</th>
                    <th className="px-3 py-2 font-semibold">
                      <span className="sr-only">Call</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((lead) => (
                    <tr key={lead.id} className={"border-t border-line hover:bg-raised " + (lead.id === openId ? "bg-raised" : "")}>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setOpenId(lead.id)}
                          className="font-semibold text-gold"
                        >
                          {lead.name}
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        {access.canCall ? (
                          <a href={telHref(lead.phone)} onClick={() => arm(lead)} className="text-gold">
                            {lead.phone}
                          </a>
                        ) : (
                          <span>{lead.phone}</span>
                        )}
                      </td>
                      <td className="max-w-48 truncate px-3 py-2 text-muted">{lead.project || "—"}</td>
                      <td className="px-3 py-2">
                        <span className="rounded border border-line bg-raised px-2 py-0.5 text-xs">{lead.status}</span>
                      </td>
                      <td className="px-3 py-2 text-sm text-muted">{taskLabel(lead)}</td>
                      <td className="px-3 py-2 text-right">
                        {access.canCall ? (
                          <a
                            href={telHref(lead.phone)}
                            aria-label={`Call ${lead.name}`}
                            onClick={() => arm(lead)}
                            className="inline-flex size-11 items-center justify-center rounded-full text-gold"
                          >
                            <Phone className="size-4" aria-hidden="true" />
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="mt-3 divide-y divide-line overflow-hidden rounded border border-line bg-surface sm:hidden">
              {visible.map((lead) => (
                <li key={lead.id} className={"flex items-center " + (lead.id === openId ? "bg-raised" : "")}>
                  <button
                    type="button"
                    onClick={() => setOpenId(lead.id)}
                    className="min-w-0 flex-1 px-3 py-3 text-left"
                  >
                    <span className="block truncate font-semibold text-gold">{lead.name}</span>
                    <span className="mt-0.5 block truncate text-sm text-muted">
                      {lead.phone}
                      {taskLabel(lead) !== "—" ? ` · ${taskLabel(lead)}` : ""}
                    </span>
                    <span className="mt-1 inline-block rounded border border-line bg-raised px-2 py-0.5 text-xs">
                      {lead.status}
                    </span>
                  </button>
                  {access.canCall ? (
                    <a
                      href={telHref(lead.phone)}
                      aria-label={`Call ${lead.name}`}
                      onClick={() => arm(lead)}
                      className="mr-1 inline-flex size-11 items-center justify-center text-gold"
                    >
                      <Phone className="size-5" aria-hidden="true" />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="mt-4 text-center text-xs text-muted">
          <button type="button" onClick={onMerge} className="text-gold underline">
            Merge original import
          </button>
          {" · "}
          {seedLeads().length} records
        </p>
      </main>

      <LeadDialog
        embedded={wide}
        lead={selected}
        onClose={() => setOpenId(null)}
        onCall={() => {
          if (selected) arm(selected);
        }}
        onChange={(patch) => {
          if (selected && access.canEdit) update(selected.id, patch);
        }}
        onTask={(type) => {
          if (selected && access.canEdit) logTask(selected.id, type);
        }}
        onToggle={(taskId) => {
          if (selected && access.canEdit) toggleTask(selected.id, taskId);
        }}
        onRemove={() => {
          if (!selected || !access.canRemove) return;
          remove(selected.id);
          setOpenId(null);
        }}
      />
      </div>

      {!call ? (
        <footer className="fixed inset-x-0 bottom-0 z-10 flex h-12 items-center justify-end border-t border-line bg-surface px-3">
          {nextUp && access.canCall ? (
            <a
              href={telHref(nextUp.phone)}
              onClick={() => arm(nextUp)}
              className="inline-flex h-9 items-center gap-2 rounded bg-gold px-3 text-sm font-semibold text-ink"
            >
              <Phone className="size-4" aria-hidden="true" />
              <span className="max-w-36 truncate">{nextUp.name}</span>
            </a>
          ) : (
            <span className="text-sm text-muted">Phone</span>
          )}
        </footer>
      ) : null}

      <AddDialog
        open={adding}
        onClose={() => setAdding(false)}
        onCreate={(input) => {
          const result = add(input);
          if (!result.ok) return result.reason;
          setAdding(false);
          setOpenId(result.id);
          setNotice("");
          return "";
        }}
      />

      {call && calling ? (
        <CallPanel
          lead={calling}
          started={call.started}
          ended={call.ended}
          onEnd={() => setCall({ ...call, ended: Date.now() })}
          onDismiss={() => setCall(null)}
          onSave={(result, note, andNext) => {
            const ended = call.ended ?? Date.now();
            const seconds = Math.max(1, Math.round((ended - call.started) / 1000));
            const when = new Date(call.started).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            });
            const line = `${when} · ${result.label} · ${clock(seconds * 1000)}${note.trim() ? ` · ${note.trim()}` : ""}`;
            const idx = visible.findIndex((item) => item.id === calling.id);
            const upcoming = visible[idx + 1] ?? null;
            update(calling.id, {
              status: result.status,
              notes: calling.notes ? `${line}\n${calling.notes}` : line,
              followUp: result.follow ? nextDay() : calling.followUp,
            });
            if (result.label === "Connected") logTask(calling.id, "Contacted");
            if (result.label === "Callback") logTask(calling.id, "Follow-up");
            if (andNext && upcoming) startCall(upcoming);
            else setCall(null);
          }}
        />
      ) : null}
    </div>
  );
}

function taskLabel(lead: Lead) {
  const due = lead.followUp ? ` · due ${lead.followUp}` : "";
  const open = (lead.tasks ?? []).find((task) => !task.done);
  if (open) return open.type === "Follow-up" ? `FUP ${open.due}` : open.type;
  const done = lead.tasks?.[0];
  if (!done) return "—";
  return done.type === "Follow-up" ? "FUP" : done.type;
}

function LeadDialog({
  embedded,
  lead,
  onClose,
  onCall,
  onChange,
  onTask,
  onToggle,
  onRemove,
}: {
  embedded: boolean;
  lead: Lead | null;
  onClose: () => void;
  onCall: () => void;
  onChange: (patch: Partial<LeadInput>) => void;
  onTask: (type: TaskType) => void;
  onToggle: (taskId: string) => void;
  onRemove: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState("");
  const access = useAccess();

  useEffect(() => {
    setConfirm(false);
    setNote("");
  }, [lead?.id]);

  function saveNote() {
    const text = note.trim();
    if (!text || !lead) return;
    const when = new Date().toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    const line = `${when} · Note · ${text}`;
    onChange({ notes: lead.notes ? `${line}\n${lead.notes}` : line });
    setNote("");
  }

  if (!lead) {
    if (!embedded) return null;
    return (
      <aside className="sticky top-12 hidden h-dvh overflow-y-auto border-l border-line bg-surface lg:block">
        <p className="p-6 text-sm text-muted">Select a lead. The record stays open while you work the list.</p>
      </aside>
    );
  }

  const activity = lead.notes
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const contacted = (lead.tasks ?? []).filter((task) => task.type === "Contacted").length;

  const sheet = (
    <>
      <div className="sticky top-0 z-10 border-b border-line bg-surface">
        <div className="flex items-start justify-between gap-3 px-4 pt-4">
          <div className="min-w-0">
            <p className="text-xs text-muted">Lead</p>
            {embedded ? (
              <h2 className="truncate text-2xl font-semibold">{lead.name}</h2>
            ) : (
              <Dialog.Title className="truncate text-2xl font-semibold">{lead.name}</Dialog.Title>
            )}
            {embedded ? (
              <p className="text-sm text-gold">{lead.phone}</p>
            ) : (
              <Dialog.Description className="text-sm text-gold">{lead.phone}</Dialog.Description>
            )}
            <p className="text-sm text-muted">
              {lead.owner || OWNER} · {lead.territory || TERRITORY}
            </p>
          </div>
          {embedded ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-11 items-center justify-center rounded border border-line"
            >
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Close</span>
            </button>
          ) : (
            <Dialog.Close className="inline-flex size-11 items-center justify-center rounded border border-line">
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Close</span>
            </Dialog.Close>
          )}
        </div>
        <div className="mt-3 flex gap-2 px-4 pb-3">
          {access.canCall ? (
            <a
              href={telHref(lead.phone)}
              onClick={onCall}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded bg-gold font-semibold text-ink"
            >
              <Phone className="size-4" aria-hidden="true" />
              Call
            </a>
          ) : null}
          <a
            href={waHref(lead)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded border border-line"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            WhatsApp
          </a>
        </div>
        <dl className="grid grid-cols-2 border-t border-line">
          <div className="border-r border-line px-4 py-2">
            <dt className="text-xs text-muted">Owner</dt>
            <dd className="text-sm font-semibold">{OWNER}</dd>
          </div>
          <div className="px-4 py-2">
            <dt className="text-xs text-muted">Territory</dt>
            <dd className="text-sm font-semibold">{TERRITORY}</dd>
          </div>
          <div className="border-t border-r border-line px-4 py-2">
            <dt className="text-xs text-muted">Next task</dt>
            <dd className="text-sm font-semibold">{taskLabel(lead)}</dd>
          </div>
          <div className="border-t border-line px-4 py-2">
            <dt className="text-xs text-muted">Contacted</dt>
            <dd className="text-sm font-semibold">{contacted}</dd>
          </div>
        </dl>
        <div className="flex overflow-x-auto border-t border-line">
          {PATH.map((stage) => (
            <button
              key={stage}
              type="button"
              onClick={() => {
                if (access.canEdit) onChange({ status: stage });
              }}
              className={
                "h-11 shrink-0 px-3 text-sm " +
                (lead.status === stage ? "bg-gold font-semibold text-ink" : "bg-raised text-fg")
              }
            >
              {stage}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 p-4">
        <section>
          <p className="text-xs text-muted">Tasks</p>
          {access.canEdit ? (
            <div className="mt-2 flex gap-2">
              {TASK_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => onTask(type)}
                  className="h-11 flex-1 rounded border border-line bg-surface text-sm font-semibold"
                >
                  {type === "Follow-up" ? "FUP" : type}
                </button>
              ))}
            </div>
          ) : null}
          {(lead.tasks ?? []).length === 0 ? (
            <p className="mt-2 text-sm text-muted">No tasks yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line rounded border border-line">
              {(lead.tasks ?? []).map((task) => (
                <li key={task.id} className="flex items-center gap-2 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => onToggle(task.id)}
                    className={
                      "h-9 rounded px-2 text-sm " +
                      (task.done ? "bg-raised text-muted" : "bg-gold font-semibold text-ink")
                    }
                  >
                    {task.done ? "Done" : "Open"}
                  </button>
                  <span className="text-sm">
                    {task.type === "Follow-up" ? "FUP" : task.type}
                    {task.due ? ` · ${task.due}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            saveNote();
          }}
        >
          <label className="field">
            <span>Activity</span>
            <input
              className="control"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Log a note"
            />
          </label>
          <button type="submit" disabled={!note.trim()} className="h-11 rounded bg-gold font-semibold text-ink disabled:opacity-40">
            Save note
          </button>
        </form>
        {activity.length > 0 ? (
          <ul className="max-h-40 divide-y divide-line overflow-y-auto rounded border border-line">
            {activity.map((line, index) => (
              <li key={`${index}-${line.slice(0, 24)}`} className="px-3 py-2 text-sm">
                {line}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No activity yet.</p>
        )}
                <label className="field">
                  <span>Name</span>
                  <input className="control" value={lead.name} onChange={(e) => onChange({ name: e.target.value })} />
                </label>
                <label className="field">
                  <span>Number</span>
                  <input className="control" value={lead.phone} onChange={(e) => onChange({ phone: e.target.value })} />
                </label>
                <label className="field">
                  <span>Project</span>
                  <input
                    className="control"
                    value={lead.project}
                    onChange={(e) => onChange({ project: e.target.value })}
                  />
                </label>
                {access.role === "owner" ? (
                  <label className="field">
                    <span>Team</span>
                    <input
                      className="control"
                      value={lead.vertical || "Desk"}
                      onChange={(e) => onChange({ vertical: e.target.value })}
                    />
                  </label>
                ) : null}
                <label className="field">
                  <span>Requirement</span>
                  <input
                    className="control"
                    value={lead.requirement}
                    onChange={(e) => onChange({ requirement: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Status</span>
                  <select
                    className="control"
                    value={lead.status}
                    onChange={(e) => onChange({ status: e.target.value as Status })}
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Follow up</span>
                  <input
                    className="control"
                    type="date"
                    value={lead.followUp}
                    onChange={(e) => onChange({ followUp: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Notes</span>
                  <textarea
                    className="control min-h-28"
                    value={lead.notes}
                    onChange={(e) => onChange({ notes: e.target.value })}
                  />
                </label>
      </div>

      <div className="px-4 pb-6">
        {access.canRemove ? (
          confirm ? (
            <div className="flex gap-2">
              <button type="button" onClick={onRemove} className="h-11 flex-1 rounded border border-line text-sm">
                Remove lead
              </button>
              <button type="button" onClick={() => setConfirm(false)} className="h-11 flex-1 rounded bg-raised text-sm">
                Keep
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} className="text-sm text-muted underline">
              Remove from book
            </button>
          )
        ) : null}
      </div>
    </>
  );

  if (embedded) {
    return (
      <aside className="sticky top-12 hidden h-dvh overflow-y-auto border-l border-line bg-surface lg:block">
        {sheet}
      </aside>
    );
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-navy/40" />
        <Dialog.Content className="fixed inset-0 z-30 overflow-y-auto bg-bg lg:hidden">
          {sheet}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AddDialog({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (input: LeadInput) => string;
}) {
  const [form, setForm] = useState<LeadInput>(EMPTY);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setForm(EMPTY);
      setError("");
    }
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-navy/40" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-30 max-h-dvh overflow-y-auto rounded-t border border-line bg-surface p-4 sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded">
          <div className="flex items-start justify-between">
            <Dialog.Title className="text-xl font-semibold">Add lead</Dialog.Title>
            <Dialog.Close className="inline-flex size-11 items-center justify-center rounded-full border border-line">
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Close</span>
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-1 text-sm text-muted">
            Saved on this device. Duplicate numbers are blocked.
          </Dialog.Description>
          <form
            className="mt-4 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const message = onCreate(form);
              setError(message);
            }}
          >
            <label className="field">
              <span>Name</span>
              <input
                className="control"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Number</span>
              <input
                className="control"
                inputMode="tel"
                placeholder="10-digit mobile"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Project</span>
              <input
                className="control"
                value={form.project}
                onChange={(e) => setForm({ ...form, project: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Requirement</span>
              <input
                className="control"
                value={form.requirement}
                onChange={(e) => setForm({ ...form, requirement: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Status</span>
              <select
                className="control"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Status })}
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>
            {error ? <p className="text-sm text-gold">{error}</p> : null}
            <button type="submit" className="h-11 rounded bg-gold font-semibold text-ink">
              Save lead
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const RESULTS: { label: string; status: Status; follow: boolean }[] = [
  { label: "Connected", status: "Active", follow: false },
  { label: "No answer", status: "DNP", follow: false },
  { label: "Callback", status: "Follow-up", follow: true },
  { label: "Not interested", status: "Lost", follow: false },
  { label: "Wrong number", status: "NATC", follow: false },
];

function clock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function nextDay() {
  const base = new Date(`${todayStamp()}T12:00:00+05:30`);
  base.setDate(base.getDate() + 1);
  return base.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function CallPanel({
  lead,
  started,
  ended,
  onEnd,
  onDismiss,
  onSave,
}: {
  lead: Lead;
  started: number;
  ended: number | null;
  onEnd: () => void;
  onDismiss: () => void;
  onSave: (result: (typeof RESULTS)[number], note: string, andNext: boolean) => void;
}) {
  const [now, setNow] = useState(started);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<(typeof RESULTS)[number] | null>(null);

  useEffect(() => {
    setNote("");
    setResult(null);
    setNow(started);
  }, [lead.id, started]);

  useEffect(() => {
    if (ended) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ended, started]);

  const elapsed = (ended ?? now) - started;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-3">
        <Phone className="size-5 shrink-0 text-gold" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">{ended ? "Log a call" : "Phone"}</p>
          <p className="truncate font-semibold">{lead.name}</p>
          <p className="truncate text-sm text-muted">{lead.phone}</p>
        </div>
        <p className="text-xl font-semibold tabular-nums">{clock(elapsed)}</p>
        {ended ? null : (
          <button type="button" onClick={onEnd} className="h-11 rounded bg-gold px-4 font-semibold text-ink">
            End
          </button>
        )}
      </div>
      {ended ? (
        <div className="mx-auto grid max-w-6xl gap-3 px-3 pb-4">
          <div className="flex flex-wrap gap-2">
            {RESULTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setResult(item)}
                className={
                  "h-11 rounded border px-3 text-sm " +
                  (result?.label === item.label ? "border-gold bg-gold text-ink" : "border-line bg-surface")
                }
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Comments</span>
            <textarea
              className="control min-h-24"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="What they said"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!result}
              onClick={() => result && onSave(result, note, false)}
              className="h-11 rounded border border-line text-sm disabled:opacity-40"
            >
              Save
            </button>
            <button
              type="button"
              disabled={!result}
              onClick={() => result && onSave(result, note, true)}
              className="h-11 rounded bg-gold font-semibold text-ink disabled:opacity-40"
            >
              Save and next
            </button>
          </div>
          <button type="button" onClick={onDismiss} className="text-sm text-gold">
            Discard
          </button>
        </div>
      ) : (
        <p className="mx-auto max-w-6xl px-3 pb-3 text-sm text-muted">
          Your phone app places the call. Come back here to log it.
          <button type="button" onClick={onDismiss} className="ml-3 text-gold">
            Close
          </button>
        </p>
      )}
    </div>
  );
}

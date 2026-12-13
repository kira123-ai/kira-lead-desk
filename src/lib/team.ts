import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { normalizeLead, type Lead } from "@/lib/leads";

export const SEAT_CAP = 20;

export const DEFAULT_TEAM = "Desk";

export type TeamRole = "owner" | "stm" | "caller" | "viewer" | "presales" | "closing" | "ceo";

export function tenantOf(lead: { vertical?: string }) {
  const name = lead.vertical?.trim();
  return name || DEFAULT_TEAM;
}

export function leadInVertical(lead: { vertical?: string }, vertical: string) {
  if (!vertical || vertical === "All") return true;
  return tenantOf(lead) === vertical;
}

export type Seat = {
  id: string;
  email: string;
  name: string;
  role: TeamRole;
  vertical: string;
  canCall: boolean;
  canEdit: boolean;
  canExport: boolean;
  canRemove: boolean;
  canManage: boolean;
};

type SeatRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  can_call: boolean;
  can_edit: boolean;
  can_export: boolean;
  can_remove: boolean;
  vertical: string | null;
  user_id: string | null;
};

type SeatInput = {
  id?: string;
  email: string;
  name: string;
  role: TeamRole;
  vertical: string;
  canCall: boolean;
  canEdit: boolean;
  canExport: boolean;
  canRemove: boolean;
};

function asRole(role: string): TeamRole {
  if (role === "owner" || role === "caller" || role === "stm" || role === "presales" || role === "closing" || role === "ceo") return role;
  return "viewer";
}

function asVertical(value: string | null) {
  const name = (value ?? "").trim().slice(0, 40);
  if (!name || /^all$/i.test(name) || /^none$/i.test(name)) return DEFAULT_TEAM;
  return name;
}

function flags(role: TeamRole) {
  if (role === "owner") return { canCall: true, canEdit: true, canExport: true, canRemove: true };
  if (role === "caller" || role === "stm") return { canCall: true, canEdit: true, canExport: false, canRemove: false };
  return { canCall: false, canEdit: false, canExport: false, canRemove: false };
}

function toSeat(row: SeatRow, revealEmail: boolean): Seat {
  const role = asRole(row.role);
  const vertical = role === "owner" ? "All" : asVertical(row.vertical ?? "All");
  return {
    id: row.id,
    email: revealEmail ? row.email : "",
    name: row.name,
    role,
    vertical,
    canCall: Boolean(row.can_call),
    canEdit: Boolean(row.can_edit),
    canExport: Boolean(row.can_export),
    canRemove: Boolean(row.can_remove),
    canManage: role === "owner",
  };
}

async function account(userId: string) {
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  const rows = await sql<{ email: string; name: string }>`
    select email, name from "user" where id = ${userId} limit 1
  `;
  return rows[0] ?? null;
}

async function seats(userId: string) {
  const { withRls } = await import("@/lib/db");
  const person = await account(userId);
  if (!person?.email) return { person: null, rows: [] as SeatRow[], mine: null as SeatRow | null };
  return withRls({ userId, email: person.email }, async (sql) => {
    const rows = await sql<SeatRow>`select id, email, name, role, can_call, can_edit, can_export, can_remove, vertical, user_id from team_seats order by created_at`;
    let mine = rows.find((row) => row.user_id === userId) ?? null;
    if (!mine) {
      mine = rows.find((row) => row.email.toLowerCase() === person.email.toLowerCase()) ?? null;
      if (mine && mine.user_id !== userId) {
        await sql`update team_seats set user_id = ${userId} where id = ${mine.id}`;
        mine = { ...mine, user_id: userId };
      }
    }
    if (!mine && rows.length === 0) {
      const id = crypto.randomUUID();
      const name = person.name?.trim() || "Sabarinadh";
      await sql`
        insert into team_seats (id, email, name, role, vertical, can_call, can_edit, can_export, can_remove, user_id)
        values (${id}, ${person.email}, ${name}, 'owner', 'All', true, true, true, true, ${userId})
      `;
      mine = {
        id,
        email: person.email,
        name,
        role: "owner",
        can_call: true,
        can_edit: true,
        can_export: true,
        can_remove: true,
        vertical: "All",
        user_id: userId,
      };
      return { person, rows: [mine], mine };
    }
    return { person, rows, mine };
  });
}

export const getMySeat = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Seat | null> => {
    const { mine } = await seats(context.userId);
    return mine ? toSeat(mine, true) : null;
  });

export const listSeats = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Seat[]> => {
    const { rows, mine } = await seats(context.userId);
    if (!mine) return [];
    const reveal = mine.role === "owner";
    return rows.map((row) => toSeat(row, reveal || row.id === mine.id));
  });

export const saveSeat = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: SeatInput) => {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();
    const role = asRole(input.role);
    const vertical = role === "owner" ? "All" : asVertical(input.vertical);
    if (!email.includes("@") || email.length > 120) throw new Error("Enter a real email.");
    if (!name || name.length > 80) throw new Error("Name is required.");
    return {
      id: input.id,
      email,
      name,
      role,
      vertical,
      canCall: role === "owner" ? true : Boolean(input.canCall),
      canEdit: role === "owner" ? true : Boolean(input.canEdit),
      canExport: role === "owner" ? true : Boolean(input.canExport),
      canRemove: role === "owner" ? true : Boolean(input.canRemove),
    };
  })
  .handler(async ({ context, data }) => {
    const { rows, mine } = await seats(context.userId);
    if (!mine || mine.role !== "owner") return { ok: false as const, reason: "Only the owner can change access." };
    const person = await account(context.userId);
    if (!person?.email) return { ok: false as const, reason: "Unauthorized" };
    const { withRls } = await import("@/lib/db");
    const preset = data.role === mine.role && data.id === mine.id ? null : flags(data.role);
    const next = preset && !data.id ? { ...data, ...preset } : data;
    if (next.role !== "owner" && next.vertical === "All") {
      return { ok: false as const, reason: "Name the team. Only the owner sees every book." };
    }
    if (data.id) {
      const current = rows.find((row) => row.id === data.id);
      if (!current) return { ok: false as const, reason: "That seat is gone." };
      if (current.role === "owner" && next.role !== "owner") {
        const owners = rows.filter((row) => row.role === "owner").length;
        if (owners < 2) return { ok: false as const, reason: "Keep at least one owner." };
      }
      const clash = rows.find((row) => row.email.toLowerCase() === next.email && row.id !== data.id);
      if (clash) return { ok: false as const, reason: "That email already has a seat." };
      await withRls({ userId: context.userId, email: person.email }, async (sql) => {
        await sql`
          update team_seats
          set email = ${next.email}, name = ${next.name}, role = ${next.role}, vertical = ${next.vertical},
              can_call = ${next.canCall}, can_edit = ${next.canEdit},
              can_export = ${next.canExport}, can_remove = ${next.canRemove}
          where id = ${data.id}
        `;
      });
      return { ok: true as const };
    }
    if (rows.length >= SEAT_CAP) return { ok: false as const, reason: `${SEAT_CAP} seats is the cap.` };
    if (rows.some((row) => row.email.toLowerCase() === next.email)) {
      return { ok: false as const, reason: "That email already has a seat." };
    }
    if (next.role === "owner") return { ok: false as const, reason: "There is already an owner." };
    await withRls({ userId: context.userId, email: person.email }, async (sql) => {
      await sql`
        insert into team_seats (id, email, name, role, vertical, can_call, can_edit, can_export, can_remove)
        values (${crypto.randomUUID()}, ${next.email}, ${next.name}, ${next.role}, ${next.vertical}, ${next.canCall}, ${next.canEdit}, ${next.canExport}, ${next.canRemove})
      `;
    });
    return { ok: true as const };
  });

export const removeSeat = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: string) => id)
  .handler(async ({ context, data: id }) => {
    const { rows, mine } = await seats(context.userId);
    if (!mine || mine.role !== "owner") return { ok: false as const, reason: "Only the owner can change access." };
    const current = rows.find((row) => row.id === id);
    if (!current) return { ok: false as const, reason: "That seat is gone." };
    if (current.role === "owner") return { ok: false as const, reason: "The owner seat stays." };
    const person = await account(context.userId);
    if (!person?.email) return { ok: false as const, reason: "Unauthorized" };
    const { withRls } = await import("@/lib/db");
    await withRls({ userId: context.userId, email: person.email }, async (sql) => {
      await sql`delete from team_seats where id = ${id}`;
    });
    return { ok: true as const };
  });

function parseBook(payload: string): Lead[] {
  try {
    const parsed = JSON.parse(payload) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((row): row is Lead => !!row && typeof row === "object" && "id" in row && "name" in row && "phone" in row)
      .map((row) => normalizeLead(row));
  } catch {
    return [];
  }
}

type SqlClient = Awaited<ReturnType<typeof import("@/lib/db").getSql>>;

/** Owner reads every tenant. Every other seat is exactly one tenant, or none. */
function scopeOf(mine: SeatRow): string | "all" {
  if (mine.role === "owner") return "all";
  return asVertical(mine.vertical);
}

async function importSharedBook(sql: SqlClient) {
  await sql`select app_import_shared_book()`;
}

async function openBook<T>(userId: string, scope: string | "all", fn: (sql: SqlClient) => Promise<T>): Promise<T> {
  const person = await account(userId);
  if (!person?.email) throw new Error("Unauthorized");
  const { withRls } = await import("@/lib/db");
  return withRls({ userId, email: person.email }, async (sql) => {
    if (scope !== "all") await sql`select set_config('app.tenant_id', ${scope}, true)`;
    await importSharedBook(sql);
    return fn(sql);
  });
}

function rowsToLeads(rows: { payload: string }[]) {
  const leads: Lead[] = [];
  for (const row of rows) {
    const parsed = parseBook(`[${row.payload}]`);
    if (parsed[0]) leads.push(parsed[0]);
  }
  return leads;
}

export const loadBook = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Lead[]> => {
    const { mine } = await seats(context.userId);
    if (!mine) return [];
    const scope = scopeOf(mine);
    if (scope === "all") return [];
    return openBook(context.userId, scope, async (sql) => {
      const rows =
        scope === "all"
          ? await sql<{ payload: string }>`select payload from crm_leads`
          : await sql<{ payload: string }>`select payload from crm_leads where tenant_id = ${scope}`;
      return rowsToLeads(rows);
    });
  });

export const saveBook = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((leads: Lead[]) => {
    if (!Array.isArray(leads) || leads.length > 2000) throw new Error("Invalid book");
    return leads;
  })
  .handler(async ({ context, data }) => {
    const { mine } = await seats(context.userId);
    if (!mine?.can_edit) return { ok: false as const };
    const scope = scopeOf(mine);
    return openBook(context.userId, scope, async (sql) => {
    const incoming = data.map((lead) => normalizeLead(lead));

    if (scope === "all") {
      const keep = new Set<string>();
      for (const lead of incoming) {
        const tenant = tenantOf(lead);
        keep.add(lead.id);
        const payload = JSON.stringify(lead);
        await sql`
          insert into crm_leads (id, tenant_id, payload, updated_at)
          values (${lead.id}, ${tenant}, ${payload}, now())
          on conflict (id) do update
            set tenant_id = ${tenant}, payload = ${payload}, updated_at = now()
        `;
      }
      if (mine.can_remove) {
        const existing = await sql<{ id: string }>`select id from crm_leads`;
        for (const row of existing) {
          if (!keep.has(row.id)) await sql`delete from crm_leads where id = ${row.id}`;
        }
      }
      return { ok: true as const };
    }

    const owned = await sql<{ id: string }>`select id from crm_leads where tenant_id = ${scope}`;
    const ownedIds = new Set(owned.map((row) => row.id));
    const keep = new Set<string>();
    for (const lead of incoming) {
      const owns = ownedIds.has(lead.id);
      if (!owns && tenantOf(lead) !== scope) continue;
      keep.add(lead.id);
      const stored = { ...lead, vertical: scope };
      const payload = JSON.stringify(stored);
      await sql`
        insert into crm_leads (id, tenant_id, payload, updated_at)
        values (${stored.id}, ${scope}, ${payload}, now())
        on conflict (id) do update
          set payload = ${payload}, updated_at = now()
          where crm_leads.tenant_id = ${scope}
      `;
    }
    if (mine.can_remove) {
      for (const row of owned) {
        if (!keep.has(row.id)) await sql`delete from crm_leads where id = ${row.id} and tenant_id = ${scope}`;
      }
    }
    return { ok: true as const };
    });
  });

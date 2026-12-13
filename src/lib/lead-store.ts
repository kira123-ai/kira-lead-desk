import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  isClosed,
  formatPhone,
  nextDayStamp,
  normalizeLead,
  OWNER,
  phoneId,
  seedLeads,
  TERRITORY,
  todayStamp,
  type Lead,
  type LeadInput,
  type TaskType,
} from "@/lib/leads";

type Store = {
  leads: Lead[];
  add: (input: LeadInput) => { ok: true; id: string } | { ok: false; reason: string };
  update: (id: string, patch: Partial<LeadInput>) => void;
  logTask: (id: string, type: TaskType) => void;
  toggleTask: (id: string, taskId: string) => void;
  remove: (id: string) => void;
  replaceAll: (leads: Lead[]) => void;
  mergeSeed: () => number;
  runAutomations: () => { due: number; scheduled: number };
};

const memory = new Map<string, string>();

const storage = createJSONStorage(() => ({
  getItem: (name) => {
    if (typeof window === "undefined") return memory.get(name) ?? null;
    return window.localStorage.getItem(name);
  },
  setItem: (name, value) => {
    if (typeof window === "undefined") {
      memory.set(name, value);
      return;
    }
    window.localStorage.setItem(name, value);
  },
  removeItem: (name) => {
    if (typeof window === "undefined") {
      memory.delete(name);
      return;
    }
    window.localStorage.removeItem(name);
  },
}));

function stamp(input: LeadInput, id: string, previous?: string): Lead {
  return {
    id,
    name: input.name.trim(),
    phone: formatPhone(input.phone) ?? input.phone,
    project: input.project.trim(),
    vertical: input.vertical.trim() || "Desk",
    requirement: input.requirement.trim(),
    status: input.status,
    notes: input.notes.trim(),
    followUp: input.followUp,
    updatedAt: previous ?? new Date().toISOString(),
    owner: OWNER,
    territory: TERRITORY,
    tasks: [],
  };
}

export const useLeadStore = create<Store>()(
  persist(
    (set, get) => ({
      leads: seedLeads(),
      add: (input) => {
        const phone = formatPhone(input.phone);
        if (!input.name.trim()) return { ok: false, reason: "Name is required." };
        if (!phone) return { ok: false, reason: "Enter a 10-digit mobile number." };
        const id = phoneId(phone);
        if (get().leads.some((lead) => lead.id === id)) {
          return { ok: false, reason: "This number is already in the book." };
        }
        const lead = stamp({ ...input, phone }, id);
        lead.updatedAt = new Date().toISOString();
        set({ leads: [lead, ...get().leads] });
        return { ok: true, id };
      },
      update: (id, patch) => {
        set({
          leads: get().leads.map((lead) => {
            if (lead.id !== id) return lead;
            const next = { ...lead, ...patch };
            if (patch.phone) {
              const phone = formatPhone(patch.phone);
              if (phone) next.phone = phone;
            }
            if (patch.name) next.name = patch.name.trim();
            if (patch.project !== undefined) next.project = patch.project.trim();
            if (patch.vertical !== undefined) next.vertical = patch.vertical.trim() || "Desk";
            if (patch.requirement !== undefined) next.requirement = patch.requirement.trim();
            if (patch.notes !== undefined) next.notes = patch.notes.trim();
            next.updatedAt = new Date().toISOString();
            next.owner = next.owner?.trim() || OWNER;
            next.territory = next.territory?.trim() || TERRITORY;
            next.tasks = next.tasks ?? [];
            return next;
          }),
        });
      },
      logTask: (id, type) => {
        const due = type === "Follow-up" ? nextDayStamp() : todayStamp();
        const task = { id: `${Date.now()}`, type, due, done: type === "Contacted" };
        set({
          leads: get().leads.map((lead) => {
            if (lead.id !== id) return lead;
            const status =
              type === "Contacted"
                ? lead.status === "Open" || lead.status === "New"
                  ? "Active"
                  : lead.status
                : type === "Follow-up"
                  ? "Follow-up"
                  : "Site Visit";
            return {
              ...lead,
              status,
              followUp: type === "Follow-up" ? due : lead.followUp,
              tasks: [task, ...(lead.tasks ?? [])],
              owner: lead.owner || OWNER,
              territory: lead.territory || TERRITORY,
              updatedAt: new Date().toISOString(),
            };
          }),
        });
      },
      toggleTask: (id, taskId) => {
        set({
          leads: get().leads.map((lead) => {
            if (lead.id !== id) return lead;
            return {
              ...lead,
              tasks: (lead.tasks ?? []).map((task) =>
                task.id === taskId ? { ...task, done: !task.done } : task,
              ),
              updatedAt: new Date().toISOString(),
            };
          }),
        });
      },
      remove: (id) => set({ leads: get().leads.filter((lead) => lead.id !== id) }),
      replaceAll: (leads) => set({ leads }),
      
      runAutomations: () => {
        const today = todayStamp();
        let due = 0;
        let scheduled = 0;
        const leads = get().leads.map((lead) => {
          if (isClosed(lead.status)) return lead;
          const hasOpenFup = (lead.tasks ?? []).some((t) => t.type === "Follow-up" && !t.done);
          const needsFup = !lead.followUp || lead.followUp < today;
          if (needsFup && !hasOpenFup) {
            due++;
            scheduled++;
            const next = nextDayStamp();
            return {
              ...lead,
              followUp: next,
              status: lead.status === "Open" || lead.status === "New" ? "Follow-up" : lead.status,
              tasks: [
                { id: `auto-${Date.now()}-${lead.id}`, type: "Follow-up" as const, due: next, done: false },
                ...(lead.tasks ?? []),
              ],
              updatedAt: new Date().toISOString(),
            };
          }
          if (lead.followUp && lead.followUp <= today) due++;
          return lead;
        });
        set({ leads });
        return { due, scheduled };
      },
      mergeSeed: () => {
        const have = new Set(get().leads.map((lead) => lead.id));
        const extra = seedLeads().filter((lead) => !have.has(lead.id));
        if (extra.length) set({ leads: [...extra, ...get().leads] });
        return extra.length;
      },
    }),
    {
      name: "lead-desk-v3",
      version: 1,
      migrate: (persisted) => {
        const state = persisted as { leads?: Array<Partial<Lead> & Pick<Lead, "id" | "name" | "phone">> };
        return { leads: (state.leads ?? []).map((lead) => normalizeLead(lead)) };
      },
      storage,
      skipHydration: true,
      partialize: (state) => ({ leads: state.leads }),
    },
  ),
);

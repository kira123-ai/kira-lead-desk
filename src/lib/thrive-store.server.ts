import type { Sql } from "./db";
import { z } from "zod";
const field = z.string().trim().min(2).max(100);
const phone = z
  .string()
  .trim()
  .regex(/^(?:\+91[ -]?)?[6-9]\d{9}$/)
  .transform((v) => v.slice(-10));
const contact = { name: field, phone, consent: z.literal("on") };
export const application = z.object({
  ...contact,
  agency: field,
  city: field,
  email: z.string().trim().email().max(254).toLowerCase(),
});
export const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("load") }),
  z.object({ action: z.literal("refer"), ...contact, project: field }),
  z.object({ action: z.literal("review"), id: z.uuid(), status: z.enum(["Approved", "Declined"]) }),
  z.object({
    action: z.literal("update"),
    id: z.uuid(),
    stage: z.enum(["Received", "Contacted", "Visited", "Booked", "Closed"]),
    visit: z.union([z.iso.date(), z.literal("")]),
    amount: z.string().regex(/^\d{1,9}$/),
    payout: z.enum(["Under review", "Due", "Paid"]),
  }),
]);
type Partner = {
  id: string;
  agency: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  status: string;
};
type Referral = {
  id: string;
  partner: string;
  name: string;
  phone: string;
  project: string;
  stage: string;
  visit: string | null;
  amount: number;
  payout: string;
};
export async function apply(sql: Sql, input: unknown) {
  const parsed = application.safeParse(input);
  if (!parsed.success)
    return "Check all fields, including consent and your 10-digit Indian mobile number.";
  const d = parsed.data;
  const rows =
    await sql`insert into thrive_partners(agency,name,email,phone,city) values (${d.agency},${d.name},${d.email},${d.phone},${d.city}) on conflict do nothing returning id`;
  return rows.length
    ? ""
    : "Email or phone already registered. Sign in with your original email to check status.";
}
export async function portal(sql: Sql, userId: string, input: unknown) {
  const d = command.parse(input);
  const [user] = await sql<{
    email: string;
    staff: boolean;
  }>`select lower(u.email) email, exists(select 1 from team_seats s where s.user_id=u.id and lower(s.email)=lower(u.email) and s.role='owner') staff from "user" u where u.id=${userId} and u."emailVerified"`;
  if (!user) throw Error("Verified account required");
  const { staff, email } = user;
  let message = "";
  if (d.action === "review" || d.action === "update") {
    if (!staff) throw Error("Owner required");
    const changed =
      d.action === "review"
        ? await sql`update thrive_partners set status=${d.status}, reviewed_by=${userId},reviewed_at=now() where id=${d.id} and status='Pending' returning id`
        : await sql`update thrive_referrals set stage=${d.stage}, visit=nullif(${d.visit},'')::date, amount=${d.amount}, payout=${d.payout} where id=${d.id} returning id`;
    message = changed.length ? "Saved." : "Record changed or unavailable. Review the latest list.";
  }
  if (d.action === "refer") {
    const added =
      await sql`insert into thrive_referrals(partner,name,phone,project) select id,${d.name},${d.phone},${d.project} from thrive_partners where email=${email} and status='Approved' on conflict do nothing returning id`;
    message = added.length
      ? "Referral received."
      : "Referral already exists or approval is required.";
  }
  const partners =
    await sql<Partner>`select id,agency,name,phone,email,city,status from thrive_partners where ${staff} or email=${email} order by consent_at desc`;
  const approved = partners.some((p) => p.email === email && p.status === "Approved");
  const referrals =
    await sql<Referral>`select r.id,partner,r.name,r.phone,project,stage,visit::text,amount,payout from thrive_referrals r join thrive_partners p on r.partner=p.id where p.status='Approved' and (${staff} or p.email=${email}) order by r.created_at desc`;
  const materials =
    approved || staff
      ? [
          "Buyer brief — Record preferred neighbourhoods, budget, home size and move date. Confirm permission to share contact details before referring.",
          "Visit checklist — Confirm the meeting point, host and arrival time. Ask about availability, payment milestones and handover dates. Record follow-up questions.",
        ]
      : [];
  return { staff, approved, partners, referrals, materials, message };
}

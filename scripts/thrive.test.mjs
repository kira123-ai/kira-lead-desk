import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { apply, portal } from "../src/lib/thrive-store.server.ts";
test("Thrive isolates applications, decisions, referrals and payouts", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create table "user"(id text,email text,"emailVerified" boolean);
create table team_seats(user_id text,email text,role text);
insert into "user" values ('a','a@example.test',true),('b','b@example.test',true),('boss','boss@example.test',true),('fake','a@example.test',false);
insert into team_seats values ('boss','boss@example.test','owner'),('b','b@example.test','viewer');`);
  await db.exec(readFileSync(new URL("../migrations/0007_thrive.sql", import.meta.url), "utf8"));
  const sql = async (strings, ...args) =>
    (
      await db.query(
        strings.reduce((s, v, i) => s + "$" + i + v),
        args,
      )
    ).rows;
  const run = (id, data = { action: "load" }) => portal(sql, id, data);
  const input = {
    agency: "Demo",
    name: "Sample",
    city: "Test City",
    phone: "9000000001",
    email: "A@example.test",
    consent: "on",
    status: "Approved",
  };
  assert.ok(await apply(sql, { ...input, consent: "" }));
  assert.ok(await apply(sql, { ...input, phone: "bad" }));
  assert.equal(await apply(sql, input), "");
  assert.ok(await apply(sql, { ...input, email: "b@example.test", phone: "+919000000001" }));
  assert.ok(await apply(sql, { ...input, email: "a@example.test", phone: "9000000002" }));
  assert.equal(await apply(sql, { ...input, email: "b@example.test", phone: "9000000002" }), "");
  await assert.rejects(run("fake"));
  const pending = await run("a");
  assert.equal(pending.partners.length, 1);
  assert.equal(pending.partners[0].status, "Pending");
  assert.deepEqual(pending.materials, []);
  const refer = { ...input, action: "refer", project: "Sample homes" };
  assert.equal((await run("a", refer)).referrals.length, 0);
  for (const p of (await run("boss")).partners) {
    const decision = { action: "review", id: p.id, status: "Approved" };
    await assert.rejects(run("b", decision));
    await run("boss", decision);
    assert.match((await run("boss", { ...decision, status: "Declined" })).message, /changed/);
  }
  const a = await run("a", refer);
  assert.equal(a.referrals.length, 1);
  assert.ok(a.materials.length);
  const update = {
    action: "update",
    id: a.referrals[0].id,
    stage: "Booked",
    amount: "450",
    visit: "2027-01-12",
    payout: "Due",
  };
  await assert.rejects(run("b", update));
  await assert.rejects(run("a", update));
  await run("boss", update);
  assert.equal((await run("a")).referrals[0].amount, 450);
  assert.deepEqual((await run("b")).referrals, []);
  assert.equal((await run("b", { ...refer, partner: a.partners[0].id })).referrals[0].amount, 0);
  assert.equal((await run("boss")).referrals.length, 2);
});

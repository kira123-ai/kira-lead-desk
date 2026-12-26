import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { register, workspace } from "@/lib/thrive";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { authEnabled, GROK_PROVIDERS, signIn, signOut } from "@/lib/auth/client";
import styleUrl from "./thrive.css?url";

export const Route = createFileRoute("/thrive")({
  component: Thrive,
  head: () => ({
    links: [{ rel: "stylesheet", href: styleUrl }],
    meta: [{ title: "Kira Thrive | Channel partners" }],
  }),
});
type Board = Awaited<ReturnType<typeof workspace>>;
function Thrive() {
  const { user, isPending } = useCurrentUserState();
  return (
    <main className="thrive">
      <header>
        <strong>KIRA / Thrive</strong>
        <a href="#portal">Partner sign in ↗</a>
      </header>
      <section className="intro">
        <small>CHANNEL PARTNER PROGRAMME</small>
        <h1>
          Open doors
          <br />
          for your buyers.
        </h1>
        <p>Introduce a buyer to Kira and follow every step from the first call to your payout.</p>
        <a href="#portal">Become a partner →</a>
      </section>
      <aside>
        {["Track each referral", "Plan site visits", "Check payouts"].map((v, i) => (
          <div key={v}>
            <small>0{i + 1}</small>
            <h3>{v}</h3>
            {
              [
                "See when our team contacts your buyer.",
                "Find confirmed dates alongside buyer details.",
                "View the amount and payment status for each booking.",
              ][i]
            }
          </div>
        ))}
      </aside>
      <section id="portal">
        {isPending ? (
          "Checking session…"
        ) : user && !user.isDevFallback ? (
          <BoardView key={user.id} email={user.primaryEmail ?? ""} />
        ) : (
          <>
            <Application />
            <article>
              <h2>Already applied?</h2>
              <p>
                Use the same verified email to see your status. CRM owners can review applications
                here.
              </p>
              {authEnabled ? (
                GROK_PROVIDERS.map((p) => (
                  <button
                    key={p.providerId}
                    onClick={() => void signIn(p.providerId, { callbackURL: "/thrive#portal" })}
                  >
                    Continue with {p.label}
                  </button>
                ))
              ) : (
                <p>Sign-in is disabled in this environment.</p>
              )}
            </article>
          </>
        )}
      </section>
    </main>
  );
}
function Contact() {
  return (
    <>
      <label>
        Full name
        <input required name="name" minLength={2} maxLength={100} />
      </label>
      <label>
        Mobile number
        <input
          required
          type="tel"
          name="phone"
          placeholder="9876543210"
          pattern="(?:[+]91 ?)?[6-9][0-9]{9}"
        />
      </label>
    </>
  );
}
function values(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form)) as Record<string, string>;
}
function Application() {
  const [message, set] = useState(""),
    [busy, wait] = useState(false),
    [done, finish] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    wait(true);
    try {
      const error = await register({ data: values(e.currentTarget) });
      set(error);
      finish(!error);
    } catch {
      set("Unable to confirm submission. Please retry.");
    } finally {
      wait(false);
    }
  }
  return (
    <article>
      <h2>Partner application</h2>
      {done ? (
        <p role="status">
          Application received. Your review is pending. Sign in below to follow your application.
        </p>
      ) : (
        <form onSubmit={submit}>
          <label>
            Agency
            <input name="agency" required minLength={2} maxLength={100} />
          </label>
          <Contact />
          <label>
            Email for sign-in
            <input name="email" required type="email" maxLength={254} />
          </label>
          <label>
            City
            <input name="city" required minLength={2} maxLength={100} />
          </label>
          <label>
            <input type="checkbox" name="consent" required /> I agree that Kira may store my details
            and contact me about this application.
          </label>
          <button disabled={busy}>{busy ? "Submitting…" : "Submit application"}</button>
          <span role="alert">{message}</span>
        </form>
      )}
    </article>
  );
}
function BoardView({ email }: { email: string }) {
  const [board, set] = useState<Board>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function run(data: Record<string, string>, form?: HTMLFormElement) {
    wait(true);
    fail("");
    try {
      const next = await workspace({ data });
      set(next);
      if (next.message === "Referral received.") form?.reset();
    } catch {
      fail(
        "Could not confirm access or save changes. Check your verified email and connection, then refresh.",
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run({ action: "load" });
  }, []);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void run(values(e.currentTarget), e.currentTarget);
  }
  return (
    <>
      <h2>{board?.staff ? "Partner administration" : "Partner workspace"}</h2>
      {email} · <a href="/">Lead Desk</a>{" "}
      <button onClick={() => void signOut("/thrive")}>Sign out</button>
      <fieldset disabled={busy}>
        <button onClick={() => void run({ action: "load" })}>
          {busy ? "Loading…" : "Refresh"}
        </button>
        <p role="status" className="notice">
          {error || board?.message}
        </p>
        {board && (
          <>
            {!board.staff && !board.partners.length && <Application />}
            {board.staff && !board.partners.length && <p>No applications yet.</p>}
            {board.partners.map((p) => (
              <article key={p.id}>
                <h3>
                  {p.agency} · {p.status}
                </h3>
                {p.name} · {p.city} · {p.email} · {p.phone}
                {board.staff && p.status === "Pending" && (
                  <div>
                    {["Approved", "Declined"].map((status) => (
                      <button
                        key={status}
                        onClick={() => void run({ action: "review", id: p.id, status })}
                      >
                        {status.slice(0, -1)}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}
            {board.approved && (
              <article>
                <h3>Refer a buyer</h3>
                <form onSubmit={submit}>
                  <input type="hidden" name="action" value="refer" />
                  <Contact />
                  <label>
                    Project
                    <input name="project" required minLength={2} maxLength={100} />
                  </label>
                  <label>
                    <input type="checkbox" name="consent" required /> The buyer agreed to contact
                    from Kira.
                  </label>
                  <button>Send referral</button>
                </form>
              </article>
            )}
            {(board.approved || board.staff) && (
              <>
                <h2>Referrals</h2>
                {!board.referrals.length && <p>No buyers referred yet.</p>}
                {board.referrals.map((r) => (
                  <article key={JSON.stringify(r)}>
                    <h3>
                      {r.name} · {r.project}
                    </h3>
                    {r.phone} · {board.partners.find((p) => p.id === r.partner)?.agency}
                    {board.staff ? (
                      <form onSubmit={submit}>
                        <input type="hidden" name="action" value="update" />
                        <input type="hidden" name="id" value={r.id} />
                        <label>
                          Status
                          <select name="stage" defaultValue={r.stage}>
                            {["Received", "Contacted", "Visited", "Booked", "Closed"].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Site visit
                          <input type="date" name="visit" defaultValue={r.visit ?? ""} />
                        </label>
                        <label>
                          Amount (₹)
                          <input
                            type="number"
                            required
                            name="amount"
                            min="0"
                            max="999999999"
                            defaultValue={r.amount}
                          />
                        </label>
                        <label>
                          Payout
                          <select name="payout" defaultValue={r.payout}>
                            {["Under review", "Due", "Paid"].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                        <button>Save changes</button>
                      </form>
                    ) : (
                      <p>
                        {r.stage} · Site visit {r.visit || "not scheduled"} · Payout ₹
                        {r.amount.toLocaleString("en-IN")} ({r.payout})
                      </p>
                    )}
                  </article>
                ))}
                <h2>Partner materials</h2>
                {board.materials.map((m) => (
                  <article key={m}>{m}</article>
                ))}
              </>
            )}
          </>
        )}
      </fieldset>
    </>
  );
}

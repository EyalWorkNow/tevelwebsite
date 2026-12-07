"use client";
import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import { ROLE_HE } from "./labels";
import { StatusPill, type AccountBusiness } from "./Accounts";
import type { Meta } from "./AdminApp";
import BusinessPicker from "./BusinessPicker";
import Confirm, { type ConfirmRequest } from "./Confirm";
import { createPasskey } from "./passkey";

export function AdminSettings({ meta, onOpen }: { meta: Meta; onOpen: (userId: string, businessId: string) => void }) {
  return <>
    <section className="adm-card" aria-label="הגדרות פלטפורמה">
      <h2 className="adm-h2">הגדרות פלטפורמה</h2>
      <dl className="adm-kv">
        <dt>חשבון ניהול</dt><dd><bdi>{meta.adminEmail}</bdi></dd>
        <dt>שירות כניסה</dt><dd>{meta.authMode === "supabase" ? "Supabase" : "כניסה מקומית"}</dd>
        <dt>יצירת משתמשים</dt><dd>{meta.authMode === "local" || meta.supabaseAdminConfigured ? "זמינה" : "טרם הוגדרה בשרת"}</dd>
        <dt>כניסה עם Apple ו־Google</dt><dd>{meta.externalSignInEnabled === false ? "כבויה" : "פעילה"}</dd>
        <dt>הרשמה עצמאית</dt><dd>{meta.selfSignup ? "פעילה" : "כבויה"}</dd>
      </dl>
    </section>
    <Passkeys />
    <BusinessPicker heading="הגדרות עסק" description="בחרו עסק לפתיחת הכרטיס שבו עורכים פרטי עסק, סטטוס ומנוי."
      selectedId={undefined} onClear={() => {}} onSelect={(business, account) => onOpen(account.userId, business.businessId)} />
  </>;
}

interface Passkey { id: string; name: string; createdAt: string; lastUsedAt: string | null }

function Passkeys() {
  const [keys, setKeys] = useState<Passkey[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  useEffect(() => {
    api<{ passkeys: Passkey[] }>("/passkeys").then(
      ({ passkeys }) => setKeys(passkeys),
      (e: unknown) => setError(e instanceof ApiError ? e.message : "טעינת מפתחות הגישה נכשלה."),
    );
  }, [revision]);
  const add = async () => {
    setBusy(true); setError("");
    try {
      const { options } = await api<{ options: Record<string, unknown> }>("/passkeys/options", { body: {} });
      await api("/passkeys", { body: { name: name.trim() || "מפתח גישה", response: await createPasskey(options) } });
      setName(""); setRevision((v) => v + 1);
    } catch (e) { setError(e instanceof ApiError ? e.message : "ההוספה בוטלה או נכשלה."); }
    finally { setBusy(false); }
  };
  const remove = (k: Passkey) => setConfirm({
    title: "הסרת מפתח גישה",
    text: keys?.length === 1 ? `${k.name} הוא המפתח האחרון. אחרי ההסרה הכניסה תהיה בקוד במייל בלבד.` : `להסיר את ${k.name}?`,
    confirmLabel: "הסרה", danger: true,
    run: async () => { await api(`/passkeys/${k.id}/remove`, { body: {} }); setRevision((v) => v + 1); },
  });
  return <section className="adm-card" aria-labelledby="adm-pk-title">
    <h2 className="adm-h2" id="adm-pk-title">מפתחות גישה (passkey)</h2>
    <p className="adm-sub">אחרי הוספת מפתח, כניסה לניהול דורשת גם אותו ולא רק קוד במייל. מומלץ להוסיף שניים, למקרה שמכשיר אובד.</p>
    {error && <p className="adm-error" role="alert">{error}</p>}
    {keys && <ul className="adm-list">
      {keys.map((k) => <li key={k.id}><bdi>{k.name}</bdi> <span className="adm-muted">· נוסף {new Date(k.createdAt).toLocaleDateString("he-IL")}</span>
        <button type="button" className="adm-btn-ghost" onClick={() => remove(k)}>הסרה</button></li>)}
    </ul>}
    <div className="adm-row">
      <input className="adm-input" placeholder="שם המכשיר" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      <button type="button" className="adm-btn" disabled={busy} onClick={() => void add()}>הוספת מפתח</button>
    </div>
    {confirm && <Confirm request={confirm} onClose={() => setConfirm(null)} />}
  </section>;
}

interface Member {
  userId: string;
  email: string;
  displayName: string | null;
  role: string;
  status: string;
  revokedAt: string | null;
  managed: boolean;
  officeName: string | null;
  isOfficeManager: boolean;
}

const CHANGEABLE = ["ADMIN", "ACCOUNTANT", "ACCOUNTANT_REP", "EMPLOYEE", "READ_ONLY", "CASHIER"];
const MANAGED = ["EMPLOYEE", "CASHIER"];

function Members({ business, onOpen }: { business: AccountBusiness; onOpen: (userId: string) => void }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const id = business.businessId;
  useEffect(() => {
    let current = true;
    api<{ members: Member[] }>(`/businesses/${id}/members`).then(
      ({ members }) => { if (current) { setMembers(members); setError(""); } },
      (error: unknown) => { if (current) setError(error instanceof ApiError ? error.message : "טעינת ההרשאות נכשלה."); },
    );
    return () => { current = false; };
  }, [id, revision]);
  const reload = () => setRevision((value) => value + 1);
  const name = (m: Member) => m.displayName ?? m.email;

  const changeRole = (m: Member, role: string) => setConfirm({
    title: "שינוי תפקיד", text: `${name(m)}: ${ROLE_HE[m.role] ?? m.role} ← ${ROLE_HE[role] ?? role}. ההרשאות הנוספות שניתנו לו יאופסו.`,
    confirmLabel: "שינוי תפקיד", withReason: true,
    run: async (reason) => { await api(`${"/businesses/" + id}/members/${m.userId}/role`, { body: { role, reason } }); reload(); },
  });
  const setAccess = (m: Member, revoke: boolean) => setConfirm({
    title: revoke ? "חסימת גישה" : "שחזור גישה", text: revoke ? `${name(m)} לא יוכל להיכנס לעסק. אפשר לשחזר.` : `${name(m)} יחזור לתפקיד ${ROLE_HE[m.role] ?? m.role}.`,
    confirmLabel: revoke ? "חסימה" : "שחזור", withReason: true, danger: revoke,
    run: async (reason) => { await api(`/businesses/${id}/members/${m.userId}/${revoke ? "revoke" : "restore"}`, { body: { reason } }); reload(); },
  });
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState("EMPLOYEE");
  const add = (address: string) => setConfirm({
    title: "הוספת משתמש לעסק", text: `${address} יקבל גישה לעסק בתפקיד ${ROLE_HE[newRole] ?? newRole}.`,
    confirmLabel: "הוספה", withReason: true,
    run: async (reason) => { await api(`/businesses/${id}/members`, { body: { email: address, role: newRole, reason } }); setNewEmail(""); reload(); },
  });
  const setOffice = (m: Member) => {
    const office = window.prompt("שם המשרד", m.officeName ?? "");
    if (office === null || office.trim() === "") return;
    setConfirm({
      title: "מנהל משרד", text: `${name(m)} במשרד "${office.trim()}": ${m.isOfficeManager ? "להסיר" : "לסמן"} כמנהל משרד.`,
      confirmLabel: "אישור",
      run: async () => { await api(`/users/${m.userId}/accountant-office`, { body: { officeName: office.trim(), isOfficeManager: !m.isOfficeManager } }); reload(); },
    });
  };

  return <section className="adm-card">
    <h2 className="adm-h2">{business.tradingName ?? business.legalName}</h2>
    {error && <p className="adm-error" role="alert">{error} <button type="button" className="adm-btn-ghost"
      onClick={reload}>ניסיון נוסף</button></p>}
    {!error && members === null && <p className="adm-muted" role="status">טוען משתמשים ותפקידים…</p>}
    {members?.length === 0 && <p className="adm-muted">אין חשבונות משויכים.</p>}
    {members && members.length > 0 && <div className="adm-table-wrap">
      <table className="adm-table">
        <thead><tr><th>משתמש</th><th>דוא״ל</th><th>תפקיד בעסק</th><th>סטטוס</th><th>פעולות</th></tr></thead>
        <tbody>{members.map((m) => {
          const options = m.managed ? MANAGED : CHANGEABLE;
          const accountant = m.role === "ACCOUNTANT" || m.role === "ACCOUNTANT_REP";
          return <tr key={m.userId} style={m.revokedAt ? { opacity: 0.6 } : undefined}>
            <td>{m.displayName ?? "—"}{m.managed && <span className="adm-muted"> · כניסה שנפתחה ע״י המעסיק</span>}
              {m.isOfficeManager && <span className="adm-muted"> · מנהל משרד {m.officeName}</span>}</td>
            <td><bdi>{m.email}</bdi></td>
            <td>{m.role === "OWNER" ? ROLE_HE.OWNER :
              <select className="adm-input" aria-label={`תפקיד של ${name(m)}`} value={m.role} disabled={m.revokedAt !== null}
                onChange={(e) => e.target.value !== m.role && changeRole(m, e.target.value)}>
                {!options.includes(m.role) && <option value={m.role}>{ROLE_HE[m.role] ?? m.role}</option>}
                {options.map((r) => <option key={r} value={r}>{ROLE_HE[r] ?? r}</option>)}
              </select>}</td>
            <td>{m.revokedAt ? "גישה חסומה" : <StatusPill status={m.status} kind="user" />}</td>
            <td className="adm-row">
              <button type="button" className="adm-btn-ghost" onClick={() => onOpen(m.userId)}>פתיחת חשבון</button>
              {accountant && !m.revokedAt && <button type="button" className="adm-btn-ghost" onClick={() => setOffice(m)}>{m.isOfficeManager ? "הסרת מנהל משרד" : "סימון כמנהל משרד"}</button>}
              {m.role !== "OWNER" && <button type="button" className="adm-btn-ghost" onClick={() => setAccess(m, !m.revokedAt)}>{m.revokedAt ? "שחזור גישה" : "חסימת גישה"}</button>}
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    <form className="adm-row" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); add(newEmail.trim()); }}>
      <input className="adm-input" dir="ltr" type="email" required aria-label="מייל של משתמש קיים" placeholder="מייל של משתמש קיים"
        value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
      <select className="adm-select" aria-label="תפקיד" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
        {CHANGEABLE.map((r) => <option key={r} value={r}>{ROLE_HE[r] ?? r}</option>)}
      </select>
      <button className="adm-btn">הוספה לעסק</button>
    </form>
    {confirm && <Confirm request={confirm} onClose={() => setConfirm(null)} />}
  </section>;
}

interface StaffBody { owners: string[]; staff: { email: string; displayName: string | null; revokedAt: string | null }[]; canManage: boolean }

function Staff() {
  const [data, setData] = useState<StaffBody | null>(null);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const load = () => api<StaffBody>("/staff").then(setData, (e: unknown) => setError(e instanceof ApiError ? e.message : "טעינה נכשלה"));
  useEffect(() => { void load(); }, []);
  const save = (address: string, displayName: string, active: boolean) => setConfirm({
    title: active ? "הוספת איש תבל" : "הסרת איש תבל",
    text: active ? `${address} יוכל להיכנס לקונסולה (עם קוד במייל).` : `${address} יאבד גישה לקונסולה מיד.`,
    confirmLabel: active ? "הוספה" : "הסרה", danger: !active,
    run: async () => { await api("/staff", { body: { email: address, displayName, active } }); setEmail(""); setName(""); await load(); },
  });
  return <section className="adm-card" aria-labelledby="adm-staff-title">
    <h2 className="adm-h2" id="adm-staff-title">אנשי תבל</h2>
    <p className="adm-sub">מי יכול להיכנס לקונסולה הזאת. הבעלים (מוגדרים בשרת) אינם ניתנים להסרה מכאן.</p>
    {error && <p className="adm-error" role="alert">{error}</p>}
    {data && <>
      <ul className="adm-list">
        {data.owners.map((o) => <li key={o}><bdi>{o}</bdi> <span className="adm-muted">· בעלים</span></li>)}
        {data.staff.filter((x) => !x.revokedAt).map((x) => <li key={x.email}>
          <bdi>{x.email}</bdi> {x.displayName && <span className="adm-muted">· {x.displayName}</span>}
          {data.canManage && <button type="button" className="adm-btn-ghost" onClick={() => save(x.email, x.displayName ?? "", false)}>הסרה</button>}
        </li>)}
      </ul>
      {data.canManage ? <div className="adm-row">
        <input className="adm-input" dir="ltr" type="email" placeholder="מייל" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="adm-input" placeholder="שם (לא חובה)" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="adm-btn" disabled={!email.includes("@")} onClick={() => save(email.trim(), name.trim(), true)}>הוספה</button>
      </div> : <p className="adm-muted">רק הבעלים יכולים להוסיף או להסיר אנשי תבל.</p>}
    </>}
    {confirm && <Confirm request={confirm} onClose={() => setConfirm(null)} />}
  </section>;
}

export function AdminAccess({ onOpen }: { onOpen: (userId: string) => void }) {
  const [business, setBusiness] = useState<AccountBusiness | null>(null);
  return <>
    <BusinessPicker heading="גישה לעסקים" description="בחרו עסק כדי לראות את המשתמשים שלו, לשנות תפקידים, לחסום ולשחזר גישה."
      selectedId={business?.businessId} onClear={() => setBusiness(null)} onSelect={setBusiness} />
    {business && <Members key={business.businessId} business={business} onOpen={onOpen} />}
    <Staff />
  </>;
}

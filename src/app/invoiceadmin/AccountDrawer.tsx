"use client";
import CreateUser from "./CreateUser";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { Meta } from "./AdminApp";
import { PlanPill, StatusPill } from "./Accounts";
import { AuditTable, type AuditRow } from "./AuditLog";
import Confirm, { type ConfirmRequest } from "./Confirm";
import { UserNotificationsPanel, type AudiencePick } from "./Notifications";
import { strongPassword } from "./CreateUser";
import FeaturePicker, { type FeatureChoice } from "./FeaturePicker";
import { BUSINESS_TYPE_HE, PLAN_HE, PROVIDER_HE, ROLE_HE, SUB_STATUS_HE, fmtDate, fmtDateTime } from "./labels";

interface Profile {
  legalName: string; tradingName: string | null; businessType: string; taxId: string | null;
  address: { street: string; number: string; city: string; postalCode: string | null } | null;
  phone: string | null; email: string | null; website: string | null; vatReporting: string | null;
  withholdingFileNumber: string | null; section46ApprovalNumber: string | null; identityLocked: boolean;
}
interface Subscription {
  planCode: string; status: string; periodEnd: string | null; cancelAtPeriodEnd: boolean;
  billingProvider: string; renewalEnabled: boolean; compNote: string | null; active: boolean;
}
interface Business {
  businessId: string; role: string; status: string; createdAt: string; profile: Profile; subscription: Subscription | null;
  usage: { finalizedDocuments: number; finalizedDocumentsLast30Days: number; lastDocumentAt: string | null; invoicesThisMonth: number; customers: number; members: number };
}
interface UserDetail {
  user: {
    userId: string; email: string; displayName: string | null; status: string; isDemo: boolean; createdAt: string;
    hasPassword: boolean; lastActiveAt: string | null; identities: Record<string, boolean>;
    mfa: { totp: boolean; email: boolean; passkeys: number };
    sessions: { id: string; createdAt: string; lastUsedAt: string; ip: string | null; userAgent: string | null }[];
    devices: { id: string; label: string; createdAt: string; expiresAt: string | null }[];
  };
  businesses: Business[];
  audit: AuditRow[];
  /** Second factors (server ≥ admin-mfa-reset); absent on an older API. */
  mfa?: {
    email: boolean; totp: boolean; recoveryCodesRemaining: number; exempt: boolean;
    passkeys: { deviceName: string | null; createdAt: string; lastUsedAt: string | null }[];
  };
}

const IDENTITY_HE: Record<string, string> = { apple: "Apple", google: "Google", supabase: "סיסמה" };
const msg = (e: unknown) => (e instanceof ApiError ? e.message : "שגיאה");

export default function AccountDrawer({ meta, userId, focusBusinessId, onClose, onNotify }: { meta: Meta; userId: string; focusBusinessId?: string; onClose: () => void; onNotify: (a: AudiencePick) => void }) {
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [flash, setFlash] = useState("");

  const load = useCallback(() => {
    api<UserDetail>(`/users/${userId}`).then((d) => { setDetail(d); setError(""); }).catch((e) => setError(msg(e)));
  }, [userId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && confirm === null) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, confirm]);

  const done = (text: string) => { setFlash(text); load(); };
  const u = detail?.user;

  return (
    <div className="adm-drawer-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="adm-drawer" role="dialog" aria-modal="true" aria-label="פרטי חשבון">
        <div className="adm-drawer-head">
          <div>
            <p className="adm-eyebrow">חשבון</p>
            <h2 className="adm-h1" style={{ fontSize: 26 }}>{u?.displayName ?? u?.email ?? "…"}</h2>
            {u && <div className="adm-row"><span className="adm-mono adm-muted">{u.email}</span><StatusPill status={u.status} kind="user" />{u.isDemo && <span className="adm-pill adm-pill-warn">דמו</span>}</div>}
          </div>
          <div className="adm-row">
            {u && <button className="adm-btn" disabled={u.status !== "ACTIVE"} data-testid="drawer-notify"
              onClick={() => onNotify({ type: "USER", value: u.userId, label: `${u.displayName ?? u.email} (${u.email})` })}>🔔 שלח התראה</button>}
            <button className="adm-btn-ghost" onClick={onClose} aria-label="סגירה">סגירה</button>
          </div>
        </div>
        {error && <p className="adm-error" role="alert">{error}</p>}
        {flash && <p className="adm-ok" role="status">{flash}</p>}
        {u && detail && (
          <>
            <UserCard detail={detail} meta={meta} setConfirm={setConfirm} done={done} />
            {detail.businesses.filter((business) => !focusBusinessId || business.businessId === focusBusinessId).map((b) => <BusinessCard key={b.businessId} b={b} meta={meta} setConfirm={setConfirm} done={done} />)}
            <AddBusiness userId={u.userId} meta={meta} done={done} disabled={u.status !== "ACTIVE"} />
            <UserNotificationsPanel userId={u.userId} onSend={() => onNotify({ type: "USER", value: u.userId, label: `${u.displayName ?? u.email} (${u.email})` })} />
            <section className="adm-card">
              <h3 className="adm-h3">פעולות אחרונות על המשתמש והעסקים שלו</h3>
              <AuditTable rows={detail.audit} />
            </section>
          </>
        )}
      </aside>
      {confirm && <Confirm request={confirm} onClose={() => setConfirm(null)} />}
    </div>
  );
}

function UserCard({ detail, meta, setConfirm, done }: { detail: UserDetail; meta: Meta; setConfirm: (c: ConfirmRequest) => void; done: (t: string) => void }) {
  const u = detail.user;
  const [name, setName] = useState(u.displayName ?? "");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState(u.email);
  const [error, setError] = useState("");
  const ownsDocuments = detail.businesses.some((b) => b.role === "OWNER" && b.usage.finalizedDocuments > 0);
  const suspended = u.status !== "ACTIVE";
  const f = detail.mfa;
  const passkeyCount = f ? f.passkeys.length : u.mfa.passkeys;
  const hasFactors = f ? f.email || f.totp || f.passkeys.length > 0 || f.recoveryCodesRemaining > 0 : u.mfa.email || u.mfa.totp || u.mfa.passkeys > 0;
  const mfaSummary = [
    (f ? f.email : u.mfa.email) && "קוד במייל",
    (f ? f.totp : u.mfa.totp) && "אפליקציית אימות",
    passkeyCount > 0 && (passkeyCount === 1 ? "מפתח גישה אחד" : `${passkeyCount} מפתחות גישה`),
    f && f.recoveryCodesRemaining > 0 && `${f.recoveryCodesRemaining} קודי שחזור`,
  ].filter(Boolean).join(", ") || "אין";
  const saveName = async () => {
    setError("");
    try { await api(`/users/${u.userId}`, { method: "PATCH", body: { displayName: name } }); done("השם עודכן"); }
    catch (e) { setError(msg(e)); }
  };
  const identities = Object.entries(u.identities).filter(([, v]) => v).map(([k]) => IDENTITY_HE[k] ?? k);
  // No e-mail + password yet (today: Apple/Google-only accounts): "set password" CREATES the login.
  const needsCredentials = meta.authMode === "supabase" ? !u.identities.supabase : !u.hasPassword;
  return (
    <section className="adm-card">
      <h3 className="adm-h3">מי הוא</h3>
      <dl className="adm-kv">
        <dt>נוצר</dt><dd className="adm-mono">{fmtDateTime(u.createdAt)}</dd>
        <dt>פעילות אחרונה</dt><dd className="adm-mono">{fmtDateTime(u.lastActiveAt)}</dd>
        <dt>כניסה דרך</dt><dd>{[...identities, ...(u.hasPassword ? ["סיסמה מקומית"] : [])].join(", ") || "—"}</dd>
        <dt>אימות דו-שלבי</dt><dd>{mfaSummary}{detail.mfa?.exempt && <> · <span className="adm-pill">חשבון הדגמה (פטור)</span></>}</dd>
        <dt>חיבורים פעילים</dt><dd>{u.sessions.length} בדפדפן, {u.devices.length} מכשירים</dd>
        <dt>עסקים</dt><dd>{detail.businesses.map((b) => `${b.profile.tradingName ?? b.profile.legalName} (${ROLE_HE[b.role] ?? b.role})`).join(", ") || "—"}</dd>
      </dl>
      <hr className="adm-sep" />
      <h3 className="adm-h3">פרטים</h3>
      <div className="adm-grid">
        <label className="adm-field"><span>שם מלא</span>
          <div className="adm-row" style={{ flexWrap: "nowrap" }}>
            <input className="adm-input" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="adm-btn-ghost" disabled={name.trim().length < 2 || name === (u.displayName ?? "")} onClick={saveName}>שמירה</button>
          </div>
        </label>
        <label className="adm-field"><span>מייל כניסה</span>
          <div className="adm-row" style={{ flexWrap: "nowrap" }}>
            <input className="adm-input" dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={u.email.endsWith(".invalid")} />
            <button className="adm-btn-ghost" disabled={!email.includes("@") || email.trim().toLowerCase() === u.email.toLowerCase()} onClick={() => setConfirm({
              title: "שינוי מייל הכניסה", text: `הכניסה תעבור מ-${u.email} אל ${email.trim()}. הכתובת החדשה לא מאומתת מראש, אז בדקו שוב את האיות. כל החיבורים ינותקו, ושתי הכתובות יקבלו הודעה.`,
              confirmLabel: "שינוי", withReason: true, danger: true, typeToConfirm: email.trim(),
              run: async (reason) => { await api(`/users/${u.userId}/email`, { body: { email: email.trim(), reason } }); done("מייל הכניסה עודכן"); },
            })}>שינוי</button>
          </div>
        </label>
      </div>
      <hr className="adm-sep" />
      <h3 className="adm-h3">כניסה וסיסמה</h3>
      <p className="adm-muted">סיסמה, ניתוק מכשירים ואימות דו-שלבי. שום נתון לא נמחק.</p>
      <div className="adm-grid">
        <label className="adm-field"><span>סיסמה חדשה</span>
          <div className="adm-row" style={{ flexWrap: "nowrap" }}>
            <input className="adm-input adm-mono" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="12 תווים לפחות" />
            <button className="adm-btn-ghost" onClick={() => setPassword(strongPassword())}>יצירה</button>
          </div>
        </label>
      </div>
      {error && <p className="adm-error" role="alert">{error}</p>}
      <div className="adm-row" style={{ marginTop: 14 }}>
        <button className="adm-btn-ghost" disabled={suspended || password.length < 12} onClick={() => setConfirm(needsCredentials ? {
          title: "יצירת סיסמה לכניסה", text: `למשתמש עוד אין כניסה עם מייל וסיסמה. תיווצר לו כניסה עם ${u.email} והסיסמה שבשדה, כך שיוכל להיכנס גם כשהכניסה עם Apple/Google תכובה. כל החיבורים והמכשירים שלו ינותקו — מסרו לו את הסיסמה בערוץ בטוח.`, confirmLabel: "יצירה", danger: true,
          run: async () => { await api(`/users/${u.userId}/password`, { body: { mode: "set", password } }); setPassword(""); done("נוצרה כניסה עם מייל וסיסמה"); },
        } : {
          title: "קביעת סיסמה", text: "הסיסמה תוחלף וכל החיבורים והמכשירים של המשתמש ינותקו. מסרו לו את הסיסמה בערוץ בטוח.", confirmLabel: "קביעה", danger: true,
          run: async () => { await api(`/users/${u.userId}/password`, { body: { mode: "set", password } }); setPassword(""); done("הסיסמה הוחלפה"); },
        })}>{needsCredentials ? "יצירת סיסמה לכניסה" : "קביעת סיסמה"}</button>
        <button className="adm-btn-ghost" disabled={suspended || (needsCredentials && meta.authMode === "supabase")} title={needsCredentials && meta.authMode === "supabase" ? "אין למשתמש עדיין כניסה עם סיסמה — צרו לו סיסמה קודם" : undefined} onClick={() => setConfirm({
          title: "שליחת קישור איפוס", text: `יישלח מייל איפוס סיסמה אל ${u.email}${meta.authMode === "supabase" ? " (דרך Supabase)" : ""}.`, confirmLabel: "שליחה",
          run: async () => { await api(`/users/${u.userId}/password`, { body: { mode: "link" } }); done("קישור איפוס נשלח"); },
        })}>שליחת קישור איפוס</button>
        <button className="adm-btn-ghost" onClick={() => setConfirm({
          title: "ניתוק כל החיבורים", text: "כל החיבורים בדפדפן ובאפליקציה ינותקו. המשתמש יוכל להתחבר שוב.", confirmLabel: "ניתוק", danger: true,
          run: async () => { await api(`/users/${u.userId}/revoke-sessions`, { body: {} }); done("החיבורים נותקו"); },
        })}>ניתוק חיבורים</button>
        <button className="adm-btn-danger" disabled={!hasFactors} title={hasFactors ? undefined : "למשתמש אין אימות דו-שלבי"} onClick={() => setConfirm({
          title: "איפוס אימות דו-שלבי",
          text: `כל אמצעי האימות הדו-שלבי של ${u.email} יימחקו: ${mfaSummary}. כל החיבורים בדפדפן ובאפליקציה ינותקו, והמשתמש יצטרך להתחבר מחדש ולהגדיר אימות דו-שלבי מחדש${f?.exempt ? " (חשבון ההדגמה פטור — הוא ייכנס בלי אימות דו-שלבי)" : ""}. השתמשו בזה רק אחרי שווידאתם שזה באמת בעל החשבון — איפוס מסיר את ההגנה מפני גניבת סיסמה.`,
          confirmLabel: "איפוס", withReason: true, danger: true, typeToConfirm: u.email,
          run: async (reason) => { await api(`/users/${u.userId}/mfa/reset`, { body: { confirmEmail: u.email, reason } }); done("האימות הדו-שלבי אופס והחיבורים נותקו"); },
        })}>איפוס אימות דו-שלבי</button>
      </div>
      <div className="adm-danger-zone">
        <h3 className="adm-h3">השהיה ומחיקה</h3>
        <p className="adm-muted"><strong>הקפאה</strong> חוסמת כניסה ואפשר לבטל אותה. <strong>מחיקה</strong> היא לצמיתות.</p>
        {ownsDocuments && <p className="adm-muted">המחיקה חסומה: בעסק שבבעלות המשתמש הופקו מסמכים, וחובה לשמור אותם. אפשר להקפיא.</p>}
        <div className="adm-row">
        {suspended ? (
          <button className="adm-btn" onClick={() => setConfirm({
            title: "הפעלת המשתמש", text: "המשתמש יוכל להתחבר שוב.", confirmLabel: "הפעלה", withReason: true,
            run: async (reason) => { await api(`/users/${u.userId}/reactivate`, { body: { reason } }); done("המשתמש הופעל"); },
          })}>הפעלת משתמש</button>
        ) : (
          <button className="adm-btn-danger" onClick={() => setConfirm({
            title: "הקפאת המשתמש", text: "הכניסה תיחסם בכל הדרכים וכל החיבורים ינותקו. שום נתון לא נמחק, ואפשר להפעיל שוב בכל עת.", confirmLabel: "השהיה", withReason: true, danger: true,
            run: async (reason) => { await api(`/users/${u.userId}/suspend`, { body: { reason } }); done("המשתמש הושהה"); },
          })}>הקפאת משתמש</button>
        )}
        <button className="adm-btn-danger" disabled={ownsDocuments} onClick={() => setConfirm({
          title: "מחיקת משתמש", text: `החשבון ${u.email} יימחק לצמיתות: הכניסה תיחסם, הפרטים יוסרו והעסק שבבעלותו ייסגר. אי אפשר לשחזר. מחיקה אפשרית רק אם אין מסמכים שהופקו.`,
          confirmLabel: "מחיקה", withReason: true, danger: true, typeToConfirm: u.email,
          run: async (reason) => { await api(`/users/${u.userId}/delete`, { body: { confirmEmail: u.email, reason } }); done("המשתמש נמחק"); },
        })}>מחיקת משתמש</button>
        </div>
      </div>
    </section>
  );
}

/** Live editor of the features a business may use: Save → the API refuses/permits at once, the apps follow within seconds. */
function FeaturesCard({ businessId, meta, done }: { businessId: string; meta: Meta; done: (t: string) => void }) {
  const [saved, setSaved] = useState<FeatureChoice | null>(null);
  const [value, setValue] = useState<FeatureChoice | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ profile: string; overrides: Record<string, boolean> }>(`/businesses/${businessId}/features`)
      .then((r) => { const v = { profile: r.profile, overrides: r.overrides }; setSaved(v); setValue(v); })
      .catch((e) => setError(msg(e)));
  }, [businessId]);
  if (value === null) return error ? <p className="adm-error" role="alert">{error}</p> : <p className="adm-muted">טוען יכולות…</p>;
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  const save = async () => {
    setError("");
    try { await api(`/businesses/${businessId}/features`, { method: "PUT", body: value }); setSaved(value); done("היכולות עודכנו, הלקוח יראה את השינוי תוך שניות"); }
    catch (e) { setError(msg(e)); }
  };
  return (
    <>
      <hr className="adm-sep" />
      <h3 className="adm-h3">יכולות פתוחות ללקוח</h3>
      <FeaturePicker meta={meta} value={value} onChange={setValue} />
      {error && <p className="adm-error" role="alert">{error}</p>}
      <div className="adm-row" style={{ marginTop: 12 }}><button className="adm-btn" onClick={save} disabled={!dirty}>שמירת יכולות</button></div>
    </>
  );
}

function BusinessCard({ b, meta, setConfirm, done }: { b: Business; meta: Meta; setConfirm: (c: ConfirmRequest) => void; done: (t: string) => void }) {
  const p = b.profile;
  const initial = {
    legalName: p.legalName, tradingName: p.tradingName ?? "", businessType: p.businessType, taxId: p.taxId ?? "",
    phone: p.phone ?? "", email: p.email ?? "", website: p.website ?? "", vatReporting: p.vatReporting ?? "",
    street: p.address?.street ?? "", number: p.address?.number ?? "", city: p.address?.city ?? "", postalCode: p.address?.postalCode ?? "",
  };
  const [f, setF] = useState(initial);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState(b.subscription?.active ? b.subscription.planCode : "GROW");
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  const set = (k: keyof typeof initial) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const save = async () => {
    setError("");
    const body: Record<string, unknown> = {};
    const str = (k: keyof typeof initial, key = k) => { if (f[k] !== initial[k]) body[key] = f[k].trim() === "" ? null : f[k].trim(); };
    str("legalName"); str("tradingName"); str("taxId"); str("phone"); str("email"); str("website");
    if (f.businessType !== initial.businessType) body.businessType = f.businessType;
    if (f.vatReporting !== initial.vatReporting) body.vatReporting = f.vatReporting || null;
    if (["street", "number", "city", "postalCode"].some((k) => f[k as keyof typeof initial] !== initial[k as keyof typeof initial])) {
      body.address = f.street.trim() || f.city.trim() ? { street: f.street.trim(), number: f.number.trim(), city: f.city.trim(), postalCode: f.postalCode.trim() || null } : null;
    }
    if (Object.keys(body).length === 0) return;
    try { await api(`/businesses/${b.businessId}/profile`, { method: "PATCH", body }); done("פרטי העסק נשמרו"); }
    catch (e) { setError(msg(e)); }
  };

  const applyPlan = (overridePaid: boolean) => api(`/businesses/${b.businessId}/plan`, { body: { planCode: plan, until: until || null, note, overridePaid } });
  const s = b.subscription;
  const paidLive = s !== null && s.active && s.billingProvider !== "COMP";
  const suspended = b.status !== "ACTIVE";

  return (
    <section className="adm-card">
      <div className="adm-row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
        <h3 className="adm-h2" style={{ margin: 0 }}>{p.tradingName ?? p.legalName}</h3>
        <div className="adm-row"><StatusPill status={b.status} kind="business" /><PlanPill plan={s?.active ? s.planCode : null} /></div>
      </div>
      <dl className="adm-kv">
        <dt>תפקיד המשתמש</dt><dd>{ROLE_HE[b.role] ?? b.role}</dd>
        <dt>נפתח</dt><dd className="adm-mono">{fmtDate(b.createdAt)}</dd>
        <dt>שימוש</dt><dd>{b.usage.finalizedDocuments} מסמכים ({b.usage.finalizedDocumentsLast30Days} ב-30 יום), {b.usage.invoicesThisMonth} חשבוניות החודש, {b.usage.customers} לקוחות, {b.usage.members} חברי צוות</dd>
        <dt>מסמך אחרון</dt><dd className="adm-mono">{fmtDateTime(b.usage.lastDocumentAt)}</dd>
      </dl>

      <hr className="adm-sep" />
      <h3 className="adm-h3">פרטי העסק</h3>
      {p.identityLocked && <p className="adm-muted" style={{ fontSize: 13 }}>הופקו מסמכים: סוג העסק ומספר העוסק נעולים (מופיעים על מסמכים שהונפקו).</p>}
      <div className="adm-grid">
        <label className="adm-field"><span>שם רשמי</span><input className="adm-input" value={f.legalName} onChange={set("legalName")} /></label>
        <label className="adm-field"><span>שם מסחרי</span><input className="adm-input" value={f.tradingName} onChange={set("tradingName")} /></label>
        <label className="adm-field"><span>סוג עסק</span>
          <select className="adm-select" value={f.businessType} onChange={set("businessType")} disabled={p.identityLocked}>
            {meta.businessTypes.map((t) => <option key={t} value={t}>{BUSINESS_TYPE_HE[t] ?? t}</option>)}
          </select>
        </label>
        <label className="adm-field"><span>ח.פ / ע.מ</span><input className="adm-input adm-mono" dir="ltr" value={f.taxId} onChange={set("taxId")} disabled={p.identityLocked} /></label>
        <label className="adm-field"><span>טלפון</span><input className="adm-input adm-mono" dir="ltr" value={f.phone} onChange={set("phone")} /></label>
        <label className="adm-field"><span>מייל</span><input className="adm-input" dir="ltr" value={f.email} onChange={set("email")} /></label>
        <label className="adm-field"><span>אתר</span><input className="adm-input" dir="ltr" value={f.website} onChange={set("website")} /></label>
        <label className="adm-field"><span>דיווח מע״מ</span>
          <select className="adm-select" value={f.vatReporting} onChange={set("vatReporting")}>
            <option value="">לא הוגדר</option><option value="MONTHLY">חודשי</option><option value="BIMONTHLY">דו-חודשי</option><option value="NONE">פטור</option>
          </select>
        </label>
        <label className="adm-field"><span>רחוב</span><input className="adm-input" value={f.street} onChange={set("street")} /></label>
        <label className="adm-field"><span>מספר</span><input className="adm-input" value={f.number} onChange={set("number")} /></label>
        <label className="adm-field"><span>עיר</span><input className="adm-input" value={f.city} onChange={set("city")} /></label>
        <label className="adm-field"><span>מיקוד</span><input className="adm-input adm-mono" dir="ltr" value={f.postalCode} onChange={set("postalCode")} /></label>
      </div>
      {error && <p className="adm-error" role="alert">{error}</p>}
      <div className="adm-row" style={{ marginTop: 12 }}><button className="adm-btn" onClick={save} disabled={JSON.stringify(f) === JSON.stringify(initial)}>שמירת פרטי העסק</button></div>

      <FeaturesCard businessId={b.businessId} meta={meta} done={done} />

      <hr className="adm-sep" />
      <h3 className="adm-h3">מנוי</h3>
      {s === null ? <p className="adm-muted">אין מנוי (העסק לא יכול להפיק מסמכים עד שייבחר מסלול).</p> : (
        <dl className="adm-kv">
          <dt>מסלול</dt><dd>{PLAN_HE[s.planCode] ?? s.planCode} · {SUB_STATUS_HE[s.status] ?? s.status}{s.active ? "" : " (לא בתוקף)"}</dd>
          <dt>מקור</dt><dd>{PROVIDER_HE[s.billingProvider] ?? s.billingProvider}{s.renewalEnabled ? " · חידוש אוטומטי" : ""}{s.cancelAtPeriodEnd ? " · יבוטל בסוף התקופה" : ""}</dd>
          <dt>בתוקף עד</dt><dd className="adm-mono">{fmtDate(s.periodEnd)}</dd>
          {s.compNote && <><dt>הערה</dt><dd>{s.compNote}</dd></>}
        </dl>
      )}
      <div className="adm-grid" style={{ marginTop: 12 }}>
        <label className="adm-field"><span>מסלול חדש</span>
          <select className="adm-select" value={plan} onChange={(e) => setPlan(e.target.value)}>
            {meta.plans.map((x) => <option key={x.code} value={x.code}>{PLAN_HE[x.code] ?? x.name} ({x.invoiceLimit === null ? "ללא הגבלה" : `${x.invoiceLimit} חשבוניות`})</option>)}
          </select>
        </label>
        <label className="adm-field"><span>עד תאריך (ריק = ללא הגבלה)</span><input className="adm-input" type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
        <label className="adm-field"><span>הערה</span><input className="adm-input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      </div>
      <div className="adm-row" style={{ marginTop: 12 }}>
        <button className="adm-btn" onClick={() => setConfirm({
          title: "עדכון מסלול",
          text: paidLive
            ? `לעסק יש מנוי בתשלום פעיל (${PROVIDER_HE[s!.billingProvider] ?? s!.billingProvider}). המסלול יוחלף במסלול שהוענק ידנית והחידוש האוטומטי ב-Cardcom יכובה. מנוי App Store מנוהל על ידי Apple ועלול להתחדש שם.`
            : `המסלול ${PLAN_HE[plan] ?? plan} יוענק ${until ? `עד ${fmtDate(new Date(until).toISOString())}` : "ללא הגבלת זמן"}, ללא חיוב.`,
          confirmLabel: "עדכון", danger: paidLive,
          run: async () => { await applyPlan(paidLive); done("המסלול עודכן"); },
        })}>עדכון מסלול</button>
        {s?.status === "ACTIVE" && (
          <>
            {!s.cancelAtPeriodEnd && <button className="adm-btn-ghost" onClick={() => setConfirm({
              title: "ביטול בסוף התקופה", text: `המנוי לא יתחדש ויסתיים ב-${fmtDate(s.periodEnd)}.`, confirmLabel: "ביטול בסוף התקופה", withReason: true,
              run: async (reason) => { await api(`/businesses/${b.businessId}/cancel-subscription`, { body: { mode: "AT_PERIOD_END", note: reason } }); done("המנוי יבוטל בסוף התקופה"); },
            })}>ביטול בסוף התקופה</button>}
            <button className="adm-btn-danger" onClick={() => setConfirm({
              title: "ביטול מיידי", text: "המנוי יבוטל עכשיו והעסק לא יוכל להפיק מסמכים עד שייבחר מסלול. מסמכים קיימים נשמרים.", confirmLabel: "ביטול עכשיו", withReason: true, danger: true,
              run: async (reason) => { await api(`/businesses/${b.businessId}/cancel-subscription`, { body: { mode: "NOW", note: reason } }); done("המנוי בוטל"); },
            })}>ביטול מיידי</button>
          </>
        )}
      </div>

      <hr className="adm-sep" />
      <div className="adm-row">
        {suspended ? (
          <button className="adm-btn" disabled={b.status === "CLOSED"} onClick={() => setConfirm({
            title: "הפעלת העסק", text: "העסק יחזור לפעול באפליקציה.", confirmLabel: "הפעלה", withReason: true,
            run: async (reason) => { await api(`/businesses/${b.businessId}/reactivate`, { body: { reason } }); done("העסק הופעל"); },
          })}>הפעלת העסק</button>
        ) : (
          <button className="adm-btn-danger" onClick={() => setConfirm({
            title: "השהיית העסק", text: "כל הגישה לעסק באפליקציה ובממשק תיחסם, לכל חברי הצוות. המסמכים ונתוני הנהלת החשבונות נשמרים, ואפשר להפעיל שוב.", confirmLabel: "השהיה", withReason: true, danger: true,
            run: async (reason) => { await api(`/businesses/${b.businessId}/suspend`, { body: { reason } }); done("העסק הושהה"); },
          })}>השהיית העסק</button>
        )}
        <span className="adm-muted adm-mono" style={{ fontSize: 12 }}>{b.businessId}</span>
      </div>
      <AccountantMembership business={b} meta={meta} setConfirm={setConfirm} done={done} />
      <AddEmployeeLogin businessId={b.businessId} disabled={b.status === "CLOSED"} done={done} />
    </section>
  );
}

function AccountantMembership({ business, meta, setConfirm, done }: {
  business: Business;
  meta: Meta;
  setConfirm: (request: ConfirmRequest) => void;
  done: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ACCOUNTANT" | "ACCOUNTANT_REP">("ACCOUNTANT_REP");
  const businessName = business.profile.tradingName ?? business.profile.legalName;
  const [linked, setLinked] = useState<{ userId: string; email: string; displayName: string | null; role: string }[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const businessId = business.businessId;
  useEffect(() => {
    if (!open) return;
    let current = true;
    api<{ members: NonNullable<typeof linked> }>(`/businesses/${businessId}`)
      .then(({ members }) => {
        if (current) setLinked(members.filter((member) => member.role === "ACCOUNTANT" || member.role === "ACCOUNTANT_REP"));
      })
      .catch((error: unknown) => { if (current) setLoadError(msg(error)); });
    return () => { current = false; };
  }, [businessId, open]);

  return (
    <div>
      <div className="adm-row">
      <button type="button" className="adm-btn" aria-expanded={registering} disabled={business.status !== "ACTIVE"}
        onClick={() => {
          setOpen(false);
          setRegistering((value) => !value);
        }}>רישום רואה חשבון</button>
      <button type="button" className="adm-btn-ghost" aria-expanded={open} disabled={business.status !== "ACTIVE"}
        onClick={() => {
          setRegistering(false);
          setLinked(null);
          setLoadError("");
          setOpen((value) => !value);
        }}>שיוך רואה חשבון קיים</button>
      </div>
      {registering && business.status === "ACTIVE" && (
        <CreateUser meta={meta} accountantBusiness={{ id: businessId, name: businessName }}
          onCreated={() => {
            setRegistering(false);
            done("החשבון נוצר ורואה החשבון שויך לעסק");
          }} />
      )}
      {open && (
        <>
        {loadError && <p className="adm-error" role="alert">{loadError}</p>}
        {!loadError && linked === null && <p className="adm-sub" role="status">טוען שיוכים…</p>}
        {linked?.length === 0 && <p className="adm-sub">אין רואי חשבון משויכים.</p>}
        {linked && linked.length > 0 && <ul aria-label="רואי חשבון משויכים">
          {linked.map((member) => <li key={member.userId}>
            {member.displayName && `${member.displayName} · `}<bdi>{member.email}</bdi> · {ROLE_HE[member.role] ?? member.role}
          </li>)}
        </ul>}
        <form className="adm-grid" onSubmit={(event) => {
          event.preventDefault();
          const targetEmail = email.trim().toLowerCase();
          setConfirm({
            title: "אישור שיוך רואה חשבון",
            text: `לשייך את ${targetEmail} לעסק ${businessName} בתפקיד ${ROLE_HE[role]}?`,
            confirmLabel: "שיוך לעסק",
            typeToConfirm: targetEmail,
            withReason: true,
            run: async (reason) => {
              const result = await api<{ changed: boolean }>(`/businesses/${business.businessId}/accountant-membership`, {
                body: { email: targetEmail, role, reason },
              });
              setOpen(false);
              setEmail("");
              done(result.changed ? "רואה החשבון שויך לעסק" : "רואה החשבון כבר משויך בתפקיד שבחרת");
            },
          });
        }}>
          <label className="adm-field"><span>דוא״ל של חשבון קיים</span>
            <input className="adm-input" type="email" required dir="ltr" value={email}
              onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="adm-field"><span>תפקיד בעסק</span>
            <select className="adm-select" value={role}
              onChange={(event) => setRole(event.target.value === "ACCOUNTANT" ? "ACCOUNTANT" : "ACCOUNTANT_REP")}>
              <option value="ACCOUNTANT_REP">רואה חשבון מייצג</option>
              <option value="ACCOUNTANT">רואה חשבון מלא</option>
            </select>
          </label>
          <p className="adm-sub">{role === "ACCOUNTANT" ? "כולל הרשאה להפיק ולשלוח מסמכים בהתאם להרשאות התפקיד." : "גישה לדוחות, אישור הוצאות והגדרות חשבונאיות של רואה חשבון מייצג."}</p>
          <div className="adm-row"><button className="adm-btn">המשך לאישור</button></div>
        </form>
        </>
      )}
    </div>
  );
}

function AddBusiness({ userId, meta, done, disabled }: { userId: string; meta: Meta; done: (t: string) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [legalName, setLegalName] = useState("");
  const [businessType, setBusinessType] = useState("OSEK_MURSHE");
  const [taxId, setTaxId] = useState("");
  const [error, setError] = useState("");
  if (!open) return <div className="adm-row" style={{ marginBottom: 16 }}><button className="adm-btn-ghost" disabled={disabled} onClick={() => setOpen(true)}>+ עסק נוסף למשתמש</button></div>;
  const add = async () => {
    setError("");
    try { const body = { legalName, businessType, taxId };
      await api(`/users/${userId}/businesses`, { body }).catch((err: unknown) => {
        if (!(err instanceof ApiError && err.code === "TAX_ID_EXISTS" && window.confirm(`${err.message}\nליצור בכל זאת עסק נוסף עם אותו מספר?`))) throw err;
        return api(`/users/${userId}/businesses`, { body: { ...body, allowDuplicateTaxId: true } });
      }); setOpen(false); setLegalName(""); setTaxId(""); done("העסק נפתח"); }
    catch (e) { setError(msg(e)); }
  };
  return (
    <section className="adm-card">
      <h3 className="adm-h3">עסק נוסף</h3>
      <div className="adm-grid">
        <label className="adm-field"><span>שם רשמי</span><input className="adm-input" value={legalName} onChange={(e) => setLegalName(e.target.value)} /></label>
        <label className="adm-field"><span>סוג</span>
          <select className="adm-select" value={businessType} onChange={(e) => setBusinessType(e.target.value)}>
            {meta.businessTypes.map((t) => <option key={t} value={t}>{BUSINESS_TYPE_HE[t] ?? t}</option>)}
          </select>
        </label>
        <label className="adm-field"><span>ח.פ / ע.מ</span><input className="adm-input adm-mono" dir="ltr" value={taxId} onChange={(e) => setTaxId(e.target.value)} /></label>
      </div>
      {error && <p className="adm-error" role="alert">{error}</p>}
      <div className="adm-row" style={{ marginTop: 12 }}><button className="adm-btn" disabled={legalName.trim().length < 2} onClick={add}>פתיחת עסק</button><button className="adm-btn-ghost" onClick={() => setOpen(false)}>ביטול</button></div>
    </section>
  );
}

function AddEmployeeLogin({ businessId, disabled, done }: { businessId: string; disabled: boolean; done: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  if (!open) return <div className="adm-row" style={{ marginTop: 12 }}><button className="adm-btn-ghost" disabled={disabled} onClick={() => { setPassword(strongPassword()); setOpen(true); }}>+ כניסת עובד (שם משתמש וסיסמה)</button></div>;
  const add = async () => {
    setError("");
    try {
      await api(`/businesses/${businessId}/employee-login`, { body: { displayName, login, password, role: "EMPLOYEE" } });
      setOpen(false); setDisplayName(""); setLogin("");
      done(`כניסת העובד נוצרה. שם משתמש: ${login} · סיסמה: ${password} (נא להעביר לעובד, היא לא תוצג שוב)`);
    } catch (e) { setError(e instanceof ApiError ? e.message : "שגיאה"); }
  };
  return (
    <div className="adm-card" style={{ marginTop: 12 }}>
      <h3 className="adm-h3">כניסת עובד נפרדת</h3>
      <p className="adm-muted">כניסה עם שם משתמש וסיסמה, נפרדת מחשבון המייל של האדם (מתאים למי שהוא גם בעל עסק וגם עובד).</p>
      <div className="adm-grid">
        <label className="adm-field"><span>שם העובד</span><input className="adm-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></label>
        <label className="adm-field"><span>שם משתמש</span><input className="adm-input adm-mono" dir="ltr" value={login} onChange={(e) => setLogin(e.target.value)} /></label>
        <label className="adm-field"><span>סיסמה</span><input className="adm-input adm-mono" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      </div>
      {error && <p className="adm-error" role="alert">{error}</p>}
      <div className="adm-row" style={{ marginTop: 12 }}><button className="adm-btn" disabled={displayName.trim().length < 2 || login.trim().length < 3 || password.length < 10} onClick={add}>יצירה</button><button className="adm-btn-ghost" onClick={() => setOpen(false)}>ביטול</button></div>
    </div>
  );
}

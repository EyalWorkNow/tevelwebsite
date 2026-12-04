"use client";
import { useCallback, useEffect, useState } from "react";
import { TevelLogo } from "@/components/icons";
import { api, ApiError, setCsrf } from "./api";
import Accounts from "./Accounts";
import CreateUser from "./CreateUser";
import AccountantRegistration from "./AccountantRegistration";
import AdminOverview from "./AdminOverview";
import { AdminAccess, AdminSettings } from "./AdminSettings";
import AuditLog from "./AuditLog";
import AccountDrawer from "./AccountDrawer";
import Notifications, { type AudiencePick } from "./Notifications";
import Automations from "./Automations";
import SystemPushes from "./SystemPushes";

export interface Meta {
  adminEmail: string;
  plans: { code: string; name: string; monthlyMinor: number; invoiceLimit: number | null }[];
  businessTypes: string[];
  authMode: "local" | "supabase";
  supabaseAdminConfigured: boolean;
  /** EXTERNAL_SIGNIN_ENABLED on the API (absent on an older API = on). */
  externalSignInEnabled?: boolean;
  selfSignup?: boolean;
}
interface SessionBody { email: string; csrfToken: string }

export type Tab = "dashboard" | "accounts" | "create" | "accountant" | "firms" | "settings" | "access" | "notifications" | "audit";

const tabs: readonly [Tab, string][] = [
  ["dashboard", "דשבורד"], ["accounts", "חשבונות"], ["settings", "הגדרות"],
  ["access", "ניהול הרשאות"], ["notifications", "התראות"], ["audit", "יומן פעולות"],
];

const shortcuts: readonly { tab: Tab; label: string; description: string }[] = [
  { tab: "accountant", label: "הוסף רואה חשבון", description: "פתיחת חשבון ושיוך לעסק קיים" },
  { tab: "create", label: "הוסף משתמש", description: "פתיחת חשבון משתמש במערכת" },
  { tab: "firms", label: "הוסף משרד רואי חשבון", description: "ניהול לקוחות, צוות והרשאות משרד" },
  { tab: "settings", label: "הגדרות", description: "הגדרות פלטפורמה ופרטי עסקים" },
  { tab: "access", label: "ניהול הרשאות", description: "בדיקת גישה ותפקידים לפי עסק" },
];

export default function AdminApp() {
  const [state, setState] = useState<"loading" | "out" | "in">("loading");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [openUser, setOpenUser] = useState<string | null>(null);
  const [settingsBusinessId, setSettingsBusinessId] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  const [preset, setPreset] = useState<AudiencePick | null>(null);
  const [composeKey, setComposeKey] = useState(0);
  const [notifTab, setNotifTab] = useState<"send" | "auto" | "system">("send");
  // "שלח התראה" from the header (no audience yet), an accounts row or the account drawer (that user).
  const compose = useCallback((a: AudiencePick | null) => {
    setPreset(a); setComposeKey((n) => n + 1); setOpenUser(null); setTab("notifications"); setNotifTab("send");
    window.scrollTo({ top: 0 });
  }, []);

  const enter = useCallback(async (session: SessionBody) => {
    setCsrf(session.csrfToken);
    setMeta(await api<Meta>("/meta"));
    setState("in");
  }, []);

  useEffect(() => {
    api<SessionBody>("/auth/session").then(enter).catch(() => setState("out"));
  }, [enter]);

  // Any 401 later (idle 30 min / 8 h cap) drops back to the sign-in screen.
  useEffect(() => {
    const onExpired = () => { setState("out"); setOpenUser(null); };
    window.addEventListener("adm-expired", onExpired);
    return () => window.removeEventListener("adm-expired", onExpired);
  }, []);

  const navigate = (next: Tab) => {
    setOpenUser(null);
    setSettingsBusinessId(undefined);
    setTab(next);
  };

  const openCreated = (id: string) => {
    setRefresh((value) => value + 1);
    setTab("accounts");
    setOpenUser(id);
  };

  const logout = async () => {
    await api("/auth/logout", { body: {} }).catch(() => undefined);
    setState("out");
    setMeta(null);
  };

  if (state === "loading") return <div className="adm-wrap"><p className="adm-muted" style={{ paddingTop: 80, textAlign: "center" }}>טוען…</p></div>;
  if (state === "out" || meta === null) return <SignIn onIn={enter} />;

  return (
    <div className="adm-wrap">
      <header className="adm-top">
        <div className="adm-brand"><TevelLogo className="h-7 w-auto" /><span>ניהול חשבוניות</span></div>
        <div className="adm-who"><span className="adm-mono">{meta.adminEmail}</span><button className="adm-btn-ghost" onClick={logout}>יציאה</button></div>
      </header>
      <div className="adm-head-row">
        <div>
          <p className="adm-eyebrow">תבל חשבוניות</p>
          <h1 className="adm-h1">ניהול הפלטפורמה</h1>
        </div>
        <button className="adm-btn-ghost adm-btn-lg" onClick={() => compose(null)} data-testid="cta-notify">שלח התראה</button>
      </div>
      <nav className="adm-quick-actions" aria-label="פעולות בסיסיות">
        {shortcuts.map(({ tab: target, label, description }) => (
          <button type="button" key={target} className="adm-quick-action"
            data-testid={target === "accountant" ? "cta-accountant-registration" : undefined}
            aria-current={tab === target ? "page" : undefined} onClick={() => navigate(target)}>
            <strong>{label}</strong><span>{description}</span>
          </button>
        ))}
      </nav>
      {meta.authMode === "supabase" && !meta.supabaseAdminConfigured && (
        <div className="adm-card" role="status" style={{ borderColor: "var(--color-amber)" }}>
          <strong>חסר מפתח Supabase בשרת.</strong> הכניסה לאפליקציה עוברת דרך Supabase, ולכן יצירת משתמשים וקביעת סיסמה דורשות את SUPABASE_SERVICE_ROLE_KEY בשרת החשבוניות. שאר הפעולות עובדות.
        </div>
      )}
      <nav className="adm-tabs" aria-label="ניווט אדמין">
        {tabs.map(([key, label]) => (
          <button type="button" key={key} className="adm-tab" aria-current={tab === key ? "page" : undefined}
            onClick={() => navigate(key)}>{label}</button>
        ))}
      </nav>
      {tab === "dashboard" && <AdminOverview navigate={navigate} />}
      {tab === "settings" && <AdminSettings meta={meta} onOpen={(userId, businessId) => {
        setSettingsBusinessId(businessId);
        setOpenUser(userId);
      }} />}
      {tab === "access" && <AdminAccess onOpen={setOpenUser} />}
      {tab === "firms" && <section className="adm-card" aria-labelledby="adm-firm-title">
        <h2 className="adm-h2" id="adm-firm-title">הוספת משרד רואי חשבון</h2>
        <p className="adm-sub">פתיחת משרד עם מנהל, עובדים ותיקי לקוחות דורשת הגדרת גישה נפרדת לכל משרד. האפשרות עדיין אינה זמינה.</p>
        <button type="button" className="adm-btn-ghost" onClick={() => navigate("accountant")}>הוספת רואה חשבון לעסק קיים</button>
      </section>}
      {tab === "accounts" && <Accounts meta={meta} onOpen={setOpenUser} refresh={refresh} onNotify={compose} />}
      {tab === "create" && <CreateUser meta={meta} onCreated={openCreated} />}
      {tab === "accountant" && <AccountantRegistration meta={meta} onCreated={openCreated} />}
      {tab === "notifications" && (
        <>
          <div className="adm-tabs adm-subtabs" role="tablist" aria-label="התראות">
            {([["send", "שליחה ידנית"], ["auto", "אוטומציות"], ["system", "התראות מערכת"]] as const).map(([key, label]) => (
              <button key={key} role="tab" className="adm-tab" aria-selected={notifTab === key} onClick={() => setNotifTab(key)}>{label}</button>
            ))}
          </div>
          {notifTab === "send" && <Notifications key={composeKey} preset={preset} />}
          {notifTab === "auto" && <Automations />}
          {notifTab === "system" && <SystemPushes />}
        </>
      )}
      {tab === "audit" && <AuditLog />}
      {openUser !== null && <AccountDrawer meta={meta} userId={openUser} focusBusinessId={tab === "settings" ? settingsBusinessId : undefined}
        onClose={() => { setOpenUser(null); setSettingsBusinessId(undefined); setRefresh((n) => n + 1); }}
        onNotify={compose} />}
    </div>
  );
}

function SignIn({ onIn }: { onIn: (s: SessionBody) => Promise<void> }) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { await api("/auth/start", { body: { email: email.trim() } }); setStep("code"); setCode(""); }
    catch (err) { setError(err instanceof ApiError ? err.message : "שגיאה"); }
    finally { setBusy(false); }
  };
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { await onIn(await api<SessionBody>("/auth/verify", { body: { code: code.trim() } })); }
    catch (err) { setError(err instanceof ApiError ? err.message : "שגיאה"); }
    finally { setBusy(false); }
  };

  return (
    <div className="adm-wrap">
      <div className="adm-signin">
        <div className="adm-brand" style={{ marginBottom: 24 }}><TevelLogo className="h-8 w-auto" /></div>
        <section className="adm-card">
          <p className="adm-eyebrow">ניהול תבל חשבוניות</p>
          {step === "email" ? (
            <form onSubmit={send}>
              <h1 className="adm-h2">כניסה</h1>
              <p className="adm-sub">נשלח קוד חד-פעמי למייל. רק כתובות מורשות יקבלו קוד.</p>
              <label className="adm-field"><span>מייל</span>
                <input className="adm-input" dir="ltr" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              {error && <p className="adm-error" role="alert">{error}</p>}
              <div className="adm-row" style={{ marginTop: 14 }}><button className="adm-btn" disabled={busy || !email.includes("@")}>שליחת קוד</button></div>
            </form>
          ) : (
            <form onSubmit={verify}>
              <h1 className="adm-h2">קוד אימות</h1>
              <p className="adm-sub">אם הכתובת <span className="adm-mono">{email}</span> מורשית, נשלח אליה קוד בן 6 ספרות (תקף ל-10 דקות).</p>
              <label className="adm-field"><span>קוד</span>
                <input className="adm-input adm-mono" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
              </label>
              {error && <p className="adm-error" role="alert">{error}</p>}
              <div className="adm-row" style={{ marginTop: 14 }}>
                <button className="adm-btn" disabled={busy || code.length !== 6}>כניסה</button>
                <button type="button" className="adm-link" onClick={() => { setStep("email"); setError(""); }}>מייל אחר / קוד חדש</button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

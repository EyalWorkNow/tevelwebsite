"use client";
import { useCallback, useEffect, useState } from "react";
import { TevelLogo } from "@/components/icons";
import { api, ApiError, setCsrf } from "./api";
import Accounts from "./Accounts";
import CreateUser from "./CreateUser";
import AccountantRegistration from "./AccountantRegistration";
import AdminOverview from "./AdminOverview";
import { AdminAccess, AdminSettings } from "./AdminSettings";
import { getPasskeyAssertion } from "./passkey";
import AuditLog from "./AuditLog";
import AccountDrawer from "./AccountDrawer";
import Notifications, { TEST_KEY, type AudiencePick } from "./Notifications";
import Automations from "./Automations";
import SystemPushes from "./SystemPushes";
import Insights from "./Insights";
import { Help, Palette, useShortcuts, type Command } from "./Commands";

export interface Meta {
  adminEmail: string;
  plans: { code: string; name: string; monthlyMinor: number; invoiceLimit: number | null }[];
  businessTypes: string[];
  features: { key: string; label: string; group: string; hint: string }[];
  featureProfiles: { key: string; label: string; hint: string; features: string[] }[];
  suggestedProfiles: Record<string, string>;
  authMode: "local" | "supabase";
  supabaseAdminConfigured: boolean;
  /** EXTERNAL_SIGNIN_ENABLED on the API (absent on an older API = on). */
  externalSignInEnabled?: boolean;
  selfSignup?: boolean;
}
interface SessionBody { email: string; csrfToken: string }

export type Tab = "dashboard" | "accounts" | "create" | "accountant" | "settings" | "access" | "notifications" | "audit";

const tabs: readonly [Tab, string][] = [
  ["dashboard", "דשבורד"], ["accounts", "חשבונות"], ["settings", "הגדרות"],
  ["access", "ניהול הרשאות"], ["notifications", "התראות"], ["audit", "יומן פעולות"],
];

const shortcuts: readonly { tab: Tab; label: string; description: string }[] = [
  { tab: "accountant", label: "הוסף רואה חשבון", description: "פתיחת חשבון ושיוך לעסק קיים" },
  { tab: "create", label: "הוסף משתמש", description: "פתיחת חשבון משתמש במערכת" },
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

  const [overlay, setOverlay] = useState<"palette" | "help" | null>(null);
  const openPalette = useCallback(() => setOverlay("palette"), []);
  const openHelp = useCallback(() => setOverlay("help"), []);
  const closeOverlay = useCallback(() => setOverlay(null), []);
  const navigate = useCallback((next: Tab) => {
    setOpenUser(null);
    setSettingsBusinessId(undefined);
    setTab(next);
  }, []);
  useShortcuts(navigate, openPalette, openHelp);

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

  const openCreated = (id: string) => {
    setRefresh((value) => value + 1);
    setTab("accounts");
    setOpenUser(id);
  };

  const logout = async () => {
    try { await api("/auth/logout", { body: {} }); }
    catch (err) {
      // 401 = already signed out. Anything else: the session may still be live, so say so.
      if (!(err instanceof ApiError && err.status === 401)) { window.alert("היציאה נכשלה והחיבור עדיין פעיל. נסו שוב."); return; }
    }
    // The notification test box remembers a name and address; do not leave them on the computer.
    window.localStorage.removeItem(TEST_KEY);
    setState("out");
    setMeta(null);
  };

  if (state === "loading") return <div className="adm-wrap"><p className="adm-muted" style={{ paddingTop: 80, textAlign: "center" }}>טוען…</p></div>;
  if (state === "out" || meta === null) return <SignIn onIn={enter} />;

  const commands: Command[] = [
    { label: "הוסף משתמש", hint: "C", run: () => navigate("create") },
    { label: "הוסף רואה חשבון", run: () => navigate("accountant") },
    { label: "שלח התראה", run: () => compose(null) },
    ...tabs.map(([key, label]) => ({ label: `מעבר אל ${label}`, run: () => navigate(key) })),
    { label: "קיצורי מקלדת", hint: "?", run: openHelp },
    { label: "יציאה", run: () => void logout() },
  ];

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
      <nav className="adm-quick-actions" aria-label="פעולות מהירות">
        <button type="button" className="adm-quick-action" onClick={openPalette}><strong>חיפוש משתמש</strong><span>ניהול, עריכה ומחיקה · ⌘K</span></button>
        {shortcuts.map(({ tab: target, label, description }) => (
          <button type="button" key={target} className="adm-quick-action"
            data-testid={target === "accountant" ? "cta-accountant-registration" : undefined}
            aria-current={tab === target ? "page" : undefined} onClick={() => navigate(target)}>
            <strong>{label}</strong><span>{description}</span>
          </button>
        ))}
        <button type="button" className="adm-quick-action" onClick={() => compose(null)}><strong>שלח התראה</strong><span>למשתמש או לקבוצה</span></button>
        <button type="button" className="adm-quick-action" onClick={openHelp}><strong>קיצורי מקלדת</strong><span>לחצו ?</span></button>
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
      {tab === "dashboard" && <><AdminOverview navigate={navigate} /><Insights onOpen={setOpenUser} /></>}
      {tab === "settings" && <AdminSettings meta={meta} onOpen={(userId, businessId) => {
        setSettingsBusinessId(businessId);
        setOpenUser(userId);
      }} />}
      {tab === "access" && <AdminAccess onOpen={setOpenUser} />}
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
      {overlay === "palette" && <Palette commands={commands} onOpenUser={setOpenUser} onClose={closeOverlay} />}
      {overlay === "help" && <Help onClose={closeOverlay} />}
      {openUser !== null && <AccountDrawer key={openUser} meta={meta} userId={openUser} focusBusinessId={tab === "settings" ? settingsBusinessId : undefined}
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
    try {
      let body = await api<SessionBody & { passkey?: Record<string, unknown> }>("/auth/verify", { body: { code: code.trim() } });
      if (body.passkey) body = await api<SessionBody>("/auth/passkey", { body: { response: await getPasskeyAssertion(body.passkey) } });
      await onIn(body);
    }
    catch (err) { setError(err instanceof ApiError ? err.message : "האימות במפתח הגישה לא הושלם. צריך לבקש קוד חדש."); }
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

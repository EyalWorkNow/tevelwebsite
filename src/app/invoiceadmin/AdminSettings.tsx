"use client";
import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import { ROLE_HE } from "./labels";
import { StatusPill, type AccountBusiness } from "./Accounts";
import type { Meta } from "./AdminApp";
import BusinessPicker from "./BusinessPicker";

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
    <BusinessPicker heading="הגדרות עסק" description="בחרו עסק לפתיחת הכרטיס שבו עורכים פרטי עסק, סטטוס ומנוי."
      selectedId={undefined} onClear={() => {}} onSelect={(business, account) => onOpen(account.userId, business.businessId)} />
  </>;
}

interface Member {
  userId: string;
  email: string;
  displayName: string | null;
  role: string;
  status: string;
}

export function AdminAccess({ onOpen }: { onOpen: (userId: string) => void }) {
  const [business, setBusiness] = useState<AccountBusiness | null>(null);
  return <>
    <BusinessPicker heading="גישה לעסקים" description="בחרו עסק כדי לבדוק אילו משתמשים משויכים אליו ובאילו תפקידים."
      selectedId={business?.businessId} onClear={() => setBusiness(null)} onSelect={setBusiness} />
    {business && <Members key={business.businessId} business={business} onOpen={onOpen} />}
  </>;
}

function Members({ business, onOpen }: { business: AccountBusiness; onOpen: (userId: string) => void }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const id = business.businessId;
  useEffect(() => {
    let current = true;
    api<{ members: Member[] }>(`/businesses/${id}`).then(
      ({ members }) => { if (current) { setMembers(members); setError(""); } },
      (error: unknown) => { if (current) setError(error instanceof ApiError ? error.message : "טעינת ההרשאות נכשלה."); },
    );
    return () => { current = false; };
  }, [id, revision]);

  return <section className="adm-card">
    <h2 className="adm-h2">{business.tradingName ?? business.legalName}</h2>
    {error && <p className="adm-error" role="alert">{error} <button type="button" className="adm-btn-ghost"
      onClick={() => setRevision((value) => value + 1)}>ניסיון נוסף</button></p>}
    {!error && members === null && <p className="adm-muted" role="status">טוען משתמשים ותפקידים…</p>}
    {members?.length === 0 && <p className="adm-muted">אין חשבונות משויכים.</p>}
    {members && members.length > 0 && <div className="adm-table-wrap">
      <table className="adm-table">
        <thead><tr><th>משתמש</th><th>דוא״ל</th><th>תפקיד בעסק</th><th>סטטוס</th><th>פעולות</th></tr></thead>
        <tbody>{members.map((member) => <tr key={member.userId}>
          <td>{member.displayName ?? "—"}</td><td><bdi>{member.email}</bdi></td>
          <td>{ROLE_HE[member.role] ?? member.role}</td>
          <td><StatusPill status={member.status} kind="user" /></td>
          <td><button type="button" className="adm-btn-ghost" onClick={() => onOpen(member.userId)}>פתיחת חשבון</button></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}

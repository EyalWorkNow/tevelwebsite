"use client";
import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import { AuditTable, type AuditRow } from "./AuditLog";
import type { Tab } from "./AdminApp";

const summaries = [
  ["חשבונות משתמשים", "/accounts?limit=1"],
  ["משתמשים פעילים", "/accounts?status=ACTIVE&limit=1"],
  ["משתמשים מושהים", "/accounts?status=DISABLED&limit=1"],
  ["משתמשים שהוזמנו", "/accounts?status=INVITED&limit=1"],
] as const;

export default function AdminOverview({ navigate }: { navigate: (tab: Tab) => void }) {
  const [summary, setSummary] = useState<(number | null)[] | null>(null);
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [auditError, setAuditError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current = true;
    void Promise.allSettled(summaries.map(([, path]) => api<{ total: number }>(path))).then((results) => {
      if (current) setSummary(results.map((result) => result.status === "fulfilled" ? result.value.total : null));
    });
    void api<{ rows: AuditRow[] }>("/audit?limit=5").then(
      ({ rows }) => { if (current) { setAudit(rows); setAuditError(""); } },
      (error: unknown) => { if (current) setAuditError(error instanceof ApiError ? error.message : "טעינת הפעילות נכשלה."); },
    );
    return () => { current = false; };
  }, [revision]);

  return (
    <section aria-label="דשבורד ניהולי">
      <div className="adm-row adm-overview-heading">
        <h2 className="adm-h2">סקירה ניהולית</h2>
        <button type="button" className="adm-btn-ghost" onClick={() => setRevision((value) => value + 1)}>רענון נתונים</button>
      </div>
      {summary === null && <p className="adm-muted" role="status">טוען נתוני חשבונות…</p>}
      {summary && <dl className="adm-grid adm-overview-stats">
        {summaries.map(([label], i) => <div key={label} className="adm-card">
          <dt>{label}</dt><dd>{summary[i]?.toLocaleString("he-IL") ?? "לא זמין"}</dd>
        </div>)}
      </dl>}
      <div className="adm-card">
        <div className="adm-row adm-overview-heading">
          <h2 className="adm-h2">פעולות אחרונות</h2>
          <button type="button" className="adm-btn-ghost" onClick={() => navigate("audit")}>יומן פעולות מלא</button>
        </div>
        {auditError ? <p className="adm-error" role="alert">{auditError}</p> : audit === null
          ? <p className="adm-muted" role="status">טוען פעולות…</p>
          : <AuditTable rows={audit} />}
      </div>
    </section>
  );
}

"use client";
// Dashboard: what needs attention, system health, and a CSV of the accounts.
import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { AccountRow } from "./Accounts";
import { PLAN_HE, USER_STATUS_HE, fmtDate } from "./labels";

const PAGE = 100;
async function allAccounts(): Promise<AccountRow[]> {
  const rows: AccountRow[] = [];
  // ponytail: reads every account in pages of 100; move to a server report past a few thousand.
  for (let offset = 0; offset < 5000; offset += PAGE) {
    const page = await api<{ rows: AccountRow[]; total: number }>(`/accounts?limit=${PAGE}&offset=${offset}`);
    rows.push(...page.rows);
    if (rows.length >= page.total || page.rows.length === 0) break;
  }
  return rows;
}

const TYPOS = /@(gmaill|gmial|gmai|gamil|gnail|hotmial|yaho)\.|\.(con|cmo)$/i;

function findings(rows: AccountRow[]) {
  const out: { text: string; userId: string }[] = [];
  const taxIds = new Map<string, Map<string, string>>();
  for (const row of rows) {
    if (TYPOS.test(row.email)) out.push({ text: `כתובת מייל שנראית שגויה: ${row.email}`, userId: row.userId });
    for (const b of row.businesses) {
      if (!b.taxId || b.status === "CLOSED") continue;
      const found = taxIds.get(b.taxId) ?? new Map<string, string>();
      taxIds.set(b.taxId, found.set(b.businessId, row.userId));
    }
  }
  for (const [taxId, found] of taxIds) {
    if (found.size > 1) out.push({ text: `אותו ח.פ / ע.מ (${taxId}) ב-${found.size} עסקים`, userId: [...found.values()][0]! });
  }
  return out;
}

// A leading = + - @ would run as a formula in Excel.
const cell = (v: unknown) => `"${String(v ?? "").replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;

function download(rows: AccountRow[]) {
  const lines = [["שם", "מייל", "סטטוס", "עסקים", "ח.פ", "מסלול", "מסמכים", "נוצר", "פעילות אחרונה"],
    ...rows.map((r) => [r.displayName, r.email, USER_STATUS_HE[r.status] ?? r.status,
      r.businesses.map((b) => b.tradingName ?? b.legalName).join(" | "), r.businesses.map((b) => b.taxId).join(" | "),
      r.businesses.map((b) => (b.plan ? PLAN_HE[b.plan] ?? b.plan : "")).join(" | "),
      r.businesses.reduce((n, b) => n + b.documentCount, 0), fmtDate(r.createdAt), r.lastActiveAt ? fmtDate(r.lastActiveAt) : ""])];
  const url = URL.createObjectURL(new Blob(["\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "tevel-accounts.csv" });
  a.click();
  URL.revokeObjectURL(url);
}

interface Health {
  outboxFailed: number; outboxStuck: number; documentEmailsFailed: number; calendarEmailsFailed: number;
  failedEmails: { business: string; recipient: string; createdAt: string; error: string | null }[];
  endingSubscriptions: { business: string; plan: string; periodEnd: string; cancelling: boolean }[];
}

export default function Insights({ onOpen }: { onOpen: (userId: string) => void }) {
  const [rows, setRows] = useState<AccountRow[] | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const fail = (e: unknown) => { if (live) setError(e instanceof ApiError ? e.message : "טעינה נכשלה."); };
    allAccounts().then((r) => { if (live) setRows(r); }, fail);
    api<Health>("/health").then((h) => { if (live) setHealth(h); }, fail);
    return () => { live = false; };
  }, []);
  const found = rows ? findings(rows) : [];
  return <>
    {error && <p className="adm-error" role="alert">{error}</p>}
    <section className="adm-card" aria-labelledby="adm-attention">
      <h2 className="adm-h2" id="adm-attention">דורש טיפול</h2>
      {rows === null ? <p className="adm-muted">בודק…</p> : found.length === 0 ? <p className="adm-muted">לא נמצאו בעיות בנתוני החשבונות.</p>
        : <ul className="adm-list">{found.map((f) => <li key={f.text}><span>{f.text}</span> <button type="button" className="adm-btn-ghost" onClick={() => onOpen(f.userId)}>ניהול</button></li>)}</ul>}
      <div className="adm-row" style={{ marginTop: 12 }}>
        <button type="button" className="adm-btn-ghost" disabled={!rows} onClick={() => rows && download(rows)}>ייצוא חשבונות ל-CSV</button>
      </div>
    </section>
    {health && <section className="adm-card" aria-labelledby="adm-health">
      <h2 className="adm-h2" id="adm-health">בריאות המערכת</h2>
      <dl className="adm-kv">
        <dt>מיילים של מסמכים שנכשלו (30 יום)</dt><dd>{health.documentEmailsFailed}</dd>
        <dt>מיילים של יומן שנכשלו</dt><dd>{health.calendarEmailsFailed}</dd>
        <dt>משימות רקע שנכשלו</dt><dd>{health.outboxFailed}</dd>
        <dt>משימות רקע תקועות (מעל שעה)</dt><dd>{health.outboxStuck}</dd>
      </dl>
      {health.failedEmails.length > 0 && <><h3 className="adm-h3">מיילים אחרונים שנכשלו</h3>
        <ul className="adm-list">{health.failedEmails.map((f, i) => <li key={i}>{f.business} · <bdi>{f.recipient}</bdi> · {fmtDate(f.createdAt)} <span className="adm-muted">{f.error}</span></li>)}</ul></>}
      <h3 className="adm-h3">מנויים שמסתיימים ב-14 הימים הקרובים</h3>
      {health.endingSubscriptions.length === 0 ? <p className="adm-muted">אין.</p>
        : <ul className="adm-list">{health.endingSubscriptions.map((s, i) => <li key={i}>{s.business} · {PLAN_HE[s.plan] ?? s.plan} · {fmtDate(s.periodEnd)}{s.cancelling && <span className="adm-pill adm-pill-warn">לא יתחדש</span>}</li>)}</ul>}
    </section>}
  </>;
}

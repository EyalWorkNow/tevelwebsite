"use client";
// ⌘K palette + keyboard shortcuts. Keys are matched by physical code, so they work on a Hebrew layout too.
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { AccountRow } from "./Accounts";
import type { Tab } from "./AdminApp";

export interface Command { label: string; hint?: string; run: () => void }

const GO: Record<string, [Tab, string]> = {
  KeyD: ["dashboard", "דשבורד"], KeyA: ["accounts", "חשבונות"], KeyS: ["settings", "הגדרות"],
  KeyP: ["access", "ניהול הרשאות"], KeyN: ["notifications", "התראות"], KeyL: ["audit", "יומן פעולות"],
};
const HELP: [string, string][] = [
  ["⌘K / Ctrl+K או /", "חיפוש משתמש ופעולה"],
  ...Object.entries(GO).map(([code, [, label]]) => [`G ואז ${code.slice(3)}`, `מעבר אל ${label}`] as [string, string]),
  ["C", "משתמש חדש"], ["?", "רשימת הקיצורים"], ["Esc", "סגירה"],
];

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function useShortcuts(navigate: (t: Tab) => void, openPalette: () => void, openHelp: () => void) {
  const g = useRef(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.code === "KeyK") { e.preventDefault(); openPalette(); return; }
      // Never under an open dialog or while writing.
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector('[aria-modal="true"]')) return;
      if (e.key === "?" || (e.code === "Slash" && e.shiftKey)) { e.preventDefault(); openHelp(); }
      else if (e.code === "Slash") { e.preventDefault(); openPalette(); }
      else if (e.code === "KeyG") g.current = Date.now();
      else if (Date.now() - g.current < 1500 && GO[e.code]) { g.current = 0; navigate(GO[e.code]![0]); }
      else if (e.code === "KeyC") { e.preventDefault(); navigate("create"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, openPalette, openHelp]);
}

export function Help({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return <div className="adm-modal-bg" role="dialog" aria-modal="true" aria-label="קיצורי מקלדת" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="adm-modal">
      <h2 className="adm-h2">קיצורי מקלדת</h2>
      <dl className="adm-kv">{HELP.map(([key, label]) => <div key={key} style={{ display: "contents" }}><dt><kbd className="adm-kbd">{key}</kbd></dt><dd>{label}</dd></div>)}</dl>
      <div className="adm-row" style={{ marginTop: 16 }}><button className="adm-btn-ghost" onClick={onClose} autoFocus>סגירה</button></div>
    </div>
  </div>;
}

export function Palette({ commands, onOpenUser, onClose }: { commands: Command[]; onOpenUser: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<AccountRow[]>([]);
  const [at, setAt] = useState(0);
  const needle = q.trim();
  useEffect(() => {
    if (needle.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      api<{ rows: AccountRow[] }>(`/accounts?${new URLSearchParams({ q: needle, limit: "8" })}`)
        .then(({ rows }) => { if (live) setUsers(rows); }, () => { if (live) setUsers([]); });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [needle]);
  const items: Command[] = [
    ...(needle.length < 2 ? [] : users.map((u) => ({
      label: u.displayName ?? u.email,
      hint: [u.email, ...u.businesses.map((b) => b.tradingName ?? b.legalName)].join(" · "),
      run: () => onOpenUser(u.userId),
    }))),
    ...commands.filter((c) => c.label.includes(needle)),
  ];
  const pick = (c?: Command) => { if (c) { onClose(); c.run(); } };
  return <div className="adm-modal-bg adm-palette-bg" role="dialog" aria-modal="true" aria-label="חיפוש ופעולות" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="adm-modal">
      <input className="adm-input" autoFocus placeholder="שם, מייל, עסק, ח.פ, טלפון או פעולה…" aria-label="חיפוש" value={q}
        onChange={(e) => { setQ(e.target.value); setAt(0); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          else if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(i + 1, items.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter") pick(items[at]);
        }} />
      <ul className="adm-palette">
        {items.map((c, i) => <li key={`${c.label}|${c.hint ?? ""}`}>
          <button type="button" aria-current={i === at} onMouseEnter={() => setAt(i)} onClick={() => pick(c)}>
            <strong>{c.label}</strong>{c.hint && <span className="adm-muted">{c.hint}</span>}
          </button>
        </li>)}
        {items.length === 0 && <li className="adm-muted">לא נמצא.</li>}
      </ul>
    </div>
  </div>;
}

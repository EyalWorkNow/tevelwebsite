"use client";
import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import { StatusPill, type AccountBusiness, type AccountRow } from "./Accounts";

const PAGE_SIZE = 25;

interface Search {
  query: string;
  offset: number;
}

interface Results {
  rows: AccountRow[];
  total: number;
}

export default function BusinessPicker({ selectedId, onSelect, onClear, heading, description, activeOnly = false }: {
  selectedId: string | undefined;
  onSelect: (business: AccountBusiness, account: AccountRow) => void;
  onClear: () => void;
  heading: string;
  description: string;
  activeOnly?: boolean;
}) {
  const [search, setSearch] = useState<Search | null>(null);
  const [result, setResult] = useState<{ search: Search; data?: Results; error?: string } | null>(null);

  useEffect(() => {
    if (!search) return;
    let current = true;
    const params = new URLSearchParams({
      q: search.query, ...(activeOnly ? { businessStatus: "ACTIVE" } : {}), limit: String(PAGE_SIZE), offset: String(search.offset),
    });
    api<Results>(`/accounts?${params}`).then(
      (data) => { if (current) setResult({ search, data }); },
      (error: unknown) => {
        if (current) setResult({ search, error: error instanceof ApiError ? error.message : "לא ניתן לטעון את העסקים." });
      },
    );
    return () => { current = false; };
  }, [search, activeOnly]);

  const current = result?.search === search ? result : null;
  const businesses = new Map<string, { business: AccountBusiness; account: AccountRow }>();
  for (const account of current?.data?.rows ?? []) {
    for (const business of account.businesses) {
      if ((!activeOnly || business.status === "ACTIVE") && (!businesses.has(business.businessId) || business.role === "OWNER")) {
        businesses.set(business.businessId, { business, account });
      }
    }
  }

  return (
    <section aria-label={heading}>
      <div className="adm-card">
        <h2 className="adm-h2">{heading}</h2>
        <p className="adm-sub">{description}</p>
        <form className="adm-row" onSubmit={(event) => {
          event.preventDefault();
          const query = String(new FormData(event.currentTarget).get("business") ?? "").trim();
          if (query) {
            onClear();
            setSearch({ query, offset: 0 });
          }
        }}>
          <label className="adm-field" style={{ flex: "1 1 16rem" }}><span>חיפוש עסק</span>
            <input className="adm-input" type="search" name="business" required maxLength={200}
              placeholder="שם העסק, ח.פ. או דוא״ל" />
          </label>
          <button type="submit" className="adm-btn" style={{ alignSelf: "flex-end" }}>חיפוש</button>
        </form>
        {search && !current && <p className="adm-muted" role="status">מחפש עסקים…</p>}
        {current?.error && <p className="adm-error" role="alert">{current.error}</p>}
        {current?.data && (
          <>
            {businesses.size === 0 ? <p className="adm-muted" role="status">לא נמצאו עסקים בעמוד זה.</p> : (
              <ul className="adm-plain" aria-label="עסקים שנמצאו">
                {[...businesses.values()].map(({ business, account }) => {
                  const name = business.tradingName ?? business.legalName;
                  return <li className="adm-row" key={business.businessId} style={{ marginTop: 8 }}>
                    <span>{name}{business.tradingName && business.tradingName !== business.legalName && ` · ${business.legalName}`}</span>
                    {business.taxId && <bdi className="adm-muted">{business.taxId}</bdi>}
                    {account.businesses.length > 0 && business.role === "OWNER" && <span className="adm-muted">בעלים: <bdi>{account.email}</bdi></span>}
                    {business.email && <span className="adm-muted">מייל העסק: <bdi>{business.email}</bdi></span>}
                    {business.status !== "ACTIVE" && <StatusPill kind="business" status={business.status} />}
                    <button className="adm-btn-ghost" type="button" aria-label={`בחירת העסק ${name}`}
                      aria-pressed={selectedId === business.businessId} onClick={() => onSelect(business, account)}>
                      {selectedId === business.businessId ? "נבחר" : "בחירה"}
                    </button>
                  </li>;
                })}
              </ul>
            )}
            <div className="adm-row">
              {current.search.offset > 0 && <button className="adm-btn-ghost" type="button"
                onClick={() => setSearch({ ...current.search, offset: current.search.offset - PAGE_SIZE })}>הקודם</button>}
              {current.search.offset + PAGE_SIZE < current.data.total && <button className="adm-btn-ghost" type="button"
                onClick={() => setSearch({ ...current.search, offset: current.search.offset + PAGE_SIZE })}>הבא</button>}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

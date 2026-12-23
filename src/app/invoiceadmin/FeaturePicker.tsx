"use client";
import type { Meta } from "./AdminApp";

export interface FeatureChoice { profile: string; overrides: Record<string, boolean> }

const GROUP_HE: Record<string, string> = { sales: "מכירות ולקוחות", money: "כסף והנהלת חשבונות", team: "צוות", tools: "כלים" };

/** What a business gets, by profile with a switch per feature (the same list the apps hide by). */
export default function FeaturePicker({ meta, value, onChange }: { meta: Meta; value: FeatureChoice; onChange: (v: FeatureChoice) => void }) {
  const profile = meta.featureProfiles.find((p) => p.key === value.profile) ?? meta.featureProfiles[meta.featureProfiles.length - 1]!;
  const base = new Set(profile.features);
  const on = (key: string) => value.overrides[key] ?? base.has(key);
  const toggle = (key: string, next: boolean) => {
    const overrides = { ...value.overrides };
    if (next === base.has(key)) delete overrides[key]; else overrides[key] = next;
    onChange({ ...value, overrides });
  };
  const groups = [...new Set(meta.features.map((f) => f.group))];
  return (
    <div>
      <label className="adm-field"><span>חבילת יכולות</span>
        <select className="adm-select" value={value.profile} onChange={(e) => onChange({ profile: e.target.value, overrides: {} })}>
          {meta.featureProfiles.map((p) => <option key={p.key} value={p.key}>{p.label} — {p.hint}</option>)}
        </select>
      </label>
      <p className="adm-sub">חשבוניות, קבלות, לקוחות ופריטים פתוחים תמיד. אפשר להדליק או לכבות כל יכולת בנפרד, והשינוי מגיע ללקוח תוך שניות.</p>
      {groups.map((g) => (
        <fieldset key={g} style={{ border: 0, padding: 0, margin: "8px 0" }}>
          <legend className="adm-h3">{GROUP_HE[g] ?? g}</legend>
          <div className="adm-grid">
            {meta.features.filter((f) => f.group === g).map((f) => (
              <label key={f.key} className="adm-check" title={f.hint}>
                <input type="checkbox" checked={on(f.key)} onChange={(e) => toggle(f.key, e.target.checked)} /> {f.label}
                {f.key in value.overrides && <em className="adm-muted"> (שונה מהחבילה)</em>}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

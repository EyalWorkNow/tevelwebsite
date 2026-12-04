"use client";
import { useState } from "react";
import type { AccountBusiness } from "./Accounts";
import type { Meta } from "./AdminApp";
import BusinessPicker from "./BusinessPicker";
import CreateUser from "./CreateUser";

export default function AccountantRegistration({ meta, onCreated }: {
  meta: Meta;
  onCreated: (userId: string) => void;
}) {
  const [selected, setSelected] = useState<AccountBusiness | null>(null);
  return <>
    <BusinessPicker activeOnly heading="הוספת רואה חשבון" description="בחרו את העסק שאליו ישויך חשבון רואה החשבון החדש."
      selectedId={selected?.businessId} onSelect={setSelected} onClear={() => setSelected(null)} />
    {selected && <CreateUser key={selected.businessId} meta={meta} onCreated={onCreated}
      accountantBusiness={{ id: selected.businessId, name: selected.tradingName ?? selected.legalName }} />}
  </>;
}

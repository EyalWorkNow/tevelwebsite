// WebAuthn with the browser's own JSON helpers (no library).
type Options = Record<string, unknown>;
type Static = { parseRequestOptionsFromJSON: (o: Options) => PublicKeyCredentialRequestOptions; parseCreationOptionsFromJSON: (o: Options) => PublicKeyCredentialCreationOptions };

function helpers(): Static {
  const pk = (typeof PublicKeyCredential === "undefined" ? undefined : PublicKeyCredential) as unknown as Static | undefined;
  if (!pk?.parseRequestOptionsFromJSON) throw new Error("הדפדפן לא תומך במפתחות גישה. צריך לעדכן אותו.");
  return pk;
}
const json = (c: Credential | null) => (c as unknown as { toJSON: () => unknown }).toJSON();

export async function getPasskeyAssertion(options: Options) {
  return json(await navigator.credentials.get({ publicKey: helpers().parseRequestOptionsFromJSON(options) }));
}
export async function createPasskey(options: Options) {
  return json(await navigator.credentials.create({ publicKey: helpers().parseCreationOptionsFromJSON(options) }));
}

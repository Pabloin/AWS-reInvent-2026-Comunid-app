import { t } from "./translations";
import { tenantStorageKey } from "../../shared/tenant";
export type GuestProfile = {
  id: string;
  name: string;
  email: string | null;
  emailVerified?: boolean;
  contactConsent: boolean;
  eventId: string;
  countryCode?: string;
  profileId?: string;
  profileConsent?: boolean;
  communityRole?: string;
  photoVersion?: string;
  photoDataUrl?: string;
};

export type GuestSession = {
  guest: GuestProfile;
  token: string;
};
export type EmailLinkPending = { emailSent: true };

const storageKey = tenantStorageKey("comunid:guest-session");

export function readGuestSession(): GuestSession | null {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!stored?.guest?.id || !stored?.guest?.name || !stored?.token) return null;
    if (stored.token === "local-demo" && stored.guest.countryCode && stored.guest.profileConsent && !stored.guest.profileId) {
      stored.guest.profileId = `member-${stored.guest.id}`;
    }
    return stored;
  } catch {
    return null;
  }
}

export function saveGuestSession(session: GuestSession | null): void {
  if (session) localStorage.setItem(storageKey, JSON.stringify(session));
  else localStorage.removeItem(storageKey);
}

async function guestRequest<T>(
  apiBaseUrl: string,
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Guest ${token}` } : {}),
    },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const message = ({ participant_country_required: t("Esta persona todavía no indicó su país. Pedile que complete su perfil."), self_encounter_not_allowed: t("No podés registrar un encuentro con tu propio QR."), invalid_country: t("Elegí un país válido."), country_required: t("Completá tu país para publicar tu perfil."), public_profile_consent_required: t("Confirmá que aceptás publicar tu nombre y país.") } as Record<string,string>)[data.error];
    const error = new Error(message || t("No pudimos completar la solicitud. Intentá de nuevo."));
    throw error;
  }
  return response.json() as Promise<T>;
}

export async function createGuest(name: string, email: string, apiBaseUrl: string, details: { countryCode?: string; profileConsent?: boolean; communityRole?: string; language?: string } = {}): Promise<GuestSession | EmailLinkPending> {
  const normalized = name.trim().replace(/\s+/g, " ");
  if (normalized.length < 2 || normalized.length > 60) {
    throw new Error(t("Ingresá un nombre de 2 a 60 caracteres."));
  }
  if (!apiBaseUrl) {
    const id = crypto.randomUUID();
    return {
      guest: {
        id,
        name: normalized,
        email: email.trim() || null,
        contactConsent: false,
        eventId: "nerdearla-2026",
        ...details,
        ...(details.countryCode && details.profileConsent ? { profileId: `member-${id}` } : {}),
      },
      token: "local-demo",
    };
  }
  return guestRequest<GuestSession | EmailLinkPending>(apiBaseUrl, "/guests", {
    method: "POST",
    body: JSON.stringify({ name: normalized, email: email.trim() || null, ...details }),
  });
}

export async function updateGuestProfile(session: GuestSession, apiBaseUrl: string, name: string, email: string, details: { countryCode?: string; profileConsent?: boolean; communityRole?: string; language?:string } = {}): Promise<GuestSession | EmailLinkPending> {
  const normalized = name.trim().replace(/\s+/g, " ");
  if (normalized.length < 2 || normalized.length > 60) throw new Error(t("Ingresá un nombre de 2 a 60 caracteres."));
  if (!apiBaseUrl) return { ...session, guest: { ...session.guest, name: normalized, email: email.trim() || null, ...details, ...(details.countryCode && details.profileConsent ? { profileId: `member-${session.guest.id}` } : {}) } };
  const result = await guestRequest<{ guest: GuestProfile } | EmailLinkPending>(apiBaseUrl, "/guests/me/profile", {
    method: "PUT", body: JSON.stringify({ name: normalized, email: email.trim() || null, ...details }),
  }, session.token);
  if ("emailSent" in result) return result;
  return { ...session, guest: result.guest };
}

export async function completeEmailPassport(token:string, apiBaseUrl:string):Promise<GuestSession> {
  return guestRequest(apiBaseUrl,"/guests/email/complete",{method:"POST",body:JSON.stringify({token})});
}

export async function refreshGuest(session: GuestSession, apiBaseUrl: string): Promise<GuestSession> {
  if (!apiBaseUrl) return session;
  const result = await guestRequest<{ guest: GuestProfile }>(apiBaseUrl, "/guests/me", {}, session.token);
  return { ...session, guest: result.guest };
}

export async function setGuestPresence(session: GuestSession, apiBaseUrl: string, online: boolean): Promise<void> {
  await guestRequest(apiBaseUrl, "/guests/me/presence", { method: online ? "PUT" : "DELETE" }, session.token);
}

export async function listGuestEncounters(session: GuestSession, apiBaseUrl: string): Promise<{ encounters: Array<{ profileId: string; collectedAt: string; eventId: string; countryCode?: string; profileName?: string; communityRole?: string; hasPhoto?: boolean }> }> {
  return guestRequest(apiBaseUrl, "/guests/me/encounters", {}, session.token);
}

export async function recordGuestEncounter(session: GuestSession, apiBaseUrl: string, profileId: string): Promise<{collectedAt:string; countryCode?:string; profileName?:string; communityRole?:string}> {
  return guestRequest(apiBaseUrl, "/guests/me/encounters", {
    method: "POST",
    body: JSON.stringify({ profileId }),
  }, session.token);
}

export async function setGuestContact(session: GuestSession, apiBaseUrl: string, email: string): Promise<GuestSession> {
  if (!apiBaseUrl) {
    return { ...session, guest: { ...session.guest, email: email.trim().toLowerCase(), contactConsent: true } };
  }
  const result = await guestRequest<{ guest: GuestProfile }>(apiBaseUrl, "/guests/me/contact", {
    method: "PUT",
    body: JSON.stringify({ email, consent: true }),
  }, session.token);
  return { ...session, guest: result.guest };
}

export async function removeGuestContact(session: GuestSession, apiBaseUrl: string): Promise<GuestSession> {
  if (!apiBaseUrl) {
    return { ...session, guest: { ...session.guest, email: null, contactConsent: false } };
  }
  const result = await guestRequest<{ guest: GuestProfile }>(apiBaseUrl, "/guests/me/contact", {
    method: "DELETE",
  }, session.token);
  return { ...session, guest: result.guest };
}

export async function saveEncounterPhoto(session: GuestSession, apiBaseUrl: string, profileId: string, photoDataUrl: string): Promise<void> {
  await guestRequest(apiBaseUrl, `/guests/me/encounters/${encodeURIComponent(profileId)}/photo`, { method: "PUT", body: JSON.stringify({ photoDataUrl }) }, session.token);
}
export async function loadEncounterPhoto(session: GuestSession, apiBaseUrl: string, profileId: string): Promise<Blob> {
  const response = await fetch(`${apiBaseUrl}/guests/me/encounters/${encodeURIComponent(profileId)}/photo`, { headers: { authorization: `Guest ${session.token}` }, cache: "no-store" });
  if (!response.ok) throw new Error(t("encounterPhoto.loadError"));
  return response.blob();
}
export async function prepareEncounterPhoto(source: string): Promise<string> {
  const img = new Image();
  img.src = source;
  await img.decode();
  const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error(t("encounterPhoto.saveError"));
  context.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", .8);
}

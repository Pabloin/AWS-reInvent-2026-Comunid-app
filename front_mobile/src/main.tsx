import { ProfilePhoto, guestPhotoUrl } from "./ProfilePhoto";
import { ParticipantMessages } from "./ParticipantMessages";
import { LanguageSelector } from "./LanguageSelector";
import { CommunityRoleIcon, CommunityRoleSelector, communityRoleLabel } from "./community-roles";
import { t, useLanguage } from "./translations";
import { tenantId, tenantStorageKey, tenantApiBase, tenantProfileUrl } from "../../shared/tenant";
import React, { useEffect, useMemo, useRef, useState, lazy, Suspense, type FormEvent } from "react";
import ReactDOM from "react-dom/client";
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  Compass,
  Gift,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  QrCode,
  ScanLine,
  Sparkles,
  Trophy,
  Users,
  UserRound,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { demoProfiles } from "./demo-data";
import { heroPhotoUrl } from "./heroPhotos";
import { AuthScreen } from "./AuthScreen";
import {
  accessToken,
  authEnabled,
  currentSession,
  logout,
  updateAttendeeProfile,
  type AttendeeSession,
} from "./auth";
import {
  createGuest,
  completeEmailPassport,
  listGuestEncounters,
  readGuestSession,
  recordGuestEncounter,
  saveEncounterPhoto,
  prepareEncounterPhoto,
  refreshGuest,
  removeGuestContact,
  saveGuestSession,
  setGuestContact,
  setGuestPresence,
  updateGuestProfile,
  type GuestSession,
} from "./guest";
import {
  collectEncounter,
  profileIdFromQr,
  questProgress,
  roleLabels,
  type BuilderProfile,
  type Encounter,
} from "./domain";
import { nativeAndroid, nativeBadgeUrl, scanNativeBadge, takeNativeSelfie } from "./native";
import { countryExperience } from "../../shared/countries";
import { CountryOptions, OwnBadge } from "./CountryFields";
const CountryPassport = lazy(() => import("./CountryPassport").then(module => ({ default: module.CountryPassport })));
import { collectedCountries, countryName, passportGoalReached } from "./country-passport";
import "./styles.css";

type View =
  | "welcome"
  | "guest-entry"
  | "login"
  | "discover"
  | "profile"
  | "scan"
  | "selfie"
  | "success"
  | "passport";
const countriesMode = countryExperience(tenantId);
const encounterKey = tenantStorageKey("comunid:encounters");
const apiBaseUrl = tenantApiBase(import.meta.env.VITE_API_BASE_URL);
type LiveHero = { profileId: string; name: string; latitude: number; longitude: number; accuracy: number; updatedAt: string };
const featuredHeroProfiles: BuilderProfile[] = [
  { id: "matias-kreder", name: "Matias Kreder", role: "hero", title: "AWS Hero", city: "", community: "", superpower: "", askMeAbout: "", story: "", color: "#C8FF3D" },
  { id: "rossana-suarez", name: "Rossana Suarez (Roxs)", role: "hero", title: "AWS Hero", city: "", community: "", superpower: "", askMeAbout: "", story: "", color: "#C8FF3D" },
  { id: "ricardo-ceci", name: "Ricardo Ceci", role: "hero", title: "AWS Hero", city: "", community: "", superpower: "", askMeAbout: "", story: "", color: "#C8FF3D" },
  { id: "damian-olguin", name: "Damian Olguin", role: "hero", title: "AWS Hero", city: "", community: "", superpower: "", askMeAbout: "", story: "", color: "#C8FF3D" },
];
function heroMapUrl(hero: LiveHero): string {
  const { latitude, longitude } = hero;
  const latitudeSpan = 0.0025;
  const longitudeSpan = latitudeSpan / Math.max(Math.cos(latitude * Math.PI / 180), 0.2);
  const query = new URLSearchParams({
    bbox: [longitude - longitudeSpan, latitude - latitudeSpan, longitude + longitudeSpan, latitude + latitudeSpan].join(","),
    layer: "mapnik",
    marker: `${latitude},${longitude}`,
  });
  return `https://www.openstreetmap.org/export/embed.html?${query}`;
}
function readEncounters(): Encounter[] {
  try {
    const value = JSON.parse(localStorage.getItem(encounterKey) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
function Avatar({
  profile,
  large = false,
}: {
  profile: BuilderProfile;
  large?: boolean;
}) {
  const photoUrl = profile.photoDataUrl || (!tenantId ? heroPhotoUrl(profile.id) : null) || (profile.id.startsWith("member-") ? apiBaseUrl + "/profiles/" + profile.id + "/photo" + (profile.photoVersion ? "?v=" + profile.photoVersion : "") : null);
  const [photoFailed, setPhotoFailed] = useState(false);
  useEffect(() => setPhotoFailed(false), [photoUrl]);
  const showPhoto = photoUrl && !photoFailed;
  return (
    <span
      className={`avatar ${large ? "avatar-large" : ""} ${showPhoto ? "avatar-photo" : ""} ${showPhoto ? `avatar-${profile.id}` : ""}`}
      style={{ "--accent": profile.color } as React.CSSProperties}
    >
      {showPhoto ? <img src={photoUrl} alt="" loading="lazy" onError={() => setPhotoFailed(true)} /> : profile.name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
function Brand() {
  return (
    <span className="brand-wrap">
      <img className="brand-logo brand-logo-dark" src="/brand/logo-comunid-app-dark.png" alt="comunid.app" />
      <img className="brand-logo brand-logo-light" src="/brand/logo-comunid-app.png" alt="" aria-hidden="true" />
    </span>
  );
}

function App() {
  const { language, copy } = useLanguage();
  const [eventName, setEventName] = useState(tenantId === "reinvent" ? "re:Invent 2026" : import.meta.env.VITE_EVENT_NAME || tenantId || "Nerdearla 2026");
  useEffect(() => {
    if (!tenantId || !apiBaseUrl) return;
    let active = true;
    fetch(`${apiBaseUrl}/health`).then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => { if (active && data.tenant?.name) setEventName(data.tenant.name); if (active && data.eventId) setEventId(data.eventId); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);
  const [eventId, setEventId] = useState(import.meta.env.VITE_EVENT_ID || "nerdearla-2026");
  const [view, setView] = useState<View>("welcome");
  const [nativeLink, setNativeLink] = useState<{ url: string } | null>(null);
  const [restoredPhoto, setRestoredPhoto] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<AttendeeSession | null>(null);
  const [guest, setGuest] = useState<GuestSession | null>(readGuestSession);
  const [messageContact, setMessageContact] = useState<Pick<BuilderProfile, "id" | "name"> | null>(null);
  const [online, setOnline] = useState(false);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState("");
  const [onlineProfiles, setOnlineProfiles] = useState<string[]>([]);
  const [guestName, setGuestName] = useState("");
  const [guestCountry, setGuestCountry] = useState("");
  const [guestRole, setGuestRole] = useState("community-member");
  const [profileRole, setProfileRole] = useState("community-member");
  const [guestProfileConsent, setGuestProfileConsent] = useState(false);
  const [profileCountry, setProfileCountry] = useState("");
  const [profileConsent, setProfileConsent] = useState(false);
  const [newCountry, setNewCountry] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestSubmitted, setGuestSubmitted] = useState(false);
  const [guestError, setGuestError] = useState("");
  const [guestEmailSent,setGuestEmailSent]=useState("");
  const [profileEmailSent,setProfileEmailSent]=useState("");
  const recoveryRequest=useRef<Promise<GuestSession>|null>(null);
  const [contactEmail, setContactEmail] = useState("");
  const [contactConsent, setContactConsent] = useState(false);
  const [contactBusy, setContactBusy] = useState(false);
  const [contactMessage, setContactMessage] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [profiles, setProfiles] = useState<BuilderProfile[]>(tenantId ? [] : demoProfiles);
  const [liveHeroes, setLiveHeroes] = useState<LiveHero[]>([]);
  const [mapHeroId, setMapHeroId] = useState<string | null>(null);
  const [communityOpen, setCommunityOpen] = useState(false);
  const [mapDismissed, setMapDismissed] = useState(false);
  const mapHero = liveHeroes.find((hero) => hero.profileId === mapHeroId);
  useEffect(() => {
    if (communityOpen && !mapDismissed && !mapHeroId && liveHeroes.length > 0) {
      setMapHeroId(liveHeroes[0].profileId);
    }
  }, [communityOpen, liveHeroes, mapDismissed, mapHeroId]);
  const [encounters, setEncounters] = useState<Encounter[]>(() =>
    apiBaseUrl ? [] : readEncounters(),
  );
  const [pending, setPending] = useState<BuilderProfile | null>(null);
  const [selected, setSelected] = useState<BuilderProfile | null>(null);
  const [selfie, setSelfie] = useState<string | null>(null);
  const [savingEncounter, setSavingEncounter] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const deepLinkHandled = useRef(false);
  const collectedIds = useMemo(
    () => new Set(encounters.map((item) => item.builderId)),
    [encounters],
  );
  const collectedProfiles = profiles.filter((profile) =>
    collectedIds.has(profile.id),
  );
  const passportCountries = useMemo(() => collectedCountries(encounters), [encounters, language]);
  const passportPeopleCount = new Set(encounters.map(item=>item.builderId)).size;
  const passportCompleted = passportGoalReached(passportPeopleCount,passportCountries.length);
  const heroEncounters = collectedProfiles.filter((profile) => profile.role === "hero").length;
  const builderEncounters = collectedProfiles.filter((profile) => profile.role === "builder").length;
  const studentEncounters = collectedProfiles.filter((profile) => profile.role === "student").length;
  const userGroupBadgeEarned = collectedProfiles.length >= 3;
  const rewardUnlocked =
    collectedProfiles.length >= 5 &&
    heroEncounters >= 2 &&
    builderEncounters >= 1 &&
    userGroupBadgeEarned &&
    studentEncounters >= 1;
  useEffect(() => {
    setContactEmail(guest?.guest.email ?? "");
  }, [guest?.guest.email]);
  useEffect(() => {
    setProfileName(session?.name || guest?.guest.name || "");
    setProfileEmail(session?.email || guest?.guest.email || "");
    setProfileCountry(guest?.guest.countryCode || "");
    setProfileRole(guest?.guest.communityRole || "community-member");
    setProfileConsent(guest?.guest.profileConsent === true);
  }, [session, guest?.guest.name, guest?.guest.email, guest?.guest.countryCode, guest?.guest.profileConsent, guest?.guest.communityRole]);
  useEffect(() => {
    if (!apiBaseUrl)
      localStorage.setItem(encounterKey, JSON.stringify(encounters));
  }, [encounters]);
  useEffect(() => {
    let active = true;
    currentSession()
      .then(async (current) => {
        if (!active) return;
        setSession(current);
        if (current) {
          setView("discover");
        } else {
          const storedGuest = readGuestSession();
          if (storedGuest) {
            try {
              const verifiedGuest = await refreshGuest(storedGuest, apiBaseUrl);
              if (!active) return;
              setGuest(verifiedGuest);
              saveGuestSession(verifiedGuest);
              setView("discover");
            } catch {
              if (!active) return;
              setGuest(null);
              saveGuestSession(null);
              setAuthMessage(t("Tu acceso de invitado venció. Creá uno nuevo para continuar."));
              setView("welcome");
            }
          } else {
            setView("welcome");
          }
        }
        if (active) setAuthReady(true);
      })
      .catch(() => {
        if (active) {
          setAuthMessage(t("No pudimos verificar tu sesión."));
          setAuthReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if ((!session && !guest) || !apiBaseUrl) return;
    let active = true;
    const load = session
      ? accessToken().then((token) =>
          fetch(`${apiBaseUrl}/me/encounters`, {
            headers: { authorization: `Bearer ${token}` },
          }).then((response) =>
            response.ok
              ? response.json()
              : Promise.reject(new Error(t("No pudimos cargar tu pasaporte."))),
          ),
        )
      : listGuestEncounters(guest!, apiBaseUrl);
    load
      .then((data) => {
        if (!active) return;
        setEncounters(
          Array.isArray(data.encounters)
            ? data.encounters.map(
                (item: {
                  profileId: string;
                  collectedAt: string;
                  eventId: string;
                  countryCode?: string;
                  profileName?: string;
                  communityRole?: string;
                  hasPhoto?: boolean;
                }) => ({
                  builderId: item.profileId,
                  collectedAt: item.collectedAt,
                  eventId: item.eventId,
                  countryCode: item.countryCode,
                  profileName: item.profileName,
                  communityRole: item.communityRole,
                  hasPhoto: item.hasPhoto,
                }),
              )
            : [],
        );
      })
      .catch(() => {
        if (active)
          setAuthMessage(
            t("No pudimos cargar tu pasaporte. Recargá la página para volver a intentar."),
          );
      });
    return () => { active = false; };
  }, [session, guest?.token]);
  useEffect(() => {
    if (!apiBaseUrl) return;
    let active = true;
    const refresh = () => fetch(apiBaseUrl + "/profiles")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (active && Array.isArray(data.profiles))
          setProfiles(data.profiles);
      })
      .catch(() => undefined);
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    if (!countriesMode || !apiBaseUrl || !guest) return;
    let active = true;
    let first = true;
    const refresh = () => fetch(`${apiBaseUrl}/guests/live`).then(response => response.ok ? response.json() : Promise.reject()).then(data => { if (active && Array.isArray(data.profileIds)) { setOnlineProfiles(data.profileIds); if (first) { setOnline(Boolean(guest.guest.profileId && data.profileIds.includes(guest.guest.profileId))); first = false; } } }).catch(() => undefined);
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [guest?.token]);
  useEffect(() => {
    if (!online || !guest || !apiBaseUrl) return;
    const renew = () => { void setGuestPresence(guest, apiBaseUrl, true).catch(() => { setOnline(false); setOnlineError(t("No pudimos actualizar tu estado. Intentá de nuevo.")); }); };
    const resume = () => { if (document.visibilityState === "visible") renew(); };
    const timer = window.setInterval(renew, 45000);
    document.addEventListener("visibilitychange", resume);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", resume); };
  }, [online, guest?.token]);
  useEffect(() => {
    if (!apiBaseUrl || countriesMode) return;
    let active = true;
    const refresh = () => fetch(`${apiBaseUrl}/community/live`)
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => { if (active) setLiveHeroes(Array.isArray(data.people) ? data.people : []); })
      .catch(() => { if (active) setLiveHeroes([]); });
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    if (deepLinkHandled.current || (!session && !guest)) return;
    const id = profileIdFromQr(nativeLink?.url || window.location.href, tenantId);
    const profile = profiles.find((item) => item.id === id);
    if (profile) {
      deepLinkHandled.current = true;
      setPending(profile);
      setSelfie(null);
      setView("selfie");
    }
  }, [profiles, session, guest, nativeLink]);
  useEffect(() => {
    if (!nativeAndroid) return;
    let active = true;
    const listeners: Array<{ remove: () => Promise<void> }> = [];
    const keep = async (listener: Promise<{ remove: () => Promise<void> }>) => {
      const handle = await listener;
      if (active) listeners.push(handle); else await handle.remove();
    };
    void import("@capacitor/app").then(async ({ App: NativeApp }) => {
      const receive = (url: string) => {
        const badge = nativeBadgeUrl(url);
        if (!active || !badge || !profileIdFromQr(badge, tenantId)) return;
        deepLinkHandled.current = false;
        setNativeLink({ url: badge });
      };
      await keep(NativeApp.addListener("appUrlOpen", ({ url }) => receive(url)));
      await keep(NativeApp.addListener("appRestoredResult", (result) => {
        if (active && result.pluginId === "Camera" && result.success && typeof result.data?.webPath === "string") setRestoredPhoto(result.data.webPath);
      }));
      const launch = await NativeApp.getLaunchUrl();
      if (launch) receive(launch.url);
    }).catch(() => { if (active) setMessage(t("No pudimos abrir el enlace. Podés escanear el QR desde la app.")); });
    return () => { active = false; listeners.forEach((handle) => { void handle.remove(); }); };
  }, []);
  useEffect(() => {
    if (!restoredPhoto || (!session && !guest)) return;
    let saved: { profileId?: string; owner?: string };
    try { saved = JSON.parse(localStorage.getItem(tenantStorageKey("comunid:pending-camera-profile")) || "{}"); } catch { return; }
    if (saved.owner !== (guest?.guest.id || session?.userId)) { setRestoredPhoto(null); return; }
    const profile = profiles.find((item) => item.id === saved.profileId);
    if (!profile) return;
    setPending(profile); setSelfie(restoredPhoto); setView("selfie"); setRestoredPhoto(null);
  }, [restoredPhoto, profiles, session, guest]);
  useEffect(() => {
    if (!nativeAndroid) return;
    let active = true;
    let handle: { remove: () => Promise<void> } | undefined;
    void import("@capacitor/app").then(async ({ App: NativeApp }) => {
      const listener = await NativeApp.addListener("backButton", () => {
        if (["welcome", "discover"].includes(view)) void NativeApp.minimizeApp();
        else go(view === "selfie" ? "scan" : view === "guest-entry" ? "welcome" : "discover");
      });
      if (active) handle = listener; else await listener.remove();
    });
    return () => { active = false; void handle?.remove(); };
  }, [view, session, guest]);
  function stopCamera() {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    frameRef.current = null;
    streamRef.current = null;
    setCameraOpen(false);
  }
  useEffect(() => stopCamera, []);
  function go(next: View) {
    stopCamera();
    setMessage("");
    setView(
      !session && !guest && !["welcome", "login", "guest-entry"].includes(next)
        ? "guest-entry"
        : next,
    );
    window.scrollTo(0, 0);
  }
  function start() {
    if (guest) go("discover");
    else go("guest-entry");
  }
  async function beginAsGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuestSubmitted(true);
    setGuestError("");
    const nameInvalid = guestName.trim().length < 2 || guestName.trim().length > 60;
    const emailInvalid = (!countriesMode || guestEmail.trim().length > 0) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim());
    const firstInvalid = nameInvalid ? "guest-name" : countriesMode && !guestCountry ? "guest-country" : countriesMode && !guestProfileConsent ? "guest-consent" : emailInvalid ? "guest-email" : "";
    if (firstInvalid) { document.getElementById(firstInvalid)?.focus(); return; }
    setGuestBusy(true);
    try {
      if (authEnabled && !apiBaseUrl) throw new Error(t("La API no está configurada."));
      const created = await createGuest(guestName, guestEmail, apiBaseUrl, countriesMode ? { countryCode: guestCountry, profileConsent: guestProfileConsent, communityRole: guestRole, language } : {});
      if ("emailSent" in created) {setGuestEmailSent(guestEmail.trim());return;}
      saveGuestSession(created);
      setGuest(created);
      setSession(null);
      setEncounters([]);
      setContactEmail("");
      setContactConsent(false);
      setView("discover");
      window.scrollTo(0, 0);
    } catch (error) {
      setGuestError(
        error instanceof Error && !error.message.startsWith("guest_api_")
          ? error.message
          : t("No pudimos crear tu pasaporte. Intentá de nuevo."),
      );
    } finally {
      setGuestBusy(false);
    }
  }
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!guest && !session) return;
    setProfileBusy(true);
    setProfileMessage("");
    try {
      if (guest) {
        const updated = await updateGuestProfile(guest, apiBaseUrl, profileName, profileEmail, countriesMode ? { countryCode: profileCountry, profileConsent, communityRole: profileRole, language } : {});
        if ("emailSent" in updated) {setProfileEmailSent(profileEmail.trim());return;}
        saveGuestSession(updated);
        setGuest(updated);
        setProfileName(updated.guest.name);
        setProfileEmail(updated.guest.email || "");
        setProfileMessage(t("Perfil actualizado."));
      } else {
        await updateAttendeeProfile(profileName, profileEmail);
        const current = await currentSession();
        if (current) setSession(current);
        setProfileMessage(t("Nombre actualizado. Si cambiaste el correo, Cognito puede pedirte que lo confirmes antes de usarlo para iniciar sesión."));
      }
    } catch (error) {
      setProfileMessage(error instanceof Error ? error.message : t("No pudimos guardar los cambios."));
    } finally { setProfileBusy(false); }
  }
  async function authenticated() {
    const current = await currentSession();
    if (!current) {
      setAuthMessage(t("No pudimos iniciar tu sesión."));
      return;
    }
    setAuthMessage("");
    setSession(current);
    setEncounters([]);
    setView("discover");
    window.scrollTo(0, 0);
  }
  async function endSession() {
    localStorage.removeItem(tenantStorageKey("comunid:pending-camera-profile"));
    setRestoredPhoto(null);
    try {
      if (guest && online && apiBaseUrl) await setGuestPresence(guest, apiBaseUrl, false).catch(() => undefined);
      setOnline(false);
      if (session) await logout();
      if (guest) saveGuestSession(null);
      setSession(null);
      setGuest(null);
      setEncounters([]);
      setView("welcome");
    } catch {
      setAuthMessage(t("No pudimos cerrar la sesión. Intentá de nuevo."));
    }
  }
  const participantRows: BuilderProfile[] = guest?.guest.profileId ? [
    { id: guest.guest.profileId, name: guest.guest.name, role: "builder", communityRole: guest.guest.communityRole, photoVersion: guest.guest.photoVersion, photoDataUrl: !apiBaseUrl ? guest.guest.photoDataUrl : undefined, countryCode: guest.guest.countryCode, title: "", city: "", community: "", superpower: "", askMeAbout: "", story: "", color: "#A35CFF" },
    ...profiles.filter(profile => profile.id !== guest.guest.profileId),
  ] : profiles;
  async function toggleOnline() {
    if (!guest || onlineBusy) return;
    setOnlineBusy(true); setOnlineError("");
    try {
      const next = !online;
      if (apiBaseUrl) await setGuestPresence(guest, apiBaseUrl, next);
      setOnline(next);
      const id = guest.guest.profileId;
      if (id) setOnlineProfiles(current => next ? [...new Set([...current, id])] : current.filter(item => item !== id));
    } catch { setOnlineError(t("No pudimos actualizar tu estado. Intentá de nuevo.")); }
    finally { setOnlineBusy(false); }
  }
  async function submitContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!guest || !rewardUnlocked || !contactConsent) return;
    setContactBusy(true);
    setContactMessage("");
    try {
      const updated = await setGuestContact(guest, apiBaseUrl, contactEmail);
      saveGuestSession(updated);
      setGuest(updated);
      setContactMessage(t("Listo. Guardamos tu correo para novedades de la comunidad."));
    } catch {
      setContactMessage(t("No pudimos guardar tu correo. Intentá de nuevo."));
    } finally {
      setContactBusy(false);
    }
  }
  async function withdrawContact() {
    if (!guest) return;
    setContactBusy(true);
    setContactMessage("");
    try {
      const updated = await removeGuestContact(guest, apiBaseUrl);
      saveGuestSession(updated);
      setGuest(updated);
      setContactConsent(false);
      setContactMessage(t("Quitamos tu correo. Tu pasaporte sigue disponible."));
    } catch {
      setContactMessage(t("No pudimos quitar tu correo. Intentá de nuevo."));
    } finally {
      setContactBusy(false);
    }
  }
  function badgeFound(payload: string) {
    const id = profileIdFromQr(nativeAndroid ? nativeBadgeUrl(payload) || "" : payload, tenantId);
    const profile = profiles.find((item) => item.id === id);
    if (!profile) throw new Error(t("Este badge no pertenece al evento actual."));
    stopCamera();
    setPending(profile);
    setSelfie(null);
    go("selfie");
  }
  function readFrame() {
    const video = videoRef.current,
      canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;
    if (
      video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
      video.videoWidth
    ) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0);
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(image.data, image.width, image.height, {
          inversionAttempts: "attemptBoth",
        });
        if (code?.data) {
          try {
            badgeFound(code.data);
            return;
          } catch (error) {
            setMessage(
              error instanceof Error ? error.message : t("No pudimos leer el QR."),
            );
          }
        }
      }
    }
    frameRef.current = requestAnimationFrame(readFrame);
  }
  async function openCamera(mode: "scan" | "selfie") {
    setMessage(t("Abriendo cámara…"));
    try {
      if (nativeAndroid) {
        if (mode === "scan") {
          const badge = await scanNativeBadge();
          if (badge) badgeFound(badge); else setMessage(t("Escaneo cancelado. Podés volver a intentarlo."));
        } else {
          if (pending) localStorage.setItem(tenantStorageKey("comunid:pending-camera-profile"), JSON.stringify({ profileId: pending.id, owner: guest?.guest.id || session?.userId }));
          setSelfie(await takeNativeSelfie());
          setMessage("");
        }
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode === "scan" ? "environment" : "user" },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(async () => {
        if (!videoRef.current || streamRef.current !== stream) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setMessage(
          mode === "scan"
            ? t("Mantené el badge dentro del recuadro.")
            : t("Ubíquense los dos dentro del marco."),
        );
        if (mode === "scan")
          frameRef.current = requestAnimationFrame(readFrame);
      });
    } catch {
      setMessage(
        t("No se pudo completar la captura. Revisá el permiso de cámara o volvé a intentarlo."),
      );
    }
  }
  function captureSelfie() {
    const video = videoRef.current,
      canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    setSelfie(canvas.toDataURL("image/jpeg", 0.82));
    stopCamera();
  }
  async function finishEncounter() {
    if (!pending || savingEncounter) return;
    setSavingEncounter(true);
    try {
      let recorded: {collectedAt:string;countryCode?:string;profileName?:string;communityRole?:string} | undefined;
      if (session && authEnabled) {
        if (!apiBaseUrl) throw new Error(t("La API no está configurada."));
        const token = await accessToken();
        const response = await fetch(`${apiBaseUrl}/encounters`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ profileId: pending.id }),
        });
        if (!response.ok)
          throw new Error(
            t("Encontramos el badge, pero no pudimos guardar el encuentro. Probá de nuevo."),
          );
      } else if (guest && apiBaseUrl) {
        recorded = await recordGuestEncounter(guest, apiBaseUrl, pending.id);
        if (countriesMode && selfie) {
          try { await saveEncounterPhoto(guest, apiBaseUrl, pending.id, await prepareEncounterPhoto(selfie)); }
          catch { throw new Error(t("encounterPhoto.saveError")); }
        }
      }
      localStorage.removeItem(tenantStorageKey("comunid:pending-camera-profile"));
      setNewCountry(Boolean(recorded?.countryCode && !passportCountries.some(item => item.code === recorded.countryCode)));
      setEncounters((current) => {
        const next = collectEncounter(current, pending.id, eventId, recorded);
        return countriesMode && selfie && guest && apiBaseUrl ? next.map(item => item.builderId === pending.id && item.eventId === eventId ? { ...item, hasPhoto: true } : item) : next;
      });
      go("success");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : t("No se pudo guardar el encuentro."),
      );
    } finally { setSavingEncounter(false); }
  }
  const inApp = !["welcome", "login", "guest-entry"].includes(view);
  useEffect(()=>{
    if(!authReady || !apiBaseUrl)return;
    if(!recoveryRequest.current){
      const params=new URLSearchParams(window.location.hash.slice(1));
      const token=params.get("passportRecovery");if(!token)return;
      params.delete("passportRecovery");
      const hash=params.toString();
      window.history.replaceState(null,"",window.location.pathname+window.location.search+(hash?"#"+hash:""));
      recoveryRequest.current=completeEmailPassport(token,apiBaseUrl);
    }
    let active=true;
    void recoveryRequest.current.then(restored=>{
      if(!active)return;saveGuestSession(restored);setGuest(restored);setSession(null);setEncounters([]);setView("discover");setGuestEmailSent("");setProfileEmailSent("");
    }).catch(()=>{if(active)setAuthMessage(t("No pudimos completar la solicitud. Intentá de nuevo."));});
    return()=>{active=false;};
  },[authReady]);
  if (!authReady)
    return (
      <div className="app-shell auth-loading" role="status">{t("Cargando tu pasaporte…")}</div>
    );
  return (
    <div className="app-shell">
      {view === "welcome" && (
        <main className="intro-screen">
          <div className="intro-top">
            <Brand />
            <LanguageSelector />
          </div>
          <span className="event-pill intro-event"><MapPin size={14} /> {tenantId === "reinvent" ? "re:Invent 2026" : eventName}</span>
          <div className="intro-art" aria-hidden="true">
            <div className="art-orbit" />
            <div className="art-book">
              <div className="art-page">
                <span className="art-logo">
                  ✦<br />
                  ●●●
                </span>
                <small>comunid.app</small>
                <i>{t("PASAPORTE DE ENCUENTROS")}</i>
              </div>
              <div className="art-page art-stamps">
                <span>
                  ✦<br />HERO</span>
                <span>
                  ✧<br />BUILDER</span>
                <span>
                  ✦<br />COMMUNITY</span>
                <span>＋</span>
              </div>
            </div>
          </div>
          <div className="intro-copy">
            <h1>
              {copy.community}
              <br />
              <em>{copy.adventure}</em>
            </h1>
            <p>{copy.intro}</p>
            <button className="primary-button" type="button" onClick={start}>
              {copy.start} <ChevronRight size={20} />
            </button>
            {authEnabled && (
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  go("login");
                }}
              >{t("Ya tengo cuenta")} <ChevronRight size={17} />
              </button>
            )}
          </div>
        </main>
      )}
      {view === "guest-entry" && (
        <main className="login-screen guest-entry-screen">
          <LanguageSelector />
          <button
            className="icon-button login-back"
            type="button"
            onClick={() => go("welcome")}
            aria-label={t("Volver")}
          >
            <ArrowLeft size={22} />
          </button>
          <Brand />
          <div className="guest-entry-art" aria-hidden="true">
            <div className="guest-entry-orbit" />
            <span className="guest-entry-emblem">
              <Users size={56} />
              <Sparkles size={20} />
            </span>
          </div>
          <div className="login-hero guest-entry-copy">
            <span className="eyebrow">{countriesMode ? t("guest.eventPassport").toUpperCase() : t("TU PASAPORTE EMPIEZA ACÁ")}</span>
            <h1 className="guest-entry-title">{countriesMode ? <>{t("guest.createPassport")} <em>{t("guest.passport")}</em></> : <>{t("Entrá como")} <em>{t("invitado")}</em></>}
            </h1>
            {!countriesMode && <p>{t("Decinos cómo te llamás y salí a conocer gente. Sin correo ni contraseña.")}</p>}
          </div>
          <form noValidate onSubmit={(event) => void beginAsGuest(event)}>
            <label htmlFor="guest-name">{t("Tu nombre")}</label>
            <div className="input-wrap">
              <Users size={20} />
              <input
                id="guest-name"
                aria-invalid={guestSubmitted && (guestName.trim().length < 2 || guestName.trim().length > 60)}
                aria-describedby={guestSubmitted && (guestName.trim().length < 2 || guestName.trim().length > 60) ? "guest-name-error" : undefined}
                type="text"
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
                placeholder={t("¿Cómo te llamás?")}
                autoComplete="given-name"
                minLength={2}
                maxLength={60}
                required
                disabled={guestBusy}
              />
            </div>
            {guestSubmitted && (guestName.trim().length < 2 || guestName.trim().length > 60) && <p id="guest-name-error" className="field-error" role="alert">{t("validation.name")}</p>}
            {countriesMode && <><label htmlFor="guest-country">{t("Tu país o territorio")}</label><select id="guest-country" aria-invalid={guestSubmitted && !guestCountry} aria-describedby={guestSubmitted && !guestCountry ? "guest-country-error" : undefined} className="country-select" value={guestCountry} onChange={event=>setGuestCountry(event.target.value)} required disabled={guestBusy}><CountryOptions /></select>{guestSubmitted && !guestCountry && <p id="guest-country-error" className="field-error" role="alert">{t("validation.country")}</p>}</>}
            {countriesMode && <CommunityRoleSelector name="guest-role" value={guestRole} onChange={setGuestRole} disabled={guestBusy} />}
            <label htmlFor="guest-email">{countriesMode ? t("Tu correo (opcional y privado)") : t("Tu correo electrónico")}</label>
            <div className="input-wrap">
              <Mail size={20} />
              <input id="guest-email" aria-invalid={guestSubmitted && (!countriesMode || !!guestEmail.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim())} aria-describedby={guestSubmitted && (!countriesMode || !!guestEmail.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim()) ? "guest-email-error" : undefined} type="email" value={guestEmail} onChange={(event) => setGuestEmail(event.target.value)} placeholder={t("tu@email.com")} autoComplete="email" required={!countriesMode} disabled={guestBusy} />
            </div>
            {guestSubmitted && (!countriesMode || !!guestEmail.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim()) && <p id="guest-email-error" className="field-error" role="alert">{t("validation.email")}</p>}
            {!countriesMode && <p className="guest-entry-note">{t("Revisá que el correo esté bien escrito: lo usaremos para compartirte el premio cuando completes el pasaporte. Podés editarlo después desde Mi perfil.")}</p>}
            {countriesMode && <><label className="country-consent"><input id="guest-consent" aria-invalid={guestSubmitted && !guestProfileConsent} aria-describedby={guestSubmitted && !guestProfileConsent ? "guest-consent-error" : undefined} type="checkbox" checked={guestProfileConsent} onChange={event=>setGuestProfileConsent(event.target.checked)} required disabled={guestBusy} />{t("Acepto que mi nombre y país aparezcan en la comunidad y en mi QR. Mi correo permanece privado.")}</label>{guestSubmitted && !guestProfileConsent && <p id="guest-consent-error" className="field-error" role="alert">{t("validation.consent")}</p>}</>}
            {guestEmailSent && <p className="email-link-status" role="status" aria-label={t("recovery.sent")}><Mail size={20}/><Check size={16}/>{guestEmailSent}</p>}
            {guestError && <p className="auth-error" role="alert">{t(guestError)}</p>}
            <button className="primary-button" type="submit" disabled={guestBusy}>
              {guestBusy ? t("Creando pasaporte…") : t("Empezar a explorar")}
              <ChevronRight size={20} />
            </button>
          </form>
          {authEnabled && (
            <button
              className="text-button"
              type="button"
              onClick={() => {
                setAuthMode("login");
                go("login");
              }}
            >{t("Ya tengo una cuenta")} <ChevronRight size={17} />
            </button>
          )}
        </main>
      )}
      {view === "login" &&
        (authEnabled ? (
          <AuthScreen
            key={authMode}
            brand={<Brand />}
            initialMode={authMode}
            onBack={() => go("welcome")}
            onAuthenticated={() => void authenticated()}
          />
        ) : (
          <main className="login-screen">
            <button
              className="icon-button login-back"
              type="button"
              onClick={() => go("welcome")}
              aria-label={t("Volver")}
            >
              <ArrowLeft size={22} />
            </button>
            <Brand />
            <div className="login-hero">
              <span className="login-mark">
                ✦<br />
                ●●●
              </span>
              <h1>{t("Volvé a tu")}<br />
                <em>{t("comunidad")}</em>
              </h1>
              <p>{t("Ingresá para continuar tu pasaporte.")}</p>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (email.trim()) start();
              }}
            >
              <label htmlFor="login-email">{t("Correo electrónico")}</label>
              <div className="input-wrap">
                <Mail size={20} />
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t("tu@email.com")}
                  required
                  autoComplete="email"
                />
              </div>
              <p className="demo-note">{t("Vista de demo: tu progreso se guarda en este dispositivo.")}</p>
              <button className="primary-button" type="submit">{t("Continuar en demo")} <ChevronRight size={20} />
              </button>
            </form>
            <button className="text-button" type="button" onClick={start}>{t("Explorar sin correo")} <ChevronRight size={17} />
            </button>
          </main>
        ))}
      {authMessage && (
        <div className="global-message" role="alert">
          {t(authMessage)}
        </div>
      )}
      {inApp && (
        <header
          className={`topbar ${view === "success" ? "topbar-light" : ""}`}
        >
          {view === "selfie" ? (
            <button
              className="icon-button"
              type="button"
              onClick={() => go(view === "selfie" ? "scan" : "discover")}
              aria-label={t("Volver")}
            >
              <ArrowLeft size={20} />
            </button>
          ) : null}
          <button
            className="brand-button"
            onClick={() => go("discover")}
            type="button"
          >
            <Brand />
          </button>
          {session || guest ? (
            <div className="topbar-actions">
              {view !== "profile" && <button className="profile-shortcut" type="button" onClick={() => go("profile")} aria-label={t("Abrir mi perfil")}><UserRound size={19} /><span>{guest?.guest.name || session?.name || t("Mi perfil")}</span></button>}
              <button className="topbar-disconnect" type="button" onClick={() => void endSession()} aria-label={t("Desconectar")} title={t("Desconectar")}>
                <LogOut size={18} />
              </button>
            </div>
          ) : view === "scan" || view === "selfie" ? (
            <span className="icon-button top-action">
              <Camera size={20} />
            </span>
          ) : (
            <span className="event-pill">
              <MapPin size={13} /> {eventName}
            </span>
          )}
        </header>
      )}
      {countriesMode && guest && <ParticipantMessages hideButton={view === "profile"} key={guest.guest.id} guest={guest} apiBaseUrl={apiBaseUrl} online={online} onlineProfiles={onlineProfiles} profiles={participantRows} contact={messageContact} onContact={setMessageContact} />}
      {view === "discover" && (
        <main className="page discover-page">
          <span className="eyebrow">{guest && !session ? t("HOLA, {name}", { name: guest.guest.name.toUpperCase() }) : eventName.toUpperCase()}</span>
          <h1>{countriesMode ? <>{t("Descubrí")} <em>{t("el evento")}</em><br /><em className="discover-live-title">{t("discover.live")}</em></> : <>{t("Explorá")} <em>{t("el evento")}</em></>}</h1>
          <p className="page-subtitle">
            {countriesMode ? t("Conocé personas de todo el mundo. Cada encuentro suma un país a tu pasaporte.") : t("Conocé a los Heroes de la comunidad y mirá quiénes comparten su ubicación en vivo.")}
          </p>
          {countriesMode ? <section className="country-discover"><h2>{t("Personas de la comunidad")}</h2><p className="page-subtitle">{t("Conocé a quienes participan del evento.")}</p><section className="participant-presence"><div>{guest ? <ProfilePhoto compact guest={guest} apiBaseUrl={apiBaseUrl} onSave={updated=>{saveGuestSession(updated);setGuest(updated);}}/> : <Users size={20} />}<div className="presence-identity"><strong>{guest?.guest.name || session?.name || t("Mi perfil")}</strong><small>{guest?.guest.countryCode ? countryName(guest.guest.countryCode) : t("País sin indicar")} · {communityRoleLabel(guest?.guest.communityRole)}</small></div><span className={online ? "presence-status online" : "presence-status"} aria-hidden="true" /><button type="button" className="presence-button" onClick={()=>void toggleOnline()} disabled={!guest || onlineBusy} aria-pressed={online}>{online ? t("Salir de línea") : t("Ponerme en línea")}</button></div>{onlineError && <p role="alert">{onlineError}</p>}</section><div className="featured-hero-list">{participantRows.filter(profile=>profile.countryCode).map(profile=>{const own=profile.id===guest?.guest.profileId;const Row=own?"div":"button";return <Row className="featured-hero-card" key={profile.id} type={own?undefined:"button"} onClick={own?undefined:()=>setMessageContact(profile)}><Avatar profile={profile} /><span><strong>{profile.name}</strong><small className="participant-role"><CommunityRoleIcon role={profile.communityRole}/>{communityRoleLabel(profile.communityRole)}</small><small>{countryName(profile.countryCode)}</small>{onlineProfiles.includes(profile.id) && <small className="participant-online">● {t("En línea")}</small>}</span>{!own && <b>{t("messages.send")} <ChevronRight size={16} /></b>}</Row>;})}</div>{!participantRows.some(profile=>profile.countryCode)&&<p className="country-empty">{t("Todavía no hay otras personas publicadas. Compartí el enlace de re:Invent para invitar a tu próximo encuentro.")}</p>}</section> : <><section className="featured-heroes" aria-label={t("Heroes destacados")}>
            <h2>{t("Conocé a los Heroes")}</h2>
            <p>{tenantId && !profiles.some((profile) => profile.role === "hero") ? t("Todavía no hay Heroes publicados en esta comunidad.") : t("Elegí a uno para ver su perfil.")}</p>
            <div className="featured-hero-list">
              {(tenantId ? profiles.filter((profile) => profile.role === "hero") : featuredHeroProfiles).map((featured) => {
                const profile = profiles.find((item) => item.id === featured.id) || featured;
                const photo = tenantId ? null : heroPhotoUrl(profile.id);
                return (
                  <button key={profile.id} className="featured-hero-card" type="button" onClick={() => setSelected(profile)}>
                    {photo ? <img src={photo} alt="" loading="lazy" /> : <Avatar profile={profile} />}
                    <span><strong>{profile.name}</strong><small>{profile.community || profile.title}</small></span>
                    <b>{t("Ver perfil")} <ChevronRight size={16} /></b>
                  </button>
                );
              })}
            </div>
          </section>
          <button className="community-live-toggle" type="button" onClick={() => setCommunityOpen((open) => {
            const next = !open;
            if (next) setMapDismissed(false);
            return next;
          })} aria-expanded={communityOpen}>
            <Users size={19} /> {t("Comunidad en vivo")} <span>{liveHeroes.length}</span><ChevronRight size={18} />
          </button>
          {communityOpen && <section className="live-heroes" aria-label={t("Personas compartiendo ubicación")}>
            <span className="eyebrow">{t("COMPARTEN UBICACIÓN AHORA")}</span>
            <h2>{t("Comunidad en vivo")}</h2>
            <p>{t("Solo aparecen quienes activaron voluntariamente su ubicación. Puede variar dentro del edificio.")}</p>
            {liveHeroes.length === 0 ? <p className="community-empty">{t("Todavía no hay personas compartiendo su ubicación.")}</p> : liveHeroes.map((hero) => {
              const profile = profiles.find((item) => item.id === hero.profileId);
              const photo = (!tenantId ? heroPhotoUrl(hero.profileId) : null) || (hero.profileId.startsWith("member-") ? apiBaseUrl + "/profiles/" + hero.profileId + "/photo" : null);
              return <button key={hero.profileId} className="live-hero" type="button" onClick={() => { setMapDismissed(false); setMapHeroId(hero.profileId); }} aria-expanded={mapHeroId === hero.profileId}>
                {photo ? <img className="live-hero-photo" src={photo} alt="" loading="lazy" /> : <span className="live-hero-pulse" aria-hidden="true" />}
                <span><strong>{hero.name}</strong><small>{profile?.community || profile?.title || "Hero"} {t("· precisión ±")}{Math.round(hero.accuracy)} {t("m · Ver mapa")}</small></span>
                <span aria-hidden="true">⌖</span>
              </button>;
            })}
            {mapHero && <div className="live-hero-map">
              <div className="live-hero-map-header"><strong>{t("Ubicación de")} {mapHero.name}</strong><button type="button" onClick={() => { setMapHeroId(null); setMapDismissed(true); }} aria-label={t("Cerrar mapa")}><X size={18} /></button></div>
              <iframe title={t("Mapa de {name}", { name: mapHero.name })} src={heroMapUrl(mapHero)} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
              <small>{t("Mapa: © OpenStreetMap contributors · La posición puede variar dentro del edificio.")}</small>
            </div>}
          </section>}</>}
        </main>
      )}
      {view === "profile" && (
        <main className="page account-page">
          {countriesMode ? <><span className="eyebrow">{t("Mi perfil").toUpperCase()}</span><h1>{t("profile.titleStart")} <em>{t("profile.titleEnd")}</em></h1></> : <><span className="eyebrow">{t("MI CUENTA")}</span><h1>{t("Mi perfil")}</h1><p className="page-subtitle">{t("Revisá tus datos. Usaremos tu correo para compartirte un premio cuando completes el pasaporte.")}</p></>}
          {countriesMode && guest && <OwnBadge profileId={guest.guest.profileId} name={guest.guest.name} country={guest.guest.countryCode} role={guest.guest.communityRole} photo={guestPhotoUrl(guest,apiBaseUrl)} photoEditor={!guestPhotoUrl(guest,apiBaseUrl) ? <ProfilePhoto compact guest={guest} apiBaseUrl={apiBaseUrl} onSave={updated=>{saveGuestSession(updated);setGuest(updated);}}/> : undefined} localDemo={guest.token === "local-demo"} />}
          <form className="account-card" aria-label={t("Datos de tu perfil")} onSubmit={(event) => void saveProfile(event)}>
            <div className="account-card-header">{countriesMode && guest ? <ProfilePhoto guest={guest} apiBaseUrl={apiBaseUrl} onSave={updated=>{saveGuestSession(updated);setGuest(updated);}}/> : <span className="account-avatar"><UserRound size={28} /></span>}<LanguageSelector /></div>
            <label htmlFor="profile-name">{t("Nombre")}</label><input id="profile-name" className="profile-edit-input" value={profileName} onChange={(event) => setProfileName(event.target.value)} minLength={2} maxLength={60} required disabled={profileBusy} />
            {countriesMode && <CommunityRoleSelector name="profile-role" value={profileRole} onChange={setProfileRole} disabled={profileBusy} />}
            {countriesMode && <><label htmlFor="profile-country">{t("País o territorio")}</label><select id="profile-country" className="country-select" value={profileCountry} onChange={event=>setProfileCountry(event.target.value)} required disabled={profileBusy}><CountryOptions /></select><label className="country-consent"><input type="checkbox" checked={profileConsent} onChange={event=>setProfileConsent(event.target.checked)} required disabled={profileBusy} />{t("Acepto publicar mi nombre y país en la comunidad y generar mi QR.")}</label></>}
            <label htmlFor="profile-email">{t("Correo electrónico")}{countriesMode ? t(" (opcional)") : ""}</label><input id="profile-email" className="profile-edit-input" type="email" value={profileEmail} onChange={(event) => {setProfileEmail(event.target.value);setProfileEmailSent("");}} maxLength={254} required={!countriesMode} disabled={profileBusy} />
            {!countriesMode && <p>{t("Podés corregir estos datos en cualquier momento. El correo sirve para enviarte el premio al completar el pasaporte.")}</p>}
            <button className="primary-button" type="submit" disabled={profileBusy}>{profileBusy ? t("Guardando…") : t("Guardar cambios")}</button>
            {profileEmailSent && <p className="email-link-status" role="status" aria-label={t("recovery.sent")}><Mail size={20}/><Check size={16}/>{profileEmailSent}</p>}
            {profileMessage && <p role="status">{t(profileMessage)}</p>}
          </form>
        </main>
      )}
      {view === "passport" && countriesMode && <Suspense fallback={<main className="page"><p>{t("Cargando tu mapa…")}</p></main>}><CountryPassport guest={guest} apiBaseUrl={apiBaseUrl} profileId={guest?.guest.profileId || session?.userId} online={online} encounters={encounters} profiles={profiles} country={guest?.guest.countryCode} role={guest?.guest.communityRole} name={guest?.guest.name || session?.name || t("Mi perfil")} brand={<Brand />} /></Suspense>}
      {view === "passport" && !countriesMode && (
        <main className="page passport-page">
          <div className="page-center">
            <h1>{t("Mi pasaporte")}</h1>
            <h2>{eventName}</h2>
            <p>{t("Coleccioná encuentros. Conectá con la comunidad.")}</p>
          </div>
          <div className="passport-ticket">
            <div className="ticket-brand">
              <Brand />
              {guest && !session && (
                <small>{t("PARTICIPANTE INVITADO")}<br />
                  <b>{guest.guest.name}</b>
                </small>
              )}
              <small>{t("EVENTO")}<br />
                <b>{eventName}</b>
              </small>
              <small>{t("AÑO")}<br />
                <b>2026</b>
              </small>
            </div>
            <span className="ticket-portrait">
              <Users size={54} />
            </span>
            <div className="ticket-progress">
              <strong>
                {countriesMode ? t(passportCountries.length === 1 ? "{count} país desbloqueado" : "{count} países desbloqueados", { count: passportCountries.length }) : t("{count} de 5 encuentros", { count: Math.min(collectedProfiles.length, 5) })}
              </strong>
              <div className="segments">
                {Array.from({ length: 5 }, (_, index) => (
                  <i
                    key={index}
                    className={index < collectedProfiles.length ? "filled" : ""}
                  />
                ))}
              </div>
            </div>
            <span className="ticket-stamp">{t("COMUNIDAD")}<br />{t("CONECTA")}<br />{t("EXPLORA")}</span>
          </div>
          <div className="badge-grid">
            {(
              [
                { role: "hero", label: "Hero", count: heroEncounters, target: 2 },
                { role: "builder", label: "Builder", count: builderEncounters, target: 1 },
                { role: "community", label: t("User Group"), count: userGroupBadgeEarned ? 1 : 0, target: 1 },
                { role: "student", label: "Student", count: studentEncounters, target: 1 },
              ] as const
            ).map(({ role, label, count, target }) => {
              const found = count >= target;
              return (
                <div
                  className={found ? "badge-item earned" : "badge-item"}
                  key={role}
                >
                  <span className="hex-badge">
                    {found ? <Users size={30} /> : <LockKeyhole size={24} />}
                  </span>
                  <strong>
                    {t(label)}
                  </strong>
                  <small>{Math.min(count, target)}/{target}</small>
                </div>
              );
            })}
          </div>
          <div className="reward-card">
            <Gift size={36} />
            <span>
              <small>{rewardUnlocked ? t("PREMIO DESBLOQUEADO") : t("PRÓXIMO PREMIO")}</small>
              <strong>
                {!rewardUnlocked
                  ? `${countriesMode ? t(passportCountries.length === 1 ? "{count} país desbloqueado" : "{count} países desbloqueados", { count: passportCountries.length }) : t("{count} de 5 encuentros", { count: Math.min(collectedProfiles.length, 5) })}`
                  : t("¡Desbloqueado!")}
              </strong>
              <small>{rewardUnlocked ? t("Completaste 2 Heroes, 1 Builder, User Group y 1 Student.") : t("Meta: 2 Heroes, 1 Builder, User Group y 1 Student.")}</small>
            </span>
            <ChevronRight size={20} />
          </div>
          {guest && !session && rewardUnlocked && (
            <section className="guest-contact-card" aria-labelledby="guest-contact-title">
              <span className="eyebrow">{t("SEGUÍ EN CONTACTO")}</span>
              <h2 id="guest-contact-title">{t("La comunidad sigue después del evento.")}</h2>
              <p>{t("Dejanos un correo correcto para poder compartirte el premio que desbloqueaste al completar el pasaporte. Podés corregirlo en Mi perfil.")}</p>
              {guest.guest.contactConsent && guest.guest.email ? (
                <div className="guest-contact-saved">
                  <span><Check size={18} /> {guest.guest.email}</span>
                  <button type="button" onClick={() => void withdrawContact()} disabled={contactBusy}>{t("Quitar correo")}</button>
                </div>
              ) : (
                <form onSubmit={(event) => void submitContact(event)}>
                  <label htmlFor="guest-contact-email">{t("Correo electrónico")}</label>
                  <div className="input-wrap">
                    <Mail size={20} />
                    <input
                      id="guest-contact-email"
                      type="email"
                      value={contactEmail}
                      onChange={(event) => setContactEmail(event.target.value)}
                      placeholder={t("tu@email.com")}
                      autoComplete="email"
                      required
                      disabled={contactBusy}
                    />
                  </div>
                  <label className="guest-contact-consent">
                    <input
                      type="checkbox"
                      checked={contactConsent}
                      onChange={(event) => setContactConsent(event.target.checked)}
                      required
                      disabled={contactBusy}
                    />{t("Autorizo que nos contacten por correo para compartir mi premio.")}</label>
                  <button className="primary-button" type="submit" disabled={contactBusy || !contactConsent}>
                    {contactBusy ? t("Guardando…") : t("Quiero seguir en contacto")}
                    <ChevronRight size={18} />
                  </button>
                </form>
              )}
              {contactMessage && <p className="guest-contact-message" role="status">{t(contactMessage)}</p>}
            </section>
          )}
          {collectedProfiles.length > 0 && (
            <section className="passport-people">
              <h2>{t("Tus encuentros")}</h2>
              {collectedProfiles.map((profile) => (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => setSelected(profile)}
                >
                  <Avatar profile={profile} />
                  <span>
                    <strong>{profile.name}</strong>
                    <small>
                      {t(roleLabels[profile.role])} · {profile.city}
                    </small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </section>
          )}
          {authEnabled && (
            <button
              className="text-button signout-button"
              type="button"
              onClick={() => void endSession()}
            >{t("Cerrar sesión")}</button>
          )}
        </main>
      )}
      {view === "scan" && (
        <main className="page camera-page">
          <div className={countriesMode ? "scan-page-heading" : "page-center"}>
            <h1>{t("Escanear")} <em>{t("badge")}</em>
            </h1>
            <p className="page-subtitle">{t("Apuntá al QR de la persona que conociste")}</p>
          </div>
          <Steps stage={1} />
          <div className={`camera-stage ${cameraOpen ? "camera-active" : ""}`}>
            {cameraOpen ? (
              <video ref={videoRef} muted playsInline />
            ) : (
              <div className="camera-placeholder">
                <QrCode size={105} />
                <span>{t("El encuentro empieza con un hola")}</span>
              </div>
            )}
            <button className="scan-frame" type="button" onClick={() => (cameraOpen ? stopCamera() : openCamera("scan"))} aria-label={cameraOpen ? t("Cerrar cámara") : t("Abrir cámara")}>
              <i />
              <i />
              <i />
              <i />
            </button>
            <canvas ref={canvasRef} hidden />
          </div>
          <p className="camera-hint">
            {t(message) || t("Escaneá el QR del badge para continuar")}
          </p>
          <div className="camera-controls">
            <span />
            <button
              className="shutter"
              type="button"
              onClick={() => (cameraOpen ? stopCamera() : openCamera("scan"))}
              aria-label={cameraOpen ? t("Cerrar cámara") : t("Abrir cámara")}
            >
              <ScanLine size={31} />
            </button>
            <span className="camera-tip">{t("Después, sacate")}<br />{t("una foto para")}<br />{t("sumar el encuentro")}</span>
          </div>

        </main>
      )}
      {view === "selfie" && (
        <main className="page camera-page">
          <div className="page-center">
            <h1>{t("Selfie del")} <em>{t("encuentro")}</em>
            </h1>
            <p>{t("Sacá una foto juntos para completar el encuentro.")}</p>
          </div>
          <Steps stage={2} />
          <div className="camera-stage selfie-stage">
            {selfie ? (
              <img src={selfie} alt={t("Selfie del encuentro")} />
            ) : cameraOpen ? (
              <video ref={videoRef} muted playsInline />
            ) : (
              <div className="camera-placeholder">
                <Users size={105} />
                <span>{t("Una foto para recordar este encuentro")}</span>
              </div>
            )}
            <button className="selfie-frame" type="button" onClick={() => selfie ? setSelfie(null) : cameraOpen ? captureSelfie() : openCamera("selfie")} aria-label={selfie ? t("Repetir selfie") : cameraOpen ? t("Sacar selfie") : t("Abrir cámara")} />
            <canvas ref={canvasRef} hidden />
          </div>
          <div className="selfie-with">
            <Avatar profile={pending || profiles[0]} />
            <span>{t("Con")} {pending?.name || t("tu nueva conexión")} ·{" "}
              <em>{pending ? t(roleLabels[pending.role]) : ""}</em>
            </span>
          </div>
          <p className="camera-hint">
            {t(message) ||
              t(countriesMode && guest && apiBaseUrl ? "encounterPhoto.private" : "La foto queda en esta sesión y no se sube al servidor.")}
          </p>
          <div className="camera-controls">
            <button
              className="round-button"
              type="button"
              onClick={() => {
                setSelfie(null);
                if (cameraOpen) stopCamera();
              }}
              aria-label={t("Repetir foto")}
            >
              <X size={22} />
            </button>
            <button
              className="shutter selfie-shutter"
              type="button"
              onClick={() =>
                selfie
                  ? setSelfie(null)
                  : cameraOpen
                    ? captureSelfie()
                    : openCamera("selfie")
              }
              aria-label={
                selfie
                  ? t("Repetir selfie")
                  : cameraOpen
                    ? t("Sacar selfie")
                    : t("Abrir cámara")
              }
            >
              <Camera size={28} />
            </button>
            <span className="camera-tip">{t("Sacá la foto")}<br />{t("para ganar tu sello")}</span>
          </div>
          <button
            className="primary-button finish-button"
            type="button"
            disabled={!pending || savingEncounter}
            onClick={finishEncounter}
          >
            {selfie ? t("Guardar encuentro") : t("Continuar sin foto")}
            <ChevronRight size={20} />
          </button>
        </main>
      )}
      {view === "success" && pending && (
        <main className="page success-page">
          <div className="page-center">
            <span className="confetti">✦ &nbsp; ✧ &nbsp; ✦</span>
            <h1>{t("¡Encuentro")}<br />
              <em>{t("registrado!")}</em>
            </h1>
            <p>{countriesMode ? newCountry ? t("¡Un nuevo país en tu pasaporte!") : t("Un nuevo encuentro, una historia más.") : t("Nueva persona en tu comunidad.")}</p>
          </div>
          <div className="success-photo">
            {selfie ? (
              <img src={selfie} alt={t("Selfie del encuentro")} />
            ) : (
              <div className="success-avatar">
                <Avatar profile={pending} large />
              </div>
            )}
            <span className="photo-sparkle">✦</span>
          </div>
          <div className="success-person">
            <Avatar profile={pending} />
            <span>
              <small>{countriesMode ? countryName(pending.countryCode).toUpperCase() : t("{role} ENCONTRADO", { role: t(roleLabels[pending.role]).toUpperCase() })}</small>
              <strong>
                {pending.name} · {t(roleLabels[pending.role])}
              </strong>
              <small>{t("Nueva persona en tu comunidad.")}</small>
            </span>
            <span className="seal">{t("SELLO")}<br />✦
            </span>
          </div>
          <div className="success-progress">
            <span>
              <small>{t("TU PASAPORTE")}</small>
              <strong>
                {countriesMode ? t(passportCountries.length === 1 ? "{count} país desbloqueado" : "{count} países desbloqueados", { count: passportCountries.length }) : t("{count} de 5 encuentros", { count: Math.min(collectedProfiles.length, 5) })}
              </strong>
            </span>
            <BookOpen size={24} />
            <div className="progress-track">
              <i
                style={{
                  width: `${Math.min(100, ((countriesMode ? Math.max(passportPeopleCount,passportCountries.length) : collectedProfiles.length) / 5) * 100)}%`,
                }}
              />
            </div>
          </div>
          <div className="success-reward">
            {countriesMode && passportCompleted ? <Trophy size={27}/> : <Gift size={27} />}
            <span>
              <strong>{countriesMode ? passportCompleted ? t("reward.complete") : newCountry ? t("¡Nuevo país desbloqueado!") : t("¡Encuentro registrado!") : rewardUnlocked ? t("¡Premio desbloqueado!") : t("¡Nuevo sello desbloqueado!")}</strong>
              <small>{countriesMode ? passportCompleted ? t("reward.unlockedHint") : t("Mirá tu colección en el mapa del pasaporte.") : rewardUnlocked ? t("Visitá tu pasaporte para verlo.") : t("Sumás un sello a tu pasaporte.")}</small>
            </span>
            <Sparkles size={19} />
          </div>
          <button
            className="primary-button"
            type="button"
            onClick={() => go("passport")}
          >{t("Ver mi pasaporte")} <ChevronRight size={20} />
          </button>
          <button
            className="text-button"
            type="button"
            onClick={() => go("discover")}
          >{t("Seguir explorando")}</button>
        </main>
      )}
      {inApp && (
        <nav className="bottom-nav" aria-label={t("Navegación principal")}>
          <button
            className={view === "discover" ? "active" : ""}
            type="button"
            onClick={() => go("discover")}
          >
            <Compass size={21} />
            <span>{copy.discover}</span>
          </button>
          <button
            className={
              ["scan", "selfie", "success"].includes(view) ? "active" : ""
            }
            type="button"
            onClick={() => go("scan")}
          >
            <ScanLine size={22} />
            <span>{copy.scan}</span>
          </button>
          <button
            className={view === "passport" ? "active" : ""}
            type="button"
            onClick={() => go("passport")}
          >
            <BookOpen size={22} />
            <span>{copy.passport}</span>
          </button>
          <button
            className={view === "profile" ? "active" : ""}
            type="button"
            onClick={() => go("profile")}
          >
            <UserRound size={21} />
            <span>{t("Mi perfil")}</span>
          </button>
        </nav>
      )}
      {selected && (
        <ProfileDialog
          profile={selected}
          collected={collectedIds.has(selected.id)}
          onClose={() => setSelected(null)}
          onScan={() => {
            setSelected(null);
            go("scan");
          }}
        />
      )}
    </div>
  );
}
function Steps({ stage }: { stage: 1 | 2 }) {
  useLanguage();
  return (
    <div className="steps">
      <span className={stage === 1 ? "current" : "done"}>
        {stage === 1 ? "1" : <Check size={16} />}
        <small>{t("Escanear")}</small>
      </span>
      <i />
      <span className={stage === 2 ? "current" : ""}>
        2<small>{t("Selfie")}</small>
      </span>
      <i />
      <span>
        3<small>{t("Sello")}</small>
      </span>
    </div>
  );
}
function ProfileDialog({
  profile,
  collected,
  onClose,
  onScan,
}: {
  profile: BuilderProfile;
  collected: boolean;
  onClose: () => void;
  onScan: () => void;
}) {
  useLanguage();
  const [qr, setQr] = useState("");
  useEffect(() => {
    if (!collected) return;
    const url = tenantId ? window.location.origin : import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin;
    QRCode.toDataURL(tenantProfileUrl(url, profile.id), {
      width: 250,
      margin: 1,
    }).then(setQr);
  }, [profile.id, collected]);
  return (
    <div className="sheet-backdrop" onMouseDown={onClose}>
      <section
        className="profile-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t("Perfil de {name}", { name: profile.name })}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="sheet-close"
          type="button"
          onClick={onClose}
          aria-label={t("Cerrar")}
        >
          <X size={20} />
        </button>
        <div className="sheet-identity">
          <Avatar profile={profile} large />
          <span>
            <small>{countriesMode && profile.communityRole ? communityRoleLabel(profile.communityRole) : t(roleLabels[profile.role])}</small>
            <h2>{profile.name}</h2>
            <p>{profile.title}</p>
          </span>
        </div>
        {(profile.city || profile.community) && <p className="location-line">
          <MapPin size={16} /> {[profile.city, profile.community].filter(Boolean).join(" · ")}
        </p>}
        {profile.story && <p className="profile-story">{profile.story}</p>}
        {profile.superpower && <div className="detail-block">
          <Sparkles size={21} />
          <span>
            <small>{t("SUPERPODER EN LA COMUNIDAD")}</small>
            <strong>{profile.superpower}</strong>
          </span>
        </div>}
        {profile.askMeAbout && <div className="detail-block">
          <Users size={21} />
          <span>
            <small>{t("PARA EMPEZAR UNA CHARLA")}</small>
            <strong>{t("Preguntame sobre")} {profile.askMeAbout.toLowerCase()}.
            </strong>
          </span>
        </div>}
        {collected ? (
          <div className="qr-share">
            {qr && <img src={qr} alt={t("QR de {name}", { name: profile.name })} />}
            <span>
              <strong>{t("En tu pasaporte")}</strong>
              <small>{t("Compartí este código para presentar a esta persona.")}</small>
            </span>
          </div>
        ) : (
          <button className="primary-button" type="button" onClick={onScan}>
            <ScanLine size={20} /> {t("Escanear su badge")}</button>
        )}
      </section>
    </div>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

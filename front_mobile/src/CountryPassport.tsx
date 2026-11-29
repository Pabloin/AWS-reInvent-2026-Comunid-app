import { t, useLanguage } from "./translations";
import { useMemo, useState, type ReactNode } from "react";
import { LockKeyhole, Users } from "lucide-react";
import world from "@svg-maps/world";
import type { BuilderProfile, Encounter } from "./domain";
import { communityRoles, communityRoleLabel, CommunityRoleIcon } from "./community-roles";
import { collectedCountries, countryName, mapCountryCode } from "./country-passport";

export function CountryPassport({encounters,profiles,name,brand}:{encounters:Encounter[];profiles:BuilderProfile[];name:string;brand:ReactNode}) {
  const { language } = useLanguage();
  const collection=useMemo(()=>collectedCountries(encounters),[encounters,language]);
  const people=useMemo(()=>[...new Map(encounters.map(item=>[`${item.eventId}:${item.builderId}`,item])).values()],[encounters]);
  const unlocked=new Set(collection.map(item=>item.code));
  const [selected,setSelected]=useState("");
  const [zoom,setZoom]=useState(1);
  const selectedCountry=collection.find(item=>item.code===selected);
  return <main className="page country-passport"><span className="eyebrow">{t("RE:INVENT 2026 · MI PASAPORTE")}</span><h1>{t("Un mundo de")} <em>{t("encuentros.")}</em></h1><p className="page-subtitle">{t("Cada persona tiene una historia. Cada país, una nueva conexión.")}</p>
    <section className="passport-ticket reinvent-ticket" aria-label={t("Mi pasaporte")}>
      <div className="ticket-brand">{brand}<small>{t("PARTICIPANTE INVITADO")}<br /><b>{name}</b></small><small>{t("EVENTO")}<br /><b>re:Invent 2026</b></small></div>
      <span className="ticket-portrait"><Users size={42} /></span>
      <div className="ticket-progress"><strong>{collection.length} {collection.length===1?t("país desbloqueado"):t("países desbloqueados")} · {people.length} {t("personas conocidas")}</strong></div>
      <span className="ticket-stamp">{t("COMUNIDAD")}<br />{t("CONECTA")}<br />{t("EXPLORA")}</span>
    </section>
    <section className="reinvent-stamps" aria-label={t("Sellos de la comunidad")}><h2>{t("Sellos de la comunidad")}</h2><div className="badge-grid">{communityRoles.map(stampRole=>{const count=people.filter(person=>{const profile=profiles.find(item=>item.id===person.builderId);return (person.communityRole || (profile ? profile.communityRole || "community-member" : undefined))===stampRole;}).length;return <div className={count ? "badge-item earned" : "badge-item"} key={stampRole}><span className="hex-badge">{count ? <CommunityRoleIcon role={stampRole} /> : <LockKeyhole size={24} />}</span><strong>{communityRoleLabel(stampRole)}</strong><small>{count}</small></div>;})}</div></section>
    <div className="country-stats"><div><strong>{collection.length}</strong><span>{collection.length===1?t("país desbloqueado"):t("países desbloqueados")}</span></div><div><strong>{people.length}</strong><span>{t("personas conocidas")}</span></div></div>
    <section className="world-map-card" aria-label={t("Mapa de países recolectados")}><div className="world-map-heading"><h2>{t("Tu mundo compartido")}</h2><div><button type="button" onClick={()=>setZoom(value=>Math.max(1,value-.5))} disabled={zoom===1} aria-label={t("Alejar mapa")}>−</button><button type="button" onClick={()=>setZoom(value=>Math.min(3,value+.5))} disabled={zoom===3} aria-label={t("Acercar mapa")}>+</button></div></div>
      <div className="world-map-scroll" tabIndex={0} aria-label={t("Mapa mundial; usá el zoom y desplazate para explorar")}><svg viewBox={world.viewBox} style={{width:`${zoom*100}%`}} role="group" aria-label={`${collection.length} ${t("países desbloqueados")}`}>
        {world.locations.map((location: {id:string;name:string;path:string})=>{const code=mapCountryCode(location.id);const earned=unlocked.has(code);return <path key={location.id} d={location.path} className={`${earned?"country-earned":"country-locked"}${selected===code?" country-selected":""}`} role={earned?"button":undefined} tabIndex={earned?0:undefined} aria-label={earned?`${countryName(code)}, ${t("país desbloqueado")}`:undefined} onClick={earned?()=>setSelected(code):undefined} onKeyDown={earned?event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelected(code);}}:undefined}><title>{countryName(code)}</title></path>;})}
      </svg></div>
      <p className="world-map-legend"><span /> {t("País desbloqueado con un encuentro")}</p>{(selectedCountry || collection.length > 0) && <p className="country-map-selection" aria-live="polite">{selectedCountry?`${selectedCountry.name} · ${selectedCountry.encounters} ${selectedCountry.encounters===1?t("encuentro"):t("encuentros")}`:t("Tocá un país iluminado para ver tus encuentros.")}</p>}
      {selectedCountry && <ul className="country-encounters">{encounters.filter(item=>item.countryCode===selectedCountry.code).map(item=><li key={`${item.eventId}:${item.builderId}`}><strong>{item.profileName || t("Participante")}</strong><small>{new Date(item.collectedAt).toLocaleDateString(language)}</small></li>)}</ul>}
      <small className="world-map-credit">{t("Mapa:")} <a href="https://mapsvg.com/maps/world" target="_blank" rel="noreferrer">MapSVG</a> / <a href="https://github.com/VictorCazanave/svg-maps/tree/master/packages/world" target="_blank" rel="noreferrer">@svg-maps/world</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>{t(". Colores adaptados para Comunid.")}</small>
    </section>
    <section className="country-collection"><h2>{t("Países en tu pasaporte")}</h2>{collection.length?collection.map(item=><button key={item.code} type="button" onClick={()=>setSelected(item.code)} aria-pressed={selected===item.code}><span className="country-code">{item.code}</span><span><strong>{item.name}</strong><small>{item.encounters} {item.encounters===1?t("encuentro"):t("encuentros")}</small></span><span aria-hidden="true">✦</span></button>):<p className="country-empty">{t("Escaneá el QR de otra persona para empezar. Dos personas del mismo país suman dos encuentros y un solo país.")}</p>}</section>
    {people.length > 0 && <section className="passport-people"><h2>{t("Tus encuentros")}</h2>{people.map(person=><div className="reinvent-passport-person" key={`${person.eventId}:${person.builderId}`}><span className="reinvent-passport-person-icon"><Users size={20} /></span><span><strong>{person.profileName || t("Participante")}</strong><small>{person.countryCode ? countryName(person.countryCode) : t("País sin indicar")} · {new Date(person.collectedAt).toLocaleDateString(language)}</small></span></div>)}</section>}
    <p className="country-note">{t("El país es declarado por cada participante. Tu país de origen no se suma automáticamente. Los encuentros guardan el país indicado al momento de conocerse.")}</p>
  </main>;
}

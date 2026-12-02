import { t, useLanguage } from "./translations";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LockKeyhole, Users } from "lucide-react";
import world from "@svg-maps/world";
import type { BuilderProfile, Encounter } from "./domain";
import { communityRoles, communityRoleLabel, CommunityRoleIcon } from "./community-roles";
import { loadEncounterPhoto, type GuestSession } from "./guest";
import { PassportReward } from "./PassportReward";
import { collectedCountries, countryName, mapCountryCode } from "./country-passport";

export function CountryPassport({encounters,profiles,name,country,role,online,brand,profileId,guest,apiBaseUrl}:{encounters:Encounter[];profiles:BuilderProfile[];name:string;country?:string;role?:string;online:boolean;brand:ReactNode;profileId?:string;guest:GuestSession|null;apiBaseUrl:string}) {
  const { language } = useLanguage();
  const collection=useMemo(()=>collectedCountries(encounters),[encounters,language]);
  const people=useMemo(()=>[...new Map(encounters.map(item=>[`${item.eventId}:${item.builderId}`,item])).values()],[encounters]);
  const unlocked=new Set(collection.map(item=>item.code));
  const [photoPerson,setPhotoPerson]=useState<Encounter|null>(null);
  const [photoUrl,setPhotoUrl]=useState("");
  const [photoError,setPhotoError]=useState("");
  const photoClose=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!photoPerson || !guest)return;
    let active=true; let url="";
    setPhotoUrl(""); setPhotoError(""); photoClose.current?.focus();
    void loadEncounterPhoto(guest,apiBaseUrl,photoPerson.builderId).then(blob=>{url=URL.createObjectURL(blob);if(active)setPhotoUrl(url);else URL.revokeObjectURL(url);}).catch(()=>{if(active)setPhotoError(t("encounterPhoto.loadError"));});
    const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")setPhotoPerson(null);if(event.key==="Tab"){event.preventDefault();photoClose.current?.focus();}};
    window.addEventListener("keydown",onKey);
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);window.removeEventListener("keydown",onKey);};
  },[photoPerson,guest,apiBaseUrl]);
  const [selected,setSelected]=useState("");
  const [profileOpen,setProfileOpen]=useState(false);
  const [encounterPin,setEncounterPin]=useState<string|null>(null);
  const [encounterPerson,setEncounterPerson]=useState<string|null>(null);
  const [showOwnInCountry,setShowOwnInCountry]=useState(false);
  const [countryPins,setCountryPins]=useState<Record<string,{x:number;y:number}>>({});
  const countryPaths=useRef(new Map<string,SVGPathElement>());
  const pinElement=useRef<SVGGElement>(null);
  const mapCard=useRef<HTMLElement>(null);
  const [popupPosition,setPopupPosition]=useState({left:12,top:140});
  function toggleProfile(){
    const marker=pinElement.current?.getBoundingClientRect();
    const card=mapCard.current?.getBoundingClientRect();
    if(marker && card)setPopupPosition({left:Math.max(8,Math.min(card.width-228,marker.left-card.left+marker.width/2-110)),top:Math.max(135,marker.top-card.top-10)});
    setEncounterPin(null);
    setProfileOpen(value=>!value);
  }

  function toggleEncounter(code:string,personKey:string,marker:SVGGElement){
    const bounds=marker.getBoundingClientRect();const card=mapCard.current?.getBoundingClientRect();
    if(card)setPopupPosition({left:Math.max(8,Math.min(card.width-228,bounds.left-card.left+bounds.width/2-110)),top:Math.max(135,bounds.top-card.top-10)});
    setProfileOpen(false);setShowOwnInCountry(false);
    if(encounterPin===code && encounterPerson===personKey){setEncounterPin(null);setEncounterPerson(null);}else{setEncounterPin(code);setEncounterPerson(personKey);}
  }
  function openCountry(code:string,element:SVGPathElement){
    const bounds=element.getBoundingClientRect();const card=mapCard.current?.getBoundingClientRect();
    if(card)setPopupPosition({left:Math.max(8,Math.min(card.width-228,bounds.left-card.left+bounds.width/2-110)),top:Math.max(135,bounds.top-card.top+bounds.height/2)});
    setSelected(code);setProfileOpen(false);setEncounterPerson(null);setShowOwnInCountry(code===country);setEncounterPin(code);
  }
  const [zoom,setZoom]=useState(1);
  const selectedCountry=collection.find(item=>item.code===selected);
  const [pin,setPin]=useState<{x:number;y:number}|null>(null);
  useEffect(()=>{
    const path=countryPaths.current.get(country || "");
    if(path){const box=path.getBBox();setPin({x:box.x+box.width/2,y:box.y+box.height/2});}else setPin(null);
    const points:Record<string,{x:number;y:number}>={};
    for(const item of collection){const shape=countryPaths.current.get(item.code);if(shape){const box=shape.getBBox();points[item.code]={x:box.x+box.width/2+(item.code===country?26:0),y:box.y+box.height/2};}}
    setCountryPins(points);
  },[country,collection]);
  useEffect(()=>{setProfileOpen(false);setEncounterPin(null);},[zoom]);
  return <main className="page country-passport"><span className="eyebrow">{t("RE:INVENT 2026 · MI PASAPORTE")}</span><h1>{t("Un mundo de")} <em>{t("encuentros.")}</em></h1><p className="page-subtitle">{t("Cada persona tiene una historia. Cada país, una nueva conexión.")}</p>
    <section className="passport-ticket reinvent-ticket" aria-label={t("Mi pasaporte")}>
      <div className="ticket-brand">{brand}<small>{t("PARTICIPANTE INVITADO")}<br /><b>{name}</b></small><small>{t("EVENTO")}<br /><b>re:Invent 2026</b></small></div>
      <span className="ticket-portrait"><Users size={42} /></span>
      <div className="ticket-progress"><strong>{collection.length} {collection.length===1?t("país desbloqueado"):t("países desbloqueados")} · {people.length} {t("personas conocidas")}</strong></div>
      <span className="ticket-stamp">{t("COMUNIDAD")}<br />{t("CONECTA")}<br />{t("EXPLORA")}</span>
    </section>
    <section className="reinvent-stamps" aria-label={t("Sellos de la comunidad")}><h2>{t("Sellos de la comunidad")}</h2><div className="badge-grid">{communityRoles.map(stampRole=>{const count=people.filter(person=>{const profile=profiles.find(item=>item.id===person.builderId);return (person.communityRole || (profile ? profile.communityRole || "community-member" : undefined))===stampRole;}).length;return <div className={count ? "badge-item earned" : "badge-item"} key={stampRole}><span className="hex-badge">{count ? <CommunityRoleIcon role={stampRole} /> : <LockKeyhole size={24} />}</span><strong>{communityRoleLabel(stampRole)}</strong><small>{count}</small></div>;})}</div></section>
    <div className="country-stats"><div><strong>{collection.length}</strong><span>{t(collection.length===1?"stats.country":"stats.countries")}</span></div><div><strong>{people.length}</strong><span>{t(people.length===1?"stats.person":"stats.people")}</span></div><div><strong>5</strong><span>{t("stats.target")}</span></div></div>
    <PassportReward people={new Set(people.map(person=>person.builderId)).size} countries={collection.length} name={name} profileId={profileId}/>
    <section ref={mapCard} className="world-map-card" aria-label={t("Mapa de países recolectados")}><div className="world-map-heading"><div><button type="button" onClick={()=>setZoom(value=>Math.max(1,value-.5))} disabled={zoom===1} aria-label={t("Alejar mapa")}>−</button><button type="button" onClick={()=>setZoom(value=>Math.min(3,value+.5))} disabled={zoom===3} aria-label={t("Acercar mapa")}>+</button></div></div>
      <div className={zoom===1?"world-map-scroll map-fit":"world-map-scroll"} onScroll={()=>{setProfileOpen(false);setEncounterPin(null);}} tabIndex={0} aria-label={t("Mapa mundial; usá el zoom y desplazate para explorar")}><svg viewBox={world.viewBox} style={{width:`${zoom*100}%`}} onClick={()=>{setProfileOpen(false);setEncounterPin(null);setSelected("");}} role="group" aria-label={`${collection.length} ${t("países desbloqueados")}`}>
        {world.locations.map((location: {id:string;name:string;path:string})=>{const code=mapCountryCode(location.id);const earned=unlocked.has(code) || code===country;return <path ref={element=>{if(element)countryPaths.current.set(code,element);else countryPaths.current.delete(code);}} key={location.id} d={location.path} className={`${earned?"country-earned":"country-locked"}${selected===code?" country-selected":""}`} role={earned?"button":undefined} tabIndex={earned?0:undefined} aria-label={earned?`${countryName(code)}, ${t("país desbloqueado")}`:undefined} onClick={earned?event=>{event.stopPropagation();openCountry(code,event.currentTarget);}:undefined} onKeyDown={earned?event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();openCountry(code,event.currentTarget);}if(event.key==="Escape")setEncounterPin(null);}:undefined}><title>{countryName(code)}</title></path>;})}
        {collection.flatMap(item=>{const point=countryPins[item.code];if(!point)return [];const members=people.filter(person=>person.countryCode===item.code);return members.map((person,index)=>{const personKey=`${person.eventId}:${person.builderId}`;const x=point.x+(index-(members.length-1)/2)*30;const y=point.y;return <g key={personKey} className="own-country-pin encounter-country-pin" transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-expanded={encounterPin===item.code && encounterPerson===personKey} aria-label={`${person.profileName || t("Participante")} · ${item.name}`} onClick={event=>{event.stopPropagation();toggleEncounter(item.code,personKey,event.currentTarget);}} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();toggleEncounter(item.code,personKey,event.currentTarget);}if(event.key==="Escape")setEncounterPin(null);}}><title>{person.profileName || t("Participante")} · {item.name}</title><path d="M0 0 C-4 -6 -14 -16 -14 -25 A14 14 0 1 1 14 -25 C14 -16 4 -6 0 0Z"/><circle cx="0" cy="-25" r="5"/></g>;});})}
        {pin && <g ref={pinElement} className="own-country-pin" transform={`translate(${pin.x} ${pin.y})`} role="button" tabIndex={0} aria-expanded={profileOpen} aria-label={`${name} · ${countryName(country)}`} onClick={event=>{event.stopPropagation();toggleProfile();}} onKeyDown={event=>{if(event.key==="Enter" || event.key===" "){event.preventDefault();toggleProfile();}if(event.key==="Escape")setProfileOpen(false);}}><title>{name} · {countryName(country)}</title><path d="M0 0 C-4 -6 -14 -16 -14 -25 A14 14 0 1 1 14 -25 C14 -16 4 -6 0 0Z"/><circle cx="0" cy="-25" r="5"/></g>}
      </svg></div>
      {pin && <button className="own-country-caption own-country-trigger" type="button" onClick={toggleProfile} aria-expanded={profileOpen}><span className={online?"map-presence-dot is-online":"map-presence-dot is-offline"} role="img" aria-label={t(online?"En línea":"Fuera de línea")} title={t(online?"En línea":"Fuera de línea")}>●</span> {name} · {countryName(country)}</button>}
      {pin && profileOpen && <button type="button" className="map-profile-card map-profile-popup" style={{left:popupPosition.left,top:popupPosition.top}} onClick={()=>setProfileOpen(false)} aria-label={t("Cerrar")}><div><strong>{name}</strong><small><CommunityRoleIcon role={role}/>{communityRoleLabel(role)}</small><small>{countryName(country)}</small></div></button>}
      {encounterPin && <button type="button" className="map-profile-card map-profile-popup encounter-pin-popup" style={{left:popupPosition.left,top:popupPosition.top}} onClick={()=>setEncounterPin(null)} aria-label={t("Cerrar")}><div><small>{countryName(encounterPin)}</small>{showOwnInCountry && <div className="pin-encounter-person"><strong>{name}</strong><small><CommunityRoleIcon role={role}/>{communityRoleLabel(role)}</small></div>}{people.filter(person=>person.countryCode===encounterPin && (!encounterPerson || `${person.eventId}:${person.builderId}`===encounterPerson)).map(person=>{const profile=profiles.find(item=>item.id===person.builderId);const personRole=person.communityRole || profile?.communityRole;return <div className="pin-encounter-person" key={`${person.eventId}:${person.builderId}`}><strong>{person.profileName || profile?.name || t("Participante")}</strong><small><CommunityRoleIcon role={personRole}/>{communityRoleLabel(personRole)}</small></div>;})}</div></button>}
      <p className="world-map-legend"><span /> {t("País desbloqueado con un encuentro")}</p>{(selectedCountry || collection.length > 0) && <p className="country-map-selection" aria-live="polite">{selectedCountry?`${selectedCountry.name} · ${selectedCountry.encounters} ${selectedCountry.encounters===1?t("encuentro"):t("encuentros")}`:t("Tocá un país iluminado para ver tus encuentros.")}</p>}
      {selectedCountry && <ul className="country-encounters">{encounters.filter(item=>item.countryCode===selectedCountry.code).map(item=><li key={`${item.eventId}:${item.builderId}`}><strong>{item.profileName || t("Participante")}</strong><small>{new Date(item.collectedAt).toLocaleDateString(language)}</small></li>)}</ul>}
      <small className="world-map-credit">{t("Mapa:")} <a href="https://mapsvg.com/maps/world" target="_blank" rel="noreferrer">MapSVG</a> / <a href="https://github.com/VictorCazanave/svg-maps/tree/master/packages/world" target="_blank" rel="noreferrer">@svg-maps/world</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>{t(". Colores adaptados para Comunid.")}</small>
    </section>

    {people.length > 0 && <section className="passport-people"><h2>{t("Tus encuentros")}</h2>{people.map(person=>person.hasPhoto && guest ? <button type="button" className="reinvent-passport-person encounter-photo-row" key={`${person.eventId}:${person.builderId}`} onClick={()=>setPhotoPerson(person)}><span className="reinvent-passport-person-icon"><Users size={20} /></span><span><strong>{person.profileName || t("Participante")}</strong><small>{person.countryCode ? countryName(person.countryCode) : t("País sin indicar")} · {new Date(person.collectedAt).toLocaleDateString(language)}</small><small>{t("encounterPhoto.view")}</small></span></button> : <div className="reinvent-passport-person" key={`${person.eventId}:${person.builderId}`}><span className="reinvent-passport-person-icon"><Users size={20} /></span><span><strong>{person.profileName || t("Participante")}</strong><small>{person.countryCode ? countryName(person.countryCode) : t("País sin indicar")} · {new Date(person.collectedAt).toLocaleDateString(language)}</small></span></div>)}</section>}
    {photoPerson && <div className="passport-reward-backdrop" onClick={event=>{if(event.currentTarget===event.target)setPhotoPerson(null);}}><section className="encounter-photo-dialog" role="dialog" aria-modal="true" aria-labelledby="encounter-photo-title"><h2 id="encounter-photo-title">{t("encounterPhoto.with",{name:photoPerson.profileName || t("Participante")})}</h2>{photoUrl ? <div className="success-photo encounter-photo-badge"><img src={photoUrl} alt={t("Selfie del encuentro")} /><span className="photo-sparkle" aria-hidden="true">✦</span></div> : <p role="status">{photoError || t("encounterPhoto.loading")}</p>}<button ref={photoClose} type="button" className="primary-button" onClick={()=>setPhotoPerson(null)}>{t("Cerrar")}</button></section></div>}
    <p className="country-note">{t("El país es declarado por cada participante. Tu país de origen no se suma automáticamente. Los encuentros guardan el país indicado al momento de conocerse.")}</p>
  </main>;
}

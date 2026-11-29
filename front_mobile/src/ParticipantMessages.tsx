import { useEffect, useRef, useState } from "react";
import { Check, CheckCheck, MessageCircle, X } from "lucide-react";
import { t, useLanguage } from "./translations";
import { CommunityRoleIcon, communityRoleLabel } from "./community-roles";
import { countryName } from "./country-passport";
import type { GuestSession } from "./guest";
import type { BuilderProfile } from "./domain";

type Message = { id:string; senderId:string; senderName:string; recipientId:string; recipientName:string; text:string; sentAt:string; readAt?:string };
export function ParticipantMessages({guest, apiBaseUrl, online, onlineProfiles, profiles, contact, onContact, hideButton=false}: {guest:GuestSession; apiBaseUrl:string; online:boolean; hideButton?:boolean; onlineProfiles:string[]; profiles:BuilderProfile[]; contact:Pick<BuilderProfile,"id"|"name">|null; onContact:(contact:Pick<BuilderProfile,"id"|"name">|null)=>void}) {
  const { language } = useLanguage();
  const [messages,setMessages]=useState<Message[]>([]);
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState<Message|null>(null);
  const mine=guest.guest.profileId;
  const dismissed=useRef(new Set<string>());
  const reading=useRef(false);
  async function markRead(items:Message[]) {
    if (!items.length || reading.current || !apiBaseUrl) return;
    reading.current=true;
    try {
      const response=await fetch(`${apiBaseUrl}/guests/me/messages`,{method:"PUT",headers:{authorization:`Guest ${guest.token}`,"content-type":"application/json"},body:JSON.stringify({messages:items.slice(0,100).map(({id,sentAt})=>({id,sentAt}))})});
      if(!response.ok)throw new Error();
      const {readAt}=await response.json();
      const ids=new Set(items.slice(0,100).map(item=>item.id));
      setMessages(current=>current.map(item=>ids.has(item.id)?{...item,readAt}:item));
      setNotice(current=>current && ids.has(current.id)?null:current);
    } catch { setError(t("messages.readError")); } finally {reading.current=false;}
  }
  function identity(id:string) {
    const person=profiles.find(item=>item.id===id);
    return person ? <small className="message-identity"><CommunityRoleIcon role={person.communityRole}/>{communityRoleLabel(person.communityRole)} · {countryName(person.countryCode)}</small> : null;
  }
  useEffect(()=>{if(contact){setOpen(true);setDraft("");setError("");}},[contact?.id]);
  useEffect(()=>{
    if(!apiBaseUrl || !mine) return;
    let active=true;
    const refresh=async()=>{try {
      const response=await fetch(`${apiBaseUrl}/guests/me/messages`,{headers:{authorization:`Guest ${guest.token}`}});
      if(!response.ok) throw new Error();
      const data=await response.json();
      if(!active)return;
      const items:Message[]=data.messages || [];
      setMessages(items);
      const unread=items.filter(item=>item.recipientId===mine && !item.readAt);
      if(open && contact && document.visibilityState === "visible") void markRead(unread.filter(item=>item.senderId===contact.id));
      const next=unread.find(item=>!open || item.senderId!==contact?.id);
      if(online && next && !dismissed.current.has(next.id)) setNotice(next);
      else setNotice(current=>current && items.some(item=>item.id===current.id && !item.readAt)?current:null);
    }catch {if(active)setError(t("messages.loadError"));}};
    void refresh(); const timer=window.setInterval(refresh,5000);
    return()=>{active=false;window.clearInterval(timer);};
  },[apiBaseUrl,guest.token,online,open,contact?.id]);
  async function send(event:React.FormEvent){event.preventDefault();if(!contact || !draft.trim() || busy || !apiBaseUrl)return;setBusy(true);setError("");try{
    const response=await fetch(`${apiBaseUrl}/guests/me/messages`,{method:"POST",headers:{authorization:`Guest ${guest.token}`,"content-type":"application/json"},body:JSON.stringify({recipientId:contact.id,text:draft.trim()})});
    if(!response.ok)throw new Error();const data=await response.json();setMessages(current=>[data.message,...current.filter(item=>item.id!==data.message.id)]);setDraft("");
  }catch{setError(t("messages.sendError"));}finally{setBusy(false);}}
  const unreadCount=messages.filter(item=>item.recipientId===mine && !item.readAt).length;
  const threads=[...new Map(messages.map(item=>{const other=item.senderId===mine?{id:item.recipientId,name:item.recipientName}:{id:item.senderId,name:item.senderName};return [other.id,other] as const;})).values()];
  return <>
    {!hideButton && <button className="messages-inbox-button" type="button" onClick={()=>setOpen(true)}><MessageCircle size={18}/>{t("messages.inbox")}{unreadCount>0 && <span className="unread-count" aria-label={t("messages.unread",{count:unreadCount})}>{unreadCount}</span>}</button>}
    {notice && <aside className="message-notice" role="status"><button type="button" onClick={()=>{onContact({id:notice.senderId,name:notice.senderName});setNotice(null);setOpen(true);}}><strong>{notice.senderName}</strong>{identity(notice.senderId)}<span>{notice.text}</span></button><button type="button" aria-label={t("Cerrar")} onClick={()=>{dismissed.current.add(notice.id);setNotice(null);}}><X size={18}/></button></aside>}
    {open && <div className="messages-overlay"><section className="messages-panel" role="dialog" aria-modal="true" aria-label={t("messages.inbox")}><header><div><strong>{contact?.name || t("messages.inbox")}</strong>{contact && onlineProfiles.includes(contact.id) && <span className="message-online">● {t("En línea")}</span>}{contact && identity(contact.id)}</div>{unreadCount>0 && <span className="unread-count">{unreadCount}</span>}{contact && <button type="button" onClick={()=>onContact(null)}>{t("messages.inbox")}</button>}<button type="button" aria-label={t("Cerrar")} autoFocus onClick={()=>{setOpen(false);onContact(null);}}><X size={20}/></button></header>
      {!apiBaseUrl && <p>{t("messages.local")}</p>}
      {error && <p role="alert">{error}</p>}
      {!contact ? <div className="messages-history">{threads.length ? threads.map(person=><button type="button" key={person.id} onClick={()=>onContact(person)}><strong>{person.name}</strong>{onlineProfiles.includes(person.id) && <span className="message-online">●</span>}{identity(person.id)}{messages.some(item=>item.senderId===person.id && item.recipientId===mine && !item.readAt) && <span className="unread-count">{messages.filter(item=>item.senderId===person.id && item.recipientId===mine && !item.readAt).length}</span>}</button>):<p>{t("messages.empty")}</p>}</div> : <><div className="messages-history">{messages.filter(item=>(item.senderId===mine && item.recipientId===contact.id)||(item.senderId===contact.id && item.recipientId===mine)).sort((a,b)=>a.sentAt.localeCompare(b.sentAt)).map(item=><div className={item.senderId===mine?"message-bubble sent":"message-bubble"} key={item.id}><p>{item.text}</p><small>{new Date(item.sentAt).toLocaleTimeString(language,{hour:"2-digit",minute:"2-digit"})}{item.senderId===mine && <span className={item.readAt?"message-status read":"message-status"}>{item.readAt?<CheckCheck size={14}/>:<Check size={14}/>} {t(item.readAt?"messages.read":"messages.sent")}</span>}</small></div>)}</div><form onSubmit={event=>void send(event)}><label htmlFor="participant-message">{t("messages.write")}</label><textarea id="participant-message" value={draft} onChange={event=>setDraft(event.target.value)} maxLength={500} rows={3} disabled={busy || !apiBaseUrl}/><button className="primary-button" type="submit" disabled={busy || !draft.trim() || !apiBaseUrl}>{t(busy?"messages.sending":"messages.send")}</button></form></>}
    </section></div>}
  </>;
}

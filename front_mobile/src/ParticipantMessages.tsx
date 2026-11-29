import { useEffect, useRef, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { t, useLanguage } from "./translations";
import type { GuestSession } from "./guest";
import type { BuilderProfile } from "./domain";

type Message = { id:string; senderId:string; senderName:string; recipientId:string; recipientName:string; text:string; sentAt:string };
export function ParticipantMessages({guest, apiBaseUrl, online, contact, onContact}: {guest:GuestSession; apiBaseUrl:string; online:boolean; contact:Pick<BuilderProfile,"id"|"name">|null; onContact:(contact:Pick<BuilderProfile,"id"|"name">|null)=>void}) {
  const { language } = useLanguage();
  const [messages,setMessages]=useState<Message[]>([]);
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState<Message|null>(null);
  const mine=guest.guest.profileId;
  const seen=useRef(new Set<string>());
  const storageKey=`comunid:messages-seen:${apiBaseUrl}:${guest.guest.id}`;
  useEffect(()=>{try {seen.current=new Set(JSON.parse(localStorage.getItem(storageKey)||"[]"));}catch {seen.current=new Set();}},[storageKey]);
  const markSeen=(items:Message[])=>{ items.forEach(item=>seen.current.add(item.id)); localStorage.setItem(storageKey,JSON.stringify([...seen.current].slice(-500))); };
  useEffect(()=>{if(contact){setOpen(true);setDraft("");setError("");}},[contact?.id]);
  useEffect(()=>{
    if(!apiBaseUrl || (!online && !open)) return;
    let active=true;
    const refresh=async()=>{try {
      const response=await fetch(`${apiBaseUrl}/guests/me/messages`,{headers:{authorization:`Guest ${guest.token}`}});
      if(!response.ok) throw new Error();
      const data=await response.json();
      if(!active)return;
      const items:Message[]=data.messages || [];
      setMessages(items);
      const unread=items.filter(item=>item.recipientId===mine && !seen.current.has(item.id));
      if(open && contact) markSeen(unread.filter(item=>item.senderId===contact.id));
      const next=unread.find(item=>!open || item.senderId!==contact?.id);
      if(online && next) setNotice(next);
    }catch {if(active)setError(t("messages.loadError"));}};
    void refresh(); const timer=window.setInterval(refresh,5000);
    return()=>{active=false;window.clearInterval(timer);};
  },[apiBaseUrl,guest.token,online,open,contact?.id]);
  async function send(event:React.FormEvent){event.preventDefault();if(!contact || !draft.trim() || busy || !apiBaseUrl)return;setBusy(true);setError("");try{
    const response=await fetch(`${apiBaseUrl}/guests/me/messages`,{method:"POST",headers:{authorization:`Guest ${guest.token}`,"content-type":"application/json"},body:JSON.stringify({recipientId:contact.id,text:draft.trim()})});
    if(!response.ok)throw new Error();const data=await response.json();setMessages(current=>[data.message,...current.filter(item=>item.id!==data.message.id)]);setDraft("");
  }catch{setError(t("messages.sendError"));}finally{setBusy(false);}}
  const threads=[...new Map(messages.map(item=>{const other=item.senderId===mine?{id:item.recipientId,name:item.recipientName}:{id:item.senderId,name:item.senderName};return [other.id,other] as const;})).values()];
  return <>
    <button className="messages-inbox-button" type="button" onClick={()=>setOpen(true)}><MessageCircle size={18}/>{t("messages.inbox")}</button>
    {notice && <aside className="message-notice" role="status"><button type="button" onClick={()=>{markSeen([notice]);onContact({id:notice.senderId,name:notice.senderName});setNotice(null);setOpen(true);}}><strong>{notice.senderName}</strong><span>{notice.text}</span></button><button type="button" aria-label={t("Cerrar")} onClick={()=>{markSeen([notice]);setNotice(null);}}><X size={18}/></button></aside>}
    {open && <div className="messages-overlay"><section className="messages-panel" role="dialog" aria-modal="true" aria-label={t("messages.inbox")}><header><strong>{contact?.name || t("messages.inbox")}</strong><button type="button" aria-label={t("Cerrar")} autoFocus onClick={()=>{setOpen(false);onContact(null);}}><X size={20}/></button></header>
      {!apiBaseUrl && <p>{t("messages.local")}</p>}
      {error && <p role="alert">{error}</p>}
      {!contact ? <div className="messages-history">{threads.length ? threads.map(person=><button type="button" key={person.id} onClick={()=>onContact(person)}>{person.name}</button>):<p>{t("messages.empty")}</p>}</div> : <><div className="messages-history">{messages.filter(item=>(item.senderId===mine && item.recipientId===contact.id)||(item.senderId===contact.id && item.recipientId===mine)).sort((a,b)=>a.sentAt.localeCompare(b.sentAt)).map(item=><div className={item.senderId===mine?"message-bubble sent":"message-bubble"} key={item.id}><p>{item.text}</p><small>{new Date(item.sentAt).toLocaleTimeString(language,{hour:"2-digit",minute:"2-digit"})}</small></div>)}</div><form onSubmit={event=>void send(event)}><label htmlFor="participant-message">{t("messages.write")}</label><textarea id="participant-message" value={draft} onChange={event=>setDraft(event.target.value)} maxLength={500} rows={3} disabled={busy || !apiBaseUrl}/><button className="primary-button" type="submit" disabled={busy || !draft.trim() || !apiBaseUrl}>{t("messages.send")}</button></form></>}
    </section></div>}
  </>;
}

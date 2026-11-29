import { useEffect, useRef, useState } from "react";
import { Gift, Trophy } from "lucide-react";
import { tenantStorageKey } from "../../shared/tenant";
import { t } from "./translations";
import { passportGoalReached, passportTarget } from "./country-passport";

function RewardMedal() {
  return <div className="passport-reward-medal" aria-hidden="true"><span className="reward-orbit"/><span className="reward-medal-core"><Trophy size={46} strokeWidth={1.6}/></span><i>✦</i><i>✧</i><i>✦</i></div>;
}
export function PassportReward({people,countries,name,profileId}:{people:number;countries:number;name:string;profileId?:string}) {
  const unlocked=passportGoalReached(people,countries);
  const [celebrate,setCelebrate]=useState(false);
  const dialog=useRef<HTMLElement>(null);
  const seen=useRef(false);
  useEffect(()=>{
    if(!unlocked || seen.current)return;
    const key=profileId?tenantStorageKey(`comunid:passport-reward:${profileId}`):null;
    let shown=false;try {shown=Boolean(key && localStorage.getItem(key));}catch {}
    seen.current=true;
    if(!shown){setCelebrate(true);try{if(key)localStorage.setItem(key,"shown");}catch {}}
  },[unlocked,profileId]);
  useEffect(()=>{
    if(!celebrate)return;
    const previous=document.activeElement as HTMLElement|null;
    dialog.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")setCelebrate(false);if(event.key==="Tab"){event.preventDefault();dialog.current?.querySelector<HTMLButtonElement>("button")?.focus();}};
    window.addEventListener("keydown",onKey);
    return()=>{window.removeEventListener("keydown",onKey);previous?.focus();};
  },[celebrate]);
  return <>
    <section className={unlocked?"passport-goal unlocked":"passport-goal"} aria-label={t("reward.title")}>
      {unlocked ? <RewardMedal/> : <span className="passport-goal-gift"><Gift size={28}/></span>}
      <div className="passport-goal-copy"><h2>{t(unlocked?"reward.complete":"reward.title")}</h2><p>{t(unlocked?"reward.earned":"reward.goal")}</p>
        {!unlocked && <div className="passport-goal-progress">{[{count:people,label:"reward.people"},{count:countries,label:"reward.countries"}].map(item=><div key={item.label}><span>{t(item.label)} <b>{Math.min(item.count,passportTarget)}/{passportTarget}</b></span><progress value={Math.min(item.count,passportTarget)} max={passportTarget} aria-label={t(item.label)}/></div>)}</div>}
        {unlocked && <button type="button" onClick={()=>setCelebrate(true)}>{t("reward.view")}</button>}
      </div>
    </section>
    {celebrate && <div className="passport-reward-backdrop" onClick={event=>{if(event.currentTarget===event.target)setCelebrate(false);}}><section ref={dialog} className="passport-reward-celebration" role="dialog" aria-modal="true" aria-labelledby="passport-reward-title"><RewardMedal/><span className="eyebrow">re:Invent 2026</span><h2 id="passport-reward-title">{t("reward.complete")}</h2><strong>{name}</strong><p>{t("reward.earned")}</p><button className="primary-button" type="button" onClick={()=>setCelebrate(false)}>{t("reward.continue")}</button></section></div>}
  </>;
}

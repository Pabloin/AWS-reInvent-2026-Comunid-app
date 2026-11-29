import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, UserRound, X } from "lucide-react";
import { t } from "./translations";
import type { GuestSession } from "./guest";

export function guestPhotoUrl(guest:GuestSession, apiBaseUrl:string) {
  return !apiBaseUrl ? guest.guest.photoDataUrl : guest.guest.photoVersion && guest.guest.profileId ? `${apiBaseUrl}/profiles/${guest.guest.profileId}/photo?v=${guest.guest.photoVersion}` : undefined;
}
async function resizePhoto(file:File):Promise<string> {
  if(!file.type.startsWith("image/") || file.size>20*1024*1024) throw new Error();
  const url=URL.createObjectURL(file);
  try {
    const img=new Image(); img.src=url; await img.decode();
    const canvas=document.createElement("canvas");canvas.width=480;canvas.height=480;
    const context=canvas.getContext("2d");if(!context)throw new Error();
    const size=Math.min(img.naturalWidth,img.naturalHeight);
    context.drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,480,480);
    const data=canvas.toDataURL("image/jpeg",.8);
    if(data.length>240000)throw new Error();
    return data;
  } finally {URL.revokeObjectURL(url);}
}
export function ProfilePhoto({guest,apiBaseUrl,onSave,compact=false}:{guest:GuestSession;apiBaseUrl:string;compact?:boolean;onSave:(session:GuestSession)=>void}) {
  const input=useRef<HTMLInputElement>(null);
  const nativeCamera=useRef<HTMLInputElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const [cameraOpen,setCameraOpen]=useState(false);
  const [ready,setReady]=useState(false);
  const [captured,setCaptured]=useState<File|null>(null);
  const [preview,setPreview]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const photo=guestPhotoUrl(guest,apiBaseUrl);
  useEffect(()=>{
    if(!cameraOpen || captured)return;
    setReady(false);
    let active=true;
    let stream:MediaStream|undefined;
    void navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:false}).then(result=>{
      if(!active){result.getTracks().forEach(track=>track.stop());return;}
      stream=result;if(video.current)video.current.srcObject=result;
    }).catch(()=>{if(active){setReady(false);setMessage(t("photo.cameraError"));}});
    return()=>{active=false;stream?.getTracks().forEach(track=>track.stop());};
  },[cameraOpen,captured]);
  useEffect(()=>{
    if(!cameraOpen)return;
    const close=(event:KeyboardEvent)=>{if(event.key==="Escape"){setCameraOpen(false);}};
    window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);
  },[cameraOpen]);
  function openCamera(){setCaptured(null);setPreview("");setMessage("");if(typeof navigator.mediaDevices?.getUserMedia === "function")setCameraOpen(true);else nativeCamera.current?.click();}
  async function takePhoto(){
    if(!video.current?.videoWidth)return;
    const canvas=document.createElement("canvas");canvas.width=video.current.videoWidth;canvas.height=video.current.videoHeight;
    canvas.getContext("2d")?.drawImage(video.current,0,0);
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",.85));
    if(blob){setCaptured(new File([blob],"selfie.jpg",{type:"image/jpeg"}));setPreview(canvas.toDataURL("image/jpeg",.85));}
  }
  async function upload(file?:File) {
    if(!file)return;
    setBusy(true);setMessage("");
    try {
      const photoDataUrl=await resizePhoto(file);
      let updated:GuestSession;
      if(!apiBaseUrl)updated={...guest,guest:{...guest.guest,photoDataUrl,photoVersion:crypto.randomUUID()}};
      else {
        const response=await fetch(`${apiBaseUrl}/guests/me/photo`,{method:"PUT",headers:{authorization:`Guest ${guest.token}`,"content-type":"application/json"},body:JSON.stringify({photoDataUrl})});
        if(!response.ok)throw new Error();
        const data=await response.json();updated={...guest,guest:data.guest};
      }
      onSave(updated);setCameraOpen(false);setCaptured(null);
    }catch {setMessage(t("photo.error"));}finally {setBusy(false);if(input.current)input.current.value="";if(nativeCamera.current)nativeCamera.current.value="";}
  }
  return <div className={compact?"profile-photo-editor profile-photo-compact":"profile-photo-editor"}>
    <button className="profile-photo-trigger" type="button" onClick={openCamera} disabled={busy} aria-haspopup="dialog">
      <span className="profile-photo-avatar">{photo?<img src={photo} alt={guest.guest.name}/>:<UserRound size={32}/>}<span className="profile-photo-camera"><Camera size={18}/></span></span>
      {!compact && <span><strong>{t(busy?"photo.uploading":photo?"photo.change":"photo.add")}</strong><small>{t("photo.selfie")}</small></span>}
    </button>
    <input ref={input} type="file" accept="image/*" hidden onChange={event=>void upload(event.target.files?.[0])}/>
    <input ref={nativeCamera} type="file" accept="image/*" capture="user" hidden onChange={event=>void upload(event.target.files?.[0])}/>
    {message && <small role="status">{message}</small>}
    {cameraOpen && <div className="photo-sheet-backdrop"><section className="photo-camera-panel" role="dialog" aria-modal="true" aria-label={t("photo.take")}>
      <header><strong>{t("photo.selfie")}</strong><button className="photo-upload-link" type="button" disabled={busy} onClick={()=>input.current?.click()}><ImagePlus size={16}/>{t("photo.uploadImage")}</button><button type="button" autoFocus className="photo-close" onClick={()=>setCameraOpen(false)} aria-label={t("Cerrar")}><X size={20}/></button></header>
      <div className="photo-camera-frame">{captured?<img src={preview} alt={t("photo.preview")}/>:<video ref={video} autoPlay playsInline muted onLoadedData={()=>setReady(true)}/>}</div>
      <div className="photo-camera-controls">{captured?<><button type="button" disabled={busy} onClick={()=>{setCaptured(null);setPreview("");}}>{t("photo.retake")}</button><button className="photo-confirm" type="button" disabled={busy} onClick={()=>void upload(captured)}>{t(busy?"photo.uploading":"photo.use")}</button></>:<button className="photo-shutter" type="button" disabled={!ready} onClick={()=>void takePhoto()} aria-label={t("photo.take")}><span/></button>}</div>
      {message && <p role="alert">{message}</p>}
    </section></div>}
  </div>;
}

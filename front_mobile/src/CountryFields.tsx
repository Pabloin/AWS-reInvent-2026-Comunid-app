import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ScanLine } from "lucide-react";
import { tenantProfileUrl } from "../../shared/tenant";
import { countries } from "../../shared/countries";
import { countryName } from "./country-passport";
import { useLanguage } from "./translations";
import { CommunityRoleIcon, communityRoleLabel } from "./community-roles";

export function CountryOptions() {
  const { language, text } = useLanguage();
  const names = new Intl.DisplayNames([language], { type: "region" });
  return <><option value="">{text.chooseCountry}</option>{countries.map(country => <option key={country.code} value={country.code}>{names.of(country.code) || country.name}</option>)}</>;
}
export function OwnBadge({profileId,name,country,role,photo,localDemo = false}:{profileId?:string;name:string;country?:string;role?:string;photo?:string;localDemo?:boolean}) {
  const { language, text } = useLanguage();
  const [qr,setQr]=useState("");
  useEffect(() => {
    let active=true;
    if (profileId) void QRCode.toDataURL(tenantProfileUrl(window.location.origin,profileId),{width:280,margin:2}).then(value=>{if(active)setQr(value);}).catch(()=>{if(active)setQr("");});
    return ()=>{active=false;};
  },[profileId]);
  if (!profileId) return <p className="country-empty">{text.badgeMissing}</p>;
  const countryLabel = country ? new Intl.DisplayNames([language], { type: "region" }).of(country) || countryName(country) : "";
  return <section className="own-badge" aria-label={text.myQr}>
    <div className="own-badge-top"><img src="/brand/logo-comunid-app-dark.png" alt="comunid.app" /><span>re:Invent <b>2026</b></span></div>
    <div className="own-badge-person">{photo && <img className="own-badge-photo" src={photo} alt={name}/>}<h2>{name}</h2><p className="own-badge-role"><CommunityRoleIcon role={role} />{communityRoleLabel(role)}</p>{countryLabel && <p>{countryLabel}</p>}</div>
    <div className="own-badge-qr">{qr && <img src={qr} alt={`${text.myQr}: ${name}`} />}</div>
    <div className="own-badge-footer"><ScanLine size={18} aria-hidden="true" /><small>{text.showQr}{localDemo && <> <br />{text.localQrPreview}</>}</small></div>
  </section>;
}

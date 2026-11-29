import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { tenantProfileUrl } from "../../shared/tenant";
import { countries } from "../../shared/countries";
import { countryName } from "./country-passport";
import { useLanguage } from "./translations";

export function CountryOptions() {
  const { language, text } = useLanguage();
  const names = new Intl.DisplayNames([language], { type: "region" });
  return <><option value="">{text.chooseCountry}</option>{countries.map(country => <option key={country.code} value={country.code}>{names.of(country.code) || country.name}</option>)}</>;
}
export function OwnBadge({profileId,name,country}:{profileId?:string;name:string;country?:string}) {
  const { language, text } = useLanguage();
  const [qr,setQr]=useState("");
  useEffect(() => {
    let active=true;
    if (profileId) void QRCode.toDataURL(tenantProfileUrl(window.location.origin,profileId),{width:280,margin:2}).then(value=>{if(active)setQr(value);}).catch(()=>{if(active)setQr("");});
    return ()=>{active=false;};
  },[profileId]);
  if (!profileId) return <p className="country-empty">{text.badgeMissing}</p>;
  const countryLabel = country ? new Intl.DisplayNames([language], { type: "region" }).of(country) || countryName(country) : "";
  return <section className="own-badge" aria-label={text.myQr}><span className="eyebrow">{text.myBadge}</span><h2>{name}</h2><p>{countryLabel}</p>{qr && <img src={qr} alt={`${text.myQr}: ${name}`} />}<small>{text.showQr}</small></section>;
}

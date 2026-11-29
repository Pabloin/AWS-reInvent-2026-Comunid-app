import { t } from "./translations";
import { Award, Code2, GraduationCap, Handshake, Users } from "lucide-react";

export const communityRoles = ["hero", "community-builder", "user-group-leader", "student-builder", "community-member"] as const;
export type CommunityRoleChoice = typeof communityRoles[number];
const labels: Record<CommunityRoleChoice, string> = {
  hero: "AWS Hero",
  "community-builder": "AWS Community Builder",
  "user-group-leader": "AWS User Group Leader",
  "student-builder": "AWS Student Builder Group",
  "community-member": "Community Member",
};
const icons = { hero: Award, "community-builder": Code2, "user-group-leader": Users, "student-builder": GraduationCap, "community-member": Handshake };
export function CommunityRoleIcon({role}: {role?:string}) {
  const Icon = icons[role as CommunityRoleChoice] || icons["community-member"];
  return <Icon size={18} aria-hidden="true" />;
}
export function communityRoleLabel(role?: string) {
  return t(labels[role as CommunityRoleChoice] || labels["community-member"]);
}
export function CommunityRoleSelector({value, onChange, disabled, name}: {value:string; onChange:(role:string)=>void; disabled?:boolean; name:string}) {
  return <fieldset className="community-role-field"><legend>{t("Tu rol en la comunidad")}</legend><div className="community-role-scroll"><div className="community-role-options">{communityRoles.map(role => { const Icon = icons[role]; return <label key={role} className="community-role-option"><input type="radio" name={name} value={role} checked={value===role} onChange={()=>onChange(role)} disabled={disabled} /><span><Icon size={19} aria-hidden="true" /><b>{role === "hero" ? <span className="role-hero-label">AWS Hero</span> : role === "student-builder" ? <>AWS Student<br />Builder Group</> : role === "community-builder" ? <>AWS Community<br />Builder</> : role === "user-group-leader" ? <>AWS User<br />Group Leader</> : communityRoleLabel(role)}</b></span></label>; })}</div></div></fieldset>;
}

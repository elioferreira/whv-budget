/** Nome e RevTag dos membros do grupo, agora vindos do perfil de cada um. */

export type MemberLike = {
  name?: string | null;
  email?: string | null;
  revtag?: string | null;
};

/** Nome derivado do email quando o perfil não tem nome. */
export function fallbackNameFromEmail(email?: string | null): string {
  const raw = (email || "").split("@")[0].trim();
  if (!raw) return "Amigo";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

/** Nome exibido: nome do perfil; se vazio, o email; por fim "Amigo". */
export function memberDisplayName(member?: MemberLike | null): string {
  const name = (member?.name || "").trim();
  if (name) return name;
  return fallbackNameFromEmail(member?.email);
}

/** RevTag exibido: o do perfil com "@"; se vazio, derivado do email. */
export function memberRevTag(member?: MemberLike | null): string {
  const tag = (member?.revtag || "").trim();
  if (tag) return tag.startsWith("@") ? tag : `@${tag}`;
  return `@${(member?.email || "amigo").split("@")[0]}`;
}

/** Limpa o texto digitado no perfil (sem espaços nas pontas, "@" opcional no RevTag). */
export function cleanFullName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function cleanRevTag(value: string): string {
  const trimmed = value.trim().replace(/^@+/, "");
  return trimmed ? `@${trimmed}` : "";
}

import { describe, expect, it } from "vitest";
import {
  cleanFullName,
  cleanRevTag,
  fallbackNameFromEmail,
  memberDisplayName,
  memberRevTag,
} from "@/lib/members";

describe("members", () => {
  it("prefere o nome do perfil", () => {
    expect(memberDisplayName({ name: "Ana", email: "ana@x.com" })).toBe("Ana");
  });

  it("cai para o email quando o nome está vazio", () => {
    expect(memberDisplayName({ name: "  ", email: "joao@x.com" })).toBe("Joao");
    expect(fallbackNameFromEmail("")).toBe("Amigo");
  });

  it("normaliza o RevTag com @ e cai para o email", () => {
    expect(memberRevTag({ revtag: "ana" })).toBe("@ana");
    expect(memberRevTag({ revtag: "@ana" })).toBe("@ana");
    expect(memberRevTag({ email: "joao@x.com" })).toBe("@joao");
    expect(memberRevTag({})).toBe("@amigo");
  });

  it("limpa nome e RevTag digitados", () => {
    expect(cleanFullName("  Ana   Maria ")).toBe("Ana Maria");
    expect(cleanRevTag(" @@ana ")).toBe("@ana");
    expect(cleanRevTag("   ")).toBe("");
  });
});

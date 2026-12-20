import { Religion } from "../generated/prisma/client";

const STANDARD_RELIGION_NAMES: Record<Religion, string> = {
  [Religion.ISLAM]: "Islam",
  [Religion.PROTESTANTISM]: "Protestant",
  [Religion.CATHOLICISM]: "Catholic",
  [Religion.HINDUISM]: "Hindu",
  [Religion.BUDDHISM]: "Buddhist",
  [Religion.CONFUCIANISM]: "Confucian",
  [Religion.OTHER]: "Other",
};

export function customReligionCode(name: string): string {
  const normalized = name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return normalized ? `CUSTOM_${normalized}` : Religion.OTHER;
}

export function canonicalReligionCode(religion: Religion, otherName?: string | null): string {
  return religion === Religion.OTHER && otherName?.trim() ? customReligionCode(otherName) : religion;
}

export function legacyReligionCode(code: string): Religion {
  return Object.values(Religion).includes(code as Religion) ? code as Religion : Religion.OTHER;
}

export function religionDisplayName(code: string, otherName?: string | null): string {
  return otherName?.trim() && (code === Religion.OTHER || code.startsWith("CUSTOM_")) ? otherName.trim() : STANDARD_RELIGION_NAMES[code as Religion] ?? code;
}

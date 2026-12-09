/**
 * Avatares ilustrados de HERE. Se guardan en profiles.avatar_url como texto corto
 * ("here-avatar:v1:2-0-1-3-0-1") y se dibujan en el teléfono con SVG: no dependen de la red
 * y se ven igual en el header, las tarjetas de viajes y "la acompañan".
 */
export const AVATAR_PREFIX = "here-avatar:v1:";

export const SKIN = ["#FCE3D3", "#F4C9A8", "#E3AD84", "#C68862", "#9A6440", "#6B4128"] as const;
export const HAIR_COLORS = ["#2B1B24", "#5A3825", "#8B5A2B", "#C98A4B", "#E8C27A", "#B23A6E"] as const;
export const BACKGROUNDS = ["#FBD0EB", "#FEF3C7", "#D1FAE5", "#DBEAFE", "#EDE9FE", "#FFE4E6"] as const;
export const OUTFITS = ["#F051A5", "#1A161D", "#7C3AED", "#10B981", "#F59E0B", "#3B82F6"] as const;
export const HAIRSTYLES = ["Largo", "Bob", "Rizos", "Moño", "Cola", "Pixie", "Afro"] as const;
export const ACCESSORIES = ["Nada", "Aretes", "Gafas", "Flor", "Diadema"] as const;

export interface AvatarSpec { skin: number; hair: number; hairColor: number; accessory: number; bg: number; outfit: number }

const KEYS: (keyof AvatarSpec)[] = ["skin", "hair", "hairColor", "accessory", "bg", "outfit"];
const LIMITS: Record<keyof AvatarSpec, number> = {
  skin: SKIN.length, hair: HAIRSTYLES.length, hairColor: HAIR_COLORS.length,
  accessory: ACCESSORIES.length, bg: BACKGROUNDS.length, outfit: OUTFITS.length,
};

export const isAvatarCode = (v?: string | null): v is string => !!v && v.startsWith(AVATAR_PREFIX);

export const encodeAvatar = (a: AvatarSpec) => AVATAR_PREFIX + KEYS.map((k) => a[k]).join("-");

export function decodeAvatar(code: string): AvatarSpec {
  const n = code.slice(AVATAR_PREFIX.length).split("-").map((x) => parseInt(x, 10));
  const out = {} as AvatarSpec;
  KEYS.forEach((k, i) => { const v = n[i]; out[k] = Number.isFinite(v) && v >= 0 && v < LIMITS[k] ? v : 0; });
  return out;
}

export function randomAvatar(): AvatarSpec {
  const r = (n: number) => Math.floor(Math.random() * n);
  return { skin: r(SKIN.length), hair: r(HAIRSTYLES.length), hairColor: r(HAIR_COLORS.length), accessory: r(ACCESSORIES.length), bg: r(BACKGROUNDS.length), outfit: r(OUTFITS.length) };
}

/** Galería lista para elegir con un toque (variedad de tonos de piel, peinados y fondos). */
export const PRESETS: AvatarSpec[] = [
  { skin: 0, hair: 0, hairColor: 4, accessory: 1, bg: 0, outfit: 0 },
  { skin: 3, hair: 2, hairColor: 0, accessory: 3, bg: 1, outfit: 2 },
  { skin: 5, hair: 6, hairColor: 0, accessory: 1, bg: 2, outfit: 4 },
  { skin: 1, hair: 1, hairColor: 1, accessory: 2, bg: 3, outfit: 1 },
  { skin: 2, hair: 4, hairColor: 2, accessory: 4, bg: 4, outfit: 0 },
  { skin: 4, hair: 3, hairColor: 0, accessory: 1, bg: 5, outfit: 3 },
  { skin: 0, hair: 5, hairColor: 5, accessory: 0, bg: 3, outfit: 1 },
  { skin: 3, hair: 0, hairColor: 1, accessory: 3, bg: 0, outfit: 5 },
  { skin: 5, hair: 2, hairColor: 0, accessory: 4, bg: 1, outfit: 0 },
  { skin: 2, hair: 1, hairColor: 3, accessory: 1, bg: 2, outfit: 2 },
  { skin: 1, hair: 3, hairColor: 2, accessory: 2, bg: 5, outfit: 3 },
  { skin: 4, hair: 4, hairColor: 1, accessory: 0, bg: 4, outfit: 4 },
];

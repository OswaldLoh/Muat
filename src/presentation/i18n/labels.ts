import type { PresetCategory } from "@/domain/furniture/preset";
import type { MountKind } from "@/domain/plan/plan";
import { en, type TranslationKey } from "./dictionaries/en";
import type { Translate } from "./translate";

/** Domain values stay English (they are stored); only what is shown is translated. */
/** Categories are now an editable list: the built-in names are translated, a new one shows as typed. */
export const categoryLabel = (category: PresetCategory, t: Translate) => {
  const key = `cat.${category}`;
  return key in en ? t(key as TranslationKey) : category;
};
export const mountLabel = (kind: MountKind, t: Translate) => t(`mount.${kind}`);

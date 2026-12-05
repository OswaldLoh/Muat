import type { PresetCategory } from "@/domain/furniture/preset";
import type { MountKind } from "@/domain/plan/plan";
import type { Translate } from "./translate";

/** Domain values stay English (they are stored); only what is shown is translated. */
export const categoryLabel = (category: PresetCategory, t: Translate) => t(`cat.${category}`);
export const mountLabel = (kind: MountKind, t: Translate) => t(`mount.${kind}`);

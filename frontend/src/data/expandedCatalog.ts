import meta from "../../../backend/src/seo/expandedAlgorithms.json";
import type { AlgorithmMeta } from "./algorithmMeta";

export const EXPANDED_META = meta.map((entry): AlgorithmMeta & { subcategory: string } => ({
  ...entry,
  category: entry.category as AlgorithmMeta["category"],
  difficulty: entry.difficulty as AlgorithmMeta["difficulty"],
  implemented: true,
  ogImage: "/og-image.png",
}));

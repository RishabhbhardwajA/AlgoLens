import { oneDimensionalLessons } from "./dpOneDimensional";
import { subsequenceLessons } from "./dpSubsequences";
import { capacityLessons } from "./dpCapacity";
import { stringDpLessons } from "./dpStrings";
import { gridLessons } from "./dpGrid";
import { intervalLessons } from "./dpIntervals";
import { graphTraversalLessons } from "./graphTraversal";
import { graphDistanceLessons } from "./graphDistances";
import { graphStructureLessons } from "./graphStructures";
import { treeTraversalLessons } from "./treeTraversal";
import { bstLessons } from "./treeBst";
import { sortingLessons } from "./sorting";
import { searchingLessons } from "./searching";
import { rangeArrayLessons } from "./rangeArrays";
import { greedyLessons } from "./greedy";
import { stringLessons } from "./stringSearch";
import { backtrackingLessons } from "./backtracking";
import { dataStructureLessons } from "./dataStructures";
import { numberTheoryLessons } from "./numberTheory";
import { advancedDpLessons } from "./dpAdvanced";
import { optimizationDpLessons } from "./dpOptimization";
import { gridGraphLessons } from "./graphGrids";
import { advancedGraphLessons } from "./graphAdvanced";
import { avlLessons } from "./treeAvl";

const lessonsByFile = {
  dpOneDimensional: oneDimensionalLessons,
  dpSubsequences: subsequenceLessons,
  dpCapacity: capacityLessons,
  dpStrings: stringDpLessons,
  dpGrid: gridLessons,
  dpIntervals: intervalLessons,
  graphTraversal: graphTraversalLessons,
  graphDistances: graphDistanceLessons,
  graphStructures: graphStructureLessons,
  treeTraversal: treeTraversalLessons,
  treeBst: bstLessons,
  sorting: sortingLessons,
  searching: searchingLessons,
  rangeArrays: rangeArrayLessons,
  greedy: greedyLessons,
  stringSearch: stringLessons,
  backtracking: backtrackingLessons,
  dataStructures: dataStructureLessons,
  numberTheory: numberTheoryLessons,
  dpAdvanced: advancedDpLessons,
  dpOptimization: optimizationDpLessons,
  graphGrids: gridGraphLessons,
  graphAdvanced: advancedGraphLessons,
  treeAvl: avlLessons,
};

export const EXPANDED_LESSONS = Object.entries(lessonsByFile).flatMap(([file, lessons]) =>
  lessons.map((entry) => ({ ...entry, implementationFile: file })),
);

/**
 * Multimodal narration engine for DCI: coordinate simplification, freehand ink
 * stroke classification, geometric hit-testing, pointer dwell tracking, node
 * reference deduplication, and asymmetric temporal alignment.
 *
 * @packageDocumentation
 * @module @samirdamle/dci-narrate
 */

/** Package version. */
export const VERSION: string = '0.1.0';

export {
  computeBbox,
  normalizePoint,
  rdpSimplify,
  simplifyStroke,
  type Point,
  type SimplifyOptions,
} from './simplify';
export { arrowEndpoints, classifyStroke } from './classify';
export {
  hitTestMark,
  hitTestPoint,
  isPrivateOrInside,
  type HitTestMarkOptions,
  type HitTestMarkResult,
} from './hit-test';
export {
  createNodeRefTable,
  type ExistingSelectionEntry,
  type NodeRefSnapshot,
  type NodeRefTable,
  type NodeRefTableOptions,
} from './refs';
export { createDwellTracker, type DwellTracker, type DwellTrackerOptions } from './dwell';
export { alignTimeline, type AlignTimelineInput } from './align';

import type { ClipStrategy } from "../types.ts";
import { heuristic } from "./heuristic.ts";

/** Every strategy that `CLIP_STRATEGY` can name. */
const STRATEGIES: ClipStrategy[] = [heuristic];

/** The strategy that `CLIP_STRATEGY` names, or undefined if there is none with that name. */
export function currentStrategy(): ClipStrategy | undefined {
  const name = process.env.CLIP_STRATEGY || heuristic.name;
  return STRATEGIES.find((strategy) => strategy.name === name);
}

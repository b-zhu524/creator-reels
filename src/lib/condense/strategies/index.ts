import type { ClipStrategy } from "../types.ts";
import { heuristic } from "./heuristic.ts";

/** Every strategy that `CLIP_STRATEGY` and `pnpm eval:clips` can name. */
const STRATEGIES: ClipStrategy[] = [heuristic];

export const strategyNames = STRATEGIES.map((strategy) => strategy.name);

export function findStrategy(name: string): ClipStrategy | undefined {
  return STRATEGIES.find((strategy) => strategy.name === name);
}

/** The strategy that `CLIP_STRATEGY` names, or undefined if there is none with that name. */
export function currentStrategy(): ClipStrategy | undefined {
  return findStrategy(process.env.CLIP_STRATEGY || heuristic.name);
}

"use server";

import { revalidatePath } from "next/cache";
import {
  type AddResult,
  addCreator,
  type FeedMix,
  removeCreator,
  setFeedMix,
  setMuted,
} from "@/lib/creators";
import { getDb } from "@/lib/db";

/** What the user typed is part of the result, so that they can correct it after an error. */
export type AddFormState = { input: string; result: AddResult } | null;

export async function submitCreator(_: AddFormState, form: FormData): Promise<AddFormState> {
  const value = form.get("channel");
  const input = typeof value === "string" ? value : "";
  const result = await addCreator(getDb(), input);
  if ("added" in result) revalidatePath("/creators");
  return { input, result };
}

export async function submitRemoval(id: number): Promise<void> {
  removeCreator(getDb(), id);
  revalidatePath("/creators");
}

export async function submitMuted(id: number, muted: boolean): Promise<void> {
  setMuted(getDb(), id, muted);
  revalidatePath("/creators");
}

export async function submitFeedMix(id: number, feedMix: FeedMix): Promise<void> {
  setFeedMix(getDb(), id, feedMix);
  revalidatePath("/creators");
}

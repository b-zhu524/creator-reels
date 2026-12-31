"use server";

import { revalidatePath } from "next/cache";
import {
  type AddCreatorResult,
  type AddResult,
  addCreator,
  type FeedMix,
  removeCreator,
  setFeedMix,
  setMuted,
} from "@/lib/creators";
import { getDb } from "@/lib/db";
import { addPastedVideo, removePastedVideo } from "@/lib/pasted-videos";

export async function submitCreator(input: string): Promise<AddCreatorResult> {
  const result = await addCreator(getDb(), input);
  if ("added" in result) revalidatePath("/creators");
  return result;
}

export async function submitPastedVideo(creatorId: number, input: string): Promise<AddResult> {
  const result = await addPastedVideo(getDb(), creatorId, input);
  if ("added" in result) revalidatePath("/creators");
  return result;
}

export async function submitPastedVideoRemoval(id: string): Promise<void> {
  removePastedVideo(getDb(), id);
  revalidatePath("/creators");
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

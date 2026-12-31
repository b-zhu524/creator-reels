"use server";

import { revalidatePath } from "next/cache";
import { type AddResult, addCreator } from "@/lib/creators";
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

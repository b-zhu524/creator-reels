"use client";

import { useRouter } from "next/navigation";
import { submitCreator } from "@/app/creators/actions";
import { AddForm } from "@/components/AddForm";

export function AddCreatorForm() {
  const router = useRouter();

  async function submit(input: string) {
    const result = await submitCreator(input);
    // Not awaited, so that the form is free again while the videos are being fetched.
    if ("id" in result) void fetchVideos(result.id).then(() => router.refresh());
    return result;
  }

  return (
    <AddForm
      isMain
      label="YouTube channel"
      placeholder="@name, URL or ID"
      button="Add creator"
      failure="That creator couldn't be added. Please try again."
      submit={submit}
    />
  );
}

/** Not a server action: those run one after another, so this would hold up the page's other controls. */
async function fetchVideos(creatorId: number): Promise<void> {
  try {
    // `keepalive` lets the request finish if the user leaves the page right now.
    await fetch(`/api/sync?creator=${creatorId}`, { method: "POST", keepalive: true });
  } catch {
    // The creator is saved and still says "Not synced yet". The next sync fetches their videos.
  }
}

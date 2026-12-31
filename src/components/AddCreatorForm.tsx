"use client";

import { submitCreator } from "@/app/creators/actions";
import { AddForm } from "@/components/AddForm";

export function AddCreatorForm() {
  return (
    <AddForm
      isMain
      label="YouTube channel"
      placeholder="@name, URL or ID"
      button="Add creator"
      failure="That creator couldn't be added. Please try again."
      submit={submitCreator}
    />
  );
}

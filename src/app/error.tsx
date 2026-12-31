"use client";

/** Shown in place of any page that can't be rendered, for example because the database can't be opened. */
export default function ErrorPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 px-6 text-center">
      <div role="alert" className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Something went wrong</h1>
        <p className="text-neutral-400">
          This page couldn&apos;t be shown. If that keeps happening, the server&apos;s log may say why.
        </p>
      </div>
      <button
        type="button"
        // Next's `reset` would only render the same failed answer from the server again.
        onClick={() => window.location.reload()}
        className="mt-4 flex h-11 items-center rounded-full bg-white px-6 font-semibold text-black outline-offset-2 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-300"
      >
        Try again
      </button>
    </main>
  );
}

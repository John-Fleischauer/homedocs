"use client";

/* Add a photo (or PDF) to a record. */

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { buttonClass } from "./ui/Button";
import { chipClass } from "./ui/chip";
import { Icon } from "./ui/icons";
import { UPLOAD_FAILED, uploadFiles } from "./upload";

/**
 * `tile` is the large empty-state version, for a record whose photo is the
 * point of it (where the water shutoff is). On a phone it offers the camera.
 */
export function PhotoUpload({
  owner,
  label = "Add Photo or File",
  tile,
  chip = false,
}: {
  owner: string;
  label?: string;
  tile?: { title: string; hint: string };
  /** As one of the "+" chips under a record that has no photos yet. */
  chip?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await uploadFiles(owner, files);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : UPLOAD_FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="hidden"
        onChange={onChange}
        aria-label={label}
      />
      {tile ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="flex min-h-36 w-full flex-col items-center justify-center gap-1.5 rounded-card border-2 border-dashed border-line bg-card px-4 py-6 text-center hover:bg-sunk disabled:opacity-60"
        >
          <Icon name="camera" className="h-8 w-8 text-accent" />
          <span className="text-[15px] font-medium text-ink">
            {busy ? "Uploading…" : tile.title}
          </span>
          <span className="text-sm text-ink-3">{tile.hint}</span>
        </button>
      ) : (
        <button
          type="button"
          className={chip ? chipClass : buttonClass("secondary", "self-start")}
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Icon name="camera" className={chip ? "h-4 w-4" : undefined} />
          {busy ? "Uploading…" : label}
        </button>
      )}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

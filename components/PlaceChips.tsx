/* Places as chips to tick, any number of them. Posts `spaceIds`. */
export function PlaceChips({
  places,
  chosen = [],
}: {
  places: { id: string; label: string }[];
  chosen?: string[];
}) {
  if (places.length === 0) return null;
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink-2">Places</legend>
      <div className="flex flex-wrap gap-2">
        {places.map((p) => (
          <label key={p.id} className="min-w-0">
            <input
              type="checkbox"
              name="spaceIds"
              value={p.id}
              defaultChecked={chosen.includes(p.id)}
              className="peer sr-only"
            />
            <span className="inline-flex min-h-11 cursor-pointer items-center rounded-control border border-line bg-card px-3 py-1.5 wrap-anywhere text-sm text-ink-2 peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
              {p.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

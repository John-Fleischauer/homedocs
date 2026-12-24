import { Field, Select } from "./ui/Field";

/* Who the job is given to; the same field on a job and an upkeep. */
export function ContactField({
  contacts,
  defaultValue,
}: {
  contacts: { id: string; label: string }[];
  defaultValue?: string | null;
}) {
  if (contacts.length === 0) return null;
  return (
    <Field label="Who’s Doing It">
      <Select name="contactId" defaultValue={defaultValue ?? ""}>
        <option value="">Us</option>
        {contacts.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

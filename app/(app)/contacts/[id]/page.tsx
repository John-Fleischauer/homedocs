import { History, HISTORY_SHOWN, OpenJobs } from "@/components/JobList";
import { recordSections } from "@/components/record-sections";
import { Sections } from "@/components/Sections";
import { Card, Facts, List, Pill, Section } from "@/components/ui/Card";
import { Icon } from "@/components/ui/icons";
import { EditLink, PageHeader } from "@/components/ui/PageHeader";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { listJobs } from "@/lib/projects/jobs";
import { getContact, telHref } from "@/lib/contacts/contacts";
import { tradeLabeler } from "@/lib/contacts/trade-labels";
import { getTradeGroups } from "@/lib/contacts/trades";
import { editedBy } from "@/lib/web/attribution";
import { viewer } from "@/lib/web/context";

export default async function ContactPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope, user } = await viewer();
  const contact = await getContact(db, scope, id);
  const canEdit = roleAtLeast(user.role, "member");
  const [open, done, edited, groups, extra] = await Promise.all([
    listJobs(db, scope, { contactId: id, show: "open" }),
    listJobs(db, scope, {
      contactId: id,
      show: "done",
      limit: HISTORY_SHOWN + 1,
    }),
    editedBy(contact),
    getTradeGroups(db, scope),
    recordSections({
      owner: { kind: "contact", id },
      kind: "correspondent",
      canEdit,
    }),
  ]);
  const label = tradeLabeler(groups);

  return (
    <>
      <PageHeader
        title={contact.name}
        subtitle={contact.company || undefined}
        back={{ href: "/contacts", label: "Contacts" }}
        actions={canEdit ? <EditLink href={`/contacts/${id}/edit`} /> : null}
      />

      <OpenJobs jobs={open} />

      {contact.trades.length || contact.inGuide ? (
        <div className="mt-1 mb-3 flex flex-wrap gap-2">
          {contact.trades.map((t) => (
            <Pill key={t.trade} tone={t.preferred ? "accent" : "neutral"}>
              {t.preferred ? (
                <>
                  <span aria-hidden>★{"\u00a0"}</span>
                  Go-To {label(t.trade)}
                </>
              ) : (
                label(t.trade)
              )}
            </Pill>
          ))}
          {contact.inGuide ? <Pill tone="neutral">On House Guide</Pill> : null}
        </div>
      ) : null}

      {contact.phones.length || contact.emails.length || contact.website ? (
        <List>
          {contact.phones.map((p, i) => (
            <li key={`p${i}`}>
              <a
                href={telHref(p.value)}
                className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-sunk"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                    // The first number is what the page is for; one filled button a screen.
                    i === 0
                      ? "bg-accent text-accent-ink"
                      : "bg-accent-soft text-accent"
                  }`}
                >
                  <Icon name="phone" />
                </span>
                <span className="min-w-0 wrap-anywhere">
                  <span className="block text-[17px] font-medium text-ink">
                    {p.value}
                  </span>
                  {p.label ? (
                    <span className="block text-sm text-ink-3">{p.label}</span>
                  ) : null}
                </span>
              </a>
            </li>
          ))}
          {contact.emails.map((e, i) => (
            <li key={`e${i}`}>
              <a
                href={`mailto:${e.value}`}
                className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-sunk"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Icon name="mail" />
                </span>
                <span className="min-w-0 wrap-anywhere">
                  <span className="block text-[15px] text-ink">{e.value}</span>
                  {e.label ? (
                    <span className="block text-sm text-ink-3">{e.label}</span>
                  ) : null}
                </span>
              </a>
            </li>
          ))}
          {contact.website ? (
            <li>
              <a
                href={contact.website}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-sunk"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Icon name="external" />
                </span>
                <span className="min-w-0 wrap-anywhere text-[15px] text-ink">
                  {contact.website.replace(/^https?:\/\//, "")}
                </span>
              </a>
            </li>
          ) : null}
        </List>
      ) : null}

      <div className="mt-4">
        <Facts
          items={[{ label: "Account Number", value: contact.accountNumber }]}
        />
      </div>

      {contact.notes ? (
        <Section title="Notes">
          <Card className="px-4 py-3">
            <p className="whitespace-pre-wrap text-[15px] text-ink-2">
              {contact.notes}
            </p>
          </Card>
        </Section>
      ) : null}

      <History
        jobs={done}
        hide={{ contact: contact.name }}
        more={`/work?show=done&contact=${id}`}
      />

      <Sections canEdit={canEdit} items={extra} />

      <p className="mt-8 px-1 text-xs text-ink-3">{edited}</p>
    </>
  );
}

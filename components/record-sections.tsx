import { db } from "@/lib/db";
import { listAttachments, type Owner } from "@/lib/files/attachments";
import type { PaperlessFilterKind } from "@/lib/integrations/clients";
import { listIntegrations } from "@/lib/integrations/integrations";
import { listLinks } from "@/lib/links/links";
import { viewer } from "@/lib/web/context";
import { removeAttachmentAction } from "@/lib/web/shared-actions";
import { DocumentsSection } from "./DocumentsSection";
import { LinksSection } from "./LinksSection";
import { PhotoUpload } from "./PhotoUpload";
import { Photos } from "./Photos";
import type { SectionItem } from "./Sections";
import { Section } from "./ui/Card";

/*
 * What every record can carry: photos and files, paperless documents, and links
 * elsewhere. Each is a section when it has something and a chip when it
 * doesn't, so a page is as long as what it knows.
 */
export async function recordSections({
  owner,
  kind,
  canEdit,
  photos: withPhotos = true,
  photoLabel = "Photo",
}: {
  owner: Owner;
  /** The paperless filter it can follow, for records that do. */
  kind?: PaperlessFilterKind;
  canEdit: boolean;
  /** False where the page shows its photos itself, at the top. */
  photos?: boolean;
  photoLabel?: string;
}): Promise<SectionItem[]> {
  const { scope } = await viewer();
  const [photos, links, connected] = await Promise.all([
    listAttachments(db, scope, owner),
    listLinks(db, scope, owner),
    listIntegrations(db, scope),
  ]);
  const paperless = connected.some((c) => c.system === "paperless");
  const documents = links.some((l) => l.system === "paperless");
  const at = `${owner.kind}:${owner.id}`;
  const items: SectionItem[] = [];
  if (!withPhotos && !canEdit) {
    // Shown at the top, and nothing to add.
  } else if (withPhotos && photos.length)
    items.push({
      key: "photos",
      label: photoLabel,
      node: (
        <Section title="Photos and Files">
          <div className="flex flex-col gap-3">
            <Photos
              items={photos}
              remove={canEdit ? removeAttachmentAction : undefined}
            />
            {canEdit ? <PhotoUpload owner={at} /> : null}
          </div>
        </Section>
      ),
    });
  else
    items.push({
      key: "photos",
      label: photoLabel,
      empty: true,
      node: null,
      chip: <PhotoUpload owner={at} label={photoLabel} chip />,
    });
  if (paperless || documents)
    items.push({
      key: "documents",
      label: "Document",
      empty: !documents,
      node: <DocumentsSection owner={owner} kind={kind} canEdit={canEdit} />,
    });
  items.push({
    key: "links",
    label: "Link",
    empty: !links.some((l) => l.system !== "paperless"),
    node: <LinksSection owner={owner} canEdit={canEdit} />,
  });
  return items;
}

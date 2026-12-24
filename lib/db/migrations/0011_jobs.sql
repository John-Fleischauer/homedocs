CREATE TYPE "public"."remind_when" AS ENUM('never', 'due', 'ahead');--> statement-breakpoint
CREATE TYPE "public"."repeat_unit" AS ENUM('week', 'month', 'year');--> statement-breakpoint
CREATE TYPE "public"."season" AS ENUM('spring', 'summer', 'fall', 'winter');--> statement-breakpoint
CREATE TABLE "project_fixtures" (
	"project_id" uuid NOT NULL,
	"fixture_id" uuid NOT NULL,
	CONSTRAINT "project_fixtures_project_id_fixture_id_pk" PRIMARY KEY("project_id","fixture_id")
);
--> statement-breakpoint
ALTER TABLE "logs" ADD COLUMN "moved_to_job_id" uuid;--> statement-breakpoint
ALTER TABLE "materials" ADD COLUMN "cost" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "materials" ADD COLUMN "bought" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "project_series" ADD COLUMN "fixture_id" uuid;--> statement-breakpoint
ALTER TABLE "project_series" ADD COLUMN "season" "season";--> statement-breakpoint
ALTER TABLE "project_series" ADD COLUMN "every_count" integer;--> statement-breakpoint
ALTER TABLE "project_series" ADD COLUMN "every_unit" "repeat_unit";--> statement-breakpoint
ALTER TABLE "project_series" ADD COLUMN "remind" "remind_when" DEFAULT 'never' NOT NULL;--> statement-breakpoint
ALTER TABLE "project_series" ADD COLUMN "remind_days" integer DEFAULT 14 NOT NULL;--> statement-breakpoint
ALTER TABLE "project_series" ADD COLUMN "snoozed_until" date;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "done_on" date;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "cost" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "budget" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "next_time" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "remind_after" date;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "house_changes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "project_fixtures" ADD CONSTRAINT "project_fixtures_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_fixtures" ADD CONSTRAINT "project_fixtures_fixture_id_fixtures_id_fk" FOREIGN KEY ("fixture_id") REFERENCES "public"."fixtures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_fixtures_fixture" ON "project_fixtures" USING btree ("fixture_id");--> statement-breakpoint
ALTER TABLE "logs" ADD CONSTRAINT "logs_moved_to_job_id_projects_id_fk" FOREIGN KEY ("moved_to_job_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_series" ADD CONSTRAINT "project_series_fixture_id_fixtures_id_fk" FOREIGN KEY ("fixture_id") REFERENCES "public"."fixtures"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_series_fixture" ON "project_series" USING btree ("fixture_id");--> statement-breakpoint
CREATE INDEX "project_spaces_space" ON "project_spaces" USING btree ("space_id");--> statement-breakpoint
CREATE INDEX "projects_done" ON "projects" USING btree ("property_id","done_on");--> statement-breakpoint
CREATE INDEX "projects_contact" ON "projects" USING btree ("contact_id");--> statement-breakpoint
-- ─── data: every log entry that stood alone becomes a done job ───────────────
-- Nothing is deleted. A project that was done gets the day it was finished: when
-- it was last marked done, else its latest log entry, else its last edit.
UPDATE "projects" p SET "done_on" = coalesce(
	(SELECT max(a."at")::date FROM "audit_log" a
		WHERE a."entity_type" = 'project' AND a."entity_id" = p."id" AND a."after"->>'status' = 'done'),
	(SELECT max(l."happened_on") FROM "logs" l WHERE l."project_id" = p."id" AND l."deleted_at" IS NULL),
	p."updated_at"::date)
WHERE p."status" = 'done';--> statement-breakpoint
UPDATE "materials" m SET "bought" = true FROM "projects" p
WHERE p."id" = m."project_id" AND p."status" = 'done';--> statement-breakpoint
-- The job keeps the entry's id, so an old link to the entry finds it. Entries on
-- a project stay as they are (the job's updates), except on a deleted project,
-- where they would disappear with it although the log used to show them.
INSERT INTO "projects" ("id", "property_id", "title", "status", "summary", "done_on", "cost", "next_time",
	"remind_after", "contact_id", "search_doc", "created_at", "updated_at", "created_by", "updated_by", "deleted_at")
SELECT l."id", l."property_id", l."title", 'done', l."body", l."happened_on", l."cost", l."next_time",
	l."remind_after", l."contact_id", l."search_doc", l."created_at", l."updated_at", l."created_by", l."updated_by", l."deleted_at"
FROM "logs" l LEFT JOIN "projects" p ON p."id" = l."project_id"
WHERE l."project_id" IS NULL OR p."deleted_at" IS NOT NULL;--> statement-breakpoint
UPDATE "logs" l SET "moved_to_job_id" = p."id" FROM "projects" p WHERE p."id" = l."id";--> statement-breakpoint
INSERT INTO "project_spaces" ("project_id", "space_id")
SELECT "id", "space_id" FROM "logs" WHERE "moved_to_job_id" IS NOT NULL AND "space_id" IS NOT NULL;--> statement-breakpoint
INSERT INTO "project_fixtures" ("project_id", "fixture_id")
SELECT "id", "fixture_id" FROM "logs" WHERE "moved_to_job_id" IS NOT NULL AND "fixture_id" IS NOT NULL;--> statement-breakpoint
-- The entry's part and amount are the job's one material line.
INSERT INTO "materials" ("property_id", "project_id", "name", "supply_id", "quantity", "unit", "bought",
	"created_at", "updated_at", "created_by", "updated_by")
SELECT l."property_id", l."id", coalesce(s."name", l."title"), l."supply_id", l."quantity", l."unit", true,
	l."created_at", l."updated_at", l."created_by", l."updated_by"
FROM "logs" l LEFT JOIN "supplies" s ON s."id" = l."supply_id"
WHERE l."moved_to_job_id" IS NOT NULL AND (l."supply_id" IS NOT NULL OR l."quantity" IS NOT NULL);--> statement-breakpoint
UPDATE "attachments" a SET "project_id" = a."log_id", "log_id" = NULL
FROM "logs" l WHERE l."id" = a."log_id" AND l."moved_to_job_id" IS NOT NULL;--> statement-breakpoint
UPDATE "external_refs" r SET "project_id" = r."log_id", "log_id" = NULL
FROM "logs" l WHERE l."id" = r."log_id" AND l."moved_to_job_id" IS NOT NULL;--> statement-breakpoint
-- A job's search words now include its places and who did it (lib/search/rebuild.ts).
UPDATE "projects" p SET "search_doc" = coalesce(p."search_doc", ''::tsvector) || setweight(to_tsvector('english',
	concat_ws(' ', (SELECT string_agg(s."name", ' ') FROM "project_spaces" x JOIN "spaces" s ON s."id" = x."space_id" WHERE x."project_id" = p."id"),
		(SELECT concat_ws(' ', c."name", c."company") FROM "contacts" c WHERE c."id" = p."contact_id"))), 'B')
WHERE NOT EXISTS (SELECT 1 FROM "logs" l WHERE l."id" = p."id");--> statement-breakpoint
-- ─── end of data ─────────────────────────────────────────────────────────────
ALTER TABLE "project_series" ADD CONSTRAINT "project_series_every_whole" CHECK (("project_series"."every_count" is null) = ("project_series"."every_unit" is null));--> statement-breakpoint
ALTER TABLE "project_series" ADD CONSTRAINT "project_series_one_rhythm" CHECK ("project_series"."season" is null or "project_series"."every_count" is null);--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_done_has_day" CHECK (("projects"."status" = 'done') = ("projects"."done_on" is not null));
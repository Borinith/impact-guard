CREATE TABLE "edges" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"run_id" bigint NOT NULL,
	"from_node" bigint NOT NULL,
	"to_node" bigint NOT NULL,
	"kind" text NOT NULL,
	"evidence" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "index_runs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"repo" text NOT NULL,
	"commit_sha" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now(),
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "nodes" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"run_id" bigint NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"file" text,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "edges" ADD CONSTRAINT "edges_run_id_index_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."index_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edges" ADD CONSTRAINT "edges_from_node_nodes_id_fk" FOREIGN KEY ("from_node") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edges" ADD CONSTRAINT "edges_to_node_nodes_id_fk" FOREIGN KEY ("to_node") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_run_id_index_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."index_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "edges_from_to_kind_uq" ON "edges" USING btree ("from_node","to_node","kind");--> statement-breakpoint
CREATE INDEX "edges_run_to_idx" ON "edges" USING btree ("run_id","to_node");--> statement-breakpoint
CREATE INDEX "edges_run_from_idx" ON "edges" USING btree ("run_id","from_node");--> statement-breakpoint
CREATE UNIQUE INDEX "index_runs_repo_commit_sha_uq" ON "index_runs" USING btree ("repo","commit_sha");--> statement-breakpoint
CREATE UNIQUE INDEX "nodes_run_kind_key_uq" ON "nodes" USING btree ("run_id","kind","key");
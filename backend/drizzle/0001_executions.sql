CREATE TABLE "executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"submission_key" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"language" text NOT NULL,
	"mode" text NOT NULL,
	"status" text DEFAULT 'QUEUED' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"payload" jsonb,
	"result" jsonb,
	"error" text,
	"lease" uuid,
	"lease_until" timestamp with time zone,
	"available" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted" timestamp with time zone DEFAULT now() NOT NULL,
	"started" timestamp with time zone,
	"finished" timestamp with time zone,
	"deadline" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "executions" ADD CONSTRAINT "executions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "execution_submission" ON "executions" USING btree ("user_id","submission_key");--> statement-breakpoint
CREATE INDEX "execution_history" ON "executions" USING btree ("user_id","submitted","id");--> statement-breakpoint
CREATE INDEX "execution_dispatch" ON "executions" USING btree ("status","available");--> statement-breakpoint
CREATE INDEX "execution_retention" ON "executions" USING btree ("finished");
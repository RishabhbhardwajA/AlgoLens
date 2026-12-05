CREATE TABLE "ai_usage_daily" (
	"day" text NOT NULL,
	"scope" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_daily_day_scope_pk" PRIMARY KEY("day","scope")
);
--> statement-breakpoint
CREATE TABLE "bookmarked_traces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"algorithm_id" text NOT NULL,
	"step_index" integer NOT NULL,
	"step_snapshot" jsonb NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custom_test_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"algorithm_id" text NOT NULL,
	"title" text NOT NULL,
	"input_payload" jsonb NOT NULL,
	"input_raw" text NOT NULL,
	"adversarial_reason" text DEFAULT '' NOT NULL,
	"expected_behavior" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gemini_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"algorithm_id" text NOT NULL,
	"step_line" integer,
	"prompt_query" text DEFAULT '' NOT NULL,
	"request_context" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"response_payload" jsonb NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "otp_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"pending_name" text NOT NULL,
	"pending_password_hash" text NOT NULL,
	"otp_hash" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "otp_verifications_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "password_resets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used" boolean DEFAULT false NOT NULL,
	CONSTRAINT "password_resets_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "saved_snippets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"code" text NOT NULL,
	"input_data" text DEFAULT '' NOT NULL,
	"input_data_json" jsonb,
	"algorithm_category" text DEFAULT 'custom' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_bookmarks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"algorithm_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_challenge_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"algorithm_id" text NOT NULL,
	"step_index" integer NOT NULL,
	"challenge_type" text NOT NULL,
	"selected_option" text NOT NULL,
	"correct_option" text NOT NULL,
	"is_correct" boolean NOT NULL,
	"xp_earned" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_progress" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"algorithm_id" text NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	"quiz_score" integer DEFAULT 0 NOT NULL,
	"steps_explored" integer DEFAULT 0 NOT NULL,
	"last_accessed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text,
	"google_id" text,
	"bio" text DEFAULT '' NOT NULL,
	"avatar_url" text DEFAULT '' NOT NULL,
	"role" text DEFAULT 'student' NOT NULL,
	"is_email_verified" boolean DEFAULT false NOT NULL,
	"auth_provider" text DEFAULT 'local' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_google_id_unique" UNIQUE("google_id")
);
--> statement-breakpoint
ALTER TABLE "bookmarked_traces" ADD CONSTRAINT "bookmarked_traces_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_test_cases" ADD CONSTRAINT "custom_test_cases_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gemini_history" ADD CONSTRAINT "gemini_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_snippets" ADD CONSTRAINT "saved_snippets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_bookmarks" ADD CONSTRAINT "user_bookmarks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_challenge_attempts" ADD CONSTRAINT "user_challenge_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_ai_usage_day" ON "ai_usage_daily" USING btree ("day");--> statement-breakpoint
CREATE INDEX "idx_trace_bookmarks_user_created" ON "bookmarked_traces" USING btree ("user_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX "idx_trace_bookmarks_snapshot_gin" ON "bookmarked_traces" USING gin ("step_snapshot");--> statement-breakpoint
CREATE INDEX "idx_custom_cases_user_algo_updated" ON "custom_test_cases" USING btree ("user_id","algorithm_id","updated_at" DESC);--> statement-breakpoint
CREATE INDEX "idx_custom_cases_input_gin" ON "custom_test_cases" USING gin ("input_payload");--> statement-breakpoint
CREATE INDEX "idx_gemini_history_user_created" ON "gemini_history" USING btree ("user_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX "idx_gemini_history_user_algo_kind" ON "gemini_history" USING btree ("user_id","algorithm_id","kind","created_at" DESC);--> statement-breakpoint
CREATE INDEX "idx_gemini_history_response_gin" ON "gemini_history" USING gin ("response_payload");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_otp_email_lower_uidx" ON "otp_verifications" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "idx_otp_expires_at" ON "otp_verifications" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_resets_user_active" ON "password_resets" USING btree ("user_id","used");--> statement-breakpoint
CREATE INDEX "idx_resets_expires_at" ON "password_resets" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_snippets_user_updated" ON "saved_snippets" USING btree ("user_id","updated_at" DESC);--> statement-breakpoint
CREATE INDEX "idx_snippets_input_json_gin" ON "saved_snippets" USING gin ("input_data_json");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_bookmarks_user_algo" ON "user_bookmarks" USING btree ("user_id","algorithm_id");--> statement-breakpoint
CREATE INDEX "idx_bookmarks_user_created" ON "user_bookmarks" USING btree ("user_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX "idx_challenges_user_created" ON "user_challenge_attempts" USING btree ("user_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX "idx_challenges_user_algo_type" ON "user_challenge_attempts" USING btree ("user_id","algorithm_id","challenge_type");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_progress_user_algo" ON "user_progress" USING btree ("user_id","algorithm_id");--> statement-breakpoint
CREATE INDEX "idx_progress_user" ON "user_progress" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_users_email_lower_uidx" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "idx_users_google_id" ON "users" USING btree ("google_id");
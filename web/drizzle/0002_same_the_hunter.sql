ALTER TABLE "reader"."app_user" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "reader"."app_user" ADD COLUMN "failed_sign_ins" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reader"."app_user" ADD COLUMN "sign_in_paused_until" timestamp with time zone;
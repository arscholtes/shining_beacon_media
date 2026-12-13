CREATE TABLE "reader"."known_browser" (
	"token_hash" text NOT NULL,
	"user_id" uuid NOT NULL,
	"failed_sign_ins" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "known_browser_token_hash_user_id_pk" PRIMARY KEY("token_hash","user_id")
);
--> statement-breakpoint
ALTER TABLE "reader"."known_browser" ADD CONSTRAINT "known_browser_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "reader"."app_user"("id") ON DELETE cascade ON UPDATE no action;
CREATE SCHEMA "reader";
--> statement-breakpoint
CREATE TABLE "reader"."alert_pref" (
	"user_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"email" boolean NOT NULL,
	CONSTRAINT "alert_pref_user_id_event_type_pk" PRIMARY KEY("user_id","event_type")
);
--> statement-breakpoint
CREATE TABLE "reader"."app_user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "reader"."follow" (
	"user_id" uuid NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "follow_user_id_entity_type_entity_id_pk" PRIMARY KEY("user_id","entity_type","entity_id")
);
--> statement-breakpoint
CREATE TABLE "reader"."login_link" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "reader"."session" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reader"."user_location" (
	"user_id" uuid NOT NULL,
	"division_id" text NOT NULL,
	CONSTRAINT "user_location_user_id_division_id_pk" PRIMARY KEY("user_id","division_id")
);
--> statement-breakpoint
ALTER TABLE "reader"."alert_pref" ADD CONSTRAINT "alert_pref_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "reader"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reader"."follow" ADD CONSTRAINT "follow_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "reader"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reader"."session" ADD CONSTRAINT "session_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "reader"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reader"."user_location" ADD CONSTRAINT "user_location_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "reader"."app_user"("id") ON DELETE cascade ON UPDATE no action;
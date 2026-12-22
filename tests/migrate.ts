import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export async function migrate(db: PGlite, ...users: string[]) {
  await db.exec(`create role authenticated;create role anon;create schema auth;create schema storage;
 create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text,metadata jsonb,owner_id text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated;
 grant select on storage.objects to anon,authenticated;
 create table auth.users(id uuid primary key,invited_at timestamptz,deleted_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users);
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
 insert into auth.users(id) values ${users.map((id) => "('" + id + "')").join(",")};
 insert into auth.sessions select id,id from auth.users;`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
}

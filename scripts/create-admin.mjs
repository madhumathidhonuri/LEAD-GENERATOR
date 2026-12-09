#!/usr/bin/env node
/**
 * One-time script to create the first admin (staff) user.
 *
 * Usage:
 *   1. Copy .env.example to .env.local and fill in NEXT_PUBLIC_SUPABASE_URL
 *      and SUPABASE_SERVICE_ROLE_KEY (server-only secret).
 *   2. Run:  node scripts/create-admin.mjs admin@yourcompany.com "Str0ng!Passw0rd"
 *
 * The user is created with role 'admin' in public.profiles via the
 * handle_new_user trigger + an update below. Requires the migrations
 * in supabase/migrations to be applied first.
 */
import { createClient } from "@supabase/supabase-js";

const [email, password, fullName] = process.argv.slice(2);

if (!email || !password) {
  console.error("Usage: node scripts/create-admin.mjs <email> <password> [fullName]");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName ?? email },
});

if (error) {
  console.error("Failed to create user:", error.message);
  process.exit(1);
}

const userId = data.user.id;

// The handle_new_user trigger already inserted a profile with role 'sales';
// promote it to admin.
const { error: updateError } = await supabase
  .from("profiles")
  .update({ role: "admin", full_name: fullName ?? email })
  .eq("id", userId);

if (updateError) {
  console.error("User created but failed to set admin role:", updateError.message);
  process.exit(1);
}

console.log(`Admin user created: ${email} (${userId})`);
console.log("Sign in at /admin/login");

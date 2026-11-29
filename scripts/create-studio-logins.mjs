#!/usr/bin/env node
// Creates (or resets) one login per studio and, optionally, promotes a site admin.
//
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//   node scripts/create-studio-logins.mjs studio-logins.json [--admin you@example.com [--admin-password "..."]]
//
// --admin makes that account the site admin. With --admin-password it also sets the password used on
// /login?as=admin (creating the account if needed). Either flag works without a studio file.
//
// studio-logins.json maps each studio's slug to the email that receives its password-reset links:
//   { "vins-dance-co": "owner@vins.example", "dna": "hello@dna.example" }
//
// The username on the sign-in page is the studio's name. The starting password is also the studio's name
// (studios should change it under My studio → Account & security). Re-running resets the password.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."); process.exit(1); }
const args = process.argv.slice(2);
const adminIdx = args.indexOf("--admin");
const adminEmail = adminIdx >= 0 ? args[adminIdx + 1] : null;
const pwIdx = args.indexOf("--admin-password");
const adminPassword = pwIdx >= 0 ? args[pwIdx + 1] : null;
const file = args.find((a, i) => !a.startsWith("--") && i !== adminIdx + 1 && i !== pwIdx + 1);
const emails = file ? JSON.parse(readFileSync(file, "utf8")) : {};
const db = createClient(url, key, { auth: { persistSession: false } });
const authPassword = (typed) => `wknd-studio::${typed}`; // must match lib/auth.ts

async function findUser(email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit || data.users.length < 200) return hit ?? null;
  }
  return null;
}

const { data: studios, error } = await db.from("studios").select("id, slug, name");
if (error) throw error;
for (const s of studios) {
  const email = emails[s.slug];
  if (!email) { console.log(`skip  ${s.name}: no email in ${file ?? "(no file)"}`); continue; }
  let user = await findUser(email);
  if (user) {
    await db.auth.admin.updateUserById(user.id, { password: authPassword(s.name), email_confirm: true });
  } else {
    const r = await db.auth.admin.createUser({ email, password: authPassword(s.name), email_confirm: true, user_metadata: { full_name: s.name } });
    if (r.error) { console.error(`fail  ${s.name}: ${r.error.message}`); continue; }
    user = r.data.user;
  }
  await db.from("profiles").update({ role: "studio", studio_id: s.id }).eq("id", user.id);
  await db.from("studios").update({ login_email: email }).eq("id", s.id);
  console.log(`ok    ${s.name}  (username "${s.name}", password "${s.name}", resets go to ${email})`);
}

if (adminEmail) {
  if (adminPassword != null && adminPassword.length < 8) { console.error("admin: use a password of at least 8 characters."); process.exit(1); }
  let u = await findUser(adminEmail);
  if (u && adminPassword) {
    const r = await db.auth.admin.updateUserById(u.id, { password: adminPassword, email_confirm: true });
    if (r.error) { console.error(`admin: ${r.error.message}`); process.exit(1); }
  } else if (!u && adminPassword) {
    const r = await db.auth.admin.createUser({ email: adminEmail, password: adminPassword, email_confirm: true });
    if (r.error) { console.error(`admin: ${r.error.message}`); process.exit(1); }
    u = r.data.user;
  }
  if (!u) console.error(`admin: ${adminEmail} has no account yet. Add --admin-password "..." to create it, then re-run.`);
  else {
    const r = await db.from("profiles").update({ role: "admin", studio_id: null }).eq("id", u.id).select("id");
    if (r.error || !r.data?.length) console.error(`admin: couldn't set the role (${r.error?.message ?? "no profile row"}).`);
    else console.log(`ok    ${adminEmail} is now site admin${adminPassword ? " (password set; sign in at /login?as=admin)" : ""}`);
  }
}

/* ============================================================
   THE SPARTAN BOOSTER CLUB - SETTINGS
   ------------------------------------------------------------
   Leave SUPABASE_URL and SUPABASE_KEY empty to run in DEMO MODE
   (everything is saved only in your own browser, good for trying it out).

   To go live, follow README.md Part 2 and paste your two Supabase
   values below. These two values are SAFE to be public: the database
   rules in setup.sql are what protect your data.
   ============================================================ */
window.SPARTAN_CONFIG = {
  SUPABASE_URL: "https://qvmrmtekafezvkakpcaq.supabase.co",   // e.g. "https://abcdefghijk.supabase.co"
  SUPABASE_KEY: "sb_publishable_8P9B5DcrMXXUKlanOXdMcA_6J_euxrb",   // the "anon" / "publishable" key (NOT the secret / service_role key)

  // Admin usernames are turned into a login email like
  //   thespartanboosterclub@spartanboosterclub.org
  // Use the same domain when you create admin users in Supabase.
  ADMIN_EMAIL_DOMAIN: "spartanboosterclub.org",

  // DEMO MODE ONLY. Once you go live, the real password lives in Supabase
  // and you can delete these two lines.
  DEMO_USERNAME: "thespartanboosterclub",
  DEMO_PASSWORD_SHA256: "7ce4bcdd7fc32d8590e4e4fe758c88f5ffaac8156014941b2815b725076a3c10"
};

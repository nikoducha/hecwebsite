// Public settings. The anon key is meant to be public: the database rules and the
// functions decide what it can do. NEVER put the service role or Stripe keys here.
window.HEC_CONFIG = {
  SUPABASE_URL: 'https://okqghomenzzdoxkfogjz.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_I8DP7v_XoiUpbnPeH2F2XQ_PKc0q9Uy',
  // Monthly price shown on the sign-up page and the pay button. The amount actually charged is
  // COURSE_PRICE_CHF_CENTS in the Supabase function secrets (200 = CHF 2): keep the two the same.
  // true = paywall OFF (everyone signed in can open the courses). Set to false to charge again.
  FREE_ACCESS: true,
  PRICE_LABEL: 'CHF 2',
  // Photo reading by AI (edge function check-answer). Turn on only after the secret ANTHROPIC_API_KEY is set
  // in Supabase and the privacy policy says that photos are sent to Anthropic to be read.
  AI_CHECK: false,
  // Date of the current Terms of use and Privacy policy (the "Last updated" date on legal.html).
  // When you change either text, set this to the new date (YYYY-MM-DD): every signed-in person
  // is then asked once, on the course list, to accept the new version before opening a course.
  // A second change on the same day gets a letter: 2026-12-23b, then 2026-12-23c.
  TERMS_VERSION: '2026-12-23c'
};

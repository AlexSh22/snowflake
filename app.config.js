// Extends app.json. BASE_URL is set only for GitHub Pages, which serves the site under /snowflake.
module.exports = ({ config }) => {
  refuseSecretKey(process.env.EXPO_PUBLIC_SUPABASE_KEY);
  const baseUrl = process.env.BASE_URL;
  return baseUrl ? { ...config, experiments: { ...config.experiments, baseUrl } } : config;
};

/** The key ends up in a public website and APK, so a build with the admin key must fail. */
function refuseSecretKey(key = '') {
  let role = '';
  try {
    role = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()).role;
  } catch {}
  if (key.startsWith('sb_secret_') || role === 'service_role')
    throw new Error('EXPO_PUBLIC_SUPABASE_KEY holds a secret key. Use the publishable (anon) key.');
}

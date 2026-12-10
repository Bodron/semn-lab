import "server-only";

export function siteOperator() {
  const name = process.env.SITE_OPERATOR_NAME?.trim();
  const email = process.env.SITE_PRIVACY_EMAIL?.trim();
  return name && email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { name, email } : null;
}

export function analyticsEnabled() {
  return Boolean(siteOperator() && process.env.MONGODB_URI);
}

export function isAnalyticsAdmin(email: string | null) {
  const configured = process.env.ANALYTICS_ADMIN_EMAIL?.trim().toLowerCase();
  return Boolean(configured && email === configured);
}

export const consentCookie = "semn_lab_consent";
export const visitorCookie = "semn_lab_visitor";
export const consentVersion = "1";
export const termsVersion = "2";
export const acceptedConsent = `${consentVersion}.yes`;
export const rejectedConsent = `${consentVersion}.no`;
export const retentionDays = 90;
export const preferenceSeconds = 180 * 24 * 60 * 60;
export const visitTimeout = 30 * 60 * 1000;

export const analyticsPages = ["home", "practice", "competition"] as const;
export const analyticsSources = ["tiktok", "instagram", "youtube", "facebook", "google", "direct", "other"] as const;
export type AnalyticsPage = (typeof analyticsPages)[number];
export type AnalyticsSource = (typeof analyticsSources)[number];

export type VisitReport = {
  id: string;
  source: AnalyticsSource;
  campaign: string | null;
  views: Record<AnalyticsPage, number>;
  visibleMs: number;
};

export function validIdentifier(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
}

export function campaignSlug(value: unknown) {
  return typeof value === "string" && /^[a-z0-9][a-z0-9_-]{0,47}$/.test(value) ? value : null;
}

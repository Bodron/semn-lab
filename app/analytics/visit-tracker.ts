"use client";

import {
  acceptedConsent, analyticsSources, campaignSlug, consentCookie, preferenceSeconds,
  retentionDays, validIdentifier, visitorCookie, visitTimeout,
  type AnalyticsPage, type AnalyticsSource, type VisitReport,
} from "./model";

const storageKey = "semn-lab-visit";
const reportInterval = 15_000;
type Visit = VisitReport & { visitor: string; createdAt: number; lastSeen: number };

export function readCookie(name: string) {
  return document.cookie.split("; ").find((cookie) => cookie.startsWith(`${name}=`))?.slice(name.length + 1);
}

function writeCookie(name: string, value: string, maxAge: number) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

function newIdentifier() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function setVisitor() {
  const visitor = readCookie(visitorCookie);
  if (validIdentifier(visitor)) return visitor;
  const next = newIdentifier();
  writeCookie(visitorCookie, next, retentionDays * 86400);
  return readCookie(visitorCookie);
}

export function setConsent(value: string) {
  if (value === acceptedConsent) setVisitor();
  writeCookie(consentCookie, value, preferenceSeconds);
  if (value !== acceptedConsent) {
    writeCookie(visitorCookie, "", 0);
    clearVisit();
  }
}

export function clearVisit() {
  try { sessionStorage.removeItem(storageKey); } catch { /* Storage may be disabled. */ }
}

function getSource(value: string | null): AnalyticsSource | undefined {
  return analyticsSources.find((source) => source === value?.toLowerCase());
}

function referrerSource(): AnalyticsSource {
  if (!document.referrer) return "direct";
  try {
    const referrer = new URL(document.referrer);
    if (referrer.origin === location.origin) return "direct";
    const host = referrer.hostname;
    for (const [source, domain] of [
      ["tiktok", "tiktok.com"], ["instagram", "instagram.com"], ["youtube", "youtube.com"],
      ["youtube", "youtu.be"], ["facebook", "facebook.com"],
    ] as const) {
      if (host === domain || host.endsWith(`.${domain}`)) return source;
    }
    if (/(^|\.)google\.(com|[a-z]{2}|co\.[a-z]{2})$/.test(host)) return "google";
  } catch {
    return "other";
  }
  return "other";
}

function readVisit(visitor: string): Visit | undefined {
  try {
    const visit = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as Visit | null;
    if (visit?.visitor === visitor && validIdentifier(visit.id) && visit.views &&
        Number.isFinite(visit.createdAt) && Number.isFinite(visit.lastSeen)) return visit;
  } catch { /* Start a fresh visit if the saved value is unavailable. */ }
}

export function currentVisitId() {
  if (readCookie(consentCookie) !== acceptedConsent) return;
  const visitor = readCookie(visitorCookie);
  if (!validIdentifier(visitor)) return;
  const visit = readVisit(visitor);
  if (visit && Date.now() - visit.lastSeen < visitTimeout) return visit.id;
}

export function trackVisit(page: AnalyticsPage) {
  if (readCookie(consentCookie) !== acceptedConsent) return;
  const identifier = setVisitor();
  if (!validIdentifier(identifier)) return;
  const visitor: string = identifier;

  const query = new URLSearchParams(location.search);
  const taggedSource = getSource(query.get("utm_source"));
  const campaign = campaignSlug(query.get("utm_campaign")?.toLowerCase());
  let visit = readVisit(visitor);
  let entered = false;
  let sessionChecked: string | undefined;
  let lastSample: number | undefined;

  function report(visible: boolean) {
    if (readCookie(consentCookie) !== acceptedConsent || readCookie(visitorCookie) !== visitor) return;
    const now = Date.now();
    if (visible && (!visit || now - visit.lastSeen >= visitTimeout || now - visit.createdAt >= 86_400_000 ||
        (!entered && taggedSource && (visit.source !== taggedSource || visit.campaign !== campaign)))) {
      visit = {
        id: newIdentifier(), visitor, source: taggedSource ?? referrerSource(), campaign,
        views: { home: 0, practice: 0, competition: 0 }, visibleMs: 0, createdAt: now, lastSeen: now,
      };
      entered = false;
      lastSample = undefined;
    }
    if (!visit || (!visible && lastSample === undefined)) return;

    if (lastSample !== undefined) visit.visibleMs += Math.max(0, Math.min(now - lastSample, reportInterval * 2));
    if (visible && !entered) {
      visit.views[page] += 1;
      entered = true;
    }
    visit.lastSeen = now;
    lastSample = visible ? now : undefined;
    try { sessionStorage.setItem(storageKey, JSON.stringify(visit)); } catch { /* Continue without visit storage. */ }

    const { id, source, views, visibleMs } = visit;
    const checkSession = visible && sessionChecked !== id;
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, source, campaign: visit.campaign, views, visibleMs, checkSession }),
      keepalive: true,
    }).then((response) => {
      if (response.ok && checkSession) sessionChecked = id;
    }).catch(() => undefined);
  }

  const update = () => report(document.visibilityState === "visible");
  const hide = () => report(false);
  const start = window.setTimeout(update, 0);
  const timer = window.setInterval(update, reportInterval);
  document.addEventListener("visibilitychange", update);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", update);
  return () => {
    window.clearTimeout(start);
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", update);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", update);
    hide();
  };
}

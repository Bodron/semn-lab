export const nameMinLength = 2;
export const nameMaxLength = 32;
export const matchEndpoint = "/api/concurs/meci";
export const playerPortrait = "/concurs/mara.jpg";
export const coinsPerWin = 10;

export type CompetitionCourse = { id: string; text: string };
export type CourseTicket = { course?: CompetitionCourse; courseIndex?: number };
export type MatchTicket = CourseTicket & { id: string; opponentDuration: number };
export type MatchOutcome = "win" | "loss";
export type MatchReceipt = { outcome: MatchOutcome; coinsAwarded: number };
export type LeaderboardEntry = {
  rank: number;
  name: string;
  wins: number;
  losses: number;
  isYou: boolean;
  avatarId?: string | null;
};

export function normalizeDisplayName(value: unknown) {
  if (typeof value !== "string" || value.length > 128) return null;
  const name = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
  if (name.length < nameMinLength || name.length > nameMaxLength ||
      !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’\-]*$/u.test(name)) return null;
  return name;
}

export function searchableName(name: string) {
  return name.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").trim().replace(/\s+/gu, " ");
}

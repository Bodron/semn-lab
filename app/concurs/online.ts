import type { Locale } from "../messages";
import type { SkinId } from "../shop/skins";
import type { CourseTicket, MatchReceipt, MatchTicket } from "./competition";

export const onlineEndpoint = "/api/concurs/online";
export const matchmakingWaitMs = 6500;
export const duelCountdownMs = 3000;
export const maxDuelProgressBatch = 3;

export type Rival = { name: string; avatarId?: string; skin: SkinId; portrait?: string };
export type DuelTicket = CourseTicket & { id: string; locale: Locale; rival: Rival };
export type MatchAssignment =
  | { kind: "waiting" }
  | { kind: "bot"; ticket: MatchTicket }
  | { kind: "player"; ticket: DuelTicket };

export type DuelUpdate = {
  startsInMs: number | null;
  position: number;
  rivalPosition: number;
  cancelled?: boolean;
  result?: MatchReceipt & { elapsedMs: number };
};

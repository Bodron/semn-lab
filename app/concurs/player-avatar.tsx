"use client";

import Image from "next/image";
import { useState } from "react";
import { playerPortrait } from "./competition";
import type { Rival } from "./online";

export function playerAvatarSource(avatarId?: string | null) {
  return avatarId ? `/api/avatars/${avatarId}` : playerPortrait;
}

export function PlayerAvatar({ avatarId, preview, size, alt = "" }: {
  avatarId?: string | null; preview?: string; size: number; alt?: string;
}) {
  const [unavailable, setUnavailable] = useState<string>();
  const source = preview ?? playerAvatarSource(avatarId);
  return <Image src={source === unavailable ? playerPortrait : source} width={size} height={size}
    alt={alt} unoptimized onError={() => setUnavailable(source)} />;
}

export function RivalAvatar({ rival, size }: { rival: Rival; size: number }) {
  return rival.portrait
    ? <Image src={rival.portrait} width={size} height={size} alt="" unoptimized />
    : <PlayerAvatar avatarId={rival.avatarId} size={size} />;
}

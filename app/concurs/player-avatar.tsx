"use client";

import Image from "next/image";
import { UserRound } from "lucide-react";
import { useState, type CSSProperties } from "react";
import type { Rival } from "./online";
import styles from "./player-avatar.module.css";

export function playerAvatarSource(avatarId?: string | null) {
  return avatarId ? `/api/avatars/${avatarId}` : undefined;
}

export function PlayerAvatar({ name, avatarId, preview, size, alt = "" }: {
  name?: string; avatarId?: string | null; preview?: string; size: number; alt?: string;
}) {
  const [unavailable, setUnavailable] = useState<string>();
  const source = preview ?? playerAvatarSource(avatarId);
  if (source && source !== unavailable) {
    return <Image data-profile-avatar className={styles.avatar} src={source} width={size} height={size}
      alt={alt} unoptimized onError={() => setUnavailable(source)} />;
  }

  const initial = name?.normalize("NFC").match(/[\p{L}\p{N}]\p{M}*/u)?.[0].toUpperCase();
  return <span data-profile-avatar className={`${styles.avatar} ${styles.initial}`}
    style={{ "--avatar-size": `${size}px` } as CSSProperties}
    role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={!alt || undefined}>
    {initial ? <span>{initial}</span> : <UserRound aria-hidden="true" />}
  </span>;
}

export function RivalAvatar({ rival, size }: { rival: Rival; size: number }) {
  return rival.portrait
    ? <Image data-profile-avatar className={styles.avatar} src={rival.portrait} width={size} height={size} alt="" unoptimized />
    : <PlayerAvatar name={rival.name} avatarId={rival.avatarId} size={size} />;
}

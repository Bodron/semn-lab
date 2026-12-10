"use client";

import { Check, ChevronLeft, ChevronRight, Coins } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { RaceHeader } from "../concurs/race-account";
import { SkinPreview } from "../concurs/skin-preview";
import { useLocale } from "../localization";
import { skinIds, skins, type ShopState, type SkinId } from "./skins";
import styles from "./view.module.css";
import previewStyles from "./preview-controls.module.css";

export function Shop({ initialState, signedIn }: { initialState: ShopState | null; signedIn: boolean }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [state, setState] = useState(initialState);
  const [selected, setSelected] = useState<SkinId>(
    initialState?.equippedSkin && initialState.equippedSkin !== "graphite" ? initialState.equippedSkin : "silver",
  );
  const [animatePreview, setAnimatePreview] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<"shop.purchased" | "shop.equipped" | "shop.insufficient" | "shop.unavailable">();
  const swipe = useRef<{ pointerId: number; x: number; y: number }>(undefined);
  const number = new Intl.NumberFormat(locale);
  const selectedIndex = skinIds.indexOf(selected);
  const product = skins[selected];
  const owns = selected === "graphite" || Boolean(state?.ownedSkins.includes(selected));
  const equipped = state?.equippedSkin === selected;
  const canAfford = Boolean(state && state.balance >= product.price);
  const canAct = Boolean(state && !pending && !equipped && (owns || canAfford));

  function previewSkin(skin: SkinId) {
    if (pending || skin === selected) return;
    setAnimatePreview(true);
    setSelected(skin);
    setNotice(undefined);
  }

  function stepPreview(direction: -1 | 1) {
    previewSkin(skinIds[(selectedIndex + direction + skinIds.length) % skinIds.length]);
  }

  function startSwipe(event: PointerEvent<HTMLDivElement>) {
    if (pending || !event.isPrimary || event.button !== 0) return;
    swipe.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function finishSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = swipe.current;
    if (start?.pointerId !== event.pointerId) return;
    swipe.current = undefined;
    const horizontal = event.clientX - start.x;
    const vertical = event.clientY - start.y;
    if (Math.abs(horizontal) >= 42 && Math.abs(horizontal) > Math.abs(vertical) * 1.25) {
      stepPreview(horizontal < 0 ? 1 : -1);
    }
  }

  async function applySkin() {
    if (!canAct) return;
    setPending(true);
    setNotice(undefined);
    try {
      const response = await fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: owns ? "equip" : "buy", skin: selected }),
      });
      if (response.ok || response.status === 409) {
        const updated: ShopState = await response.json();
        setState(updated);
        setNotice(response.ok ? owns ? "shop.equipped" : "shop.purchased" : "shop.insufficient");
        router.refresh();
      } else {
        if (response.status === 401) window.location.reload();
        setNotice("shop.unavailable");
      }
    } catch {
      setNotice("shop.unavailable");
    } finally {
      setPending(false);
    }
  }

  return <div className="practice-viewport">
    <RaceHeader ready signedIn={signedIn} page="shop" />
    <main className={styles.main}>
      <header className={styles.heading}>
        <h1>{t("shop.title")}</h1>
        {state && <Link className={styles.balance} href="/cont">
          <Coins size={22} aria-hidden="true" />
          <span className={previewStyles.announcement}>{t("coins.balance")}</span>
          <strong>{t("coins.amount", { amount: number.format(state.balance) })}</strong>
        </Link>}
      </header>
      <div className={styles.display}>
        <div role="group" aria-label={t("shop.preview")}>
          <div className={`${styles.stage} ${previewStyles.surface}`}
            style={{ "--skin-color": product.color } as CSSProperties}
            onPointerDown={startSwipe} onPointerUp={finishSwipe}
            onLostPointerCapture={(event) => {
              if (swipe.current?.pointerId === event.pointerId) swipe.current = undefined;
            }} onDragStart={(event) => event.preventDefault()}>
            <SkinPreview key={selected} skin={selected} animation={animatePreview ? "skin" : undefined} className={styles.hand}
              placeholder={(status) => <div className={previewStyles.placeholder} data-status={status}>
                <span className={previewStyles.material} aria-hidden="true" />
                <p role="status" className={status === "loading" ? previewStyles.announcement : undefined}>
                  {t(status === "loading" ? "shop.previewLoading" : "shop.previewUnavailable")}
                </p>
              </div>} />
          </div>
          <div className={previewStyles.buttons}>
            <button type="button" className={`hero-action hero-action-primary ${previewStyles.arrow}`}
              aria-label={t("shop.previousSkin")} disabled={pending} onClick={() => stepPreview(-1)}>
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <button type="button" className={`hero-action hero-action-primary ${previewStyles.arrow}`}
              aria-label={t("shop.nextSkin")} disabled={pending} onClick={() => stepPreview(1)}>
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </div>
          <span className={previewStyles.announcement} aria-live="polite">{product.name}</span>
        </div>
        <section className={styles.catalog} aria-label={t("shop.skins")}>
          <div className={styles.options}>
            {skinIds.map((id) => {
              const { color, name, price } = skins[id];
              return <button key={id} type="button" className={styles.option} aria-pressed={id === selected}
                disabled={pending} onClick={() => previewSkin(id)}>
                <span className={styles.swatch} style={{ "--skin-color": color } as CSSProperties} aria-hidden="true" />
                <span className={styles.name}>{name}</span>
                {state?.equippedSkin === id ? <span className={styles.optionNote}>
                  <Check size={14} aria-hidden="true" />{t("shop.active")}
                </span> : <span className={styles.optionNote}>
                  {id === "graphite" || state?.ownedSkins.includes(id)
                    ? t("shop.owned")
                    : t("coins.amount", { amount: number.format(price) })}
                </span>}
              </button>;
            })}
          </div>
          <div className={styles.action}>
            {!signedIn ? <Link className="hero-action hero-action-primary" href="/concurs">{t("shop.signIn")}</Link>
              : !state ? <p role="status">{t("shop.unavailable")}</p>
              : <button className="hero-action hero-action-primary" type="button" disabled={!canAct} onClick={applySkin}>
                {t(pending ? "shop.pending" : equipped ? "shop.active" : owns ? "shop.equip" : "shop.buy")}
              </button>}
            {notice ? <p role="status">{t(notice, { skin: product.name })}</p>
              : state && !owns && !canAfford ? <p>{t("shop.insufficient")}</p> : null}
          </div>
        </section>
      </div>
    </main>
  </div>;
}

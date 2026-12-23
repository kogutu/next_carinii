"use client";

import { useState, useRef, useCallback, useEffect, useMemo, type RefObject } from "react";
import Image from "next/image";
import { normalizeMediaUrl } from "@/lib/mediaUrl";
import { isVideoPlaceholder, productVideoSrc } from "@/lib/productVideo";

/**
 * ProductGallery
 *
 * Props:
 *   imgs – string[] of image URLs (zaślepka video_*.jpg z Magento staje się filmem)
 *   name – nazwa produktu (do opisów alt zdjęć)
 *   sku  – SKU produktu (z niego powstaje adres filmu, patrz lib/productVideo.ts)
 *
 * Desktop  → 2-column masonry-style grid (all images visible)
 * Mobile   → full-width touch slideshow with dots + swipe
 */

const SWIPE_THRESHOLD = 50;

// Oryginały z Magento to PNG po kilka MB — przechodzą przez optymalizator obrazów (WebP/AVIF, rozmiar dopasowany do ekranu).
// Pierwsze zdjęcie w każdym układzie (siatka na desktopie, slajd na telefonie) ładuje się od razu i z wysokim priorytetem
// (to element LCP strony produktu), reszta leniwie.
const altFor = (name: string, index: number) => {
  const label = (name || "Produkt").split("CARINII--")[0].trim();
  return `${label} - zdjęcie ${index + 1}`;
};

type GalleryItem = {
  src: string;
  video: boolean;
  // numer wśród samych zdjęć (lightbox pomija film); -1 dla filmu
  photoIndex: number;
};

/**
 * Film produktowy w miejscu zaślepki video_*.jpg z Magento: wyciszony, w pętli, gra tylko gdy jest na ekranie.
 * Pliki mają od 2 do 16 MB, więc adres ustawiamy dopiero, gdy film zbliża się do widocznego obszaru
 * (na telefonie: gdy slajd z filmem sąsiaduje z widocznym) — strona nie pobiera filmu, którego nikt nie zobaczy.
 * Ukryty układ (display:none) nigdy się nie przecina z ekranem, więc nie pobiera filmu drugi raz.
 */
function GalleryVideo({
  src,
  label,
  rootRef,
  onFail,
}: {
  src: string;
  label: string;
  rootRef?: RefObject<HTMLElement | null>;
  onFail: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          video.pause();
          return;
        }
        setNear(true);
        // przy ograniczonym ruchu film nie rusza sam, klientka włącza go przyciskiem
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) video.play().catch(() => {});
      },
      { root: rootRef?.current ?? null, rootMargin: "300px" }
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [rootRef]);

  return (
    <video
      ref={videoRef}
      className="pg-video"
      // #t=0.001: przeglądarki pokazują pierwszą klatkę, gdy autoodtwarzanie jest zablokowane (np. tryb oszczędzania baterii)
      src={near ? `${src}#t=0.001` : undefined}
      preload={near ? "auto" : "none"}
      aria-label={label}
      muted
      loop
      playsInline
      autoPlay={!reducedMotion}
      controls={reducedMotion}
      disablePictureInPicture
      onError={onFail}
    />
  );
}

type ProductGalleryProps = {
  // Typesense oddaje adresy jako teksty; typ produktu opisuje je jako { src, alt }, więc obsługujemy oba kształty
  imgs?: Array<string | { src: string }>;
  name?: string;
  sku?: string;
};

export default function ProductGallery({ imgs = [], name = "", sku = "" }: ProductGalleryProps) {
  /* ───── slideshow state (mobile) ───── */
  const [current, setCurrent] = useState(0);
  const [touchStart, setTouchStart] = useState(null);
  const [touchDelta, setTouchDelta] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const trackRef = useRef(null);
  const slideshowRef = useRef<HTMLDivElement>(null);

  /* ───── lightbox state (desktop) ───── */
  const [lightbox, setLightbox] = useState<number | null>(null);

  /* ───── film ───── */
  const [videoFailed, setVideoFailed] = useState(false);
  const videoUrl = sku ? productVideoSrc(sku) : "";

  // Zaślepka filmu z Magento zamienia się w odtwarzacz. Bez SKU albo gdy film się nie wczyta, znika z galerii
  // (sama zaślepka to nie zdjęcie produktu).
  const items = useMemo<GalleryItem[]>(() => {
    const list: GalleryItem[] = [];
    let photoIndex = 0;
    for (const img of imgs) {
      const src = typeof img === "string" ? img : img.src;
      const video = isVideoPlaceholder(src);
      if (video && (!videoUrl || videoFailed)) continue;
      list.push({ src, video, photoIndex: video ? -1 : photoIndex++ });
    }
    return list;
  }, [imgs, videoUrl, videoFailed]);

  const photos = useMemo(() => items.filter((item) => !item.video), [items]);
  const total = items.length;
  const photoCount = photos.length;
  // gdy film wypadnie z galerii na ostatnim slajdzie, nie zostajemy za końcem
  const activeSlide = Math.min(current, Math.max(total - 1, 0));

  /* swipe handlers */
  const onTouchStart = useCallback((e) => {
    setTouchStart(e.touches[0].clientX);
    setIsSwiping(true);
  }, []);

  const onTouchMove = useCallback(
    (e) => {
      if (touchStart === null) return;
      setTouchDelta(e.touches[0].clientX - touchStart);
    },
    [touchStart]
  );

  const onTouchEnd = useCallback(() => {
    if (Math.abs(touchDelta) > SWIPE_THRESHOLD) {
      if (touchDelta < 0 && current < total - 1) setCurrent((p) => p + 1);
      if (touchDelta > 0 && current > 0) setCurrent((p) => p - 1);
    }
    setTouchStart(null);
    setTouchDelta(0);
    setIsSwiping(false);
  }, [touchDelta, current, total]);

  /* keyboard for lightbox */
  useEffect(() => {
    if (lightbox === null) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowRight") setLightbox((p) => Math.min((p ?? 0) + 1, photoCount - 1));
      if (e.key === "ArrowLeft") setLightbox((p) => Math.max((p ?? 0) - 1, 0));
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [lightbox, photoCount]);

  if (!total) return null;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&display=swap');

        .pg-root {
          --pg-radius: 10px;
          --pg-gap: 6px;
          --pg-accent: #111;
          --pg-dot: #ccc;
          --pg-dot-active: #111;
          font-family: 'DM Sans', sans-serif;
        }

        /* ════════ DESKTOP GRID ════════ */
        .pg-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: var(--pg-gap);
        }
        .pg-grid-item {
          position: relative;
          overflow: hidden;
          border-radius: var(--pg-radius);
          aspect-ratio: 2 / 3;
          background: #f5f5f5;
          cursor: zoom-in;
        }
        .pg-grid-item img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          display: block;
          transition: transform .35s cubic-bezier(.25,.46,.45,.94);
          filter:brightness(0.96)
        }
        .pg-grid-item:hover img {
          transform: scale(1.04);
        }
        /* subtle overlay on hover */
        .pg-grid-item::after {
          content: '';
          position: absolute;
          inset: 0;
          background: rgba(0,0,0,0);
          transition: background .3s;
          pointer-events: none;
          border-radius: var(--pg-radius);
        }
        .pg-grid-item:hover::after {
          background: rgba(0,0,0,.04);
        }
        /* counter badge */
        .pg-badge {
          position: absolute;
          bottom: 10px;
          right: 10px;
          background: rgba(0,0,0,.55);
          color: #fff;
          font-size: 11px;
          padding: 3px 8px;
          border-radius: 20px;
          letter-spacing: .3px;
          pointer-events: none;
        }

        /* film produktowy: wypełnia kafel 2:3 (kadr jak w starym sklepie), bez powiększania i lightboxa */
        .pg-grid-item.is-video {
          cursor: default;
          background: #d7d9db;
        }
        .pg-grid-item.is-video:hover::after {
          background: rgba(0,0,0,0);
        }
        .pg-slide.is-video {
          background: #d7d9db;
        }
        .pg-video {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        /* ════════ MOBILE SLIDESHOW ════════ */
        .pg-slideshow {
          display: none;
          position: relative;
          overflow: hidden;
          border-radius: var(--pg-radius);
          background: #f5f5f5;
          touch-action: pan-y;
          -webkit-user-select: none;
          user-select: none;
        }
        .pg-track {
          display: flex;
          transition: transform .35s cubic-bezier(.4,0,.2,1);
        }
        .pg-track.swiping {
          transition: none;
        }
        .pg-slide {
          position: relative;
          min-width: 100%;
          aspect-ratio:2 / 3;
        }
        .pg-slide img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          display: block;
          pointer-events: none;
    filter: brightness(0.96);
        }

        /* dots */
        .pg-dots {
          display: flex;
          justify-content: center;
          gap: 8px;
          padding: 14px 0 6px;
        }
        .pg-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--pg-dot);
          border: none;
          padding: 0;
          cursor: pointer;
          transition: background .25s, transform .25s;
        }
        .pg-dot.active {
          background: var(--pg-dot-active);
          transform: scale(1.35);
        }

        /* fraction counter for mobile */
        .pg-fraction {
          position: absolute;
          bottom: 12px;
          right: 12px;
          background: rgba(0,0,0,.5);
          color: #fff;
          font-size: 12px;
          padding: 3px 10px;
          border-radius: 20px;
          letter-spacing: .5px;
          pointer-events: none;
        }

        /* ════════ LIGHTBOX ════════ */
        .pg-lightbox {
          position: fixed;
          inset: 0;
          z-index: 9999;
          background: rgba(0,0,0,.92);
          display: flex;
          align-items: center;
          justify-content: center;
          animation: pgFadeIn .2s ease;
        }
        @keyframes pgFadeIn {
          from { opacity: 0 } to { opacity: 1 }
        }
        .pg-lightbox img {
          max-width: 90vw;
          max-height: 88vh;
          object-fit: contain;
          border-radius: 6px;
        }
        .pg-lb-close {
          position: absolute;
          top: 18px;
          right: 22px;
          background: none;
          border: none;
          color: #fff;
          font-size: 28px;
          cursor: pointer;
          line-height: 1;
          opacity: .7;
          transition: opacity .2s;
        }
        .pg-lb-close:hover { opacity: 1 }
        .pg-lb-nav {
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          background: rgba(255,255,255,.12);
          border: none;
          color: #fff;
          width: 44px;
          height: 44px;
          border-radius: 50%;
          font-size: 20px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background .2s;
        }
        .pg-lb-nav:hover { background: rgba(255,255,255,.25) }
        .pg-lb-prev { left: 16px }
        .pg-lb-next { right: 16px }
        .pg-lb-counter {
          position: absolute;
          bottom: 20px;
          left: 50%;
          transform: translateX(-50%);
          color: rgba(255,255,255,.6);
          font-size: 13px;
        }

        /* ════════ RESPONSIVE SWITCH ════════ */
        @media (max-width: 768px) {
          .pg-grid { display: none; }
          .pg-slideshow { display: block; }
        }
        @media (min-width: 769px) {
          .pg-grid { display: grid; }
          .pg-slideshow { display: none; }
        }
      `}</style>

      <div className="pg-root">
        {/* ══ DESKTOP: 2-col grid ══ */}
        <div className="pg-grid">
          {items.map((item, i) =>
            item.video ? (
              <div className="pg-grid-item is-video" key={i}>
                <GalleryVideo src={videoUrl} label={`${altFor(name, i)} (film)`} onFail={() => setVideoFailed(true)} />
              </div>
            ) : (
              <div
                className="pg-grid-item"
                key={i}
                onClick={() => setLightbox(item.photoIndex)}
              >
                <Image
                  src={normalizeMediaUrl(item.src)}
                  alt={altFor(name, i)}
                  fill
                  sizes="(min-width: 1280px) 30vw, (min-width: 769px) 45vw, 100vw"
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                />
                <span className="pg-badge">{i + 1}/{total}</span>
              </div>
            )
          )}
        </div>

        {/* ══ MOBILE: touch slideshow ══ */}
        <div
          className="pg-slideshow"
          ref={slideshowRef}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <div
            className={`pg-track${isSwiping ? " swiping" : ""}`}
            ref={trackRef}
            style={{
              transform: `translateX(calc(-${activeSlide * 100}% + ${isSwiping ? touchDelta : 0}px))`,
            }}
          >
            {items.map((item, i) =>
              item.video ? (
                <div className="pg-slide is-video" key={i}>
                  <GalleryVideo
                    src={videoUrl}
                    label={`${altFor(name, i)} (film)`}
                    rootRef={slideshowRef}
                    onFail={() => setVideoFailed(true)}
                  />
                </div>
              ) : (
                <div className="pg-slide" key={i}>
                  <Image
                    src={normalizeMediaUrl(item.src)}
                    alt={altFor(name, i)}
                    fill
                    sizes="100vw"
                    loading={i === 0 ? "eager" : "lazy"}
                    fetchPriority={i === 0 ? "high" : "auto"}
                  />
                </div>
              )
            )}
          </div>
          <span className="pg-fraction">
            {activeSlide + 1} / {total}
          </span>
        </div>

        {/* dots (mobile only, rendered below slideshow) */}
        <div className="pg-dots" style={{ display: "none" }}>
          {items.map((_, i) => (
            <button
              key={i}
              className={`pg-dot${i === activeSlide ? " active" : ""}`}
              onClick={() => setCurrent(i)}
              aria-label={`Slide ${i + 1}`}
            />
          ))}
        </div>
        <style>{`
          @media (max-width: 768px) {
            .pg-dots { display: flex !important; }
          }
        `}</style>

        {/* ══ LIGHTBOX (desktop) ══ */}
        {lightbox !== null && (
          <div className="pg-lightbox" onClick={() => setLightbox(null)}>
            <button className="pg-lb-close" onClick={() => setLightbox(null)}>
              ✕
            </button>
            {lightbox > 0 && (
              <button
                className="pg-lb-nav pg-lb-prev"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightbox((p) => (p ?? 0) - 1);
                }}
              >
                ‹
              </button>
            )}
            <Image
              src={normalizeMediaUrl(photos[lightbox].src)}
              alt={altFor(name, lightbox)}
              width={1200}
              height={1800}
              sizes="90vw"
              onClick={(e) => e.stopPropagation()}
            />
            {lightbox < photoCount - 1 && (
              <button
                className="pg-lb-nav pg-lb-next"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightbox((p) => (p ?? 0) + 1);
                }}
              >
                ›
              </button>
            )}
            <span className="pg-lb-counter">
              {lightbox + 1} / {photoCount}
            </span>
          </div>
        )}
      </div>
    </>
  );
}
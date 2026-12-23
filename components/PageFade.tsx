'use client'

import { usePathname } from 'next/navigation'
import { useLayoutEffect, useRef, type ReactNode } from 'react'

const FADE_MS = 180

// Krótkie przenikanie nowej strony przy zmianie adresu. Nie działa przy pierwszym wejściu (nie opóźnia LCP)
// ani przy zmianie samych filtrów, bo te nie zmieniają ścieżki.
export default function PageFade({ children }: { children: ReactNode }) {
    const pathname = usePathname()
    const ref = useRef<HTMLDivElement>(null)
    const previous = useRef(pathname)

    useLayoutEffect(() => {
        if (previous.current === pathname) return
        previous.current = pathname
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        ref.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' })
    }, [pathname])

    return <div ref={ref}>{children}</div>
}

// Lista adresów produktów dla proxy.ts: karta produktu jest cache'owana pod osobną trasą (/produkt/[slug]),
// a tylko lista ze sklepu mówi, który adres „/coś.html” to produkt. Trzymana w pamięci procesu; gdy sklep
// nie odpowiada, adres idzie starą, dynamiczną trasą — strona działa tak samo, tylko bez cache.
const SLUGS_URL = 'https://sklep.carinii.com.pl/directseo/nextjs/slugs.php?t=3'
const TTL_MS = 10 * 60 * 1000
const RETRY_MS = 30 * 1000
const TIMEOUT_MS = 2000

type SlugEntry = { path: string; type?: string }

let productPaths = new Set<string>()
let expiresAt = 0
let pending: Promise<void> | null = null

async function refresh(): Promise<void> {
    try {
        const res = await fetch(SLUGS_URL, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const pages: SlugEntry[] = await res.json()
        productPaths = new Set(pages.filter((page) => page.type === 'product').map((page) => page.path))
        expiresAt = Date.now() + TTL_MS
    } catch (error) {
        console.error('[productSlugs] lista adresów niedostępna:', error)
        expiresAt = Date.now() + RETRY_MS
    }
}

export async function isProductPath(path: string): Promise<boolean> {
    if (Date.now() >= expiresAt) {
        pending ??= refresh().finally(() => { pending = null })
        // na pierwszą listę czekamy; kolejne odświeżają się w tle, a odpowiadamy z poprzedniej
        if (productPaths.size === 0) await pending
    }
    return productPaths.has(path)
}

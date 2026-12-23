import { NextResponse, type NextRequest } from 'next/server'
import { isProductPath } from '@/lib/productSlugs'

// Karta produktu jest cache'owana pod /produkt/[slug]; adres w przeglądarce zostaje /<slug>.html.
async function route(request: NextRequest) {
    const path = request.nextUrl.pathname.slice(1)
    if (path.endsWith('.html') && !path.includes('/') && (await isProductPath(path))) {
        // z request.url, nie z nextUrl: NextURL zamienia 127.0.0.1 na localhost, a wtedy serwer nasłuchujący
        // na 127.0.0.1 bierze przepisanie za zewnętrzne i wpada w pętlę przekierowań (stąd też skipProxyUrlNormalize)
        const url = new URL(request.url)
        url.pathname = `/produkt/${path}`
        return NextResponse.rewrite(url)
    }
    return NextResponse.next()
}

// Wersja pokazowa na adresie *.vercel.app nie trafia do wyszukiwarek (nagłówek noindex). Docelowa domena
// sklepu (sklep.carinii.com.pl) nie jest ruszana — tam indeksowanie jest normalne.
export async function proxy(request: NextRequest) {
    const response = await route(request)
    const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? request.nextUrl.hostname).split(':')[0]
    if (host.endsWith('.vercel.app')) {
        response.headers.set('X-Robots-Tag', 'noindex, nofollow')
    }
    return response
}

export const config = {
    // strony i API — bez plików statycznych i obrazów
    matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|avif|svg|ico|mp4|webm|woff2?)$).*)'],
}

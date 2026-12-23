// Karta produktu trafia tu przez przepisanie w proxy.ts — adres w przeglądarce zostaje /<slug>.html.
// Trasa nie czyta searchParams ani ciasteczek, więc jest cache'owana, a Next pobiera ją w tle, zanim ktoś
// kliknie kafelek: przejście na produkt nie czeka wtedy na serwer.
// Celowo bez loading.tsx: przy pierwszym wejściu dociągają się jeszcze skrypty karty, a raz pokazany szkielet
// React trzyma co najmniej 300 ms. Bez niego poprzednia strona zostaje na ekranie, aż nowa jest gotowa.
import { notFound } from "next/navigation"
import ProductView from "@/app/[...slug]/product-view"
import { generatePageMetadata, getCachedPageType } from "@/app/[...slug]/metadata"

// tyle samo, co cache danych produktu (CACHE_TTL.PRODUCT_DETAIL)
export const revalidate = 300

// nic nie budujemy z góry — każda karta powstaje przy pierwszym wejściu i zostaje w cache
export function generateStaticParams() {
  return []
}

type ProductRouteProps = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: ProductRouteProps) {
  const { slug } = await params
  return generatePageMetadata({ params: { slug: [slug] }, searchParams: {} })
}

export default async function ProductRoute({ params }: ProductRouteProps) {
  const { slug } = await params

  const pageType = await getCachedPageType([slug])
  if (pageType?.type !== "product") {
    notFound()
  }

  return <ProductView slug={slug} />
}

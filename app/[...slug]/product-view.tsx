// Karta produktu po stronie serwera. Korzystają z niej dwie trasy: cache'owana /produkt/[slug] (zwykła droga,
// patrz proxy.ts) oraz dynamiczna [...slug] — na wypadek, gdy adresu nie ma na liście produktów proxy.
import { notFound } from "next/navigation"
import ProductPage from "@/pages/product/product-page"
import JsonLd from "@/components/seo/JsonLd"
import { sanitizeProductHtml } from "@/lib/sanitizeHtml"
import { breadcrumbSchema, categoryCrumbs, productSchema } from "@/lib/structuredData"
import { getTrustmateRating } from "@/lib/trustmate"
import { getMaisonProducts } from "@/lib/maison"
import { isMaisonProduct } from "@/lib/maisonShared"
import { getCachedProduct } from "./metadata"

const CATS_TREE_URL =
  "https://sklep.carinii.com.pl/directseo/nextjs/typesense/categories/cats_tree.json?t=2"

async function getSeeMoreProducts(product: any) {
  try {
    const url =
      "https://sklep.carinii.com.pl/directseo/nextjs/api/?path=collections/carinii_prs/documents/search?q=*&page=1&per_page=10&filter_by=categories:[`" +
      encodeURI(product.cat_main[0]) +
      "`]"

    const res = await fetch(url, { next: { revalidate: 3600 } })

    if (!res.ok) {
      throw new Error("Failed to fetch products")
    }

    const data = await res.json()

    if (data.hits && Array.isArray(data.hits)) {
      return data.hits.map((hit: any) => hit.document || hit)
    }

    return []
  } catch (error) {
    console.error("Error fetching see-more products:", error)
    return []
  }
}

export default async function ProductView({ slug }: { slug: string }) {
  const catsTreePromise = fetch(CATS_TREE_URL, { next: { revalidate: 3600 } })
    .then(r => r.json())
    .catch(() => null)

  // Użyj cache'owanej funkcji do pobrania produktu
  const product = await getCachedProduct(slug)

  if (!product) {
    notFound()
  }

  // produkt z kolekcji Maison pokazuje inne modele Maison zamiast ogólnych „Nieprzegap”
  const isMaison = isMaisonProduct(product)
  const [seeMoreProducts, maisonMore] = await Promise.all([
    isMaison ? Promise.resolve([]) : getSeeMoreProducts(product),
    isMaison ? getMaisonProducts("all", product.sku).then((items) => items.slice(0, 4)) : Promise.resolve([]),
  ])

  // HTML z opisów czyścimy tutaj, po stronie serwera (bez jsdom)
  const safeProduct = {
    ...product,
    description: sanitizeProductHtml(product.description),
    short_description: sanitizeProductHtml(product.short_description),
  }

  const categoryName = String(product.cat_main?.[0] ?? '').trim()
  const [catsTreeForCrumbs, trustmateRating] = await Promise.all([
    catsTreePromise,
    getTrustmateRating(String(product.id ?? product.pid)),
  ])
  const crumbs = categoryName
    ? categoryCrumbs(catsTreeForCrumbs, (node) => node.name.trim() === categoryName)
    : []

  return (
    <>
      <JsonLd
        data={[
          productSchema(product, trustmateRating),
          breadcrumbSchema([...crumbs, { name: product.name, path: `/${product.slug}` }]),
        ]}
      />
      <ProductPage product={safeProduct} seemore={seeMoreProducts} maisonMore={maisonMore} />
    </>
  )
}

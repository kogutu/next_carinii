// app/[slug]/page.tsx
import {
  transformDataProduct,
  searchProductsNew,
} from "@/lib/typesense"
import CmsPageTemplate from "@/components/pages/cms-page-template"
import CategoryTemplate from "@/pages/category/category-page"
import { ShopTemplate } from "@/components/shop/shop-template"
import type { CategoryNode } from "@/components/category/category-sidebar"
import ProductView from "./product-view"
import { notFound } from "next/navigation"
import {
  buildTypesenseSearchParams,
  decodeFiltersFromUrl,
} from "@/stores/categoryZustand"
import { getPopularitySkus, POPULARITY_SORT } from "@/lib/popularity"
import JsonLd from "@/components/seo/JsonLd"
import { breadcrumbSchema, categoryCrumbs } from "@/lib/structuredData"
import {
  getCachedCategory,
  getCachedCMSData,
  getCachedPageType,
} from "./metadata"
import { generatePageMetadata } from "./metadata"

// ─── Types ───────────────────────────────────────────────────────────

// Strony kategorii/produktu czytają ?f.* / ?page / ?sort z searchParams
// i dociągają świeże dane z Typesense — muszą być renderowane dynamicznie.
// (Trzymamy to TUTAJ zamiast w layoucie, żeby home i strony statyczne
// mogły korzystać ze static rendering / cache.)
export const dynamic = 'force-dynamic'

interface PageProps {
  params: {
    slug: string[]
  }
  searchParams: {
    [key: string]: string | string[] | undefined
  }
}

interface CategoryTreeResult {
  category: any
  path: string[]
}

// ─── Export metadata ─────────────────────────────────────────────────

export async function generateMetadata({ params, searchParams }: PageProps) {
  return generatePageMetadata({ params, searchParams })
}

// ─── Helpers ─────────────────────────────────────────────────────────

const CATS_TREE_URL =
  "https://sklep.carinii.com.pl/directseo/nextjs/typesense/categories/cats_tree.json?t=2"
const SLUGS_URL = "https://sklep.carinii.com.pl/directseo/nextjs/slugs.php?t=2"

/**
 * Rekurencyjne szukanie kategorii w drzewie.
 * Zwraca parent (lub samą kategorię jeśli root) + ścieżkę ID.
 */
const findCategoryRecursive = (
  categories: any[],
  searchName: string,
  parent: any = null,
  path: string[] = []
): CategoryTreeResult | null => {
  for (const cat of categories) {
    const currentPath = [...path, cat.id]

    if (cat.name === searchName) {
      return { category: parent || cat, path: currentPath }
    }

    if (cat.children?.length > 0) {
      const found = findCategoryRecursive(cat.children, searchName, parent || cat, currentPath)
      if (found) return found
    }
  }
  return null
}

// ─── Page Component ──────────────────────────────────────────────────

export default async function DynamicPage({ params, searchParams }: PageProps) {
  const { slug } = await params
  const { page } = await searchParams

  // Start niezależnych fetchy od razu (równolegle z detectPageType),
  // żeby nie dokładać pełnego RTT w waterfallu.
  const catsTreePromise = fetch(CATS_TREE_URL, { next: { revalidate: 3600 } })
    .then(r => r.json())
    .catch(() => null)

  // Użyj cache'owanej funkcji do wykrycia typu strony
  const pageMetadata = await getCachedPageType(slug)

  if (!pageMetadata) {
    notFound()
  }

  switch (pageMetadata.type) {
    // ── Category ───────────────────────────────────────────────────
    case "category": {
      // Użyj cache'owanej funkcji do pobrania kategorii
      const category = await getCachedCategory(pageMetadata.identifier)

      if (!category) {
        notFound()
      }

      const rawSearchParams: any = await searchParams

      const decoded: any = decodeFiltersFromUrl(rawSearchParams)
      decoded.catId = category.cid
      if (decoded.sort === POPULARITY_SORT) {
        decoded.popularitySkus = await getPopularitySkus(String(category.cid))
      }

      const tsQuery: any = buildTypesenseSearchParams(decoded)
      tsQuery[0]['include_fields'] = [
        'sku',
        'name',
        'slug',
        'image_small',
        'image_main',
        'image_thumbnail',
        'price',
        'special_price',
        'has_special_price',
        'new',
        'categories',
        'cids',
        'cids_all',
        'size_qty',
        'promo_code',
        'save_percent'
      ].join(',')

      const [productsResponse, catsTree] = await Promise.all([
        searchProductsNew(tsQuery),
        catsTreePromise,
      ])
      const products = transformDataProduct(productsResponse)
      const facets = productsResponse.facet_counts

      const mockCategories: CategoryNode[] = []
      let categoryPath: string[] = []

      if (Array.isArray(catsTree)) {
        const result = findCategoryRecursive(catsTree, category.name)
        if (result) {
          mockCategories.push(result.category)
          categoryPath = result.path
        }
      }

      const crumbs = categoryCrumbs(catsTree, (node) => node.url === `/${category.slug}`)

      return (
        <>
          {crumbs.length > 0 && <JsonLd data={breadcrumbSchema(crumbs)} />}
          <CategoryTemplate
            categoryId={category.cid}
            parentCategoryId={mockCategories[0]?.id}
            products={products}
            facets={facets}
            page={page}
            totalPage={productsResponse.found}
            category={category}
            categories={mockCategories}
            categoryTree={categoryPath}
            categoryImageAlt={mockCategories[0]?.name}
          />
        </>
      )
    }

    // ── Product ────────────────────────────────────────────────────
    // Zwykle produkt obsługuje cache'owana trasa /produkt/[slug] (patrz proxy.ts); tu trafia tylko adres,
    // którego proxy nie rozpoznało.
    case "product": {
      return <ProductView slug={slug[0]} />
    }

    // ── Shop ──────────────────────────────────────────────────────
    case "shop": {
      const shopPageType = slug.some((s) =>
        ["koszyk", "cart"].includes(s.toLowerCase())
      )
        ? "cart"
        : slug.some((s) =>
          ["checkout", "finalizacja"].includes(s.toLowerCase())
        )
          ? "checkout"
          : slug.some((s) =>
            ["zamowienie", "order"].includes(s.toLowerCase())
          )
            ? "order"
            : "other"

      return <ShopTemplate slug={slug} pageType={shopPageType} />
    }

    // ── Brand (WIP — zakomentowane) ───────────────────────────────
    case "brand": {
      // TODO: Odkomentuj gdy brand będzie gotowy
      notFound()
    }

    // ── CMS Page (default) ────────────────────────────────────────
    case "cms_page":
    default: {
      // Użyj cache'owanej funkcji do pobrania CMS danych
      const cmsData = await getCachedCMSData()
      const slugKey = slug.join("/")

      return (
        <div className={slugKey}>
          <CmsPageTemplate slug={slug} content={cmsData[slugKey]} />
        </div>
      )
    }
  }
}

// ─── Static Params ───────────────────────────────────────────────────

export async function generateStaticParams() {
  try {
    const res = await fetch(SLUGS_URL, {
      next: { revalidate: 3600 },
    })

    if (!res.ok) {
      throw new Error(`API error: ${res.status}`)
    }

    const pages: { path: string }[] = await res.json()

    return pages
      .map((p) => ({
        slug: p.path.split("/").filter(Boolean),
      }))
      .filter((p) => p.slug.length > 0)
  } catch {
    return []
  }
}
// Film produktowy w galerii.
//
// W Magento film nie jest osobnym polem: w galerii produktu leży zdjęcie-zaślepka o nazwie video_*.jpg
// (np. .../media/catalog/product/v/i/video_27.jpg), a sam plik wideo stoi pod stałym adresem zbudowanym z SKU:
// /media/StronaGlowna/video_products/<SKU wielkimi literami>.mp4. Stary sklep wstawia <video> dokładnie w miejscu zaślepki.
// Plik <SKU>.jpg (plakat) z szablonu Magento w rzeczywistości nie istnieje (404), więc plakatu nie używamy.

const VIDEO_BASE_URL = "https://sklep.carinii.com.pl/media/StronaGlowna/video_products"

// Zaślepka filmu: nazwa pliku zaczyna się od "video" (bez wielkości liter), niezależnie od ścieżki i parametrów adresu.
export const isVideoPlaceholder = (src: string): boolean => {
    const fileName = src.split("?")[0].split("/").pop() ?? ""
    return /^video/i.test(fileName)
}

export const productVideoSrc = (sku: string): string => `${VIDEO_BASE_URL}/${encodeURIComponent(sku.trim().toUpperCase())}.mp4`

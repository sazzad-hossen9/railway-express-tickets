import type { Metadata } from "next"

import { TrainSearch } from "@/components/search/train-search"
import { SiteHeader } from "@/components/site/site-header"
import { SiteSlimFooter } from "@/components/site/site-slim-footer"
import type { TrainSearchSort } from "@/lib/train-search"

export const metadata: Metadata = {
  title: "Search trains · RailBondhu",
  description:
    "Search every intercity train in the RailBondhu catalogue by From and To station, compare journey times and see which routes are open.",
}

interface SearchPageProps {
  searchParams: Promise<{ from?: string | string[]; to?: string | string[]; sort?: string | string[] }>
}

function firstValue(value: string | string[] | undefined, maxLength: number): string {
  const raw = Array.isArray(value) ? value[0] : value
  return raw ? raw.slice(0, maxLength) : ""
}

/**
 * Public search screen. Guests may use it — the API endpoint is unauthenticated and
 * only returns catalogue data. The station/URL fragments are re-validated by the API,
 * so anything odd in the query string is a harmless empty result, never a filter bypass.
 */
export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams
  const initialFrom = firstValue(params.from, 60)
  const initialTo = firstValue(params.to, 60)
  const initialSort: TrainSearchSort = firstValue(params.sort, 10) === "code" ? "code" : "duration"

  return (
    <>
      <SiteHeader activeHref="/search" />
      <main className="min-h-[60vh] bg-white">
        <h1 className="sr-only">Search trains</h1>
        <TrainSearch
          initialFrom={initialFrom}
          initialTo={initialTo}
          initialSort={initialSort}
        />
      </main>
      <SiteSlimFooter />
    </>
  )
}

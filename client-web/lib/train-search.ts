/**
 * Browser-side client for the interim public train search (ADR-027).
 *
 * These reads are unauthenticated and only expose the catalogue service summary —
 * no fares, seats or creator data. Dated trip search replaces this when schedules
 * and trips ship.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"

export type TrainSearchSort = "duration" | "code"

export interface PublicTrain {
  id: string
  code: string
  name: string
  fromStation: string
  toStation: string
  durationMinutes: number
}

export interface TrainStationFacet {
  name: string
  trainCount: number
}

/**
 * Station names are stored exactly as operators typed them, so the catalogue can hold
 * `dhaka` while the UI needs `Dhaka`. This is display only — matching stays with the
 * API, which compares case-insensitively.
 */
export function formatStationName(value: string): string {
  return value
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_, separator: string, letter: string) =>
      `${separator}${letter.toUpperCase()}`,
    )
    .replace(/'(\p{L})/gu, (_, letter: string) => `'${letter.toUpperCase()}`)
}

export class TrainSearchApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "TrainSearchApiError"
    this.status = status
  }
}

interface ErrorEnvelope {
  error?: {
    message?: string
  }
}

async function parseEnvelope<T>(response: Response): Promise<T> {
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // Non-JSON error pages fall through to the generic message below.
  }

  if (!response.ok) {
    const error = (body as ErrorEnvelope | null)?.error
    throw new TrainSearchApiError(
      response.status,
      error?.message ?? "The search didn't go through. Try again.",
    )
  }

  if (!body || typeof body !== "object" || !("data" in body)) {
    throw new TrainSearchApiError(
      response.status,
      "The API returned an unexpected response.",
    )
  }

  return body as T
}

async function apiFetch<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response

  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    })
  } catch {
    throw new TrainSearchApiError(
      0,
      "Couldn't reach the API. Check that the server is running.",
    )
  }

  return parseEnvelope<T>(response)
}

export async function searchTrains(
  params: {
    from?: string
    to?: string
    sort?: TrainSearchSort
  },
  signal?: AbortSignal,
): Promise<PublicTrain[]> {
  const search = new URLSearchParams()
  if (params.from?.trim()) search.set("from", params.from.trim())
  if (params.to?.trim()) search.set("to", params.to.trim())
  if (params.sort) search.set("sort", params.sort)

  const query = search.toString()
  const body = await apiFetch<{ data: PublicTrain[] }>(
    `/trains/search${query ? `?${query}` : ""}`,
    signal,
  )
  return body.data
}

export async function listTrainStations(
  signal?: AbortSignal,
): Promise<TrainStationFacet[]> {
  const body = await apiFetch<{ data: TrainStationFacet[] }>(
    "/trains/stations",
    signal,
  )
  return body.data
}

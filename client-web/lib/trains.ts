import type { UserRole } from "@/lib/roles"

/**
 * Browser-side client for `/api/v1/admin/trains`. The session cookie lives on the
 * API origin, so every call includes credentials and lets the API authorize the
 * caller from the Better Auth session — the browser never sends a role or creator id.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"

export interface TrainCreator {
  id: string
  name: string
  email: string
  role: UserRole
}

export interface TrainRecord {
  id: string
  code: string
  name: string
  /** Null only on legacy records created before the service summary existed. */
  fromStation: string | null
  toStation: string | null
  /** Total journey time in whole minutes; null only on legacy records. */
  durationMinutes: number | null
  active: boolean
  /** Null only for legacy records created before ownership was tracked. */
  createdBy: TrainCreator | null
  createdAt: string
  updatedAt: string
}

export interface TrainPayload {
  code: string
  name: string
  fromStation: string
  toStation: string
  durationMinutes: number
  active: boolean
}

export interface TrainListResult {
  items: TrainRecord[]
  nextCursor: string | null
  hasMore: boolean
}

export interface ListTrainsParams {
  active?: boolean
  q?: string
  limit?: number
  cursor?: string
}

export interface ApiValidationDetail {
  path: string
  message: string
}

export class TrainApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = "TrainApiError"
    this.status = status
    this.code = code
    this.details = details
  }
}

interface ErrorEnvelope {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
}

async function parseEnvelope<T>(response: Response): Promise<T> {
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // Non-JSON error pages (proxy/HTML) fall through to the generic error below.
  }

  if (!response.ok) {
    const error = (body as ErrorEnvelope | null)?.error
    throw new TrainApiError(
      response.status,
      error?.code ?? "INTERNAL_ERROR",
      error?.message ?? "The request didn't go through. Try again.",
      error?.details,
    )
  }

  if (!body || typeof body !== "object" || !("data" in body)) {
    throw new TrainApiError(
      response.status,
      "INTERNAL_ERROR",
      "The API returned an unexpected response.",
    )
  }

  return body as T
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response

  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      ...init,
      credentials: "include",
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    })
  } catch {
    throw new TrainApiError(
      0,
      "NETWORK_ERROR",
      "Couldn't reach the API. Check that the server is running.",
    )
  }

  return parseEnvelope<T>(response)
}

export async function listTrains(params: ListTrainsParams = {}): Promise<TrainListResult> {
  const search = new URLSearchParams()

  if (params.active !== undefined) search.set("active", String(params.active))
  if (params.q?.trim()) search.set("q", params.q.trim())
  if (params.limit !== undefined) search.set("limit", String(params.limit))
  if (params.cursor) search.set("cursor", params.cursor)

  const query = search.toString()
  const body = await apiFetch<{
    data: TrainRecord[]
    meta?: { nextCursor: string | null; hasMore: boolean }
  }>(`/admin/trains${query ? `?${query}` : ""}`)

  return {
    items: body.data,
    nextCursor: body.meta?.nextCursor ?? null,
    hasMore: body.meta?.hasMore ?? false,
  }
}

export async function createTrain(payload: TrainPayload): Promise<TrainRecord> {
  const body = await apiFetch<{ data: TrainRecord }>("/admin/trains", {
    method: "POST",
    body: JSON.stringify(payload),
  })
  return body.data
}

export async function updateTrain(
  id: string,
  payload: Partial<TrainPayload>,
): Promise<TrainRecord> {
  const body = await apiFetch<{ data: TrainRecord }>(`/admin/trains/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
  return body.data
}

/** `DELETE /admin/trains/:id` soft-disables the train (`active: false`). */
export async function deactivateTrain(id: string): Promise<TrainRecord> {
  const body = await apiFetch<{ data: TrainRecord }>(`/admin/trains/${id}`, {
    method: "DELETE",
  })
  return body.data
}

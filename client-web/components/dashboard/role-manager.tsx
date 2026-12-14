"use client"

import { useEffect, useState } from "react"
import { AlertCircle, Check, Loader2, Search, ShieldAlert, Users } from "lucide-react"

import { authClient } from "@/lib/auth-client"
import { initialsOf } from "@/lib/names"
import { ROLE_LABEL, ROLE_SUMMARY, toUserRole, USER_ROLES, type UserRole } from "@/lib/roles"

/**
 * Role administration through the Better Auth admin plugin.
 *
 * This screen is deliberately not role-gated yet — the user asked for it to be open
 * while the dashboard is built. The API is not open: `/api/auth/admin/*` only accepts
 * a caller whose role is `admin`, so a passenger sees a 403 explanation here and the
 * server remains the authority.
 */

const PAGE_SIZE = 10

type SearchField = "email" | "name"
type RoleFilter = UserRole | "all"

interface UserRow {
  id: string
  name: string
  email: string
  role: UserRole
  emailVerified: boolean
}

interface ListQuery {
  search: string
  field: SearchField
  role: RoleFilter
  page: number
}

interface ApiFailure {
  status?: number
  code?: string
  message?: string
}

const EMPTY_QUERY: ListQuery = { search: "", field: "email", role: "all", page: 0 }

const ROLE_FILTERS: { value: RoleFilter; label: string }[] = [
  { value: "all", label: "All roles" },
  { value: "passenger", label: "Passengers" },
  { value: "counter_staff", label: "Counter staff" },
  { value: "admin", label: "Administrators" },
]

function explainListFailure(error: ApiFailure): string {
  if (error.status === 403) {
    return "The API only lets administrators list and change users. This page is open during the build, but your account needs the admin role before the API will answer. Ask an administrator to promote you."
  }
  if (error.status === 401) return "Your session has expired. Sign in again to continue."
  return "The API didn't return the user list. Check that the server is running, then retry."
}

function explainRoleFailure(error: ApiFailure): string {
  if (error.status === 403) {
    return "Only an administrator can change roles. No change was made."
  }
  if (error.status === 404) return "That user no longer exists. Refresh the list."
  if (error.status === 400) return "The API rejected that role. Refresh the list and try again."
  return error.message?.trim() || "The role change didn't go through. Try again."
}

export function RoleManager({
  currentUser,
}: Readonly<{ currentUser: { id: string; role: UserRole } }>) {
  const [searchInput, setSearchInput] = useState("")
  const [field, setField] = useState<SearchField>("email")
  const [query, setQuery] = useState<ListQuery>(EMPTY_QUERY)
  const [reloadKey, setReloadKey] = useState(0)

  const [users, setUsers] = useState<UserRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)

  const [drafts, setDrafts] = useState<Record<string, UserRole>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [savedId, setSavedId] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})

  const isAdmin = currentUser.role === "admin"

  useEffect(() => {
    let active = true

    authClient.admin
      .listUsers({
        query: {
          limit: PAGE_SIZE,
          offset: query.page * PAGE_SIZE,
          sortBy: "createdAt",
          sortDirection: "desc",
          ...(query.search
            ? {
                searchValue: query.search,
                searchField: query.field,
                searchOperator: "contains" as const,
              }
            : {}),
          ...(query.role !== "all"
            ? { filterField: "role", filterValue: query.role, filterOperator: "eq" as const }
            : {}),
        },
      })
      .then(({ data, error }) => {
        if (!active) return

        if (error) {
          setListError(explainListFailure(error))
          setUsers([])
          setTotal(0)
        } else if (data) {
          setUsers(
            data.users.map((user) => ({
              id: user.id,
              name: user.name,
              email: user.email,
              role: toUserRole(user.role),
              emailVerified: Boolean(user.emailVerified),
            })),
          )
          setTotal(data.total)
          setListError(null)
          setDrafts({})
          setRowErrors({})
          setSavedId(null)
        }

        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        setListError("Couldn't reach the API. Check your connection, then retry.")
        setUsers([])
        setTotal(0)
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [query, reloadKey])

  function startQuery(next: Partial<ListQuery>) {
    setLoading(true)
    setListError(null)
    setQuery((current) => ({ ...current, ...next }))
  }

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startQuery({ search: searchInput.trim(), field, page: 0 })
  }

  function clearFilters() {
    setSearchInput("")
    setField("email")
    setLoading(true)
    setListError(null)
    // A fresh object so the effect runs even when the filters were already empty.
    setQuery({ ...EMPTY_QUERY })
  }

  function chooseRole(userId: string, role: UserRole) {
    setDrafts((current) => ({ ...current, [userId]: role }))
    setSavedId(null)
    setRowErrors((current) => {
      if (!(userId in current)) return current
      const next = { ...current }
      delete next[userId]
      return next
    })
  }

  async function saveRole(user: UserRow) {
    const nextRole = drafts[user.id]
    if (!nextRole || nextRole === user.role || savingId || user.id === currentUser.id) return

    setSavingId(user.id)
    setSavedId(null)

    try {
      const { data, error } = await authClient.admin.setRole({ userId: user.id, role: nextRole })

      if (error) {
        setRowErrors((current) => ({ ...current, [user.id]: explainRoleFailure(error) }))
        return
      }

      const confirmed = toUserRole(data?.user?.role ?? nextRole)
      setUsers((current) =>
        current.map((row) => (row.id === user.id ? { ...row, role: confirmed } : row)),
      )
      setDrafts((current) => {
        const next = { ...current }
        delete next[user.id]
        return next
      })
      setSavedId(user.id)
    } catch {
      setRowErrors((current) => ({
        ...current,
        [user.id]: "Couldn't reach the API. No change was made.",
      }))
    } finally {
      setSavingId(null)
    }
  }

  const firstRow = total === 0 ? 0 : query.page * PAGE_SIZE + 1
  const lastRow = Math.min((query.page + 1) * PAGE_SIZE, total)
  const hasPrev = query.page > 0
  const hasNext = lastRow < total

  return (
    <div className="max-w-[1080px]">
      <header>
        <p className="text-[12px] font-medium tracking-[0.12em] text-brand uppercase">
          People · Admin
        </p>
        <h1 className="mt-2 text-[28px] leading-[1.15] font-medium tracking-[-0.02em] text-ink lg:text-[34px]">
          Users &amp; roles
        </h1>
        <p className="mt-3 max-w-[640px] text-[15px] leading-relaxed text-ink-muted">
          Mark an account as a passenger, counter staff or administrator. The change is written by
          the API and applies to that user&apos;s next request.
        </p>
      </header>

      <div
        className={`mt-6 flex items-start gap-2.5 rounded-[10px] border px-3.5 py-3 ${
          isAdmin
            ? "border-brand-line bg-brand-tint"
            : "border-amber-200 bg-amber-50"
        }`}
      >
        {isAdmin ? (
          <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
        ) : (
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
        )}
        <div className="min-w-0 text-[13px] leading-relaxed">
          {isAdmin ? (
            <p className="text-brand-deep">
              You&apos;re signed in as an administrator, so the API will accept these changes.
              Role changes cannot target your own account.
            </p>
          ) : (
            <>
              <p className="font-medium text-amber-900">
                This page is open during the build, but the API is not.
              </p>
              <p className="mt-0.5 text-amber-800">
                Only administrators can list users or change roles. Your account currently has the{" "}
                {ROLE_LABEL[currentUser.role]} role, so the API will refuse until an administrator
                promotes you. In the server repository, run{" "}
                <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-[12px] text-amber-900">
                  npm run role:set -- you@example.com admin
                </code>
                .
              </p>
            </>
          )}
        </div>
      </div>

      <section className="mt-4 overflow-hidden rounded-[14px] border border-line bg-white">
        <div className="border-b border-line p-4 sm:p-5">
          <form onSubmit={handleSearch} className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden
              />
              <label htmlFor="user-search" className="sr-only">
                Search users
              </label>
              <input
                id="user-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by email or name"
                className="h-11 w-full rounded-[10px] border border-line-strong bg-white pr-3 pl-9 text-[14px] text-ink outline-none placeholder:text-ink-subtle focus:border-brand focus:ring-3 focus:ring-brand/15"
              />
            </div>

            <label htmlFor="search-field" className="sr-only">
              Search in
            </label>
            <select
              id="search-field"
              value={field}
              onChange={(event) => setField(event.target.value as SearchField)}
              className="h-11 rounded-[10px] border border-line-strong bg-white px-3 text-[14px] text-ink outline-none focus:border-brand focus:ring-3 focus:ring-brand/15"
            >
              <option value="email">Email</option>
              <option value="name">Name</option>
            </select>

            <button
              type="submit"
              className="h-11 shrink-0 rounded-[10px] bg-brand px-5 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark"
            >
              Search
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {ROLE_FILTERS.map((filter) => {
              const active = query.role === filter.value
              return (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => startQuery({ role: filter.value, page: 0 })}
                  aria-pressed={active}
                  className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    active
                      ? "border-brand-deep bg-brand-deep text-white"
                      : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {filter.label}
                </button>
              )
            })}
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-line" aria-busy="true" aria-live="polite">
            <span className="sr-only">Loading users…</span>
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3 px-4 py-4 sm:px-5">
                <span className="size-10 animate-pulse rounded-full bg-surface-2 motion-reduce:animate-none" />
                <div className="flex-1 space-y-2">
                  <span className="block h-3 w-40 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
                  <span className="block h-3 w-56 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
                </div>
              </div>
            ))}
          </div>
        ) : listError ? (
          <div className="px-5 py-10 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-destructive/8 text-destructive">
              <AlertCircle className="size-5" aria-hidden />
            </span>
            <h2 className="mt-3 text-[15px] font-medium text-ink">Users couldn&apos;t be loaded</h2>
            <p className="mx-auto mt-1.5 max-w-[460px] text-[13px] leading-relaxed text-ink-muted">
              {listError}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true)
                setReloadKey((key) => key + 1)
              }}
              className="mt-4 h-10 rounded-[10px] border border-line-strong px-4 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
            >
              Retry
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-surface text-ink-muted">
              <Users className="size-5" aria-hidden />
            </span>
            <h2 className="mt-3 text-[15px] font-medium text-ink">No users match</h2>
            <p className="mt-1.5 text-[13px] text-ink-muted">
              Try another search term or clear the role filter.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 h-10 rounded-[10px] border border-line-strong px-4 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {users.map((user) => {
              const draft = drafts[user.id] ?? user.role
              const dirty = draft !== user.role
              const isSelf = user.id === currentUser.id
              const saving = savingId === user.id
              const saved = savedId === user.id
              const rowError = rowErrors[user.id]

              return (
                <li key={user.id} className="px-4 py-4 sm:px-5">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        aria-hidden
                        className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-[12px] font-semibold text-brand-deep"
                      >
                        {initialsOf(user.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-[14px] font-medium text-ink">
                          <span className="truncate">{user.name}</span>
                          {isSelf && (
                            <span className="shrink-0 rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                              You
                            </span>
                          )}
                        </p>
                        <p className="truncate text-[13px] text-ink-muted">{user.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 md:shrink-0">
                      <label htmlFor={`role-${user.id}`} className="sr-only">
                        Role for {user.name}
                      </label>
                      <select
                        id={`role-${user.id}`}
                        value={draft}
                        disabled={isSelf || saving}
                        onChange={(event) => chooseRole(user.id, event.target.value as UserRole)}
                        title={isSelf ? "You cannot change your own role." : ROLE_SUMMARY[draft]}
                        className="h-10 w-full min-w-[150px] rounded-[10px] border border-line-strong bg-white px-2.5 text-[13px] text-ink outline-none focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-surface disabled:text-ink-muted md:w-auto"
                      >
                        {USER_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABEL[role]}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => saveRole(user)}
                        disabled={!dirty || saving || isSelf}
                        className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] bg-brand px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-surface disabled:text-ink-subtle"
                      >
                        {saving ? (
                          <>
                            <Loader2 className="size-3.5 animate-spin" aria-hidden />
                            Saving
                          </>
                        ) : (
                          "Save"
                        )}
                      </button>
                    </div>
                  </div>

                  {(rowError || saved) && (
                    <p
                      role={rowError ? "alert" : "status"}
                      className={`mt-2 flex items-center gap-1.5 text-[12px] md:pl-13 ${
                        rowError ? "text-destructive" : "text-brand"
                      }`}
                    >
                      {rowError ? (
                        <>
                          <AlertCircle className="size-3.5 shrink-0" aria-hidden />
                          {rowError}
                        </>
                      ) : (
                        <>
                          <Check className="size-3.5 shrink-0" aria-hidden />
                          Role updated to {ROLE_LABEL[user.role]}.
                        </>
                      )}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
          <p className="text-[12px] text-ink-muted">
            {total === 0 ? "No users" : `Showing ${firstRow}–${lastRow} of ${total}`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => startQuery({ page: query.page - 1 })}
              disabled={!hasPrev || loading}
              className="h-9 rounded-lg border border-line-strong px-3 text-[12px] font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-[12px] text-ink-muted">
              Page {query.page + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
            </span>
            <button
              type="button"
              onClick={() => startQuery({ page: query.page + 1 })}
              disabled={!hasNext || loading}
              className="h-9 rounded-lg border border-line-strong px-3 text-[12px] font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

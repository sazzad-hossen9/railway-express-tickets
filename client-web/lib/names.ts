/**
 * Avatar initials for a display name. Handles the single-token and empty cases that
 * `name.split(" ")` would otherwise turn into `undefined` or a blank circle.
 * Bengali names work too — the first character of each word is used as-is.
 */
export function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (words.length === 0) return "?"
  if (words.length === 1) return [...words[0]].slice(0, 2).join("").toUpperCase()

  return ([...words[0]][0] + [...words[words.length - 1]][0]).toUpperCase()
}

/** First word of a display name, for greetings. */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || name
}

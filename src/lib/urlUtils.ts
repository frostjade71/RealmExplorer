/**
 * Converts a string into a URL-friendly slug.
 * Example: "Gooner Network" -> "gooner-network"
 */
export function slugify(text: string): string {
  const slug = text
    .toString()
    .normalize('NFKD')               // Normalize unicode characters
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')           // Replace spaces with -
    .replace(/[^\w-]+/g, '')       // Remove all non-word chars
    .replace(/--+/g, '-')         // Replace multiple - with single -
    .replace(/^-+/, '')             // Trim - from start of text
    .replace(/-+$/, '')             // Trim - from end of text

  return slug || 'server'
}

export function extractRealmCode(ipOrCode: string | null | undefined): string | undefined {
  const trimmed = ipOrCode?.trim()
  if (!trimmed) return undefined

  if (/^minecraft:\/\//i.test(trimmed)) {
    const match = trimmed.match(/[?&]inviteID=([^&#]+)/i)
    if (match?.[1]) {
      return decodeURIComponent(match[1])
    }
    return undefined
  }

  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    /^(?:www\.)?(?:realms\.gg|minecraft\.net|open\.minecraft\.net)\//i.test(trimmed)

  if (looksLikeUrl) {
    try {
      const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
      const url = new URL(normalized)
      const host = url.hostname.toLowerCase().replace(/^www\./, '')

      if (host === 'realms.gg') {
        return url.pathname.split('/').filter(Boolean)[0] ?? undefined
      }
      if (host === 'minecraft.net' || host.endsWith('.minecraft.net')) {
        const queryCode = url.searchParams.get('inviteCode') || url.searchParams.get('inviteID')
        if (queryCode) return queryCode

        const inviteMatch = url.pathname.match(/\/realms\/invite\/([^/]+)/i)
        if (inviteMatch?.[1]) return inviteMatch[1]
      }
    } catch {
      return undefined
    }

    return undefined
  }

  const cleanCode = trimmed.replace(/^\/+|\/+$/g, '')
  return cleanCode || undefined
}

export function getRealmConnectUrl(ipOrCode: string | null | undefined): string | undefined {
  const trimmed = ipOrCode?.trim()
  if (!trimmed) return undefined

  const code = extractRealmCode(trimmed)
  if (code) {
    return `minecraft://acceptRealmInvite?inviteID=${encodeURIComponent(code)}`
  }

  return trimmed
}

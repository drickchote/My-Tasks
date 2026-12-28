export interface TextPart {
  text: string
  /** Set when the part is a web address. */
  url?: string
}

/** Drops punctuation that belongs to the sentence around an address, not to the address. */
function trimAddress(address: string): string {
  let end = address.length
  for (; end > 0; end--) {
    const last = address[end - 1]
    if (/[.,;:!?'*]/.test(last)) continue
    const kept = address.slice(0, end)
    if (last === ')' && kept.split(')').length > kept.split('(').length) continue
    if (last === ']' && kept.split(']').length > kept.split('[').length) continue
    break
  }
  return address.slice(0, end)
}

/** Splits a text into plain parts and web addresses. Joined, the parts give the same text. */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = []
  let position = 0
  for (const match of text.matchAll(/\bhttps?:\/\/[^\s<>"]+/gi)) {
    const address = trimAddress(match[0])
    if (!URL.canParse(address)) continue
    if (match.index > position) parts.push({ text: text.slice(position, match.index) })
    parts.push({ text: address, url: address })
    position = match.index + address.length
  }
  if (position < text.length) parts.push({ text: text.slice(position) })
  return parts
}

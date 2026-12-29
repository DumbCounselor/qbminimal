// A private tracker's address carries the user's own key, which nobody else should see, such as in a
// screenshot. These are the parts of an address that look like one.
const DOTS = '••••••'
const SECRET_NAME = /pass|key|auth|token|secret|^(pid|pk|uk|sig|signature)$/i
// Long and made of letters and digits mixed, unlike a word in a path.
const isKey = (text: string, least: number) => text.length >= least && /^[\w-]+$/.test(text) && /\d/.test(text) && /[a-z]/i.test(text)
const isAnnounce = (text: string | undefined) => !!text && /^(announce|scrape)/i.test(text)

export function hidePasskeys(url: string): string {
  return url.replace(/^(\w+:\/\/)([^/?#]*)([^?#]*)(.*)$/s, (_, scheme: string, host: string, path: string, rest: string) => {
    const parts = path.split('/')
    return scheme + host.replace(/^.*@/, `${DOTS}@`)
      // Beside "announce" a shorter one counts too.
      + parts.map((part, i) => (isKey(part, isAnnounce(parts[i - 1]) || isAnnounce(parts[i + 1]) ? 8 : 16) || /^\d{16,}$/.test(part) ? DOTS : part)).join('/')
      + rest.replace(/([?&;])([^=&;#]+)=([^&;#]+)/g, (whole: string, mark: string, name: string, value: string) => (SECRET_NAME.test(name) || isKey(value, 16) ? `${mark}${name}=${DOTS}` : whole))
  })
}

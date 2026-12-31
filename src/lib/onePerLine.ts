// Several addresses pasted on one line, each on its own: qBittorrent would take the line as one broken
// address. Empty lines stay, as they start a new tier of trackers.
export const onePerLine = (text: string) => text.replace(/(\S)[^\S\n]+(?=magnet:\?|(?:https?|udp|wss?):\/\/)/gi, '$1\n')

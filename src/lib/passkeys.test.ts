import { expect, it } from 'vitest'
import { hidePasskeys } from './passkeys'

it('hides the key in a private tracker\'s address, wherever it is', () => {
  const key = '0123456789abcdef0123456789abcdef'
  expect(hidePasskeys(`https://t.test/${key}/announce`)).toBe('https://t.test/••••••/announce')
  expect(hidePasskeys(`https://t.test:443/announce.php?passkey=${key}&uid=12`)).toBe('https://t.test:443/announce.php?passkey=••••••&uid=12')
  expect(hidePasskeys('http://t.test/announce/a1b2c3d4')).toBe('http://t.test/announce/••••••')
  expect(hidePasskeys(`http://t.test/a?x=${key}`)).toBe('http://t.test/a?x=••••••')
  expect(hidePasskeys('http://me:word@t.test/announce')).toBe('http://••••••@t.test/announce')
})

it('leaves a public tracker\'s address and anything else as it is', () => {
  for (const url of ['udp://tracker.example.org:1337/announce', 'https://a.test/tracker.php/announce', 'http://a.test/announce?compact=1', '** [DHT] **', '']) expect(hidePasskeys(url)).toBe(url)
})

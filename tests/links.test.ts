import { describe, expect, it } from 'vitest'
import { splitLinks } from '../src/core/links'

const urls = (text: string): string[] => splitLinks(text).flatMap((p) => p.url ?? [])

describe('splitLinks', () => {
  it('separates addresses from the text around them', () => {
    expect(splitLinks('See https://a.com/1\nand http://b.com')).toEqual([
      { text: 'See ' },
      { text: 'https://a.com/1', url: 'https://a.com/1' },
      { text: '\nand ' },
      { text: 'http://b.com', url: 'http://b.com' }
    ])
    expect(splitLinks('')).toEqual([])
    expect(splitLinks('No links')).toEqual([{ text: 'No links' }])
  })

  it('leaves out the punctuation around an address', () => {
    expect(urls('Done (https://a.com/x), https://b.com/y?z=1. [c](https://c.com)')).toEqual([
      'https://a.com/x',
      'https://b.com/y?z=1',
      'https://c.com'
    ])
    expect(urls('https://a.com/Task_(work)')).toEqual(['https://a.com/Task_(work)'])
  })

  it('only accepts web addresses', () => {
    expect(urls('javascript:alert(1) file:///etc/passwd https:// http://')).toEqual([])
  })
})

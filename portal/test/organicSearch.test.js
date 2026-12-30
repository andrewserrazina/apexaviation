import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = name => readFileSync(new URL('../../site/' + name, import.meta.url), 'utf8')
const origin = 'https://apexaviationtx.com/'
const sitemap = read('sitemap.xml')
const slugs = [
  'blog-how-many-simulator-hours-count-toward-instrument-rating',
  'blog-when-to-go-around-pilot-landing-decisions',
  'blog-general-aviation-airports-austin-texas',
  'private-pilot-oral-exam-prep',
  'blog-flying-austin-class-c-airspace-guide',
  'apex-advantage',
  'private-pilot-acs-study-guide',
  'private-pilot-mock-oral-questions',
  'checkride-prep',
  'am-i-checkride-ready',
  'weight-balance',
  '30-days-before-checkride',
]

describe('Organic search landing pages', () => {
  for (const slug of slugs) {
    it(slug + ' keeps its identity and shares consistent search metadata', () => {
      const doc = new DOMParser().parseFromString(read(slug + '.html'), 'text/html')
      const meta = name => doc.querySelector('meta[name="' + name + '"],meta[property="' + name + '"]')?.content
      const url = origin + slug
      expect(sitemap.split('<loc>' + url + '</loc>')).toHaveLength(2)
      expect(doc.querySelectorAll('h1')).toHaveLength(1)
      expect(doc.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)
      expect(doc.querySelector('link[rel="canonical"]').href).toBe(url)
      expect(meta('og:url')).toBe(url)
      expect(meta('description')).toBeTruthy()
      for (const network of ['twitter', 'og']) {
        expect(meta(network + ':title')).toBe(doc.title)
        expect(meta(network + ':description')).toBe(meta('description'))
      }
      for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
        const data = JSON.parse(script.textContent)
        if (data['@type'] === 'Article') {
          expect(data.headline).toBe(doc.querySelector('h1').textContent)
          expect(data.url).toBe(url)
          expect(data.description).toBe(meta('description'))
        }
      }
      for (const link of doc.querySelectorAll('[data-study-link]')) {
        expect(link.getAttribute('href')).not.toMatch(/[?&]utm_/i)
      }
    })
  }

  it('qualifies simulator credit on the blog card by device type and cites 14 CFR 61.65(i)', () => {
    const doc = new DOMParser().parseFromString(read('blog.html'), 'text/html')
    const excerpt = doc.querySelector('a.blog-card[href="' + slugs[0] + '"] .blog-card__excerpt').textContent
    expect(excerpt).toContain('14 CFR §61.65(i)')
    expect(excerpt).toContain('10 hours in a BATD')
    expect(excerpt).toContain('20 in an AATD')
  })
})

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = name => readFileSync(new URL('../../site/' + name, import.meta.url), 'utf8')
const slugs = [
  'private-pilot-acs-study-guide',
  'private-pilot-mock-oral-questions',
  'private-pilot-oral-exam-prep',
  'private-pilot-checkride-study-plan',
  'am-i-checkride-ready',
  '30-days-before-checkride',
]

describe('APEX-SEO-002 article membership CTAs', () => {
  for (const slug of slugs) {
    it(slug + ' offers All-Access once without displacing the free and standalone paths', () => {
      const doc = new DOMParser().parseFromString(read(slug + '.html'), 'text/html')
      const links = doc.querySelectorAll('a[href="membership"]')
      expect(links).toHaveLength(1)
      expect(links[0].dataset.studyLink).toBe('membership')
      const copy = links[0].closest('p').textContent
      expect(copy).toContain('$19.99/month, billed monthly until canceled')
      expect(copy).toContain('Checkride Prep is also still sold separately')
      expect(doc.querySelector('.article-cta a[href="readiness-assessment"]')).not.toBeNull()
      expect(doc.querySelector('.article-cta a[href="checkride-prep"]')).not.toBeNull()
      // the shared script records the click; without it the link is untracked
      expect(doc.querySelector('script[src="script.js"]')).not.toBeNull()
    })
  }
})

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const html = fs.readFileSync(path.resolve(__dirname, '../../site/readiness-assessment.html'), 'utf8').replace(/\r\n/g, '\n')

describe('readiness answer order', () => {
  it('shuffles into a permutation that actually moves the answers', () => {
    const src = html.match(/function shuffledIndexes\(n\) \{[\s\S]*?\n    \}/)[0]
    const shuffle = new Function(`${src}; return shuffledIndexes`)()
    const first = new Set()
    for (let n = 0; n < 200; n++) {
      const order = shuffle(4)
      expect([...order].sort()).toEqual([0, 1, 2, 3])
      first.add(order[0])
    }
    expect(first.size).toBe(4)
  })
  it('renders both quizzes in shuffled order and marks by database index', () => {
    expect(html.match(/q\.order\.map\(/g)).toHaveLength(2)
    expect(html).not.toContain('q.options.map(')
    expect(html).toContain('var i = parseInt(btn.dataset.idx, 10);')
  })
})

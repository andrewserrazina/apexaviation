// ACS navigation for checkride-prep questions: areas and tasks that have at
// least one question, in ACS order. A question citing two tasks is in both.
import type { AcsOutlineArea, CheckrideItem } from './api/checkridePrep'

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

export interface TreeArea {
  area: string
  title: string
  tasks: { task: string; title: string; questions: CheckrideItem[] }[]
}

export const acsCodes = (item: CheckrideItem): string[] =>
  Array.isArray(item.body.acs) ? item.body.acs.map(String) : []

export function acsTree(questions: CheckrideItem[], outline: AcsOutlineArea[] = []): TreeArea[] {
  const areas = new Map<string, Map<string, Map<string, CheckrideItem>>>()
  for (const question of questions) {
    for (const code of acsCodes(question)) {
      const [, area, task] = code.split('.')
      const tasks = areas.get(area) ?? new Map<string, Map<string, CheckrideItem>>()
      const items = tasks.get(task) ?? new Map<string, CheckrideItem>()
      items.set(question.key, question)
      tasks.set(task, items)
      areas.set(area, tasks)
    }
  }
  return [...areas.entries()]
    .sort(([a], [b]) => ROMAN.indexOf(a) - ROMAN.indexOf(b))
    .map(([area, tasks]) => {
      const named = outline.find((a) => a.area === area)
      return {
        area,
        title: named?.title ?? '',
        tasks: [...tasks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([task, items]) => ({
          task,
          title: named?.tasks.find((t) => t.task === task)?.title ?? '',
          questions: [...items.values()].sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true })),
        })),
      }
    })
}

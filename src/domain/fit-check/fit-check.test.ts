import { describe, expect, it } from 'vitest'
import { dimensions } from '../shared/dimensions'
import { addFurniture } from '../plan/plan-operations'
import type { Furniture } from '../plan/plan'
import { item, roomWithDoor } from '@/test/fixtures'
import { checkFit } from './fit-check'

const withItems = (...items: Furniture[]) => items.reduce(addFurniture, roomWithDoor())

describe('checkFit', () => {
  it('reports fits for a well-placed item', () => {
    const report = checkFit(withItems(item('chair', { at: { x: 300, y: 200 } })))
    expect(report).toEqual({ status: 'fits', issues: [] })
  })

  it('flags a sofa that cannot pass the 80 cm doorway', () => {
    const sofa = item('Sofa', { at: { x: 250, y: 200 }, dims: dimensions(200, 88, 82) })
    const report = checkFit(withItems(sofa))
    expect(report.status).toBe('doesnt-fit')
    expect(report.issues.map(i => i.message)).toEqual(['Doorway is 80 cm — Sofa needs 82 cm to get through'])
  })

  it('flags items through walls and in the door swing', () => {
    const report = checkFit(
      withItems(item('Shelf', { at: { x: 300, y: 0 } }), item('Plant', { at: { x: 90, y: 40 }, dims: dimensions(30, 30, 60) })),
    )
    expect(report.issues.map(i => [i.rule, i.furnitureIds[0]])).toEqual([
      ['wall', 'Shelf'],
      ['door-swing', 'Plant'],
    ])
  })

  it('flags overlapping items but not a shelf mounted above a desk', () => {
    const desk = item('Desk', { at: { x: 300, y: 200 }, dims: dimensions(120, 60, 75) })
    const shelf = item('Shelf', { at: { x: 300, y: 200 }, dims: dimensions(100, 25, 30), elevation: 150 })
    const chair = item('Chair', { at: { x: 330, y: 210 } })
    const issues = checkFit(withItems(desk, shelf, chair)).issues
    expect(issues.filter(i => i.rule === 'overlap').map(i => i.furnitureIds)).toEqual([['Desk', 'Chair']])
  })

  it('marks a 45 cm walkway as tight and ignores items placed together', () => {
    const a = item('Table', { at: { x: 200, y: 150 } }) // spans x 175–225
    const b = item('Cabinet', { at: { x: 295, y: 150 } }) // spans x 270–320 → 45 cm gap
    const c = item('Stool', { at: { x: 122, y: 150 } }) // spans x 97–147 → 28 cm gap, also tight
    const nightstand = item('Nightstand', { at: { x: 200, y: 202 } }) // 2 cm from Table → together
    const report = checkFit(withItems(a, b, nightstand))
    expect(report.status).toBe('tight')
    expect(report.issues.map(i => i.message)).toContain(
      'Walkway between Table and Cabinet is 45 cm (recommended 60 cm)',
    )
    expect(report.issues.some(i => i.furnitureIds.includes('Nightstand') && i.furnitureIds.includes('Table'))).toBe(false)
    expect(checkFit(withItems(a, c)).issues).toHaveLength(1)
  })
})

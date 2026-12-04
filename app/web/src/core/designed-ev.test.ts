import { expect, it } from 'vitest'
import { Writer } from './design/insight'

it('a sourced fact can be written with its unit', () => {
  const ev = (value: number, unit: string) => ({ value, unit })
  const w = new Writer({ datasets: {}, evidence: { a: ev(12.9, '%'), b: ev(19, '€ bn'), c: ev(7, 'days'), d: ev(3, '% of GDP') } } as any)
  expect([w.ev('a'), w.ev('a', { long: true }), w.ev('b', { long: true }), w.ev('c', { long: true }), w.ev('d', { long: true })]).toEqual(['12.9', '12.9%', '€19 billion', '7 days', '3% of GDP'])
})

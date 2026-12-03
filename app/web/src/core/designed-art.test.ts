import { expect, it } from 'vitest'
import { recolour } from './design/assets'

it('recolours an illustration: blue follows the deck, skin, black, grey and empty pixels stay', () => {
  const px = new Uint8ClampedArray([64, 123, 255, 255, 235, 148, 125, 255, 38, 50, 56, 255, 235, 235, 235, 255, 64, 123, 255, 0])
  const was = [...px]
  recolour(px, '#B45309')
  expect(Math.abs(px[0]! - 0xb4) + Math.abs(px[1]! - 0x53) + Math.abs(px[2]! - 0x09)).toBeLessThan(8)
  expect([...px].slice(4)).toEqual(was.slice(4))
})

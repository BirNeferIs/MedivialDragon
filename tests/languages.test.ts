import assert from 'node:assert/strict'
import test from 'node:test'
import { dictionaries } from '../src/lang'
import { sites } from '../src/land'
import { az, languages, type Lang } from '../src/words'

const codes = ['az', 'tr', 'en', 'ru', 'ja', 'zh', 'ko'] as const satisfies readonly Lang[]

test('The language selector and the seven dictionaries agree', () => {
  assert.deepEqual(Object.keys(languages).sort(), [...codes].sort())
  assert.deepEqual(Object.keys(dictionaries).sort(), [...codes].sort())
  assert.equal(new Set(Object.values(languages)).size, codes.length)
  assert.equal(new Set(Object.values(dictionaries)).size, codes.length)
})

for (const code of codes) {
  test(`${code} has complete, nonempty menu, HUD, map and quest text`, () => {
    const words = dictionaries[code]
    assert.deepEqual(Object.keys(words).sort(), Object.keys(az).sort())
    for (const [key, value] of Object.entries(words)) {
      const id = `${code}.${key}`
      assert.equal(typeof value, 'string', id)
      assert.ok(value.trim().length > 0, id)
      assert.equal(value, value.trim(), id)
      assert.doesNotMatch(value, /[<>\uFFFD]|\b(?:TODO|FIXME|undefined)\b/, id)
    }
    for (const site of Object.keys(sites)) assert.ok(Object.hasOwn(words, site), site)
    for (let i = 0; i < 7; i++) {
      assert.ok(Object.hasOwn(words, 'q' + i))
      assert.ok(Object.hasOwn(words, 'tip' + i))
    }
    for (const [key, hotkeys] of Object.entries({
      tip1: ['Q'],
      tip2: ['M', 'E', 'X', '72'],
      tip3: ['M', 'Glacies'],
      tip4: ['Q'],
      tip5: ['M', 'X'],
      tip6: ['M', 'B'],
      photoGuide: ['Enter'],
    })) {
      const text = words[key as keyof typeof words]
      for (const hotkey of hotkeys) assert.ok(text.includes(hotkey), `${code}.${key} needs ${hotkey}`)
    }
  })
}

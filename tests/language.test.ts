import assert from 'node:assert/strict'
import { it } from 'node:test'
import { resolveCharacter, resolveLanguage, translate } from '../src/language.ts'

it('uses the saved language before the browser preference and falls back to English', () => {
  assert.equal(resolveLanguage('th', 'ru-RU'), 'th')
  assert.equal(resolveLanguage('en', 'th-TH'), 'en')
  assert.equal(resolveLanguage(null, 'RU-ru'), 'ru')
  assert.equal(resolveLanguage(null, 'th-TH'), 'th')
  assert.equal(resolveLanguage('unsupported', 'fr-FR'), 'en')
})

it('chooses the automatic character by app language and honors manual choices', () => {
  assert.equal(resolveCharacter('auto', 'ru'), 'ded-moroz')
  assert.equal(resolveCharacter('auto', 'en'), 'santa')
  assert.equal(resolveCharacter('auto', 'th'), 'santa')
  assert.equal(resolveCharacter('santa', 'ru'), 'santa')
  assert.equal(resolveCharacter('snow-maiden', 'th'), 'snow-maiden')
})

it('provides the language label and lesson prompts in all three languages', () => {
  assert.equal(translate('en', 'Language'), 'Language')
  assert.equal(translate('ru', 'Language'), 'Язык')
  assert.equal(translate('th', 'Language'), 'ภาษา')
  assert.equal(translate('ru', 'Clap and spread'), 'Хлопни и разведи руки')
  assert.equal(translate('th', 'Clap and spread'), 'ปรบมือแล้วกางแขน')
})

import { az, type Lang, type Words } from './words'
import { tr } from './locales/tr'
import { en } from './locales/en'
import { ru } from './locales/ru'
import { ja } from './locales/ja'
import { zh } from './locales/zh'
import { ko } from './locales/ko'

export const dictionaries: Record<Lang, Words> = { az, tr, en, ru, ja, zh, ko }

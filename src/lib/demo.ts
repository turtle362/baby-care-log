/**
 * 範例寶寶與一天的示範資料。
 * 用固定的 ID，之後按「清除示範資料」可以只刪掉這些，不會動到真正的紀錄。
 */

import { deleteBabyData, restoreDataAtomically, settingsDB } from '../db'
import { DEFAULT_SETTINGS } from '../defaults'
import type { AnyRecord, Baby, DayMeta, SupplyItem } from '../types'
import { epochFrom, todayKey } from './datetime'

export const DEMO_BABY_ID = 'baby_demo_yanyan'
const DEMO_PREFIX = 'demo_'

function rec<T extends AnyRecord['type']>(
  suffix: string,
  type: T,
  dateKey: string,
  hh: number,
  mm: number,
  data: AnyRecord['data'],
  note?: string,
): AnyRecord {
  const at = epochFrom(dateKey, hh, mm)
  return {
    id: `${DEMO_PREFIX}${suffix}`,
    babyId: DEMO_BABY_ID,
    type,
    at,
    dateKey,
    data,
    note,
    createdAt: at,
    updatedAt: at,
  } as AnyRecord
}

export async function loadDemoData(): Promise<void> {
  const dateKey = todayKey()
  const now = Date.now()

  const baby: Baby = {
    id: DEMO_BABY_ID,
    nickname: '妍妍（示範）',
    name: '王小妍',
    birthday: shiftYears(dateKey, 1, 2),
    contact: '媽媽 0912-345-678',
    careNotes: '對蛋白過敏，副食品請避開全蛋。午睡前習慣要抱一下。',
    createdAt: now,
    updatedAt: now,
  }

  const meta: DayMeta = {
    id: `${DEMO_BABY_ID}__${dateKey}`,
    babyId: DEMO_BABY_ID,
    dateKey,
    weather: 'sunny',
    note: '今天精神很好，下午在公園玩了一下。',
    updatedAt: now,
  }

  const records: AnyRecord[] = [
    rec('arrive', 'arrive', dateKey, 8, 3, {}),
    rec('mood1', 'mood', dateKey, 8, 10, { moods: ['happy'], moodOther: '' }, '進門就笑咪咪'),
    rec('milk1', 'milk', dateKey, 9, 10, {
      ml: 150,
      kind: 'formula',
      finished: true,
      spitUp: 'none',
    }),
    rec('poop1', 'poop', dateKey, 10, 5, {
      amount: 'normal',
      status: 'normal',
      redBottom: false,
      smell: 'normal',
    }),
    rec('diaper1', 'diaper', dateKey, 10, 7, { content: 'poop' }),
    rec('sleep1', 'sleep', dateKey, 10, 30, {
      startAt: epochFrom(dateKey, 10, 30),
      endAt: epochFrom(dateKey, 11, 45),
      quality: 'good',
    }),
    rec('meal1', 'meal', dateKey, 12, 10, {
      mealKind: 'lunch',
      foodName: '南瓜粥',
      foodTypes: ['porridge', 'vegetable'],
      amount: 'most',
      discomfort: false,
    }),
    rec('pee1', 'pee', dateKey, 13, 20, { amount: 'normal' }),
    rec('temp1', 'temp', dateKey, 14, 20, {
      celsius: 36.7,
      method: 'ear',
      rechecked: false,
      notifiedParent: false,
    }),
    rec('water1', 'water', dateKey, 15, 0, { ml: 60 }),
    rec('meal2', 'meal', dateKey, 15, 30, {
      mealKind: 'snack',
      foodName: '香蕉泥',
      foodTypes: ['fruit'],
      amount: 'all',
      discomfort: false,
    }),
    rec('med1', 'med', dateKey, 16, 0, {
      name: '小兒感冒藥水',
      form: 'liquid',
      dose: '5 ml',
      taken: true,
      afterCondition: '沒有不舒服',
    }),
    rec('health1', 'health', dateKey, 16, 30, {
      conditions: ['good'],
      notifiedParent: false,
    }),
    rec('leave', 'leave', dateKey, 17, 32, { pickedUpBy: '媽媽' }),
  ]

  const supplies: SupplyItem[] = [
    {
      id: `${DEMO_PREFIX}supply1`,
      babyId: DEMO_BABY_ID,
      item: 'diaper',
      remaining: '剩約 5 片',
      qty: '1 包',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `${DEMO_PREFIX}supply2`,
      babyId: DEMO_BABY_ID,
      item: 'wipes',
      remaining: '剩最後一包',
      qty: '2 包',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
  ]

  const settings = (await settingsDB.get()) ?? DEFAULT_SETTINGS
  await restoreDataAtomically(
    {
      babies: [baby],
      records,
      dayMetas: [meta],
      supplies,
      settings,
    },
    false,
  )
}

export async function clearDemoData(): Promise<void> {
  await deleteBabyData(DEMO_BABY_ID)
}

/** 由今天往前推出一個生日，讓示範寶寶看起來是 1 歲 2 個月 */
function shiftYears(dateKey: string, years: number, months: number): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  let ny = y - years
  let nm = m - months
  while (nm <= 0) {
    nm += 12
    ny -= 1
  }
  const maxDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate()
  const nd = Math.min(d, maxDay)
  return `${ny}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`
}

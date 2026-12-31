/** 中文標籤與選項。紀錄圖示由 Icon 元件提供，離線可用。 */

import type {
  Amount3,
  DiaperContent,
  EatAmount,
  MealKind,
  MedForm,
  MilkKind,
  PoopSmell,
  PoopStatus,
  RecordType,
  Severity,
  SleepQuality,
  SpitUp,
  SupplyStatus,
  TempMethod,
  Weather,
} from '../types'

export interface Choice<T extends string = string> {
  value: T
  label: string
}

export const RECORD_META: Record<RecordType, { label: string }> = {
  arrive: { label: '到保母家' },
  milk: { label: '喝奶' },
  meal: { label: '吃飯' },
  pee: { label: '尿尿' },
  poop: { label: '便便' },
  diaper: { label: '換尿布' },
  water: { label: '喝水' },
  sleep: { label: '睡覺' },
  temp: { label: '量體溫' },
  med: { label: '吃藥' },
  mood: { label: '情緒' },
  health: { label: '健康狀況' },
  bath: { label: '洗澡' },
  leave: { label: '回家' },
  other: { label: '其他紀錄' },
}

/** 起床是睡覺紀錄的一部分，但畫面上要有自己的名字 */
export const WAKE_META = { label: '起床' }

export const WEATHER: Choice<Weather>[] = [
  { value: 'sunny', label: '晴天' },
  { value: 'cloudy', label: '陰天' },
  { value: 'rainy', label: '雨天' },
  { value: 'other', label: '其他' },
]

export const AMOUNT3: Choice<Amount3>[] = [
  { value: 'little', label: '少' },
  { value: 'normal', label: '正常' },
  { value: 'much', label: '多' },
]

export const EAT_AMOUNT: Choice<EatAmount>[] = [
  { value: 'little', label: '少量' },
  { value: 'half', label: '一半' },
  { value: 'most', label: '大部分' },
  { value: 'all', label: '吃完' },
  { value: 'refused', label: '拒吃' },
]

export const MILK_KIND: Choice<MilkKind>[] = [
  { value: 'formula', label: '配方奶' },
  { value: 'breast', label: '母乳' },
  { value: 'fresh', label: '鮮奶' },
  { value: 'other', label: '其他' },
]

export const MILK_QUICK_ML = [60, 90, 120, 150, 180, 210]

export const SPIT_UP: Choice<SpitUp>[] = [
  { value: 'none', label: '沒有' },
  { value: 'little', label: '一點點' },
  { value: 'much', label: '比較多' },
]

export const MEAL_KIND: Choice<MealKind>[] = [
  { value: 'breakfast', label: '早餐' },
  { value: 'lunch', label: '午餐' },
  { value: 'dinner', label: '晚餐' },
  { value: 'snack', label: '點心' },
  { value: 'other', label: '其他' },
]

/** 食物種類，對應紙本表格 */
export const FOOD_TYPE: Choice[] = [
  { value: 'ricePowder', label: '米麥粉／米糊' },
  { value: 'porridge', label: '粥' },
  { value: 'rice', label: '飯' },
  { value: 'fruit', label: '水果汁／水果泥' },
  { value: 'vegetable', label: '蔬菜汁／蔬菜泥' },
  { value: 'meat', label: '肉泥' },
  { value: 'egg', label: '蛋／蛋黃泥' },
  { value: 'fish', label: '魚' },
  { value: 'noodle', label: '麵食' },
  { value: 'biscuit', label: '餅乾' },
  { value: 'bread', label: '麵包' },
  { value: 'other', label: '其他' },
]

export const POOP_STATUS: Choice<PoopStatus>[] = [
  { value: 'normal', label: '正常' },
  { value: 'hard', label: '偏硬' },
  { value: 'soft', label: '偏軟' },
  { value: 'loose', label: '稀便' },
  { value: 'watery', label: '水便' },
  { value: 'other', label: '其他' },
]

export const POOP_SMELL: Choice<PoopSmell>[] = [
  { value: 'normal', label: '正常' },
  { value: 'smelly', label: '臭' },
  { value: 'sour', label: '酸味' },
  { value: 'abnormal', label: '異常' },
]

export const DIAPER_CONTENT: Choice<DiaperContent>[] = [
  { value: 'pee', label: '只有尿尿' },
  { value: 'poop', label: '只有便便' },
  { value: 'both', label: '都有' },
]

export const SLEEP_QUALITY: Choice<SleepQuality>[] = [
  { value: 'good', label: '良好' },
  { value: 'restless', label: '不安穩' },
  { value: 'drowsy', label: '嗜睡' },
  { value: 'other', label: '其他' },
]

export const TEMP_METHOD: Choice<TempMethod>[] = [
  { value: 'forehead', label: '額溫' },
  { value: 'ear', label: '耳溫' },
  { value: 'armpit', label: '腋溫' },
  { value: 'other', label: '其他' },
]

export const MED_FORM: Choice<MedForm>[] = [
  { value: 'liquid', label: '藥水' },
  { value: 'powder', label: '藥粉' },
  { value: 'suppository', label: '塞劑' },
  { value: 'ointment', label: '藥膏' },
  { value: 'other', label: '其他' },
]

export const MOOD: Choice[] = [
  { value: 'happy', label: '快樂' },
  { value: 'ok', label: '尚可' },
  { value: 'crying', label: '哭鬧' },
  { value: 'bad', label: '不佳' },
  { value: 'other', label: '其他' },
]

export const HEALTH: Choice[] = [
  { value: 'good', label: '良好' },
  { value: 'fever', label: '發燒' },
  { value: 'vomit', label: '嘔吐' },
  { value: 'cough', label: '咳嗽' },
  { value: 'runnyNose', label: '流鼻涕／鼻水' },
  { value: 'diarrhea', label: '腹瀉' },
  { value: 'other', label: '其他' },
]

export const SEVERITY: Choice<Severity>[] = [
  { value: 'mild', label: '輕微' },
  { value: 'moderate', label: '中等' },
  { value: 'severe', label: '嚴重' },
]

export const SUPPLY_ITEM: Choice[] = [
  { value: 'diaper', label: '尿布' },
  { value: 'formula', label: '奶粉' },
  { value: 'ricePowder', label: '米麥粉' },
  { value: 'shampoo', label: '洗髮精' },
  { value: 'bodywash', label: '沐浴乳' },
  { value: 'lotion', label: '嬰兒乳液' },
  { value: 'wipes', label: '濕紙巾' },
  { value: 'other', label: '其他' },
]

export const SUPPLY_STATUS: Choice<SupplyStatus>[] = [
  { value: 'pending', label: '待補充' },
  { value: 'notified', label: '已通知家長' },
  { value: 'done', label: '已補充' },
]

// ─────────────────────────── 查表小工具 ───────────────────────────

export function labelOf(list: Choice<string>[], value: string | undefined, other?: string): string {
  if (!value) return ''
  const found = list.find((c) => c.value === value)
  if (!found) return other || value
  if (value === 'other' && other) return other
  return found.label
}

export function labelsOf(list: Choice<string>[], values: string[] | undefined, other?: string): string[] {
  if (!values || values.length === 0) return []
  return values.map((v) => labelOf(list, v, other)).filter(Boolean)
}

/** 體溫狀態（只是照護提醒，不是醫療判斷） */
export type TempLevel = 'normal' | 'mild' | 'high'

export function tempLevel(celsius: number, mild: number, alert: number): TempLevel {
  if (celsius >= alert) return 'high'
  if (celsius >= mild) return 'mild'
  return 'normal'
}

export const TEMP_LEVEL_LABEL: Record<TempLevel, string> = {
  normal: '正常',
  mild: '微燒',
  high: '高燒',
}

export const TEMP_ALERT_TEXT = '體溫偏高，建議再次確認並通知家長。'

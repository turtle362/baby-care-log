/**
 * 所有中文標籤與圖示集中管理。
 * 圖示使用系統內建 emoji：不需下載字型、離線可用、彩色且夠大，
 * 老花眼也容易辨認。畫面上一律「圖示＋中文字」同時出現，不會只靠圖示或顏色表達。
 */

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
  icon?: string
}

export const RECORD_META: Record<RecordType, { label: string; icon: string; color: string }> = {
  arrive: { label: '到保母家', icon: '🏠', color: '#5B8C5A' },
  milk: { label: '喝奶', icon: '🍼', color: '#4A90B8' },
  meal: { label: '吃飯', icon: '🍚', color: '#E08A3C' },
  pee: { label: '尿尿', icon: '💧', color: '#6BA8C9' },
  poop: { label: '便便', icon: '💩', color: '#A0724A' },
  diaper: { label: '換尿布', icon: '🧷', color: '#B07AA1' },
  water: { label: '喝水', icon: '🥛', color: '#5FA8B8' },
  sleep: { label: '睡覺', icon: '😴', color: '#6C6BA8' },
  temp: { label: '量體溫', icon: '🌡️', color: '#C8553D' },
  med: { label: '吃藥', icon: '💊', color: '#8E6BB8' },
  mood: { label: '情緒', icon: '🙂', color: '#D9A441' },
  health: { label: '健康狀況', icon: '🩺', color: '#3D8C8C' },
  bath: { label: '洗澡', icon: '🛁', color: '#4FA3C7' },
  leave: { label: '回家', icon: '🚗', color: '#7A6A5A' },
  other: { label: '其他紀錄', icon: '📝', color: '#7A7A7A' },
}

/** 起床是睡覺紀錄的一部分，但畫面上要有自己的名字 */
export const WAKE_META = { label: '起床', icon: '☀️', color: '#E0A33C' }

export const WEATHER: Choice<Weather>[] = [
  { value: 'sunny', label: '晴天', icon: '☀️' },
  { value: 'cloudy', label: '陰天', icon: '☁️' },
  { value: 'rainy', label: '雨天', icon: '🌧️' },
  { value: 'other', label: '其他', icon: '🌤️' },
]

export const AMOUNT3: Choice<Amount3>[] = [
  { value: 'little', label: '少', icon: '▪️' },
  { value: 'normal', label: '正常', icon: '◼️' },
  { value: 'much', label: '多', icon: '⬛' },
]

export const EAT_AMOUNT: Choice<EatAmount>[] = [
  { value: 'little', label: '少量', icon: '🥄' },
  { value: 'half', label: '一半', icon: '🍽️' },
  { value: 'most', label: '大部分', icon: '😋' },
  { value: 'all', label: '吃完', icon: '💯' },
  { value: 'refused', label: '拒吃', icon: '🙅' },
]

export const MILK_KIND: Choice<MilkKind>[] = [
  { value: 'formula', label: '配方奶', icon: '🥛' },
  { value: 'breast', label: '母乳', icon: '🤱' },
  { value: 'fresh', label: '鮮奶', icon: '🐄' },
  { value: 'other', label: '其他', icon: '➕' },
]

export const MILK_QUICK_ML = [60, 90, 120, 150, 180, 210]

export const SPIT_UP: Choice<SpitUp>[] = [
  { value: 'none', label: '沒有', icon: '👍' },
  { value: 'little', label: '一點點', icon: '💦' },
  { value: 'much', label: '比較多', icon: '⚠️' },
]

export const MEAL_KIND: Choice<MealKind>[] = [
  { value: 'breakfast', label: '早餐', icon: '🌅' },
  { value: 'lunch', label: '午餐', icon: '🍱' },
  { value: 'dinner', label: '晚餐', icon: '🌙' },
  { value: 'snack', label: '點心', icon: '🍪' },
  { value: 'other', label: '其他', icon: '➕' },
]

/** 食物種類，對應紙本表格 */
export const FOOD_TYPE: Choice[] = [
  { value: 'ricePowder', label: '米麥粉／米糊', icon: '🥣' },
  { value: 'porridge', label: '粥', icon: '🍚' },
  { value: 'rice', label: '飯', icon: '🍙' },
  { value: 'fruit', label: '水果汁／水果泥', icon: '🍎' },
  { value: 'vegetable', label: '蔬菜汁／蔬菜泥', icon: '🥦' },
  { value: 'meat', label: '肉泥', icon: '🍗' },
  { value: 'egg', label: '蛋／蛋黃泥', icon: '🥚' },
  { value: 'fish', label: '魚', icon: '🐟' },
  { value: 'noodle', label: '麵食', icon: '🍜' },
  { value: 'biscuit', label: '餅乾', icon: '🍪' },
  { value: 'bread', label: '麵包', icon: '🍞' },
  { value: 'other', label: '其他', icon: '➕' },
]

export const POOP_STATUS: Choice<PoopStatus>[] = [
  { value: 'normal', label: '正常', icon: '🟤' },
  { value: 'hard', label: '偏硬', icon: '🪨' },
  { value: 'soft', label: '偏軟', icon: '🫓' },
  { value: 'loose', label: '稀便', icon: '💧' },
  { value: 'watery', label: '水便', icon: '🌊' },
  { value: 'other', label: '其他', icon: '➕' },
]

export const POOP_SMELL: Choice<PoopSmell>[] = [
  { value: 'normal', label: '正常', icon: '👍' },
  { value: 'smelly', label: '臭', icon: '😖' },
  { value: 'sour', label: '酸味', icon: '🍋' },
  { value: 'abnormal', label: '異常', icon: '❗' },
]

export const DIAPER_CONTENT: Choice<DiaperContent>[] = [
  { value: 'pee', label: '只有尿尿', icon: '💧' },
  { value: 'poop', label: '只有便便', icon: '💩' },
  { value: 'both', label: '都有', icon: '💧💩' },
]

export const SLEEP_QUALITY: Choice<SleepQuality>[] = [
  { value: 'good', label: '良好', icon: '😴' },
  { value: 'restless', label: '不安穩', icon: '😣' },
  { value: 'drowsy', label: '嗜睡', icon: '🥱' },
  { value: 'other', label: '其他', icon: '➕' },
]

export const TEMP_METHOD: Choice<TempMethod>[] = [
  { value: 'forehead', label: '額溫', icon: '🙂' },
  { value: 'ear', label: '耳溫', icon: '👂' },
  { value: 'armpit', label: '腋溫', icon: '💪' },
  { value: 'other', label: '其他', icon: '➕' },
]

export const MED_FORM: Choice<MedForm>[] = [
  { value: 'liquid', label: '藥水', icon: '🧴' },
  { value: 'powder', label: '藥粉', icon: '🥄' },
  { value: 'suppository', label: '塞劑', icon: '💊' },
  { value: 'ointment', label: '藥膏', icon: '🧻' },
  { value: 'other', label: '其他', icon: '➕' },
]

export const MOOD: Choice[] = [
  { value: 'happy', label: '快樂', icon: '😄' },
  { value: 'ok', label: '尚可', icon: '🙂' },
  { value: 'crying', label: '哭鬧', icon: '😭' },
  { value: 'bad', label: '不佳', icon: '😞' },
  { value: 'other', label: '其他', icon: '➕' },
]

export const HEALTH: Choice[] = [
  { value: 'good', label: '良好', icon: '💚' },
  { value: 'fever', label: '發燒', icon: '🤒' },
  { value: 'vomit', label: '嘔吐', icon: '🤢' },
  { value: 'cough', label: '咳嗽', icon: '😷' },
  { value: 'runnyNose', label: '流鼻涕／鼻水', icon: '🤧' },
  { value: 'diarrhea', label: '腹瀉', icon: '🚽' },
  { value: 'other', label: '其他', icon: '➕' },
]

export const SEVERITY: Choice<Severity>[] = [
  { value: 'mild', label: '輕微', icon: '🟢' },
  { value: 'moderate', label: '中等', icon: '🟡' },
  { value: 'severe', label: '嚴重', icon: '🔴' },
]

export const SUPPLY_ITEM: Choice[] = [
  { value: 'diaper', label: '尿布', icon: '🧷' },
  { value: 'formula', label: '奶粉', icon: '🥛' },
  { value: 'ricePowder', label: '米麥粉', icon: '🥣' },
  { value: 'shampoo', label: '洗髮精', icon: '🧴' },
  { value: 'bodywash', label: '沐浴乳', icon: '🧼' },
  { value: 'lotion', label: '嬰兒乳液', icon: '🧴' },
  { value: 'wipes', label: '濕紙巾', icon: '🧻' },
  { value: 'other', label: '其他', icon: '➕' },
]

export const SUPPLY_STATUS: Choice<SupplyStatus>[] = [
  { value: 'pending', label: '待補充', icon: '📌' },
  { value: 'notified', label: '已通知家長', icon: '📣' },
  { value: 'done', label: '已補充', icon: '✅' },
]

// ─────────────────────────── 查表小工具 ───────────────────────────

export function labelOf(list: Choice<string>[], value: string | undefined, other?: string): string {
  if (!value) return ''
  const found = list.find((c) => c.value === value)
  if (!found) return other || value
  if (value === 'other' && other) return other
  return found.label
}

export function iconOf(list: Choice<string>[], value: string | undefined): string {
  if (!value) return ''
  return list.find((c) => c.value === value)?.icon ?? ''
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

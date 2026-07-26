/**
 * 全部資料型別定義。
 * 所有紀錄都放在同一個 records 資料表，用 type 欄位區分，
 * 這樣時間軸、報告、匯出都只要處理一種結構。
 */

export type ID = string

/** 'YYYY-MM-DD'（台北時間） */
export type DateKey = string

// ─────────────────────────────── 寶寶 ───────────────────────────────

export interface Baby {
  id: ID
  /** 暱稱（必填，畫面上主要顯示這個） */
  nickname: string
  /** 姓名（選填） */
  name?: string
  /** 照片，存成 dataURL（選填） */
  photo?: string
  /** 出生日期 'YYYY-MM-DD'（選填） */
  birthday?: string
  /** 家長聯絡資訊（選填） */
  contact?: string
  /** 過敏、用藥或注意事項（選填） */
  careNotes?: string
  createdAt: number
  updatedAt: number
}

// ─────────────────────────────── 紀錄 ───────────────────────────────

export type RecordType =
  | 'arrive' // 到保母家
  | 'milk' // 喝奶
  | 'meal' // 吃飯／點心
  | 'pee' // 尿尿
  | 'poop' // 便便
  | 'diaper' // 換尿布
  | 'water' // 喝水
  | 'sleep' // 睡覺（含起床）
  | 'temp' // 量體溫
  | 'med' // 吃藥
  | 'mood' // 情緒
  | 'health' // 健康狀況
  | 'bath' // 洗澡
  | 'leave' // 回家
  | 'other' // 其他紀錄

export type Amount3 = 'little' | 'normal' | 'much' // 少／正常／多
export type EatAmount = 'little' | 'half' | 'most' | 'all' | 'refused'
export type MilkKind = 'formula' | 'breast' | 'fresh' | 'other'
export type MealKind = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'other'
export type PoopStatus = 'normal' | 'hard' | 'soft' | 'loose' | 'watery' | 'other'
export type PoopSmell = 'normal' | 'smelly' | 'sour' | 'abnormal'
export type DiaperContent = 'pee' | 'poop' | 'both'
export type SleepQuality = 'good' | 'restless' | 'drowsy' | 'other'
export type TempMethod = 'forehead' | 'ear' | 'armpit' | 'other'
export type MedForm = 'liquid' | 'powder' | 'suppository' | 'ointment' | 'other'
export type SpitUp = 'none' | 'little' | 'much'
export type Severity = 'mild' | 'moderate' | 'severe'
export type Weather = 'sunny' | 'cloudy' | 'rainy' | 'other'
export type Period = 'morning' | 'noon' | 'evening' | 'night'

export interface ArriveData {}
export interface BathData {}

export interface LeaveData {
  /** 接送者 */
  pickedUpBy?: string
}

export interface PeeData {
  amount: Amount3
}

export interface PoopData {
  amount: Amount3
  status: PoopStatus
  statusOther?: string
  /** 紅屁股：可與任何糞便狀態同時成立，所以獨立成一個欄位 */
  redBottom: boolean
  smell: PoopSmell
}

export interface DiaperData {
  content: DiaperContent
}

export interface MilkData {
  ml: number
  kind: MilkKind
  kindOther?: string
  finished: boolean
  /** 剩餘奶量 ml（選填） */
  leftMl?: number
  spitUp?: SpitUp
}

export interface MealData {
  mealKind: MealKind
  mealKindOther?: string
  /** 餐點名稱或內容 */
  foodName?: string
  /** 食物種類，可複選，值為 FOOD_TYPE 的 key */
  foodTypes: string[]
  foodTypeOther?: string
  amount: EatAmount
  /** 是否出現不適或疑似過敏反應 */
  discomfort: boolean
  discomfortNote?: string
}

export interface WaterData {
  ml?: number
}

export interface SleepData {
  /** 入睡時間（與紀錄的 at 相同，方便計算時保留） */
  startAt: number
  /** 起床時間，undefined 代表還在睡 */
  endAt?: number
  quality?: SleepQuality
  qualityOther?: string
}

export interface TempData {
  celsius: number
  method: TempMethod
  methodOther?: string
  /** 是否已再次測量 */
  rechecked: boolean
  /** 是否已通知家長 */
  notifiedParent: boolean
}

export interface MedData {
  name: string
  form: MedForm
  formOther?: string
  dose: string
  /** 預定服藥時間（選填） */
  scheduledAt?: number
  /** 是否已服用（實際服藥時間即紀錄的 at） */
  taken: boolean
  /** 餵藥後狀況 */
  afterCondition?: string
}

export interface MoodData {
  /** 可複選，值為 MOOD 的 key */
  moods: string[]
  moodOther?: string
}

export interface HealthData {
  /** 可複選，值為 HEALTH 的 key */
  conditions: string[]
  conditionOther?: string
  /** 次數 */
  times?: number
  severity?: Severity
  /** 處理方式 */
  handling?: string
  notifiedParent: boolean
}

export interface OtherData {
  content: string
}

export interface RecordDataMap {
  arrive: ArriveData
  milk: MilkData
  meal: MealData
  pee: PeeData
  poop: PoopData
  diaper: DiaperData
  water: WaterData
  sleep: SleepData
  temp: TempData
  med: MedData
  mood: MoodData
  health: HealthData
  bath: BathData
  leave: LeaveData
  other: OtherData
}

export interface CareRecord<T extends RecordType = RecordType> {
  id: ID
  babyId: ID
  type: T
  /** 主要時間（睡覺＝入睡時間、吃藥＝實際服藥時間） */
  at: number
  /** at 換算成台北時間的日期，做為查詢索引 */
  dateKey: DateKey
  data: RecordDataMap[T]
  note?: string
  createdAt: number
  updatedAt: number
}

export type AnyRecord = CareRecord<RecordType>

// ─────────────────────────── 每日基本資料 ───────────────────────────

export interface DayMeta {
  /** `${babyId}__${dateKey}` */
  id: ID
  babyId: ID
  dateKey: DateKey
  weather?: Weather
  weatherOther?: string
  /** 當日備註 */
  note?: string
  updatedAt: number
}

// ─────────────────────────── 用品補充提醒 ───────────────────────────

export type SupplyStatus = 'pending' | 'notified' | 'done'

export interface SupplyItem {
  id: ID
  babyId: ID
  /** SUPPLY_ITEM 的 key */
  item: string
  itemOther?: string
  /** 剩餘情況 */
  remaining?: string
  /** 需要數量 */
  qty?: string
  /** 提醒日期 'YYYY-MM-DD' */
  remindDate?: DateKey
  note?: string
  status: SupplyStatus
  createdAt: number
  updatedAt: number
}

// ───────────────────────────── 設定 ─────────────────────────────

export interface PeriodSetting {
  /** 'HH:MM' */
  morningStart: string
  noonStart: string
  eveningStart: string
  nightStart: string
}

export interface Settings {
  id: 'app'
  currentBabyId?: ID
  fontScale: 'normal' | 'large'
  /** 微燒門檻 °C */
  tempMildThreshold: number
  /** 提醒（高燒）門檻 °C */
  tempAlertThreshold: number
  periods: PeriodSetting
  pinEnabled: boolean
  pinHash?: string
  pinSalt?: string
  /** 記住上次輸入，減少重複打字 */
  lastMilkMl?: number
  lastMilkKind?: MilkKind
  lastMealFood?: string
  lastMealFoodTypes?: string[]
  demoLoaded: boolean
  /** 上次備份時間，用來提醒定期備份 */
  lastBackupAt?: number
  updatedAt: number
}

// ─────────────────────────── 備份檔格式 ───────────────────────────

export interface BackupFile {
  app: 'baby-care-log'
  version: 1
  exportedAt: number
  babies: Baby[]
  records: AnyRecord[]
  dayMetas: DayMeta[]
  supplies: SupplyItem[]
  settings?: Partial<Settings>
}

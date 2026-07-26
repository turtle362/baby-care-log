/**
 * 各種紀錄的輸入表單。
 * 所有類型共用同一個彈出面板，時間永遠自動帶入，儲存後直接關閉回首頁。
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { Notice, Sheet, useConfirm, useToast } from './ui'
import { ChoiceField, MultiChoiceField, NoteField, NumberField, TextField, TimeField, YesNoField } from './fields'
import {
  AMOUNT3,
  DIAPER_CONTENT,
  EAT_AMOUNT,
  FOOD_TYPE,
  HEALTH,
  MEAL_KIND,
  MED_FORM,
  MILK_KIND,
  MILK_QUICK_ML,
  MOOD,
  POOP_SMELL,
  POOP_STATUS,
  RECORD_META,
  SEVERITY,
  SLEEP_QUALITY,
  SPIT_UP,
  TEMP_ALERT_TEXT,
  TEMP_LEVEL_LABEL,
  TEMP_METHOD,
  WAKE_META,
  tempLevel,
} from '../lib/labels'
import { dateKeyOf, epochFrom, formatDuration, formatTime, toTaipei } from '../lib/datetime'
import { uid } from '../lib/uid'
import { useApp } from '../store'
import type {
  Amount3,
  AnyRecord,
  DateKey,
  DiaperContent,
  EatAmount,
  ID,
  MealKind,
  MedForm,
  MilkKind,
  PoopSmell,
  PoopStatus,
  RecordType,
  Severity,
  SleepQuality,
  SpitUp,
  TempMethod,
} from '../types'

export interface RecordSheetProps {
  open: boolean
  type: RecordType
  dateKey: DateKey
  babyId: ID
  /** 編輯既有紀錄時傳入 */
  record?: AnyRecord | null
  /** 起床模式：結束一段進行中的睡眠 */
  wakeMode?: boolean
  onClose: () => void
  onSaved?: () => void
}

interface FormState {
  at: number
  note: string

  // 共用「其他」補充
  pickedUpBy: string

  peeAmount: Amount3
  poopAmount: Amount3
  poopStatus: PoopStatus
  poopStatusOther: string
  poopRedBottom: boolean
  poopSmell: PoopSmell

  diaperContent: DiaperContent

  milkMl: string
  milkKind: MilkKind
  milkKindOther: string
  milkFinished: boolean
  milkLeftMl: string
  milkSpitUp: SpitUp

  mealKind: MealKind
  mealKindOther: string
  mealFoodName: string
  mealFoodTypes: string[]
  mealFoodTypeOther: string
  mealAmount: EatAmount | undefined
  mealDiscomfort: boolean
  mealDiscomfortNote: string

  waterMl: string

  sleepStartAt: number
  sleepEndAt: number | null
  sleepQuality: SleepQuality | undefined
  sleepQualityOther: string

  tempCelsius: string
  tempMethod: TempMethod
  tempMethodOther: string
  tempRechecked: boolean
  tempNotified: boolean

  medName: string
  medForm: MedForm
  medFormOther: string
  medDose: string
  medScheduledAt: number | null
  medTaken: boolean
  medAfter: string

  moods: string[]
  moodOther: string

  healthConditions: string[]
  healthConditionOther: string
  healthTimes: string
  healthSeverity: Severity | undefined
  healthHandling: string
  healthNotified: boolean

  otherContent: string
}

function defaultMealKind(at: number): MealKind {
  const h = toTaipei(at).hour
  if (h < 10) return 'breakfast'
  if (h < 14) return 'lunch'
  if (h < 17) return 'snack'
  if (h < 20) return 'dinner'
  return 'snack'
}

export function RecordSheet(props: RecordSheetProps) {
  const { open, type, dateKey, babyId, record, wakeMode, onClose, onSaved } = props
  const { settings, saveRecord, deleteRecord, updateSettings } = useApp()
  const { toast } = useToast()
  const confirm = useConfirm()

  const [form, setForm] = useState<FormState | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  // 防止連點造成重複紀錄
  const submitLock = useRef(false)
  const dirtyRef = useRef(false)

  const isEdit = Boolean(record)

  // 開啟時初始化表單
  useEffect(() => {
    if (!open) {
      setForm(null)
      setErrors({})
      return
    }
    setErrors({})
    setSaving(false)
    submitLock.current = false
    dirtyRef.current = false

    const now = Date.now()
    const nowParts = toTaipei(now)
    // 補登過去日期時，帶入該日期的現在時刻
    const defaultAt = epochFrom(dateKey, nowParts.hour, nowParts.minute)

    const base: FormState = {
      at: defaultAt,
      note: '',
      pickedUpBy: '',
      peeAmount: 'normal',
      poopAmount: 'normal',
      poopStatus: 'normal',
      poopStatusOther: '',
      poopRedBottom: false,
      poopSmell: 'normal',
      diaperContent: 'pee',
      milkMl: settings.lastMilkMl ? String(settings.lastMilkMl) : '',
      milkKind: settings.lastMilkKind ?? 'formula',
      milkKindOther: '',
      milkFinished: true,
      milkLeftMl: '',
      milkSpitUp: 'none',
      mealKind: defaultMealKind(defaultAt),
      mealKindOther: '',
      mealFoodName: settings.lastMealFood ?? '',
      mealFoodTypes: settings.lastMealFoodTypes ?? [],
      mealFoodTypeOther: '',
      mealAmount: undefined,
      mealDiscomfort: false,
      mealDiscomfortNote: '',
      waterMl: '',
      sleepStartAt: defaultAt,
      sleepEndAt: null,
      sleepQuality: undefined,
      sleepQualityOther: '',
      tempCelsius: '',
      tempMethod: 'ear',
      tempMethodOther: '',
      tempRechecked: false,
      tempNotified: false,
      medName: '',
      medForm: 'liquid',
      medFormOther: '',
      medDose: '',
      medScheduledAt: null,
      medTaken: true,
      medAfter: '',
      moods: [],
      moodOther: '',
      healthConditions: [],
      healthConditionOther: '',
      healthTimes: '',
      healthSeverity: undefined,
      healthHandling: '',
      healthNotified: false,
      otherContent: '',
    }

    if (record) {
      const d = record.data as Record<string, unknown>
      base.at = record.at
      base.note = record.note ?? ''
      switch (record.type) {
        case 'leave':
          base.pickedUpBy = (d.pickedUpBy as string) ?? ''
          break
        case 'pee':
          base.peeAmount = (d.amount as Amount3) ?? 'normal'
          break
        case 'poop':
          base.poopAmount = (d.amount as Amount3) ?? 'normal'
          base.poopStatus = (d.status as PoopStatus) ?? 'normal'
          base.poopStatusOther = (d.statusOther as string) ?? ''
          base.poopRedBottom = Boolean(d.redBottom)
          base.poopSmell = (d.smell as PoopSmell) ?? 'normal'
          break
        case 'diaper':
          base.diaperContent = (d.content as DiaperContent) ?? 'pee'
          break
        case 'milk':
          base.milkMl = d.ml != null ? String(d.ml) : ''
          base.milkKind = (d.kind as MilkKind) ?? 'formula'
          base.milkKindOther = (d.kindOther as string) ?? ''
          base.milkFinished = Boolean(d.finished)
          base.milkLeftMl = d.leftMl != null ? String(d.leftMl) : ''
          base.milkSpitUp = (d.spitUp as SpitUp) ?? 'none'
          break
        case 'meal':
          base.mealKind = (d.mealKind as MealKind) ?? 'lunch'
          base.mealKindOther = (d.mealKindOther as string) ?? ''
          base.mealFoodName = (d.foodName as string) ?? ''
          base.mealFoodTypes = (d.foodTypes as string[]) ?? []
          base.mealFoodTypeOther = (d.foodTypeOther as string) ?? ''
          base.mealAmount = d.amount as EatAmount
          base.mealDiscomfort = Boolean(d.discomfort)
          base.mealDiscomfortNote = (d.discomfortNote as string) ?? ''
          break
        case 'water':
          base.waterMl = d.ml != null ? String(d.ml) : ''
          break
        case 'sleep':
          base.sleepStartAt = (d.startAt as number) ?? record.at
          base.sleepEndAt = (d.endAt as number) ?? null
          base.sleepQuality = d.quality as SleepQuality
          base.sleepQualityOther = (d.qualityOther as string) ?? ''
          if (wakeMode && !base.sleepEndAt) base.sleepEndAt = now
          break
        case 'temp':
          base.tempCelsius = d.celsius != null ? String(d.celsius) : ''
          base.tempMethod = (d.method as TempMethod) ?? 'ear'
          base.tempMethodOther = (d.methodOther as string) ?? ''
          base.tempRechecked = Boolean(d.rechecked)
          base.tempNotified = Boolean(d.notifiedParent)
          break
        case 'med':
          base.medName = (d.name as string) ?? ''
          base.medForm = (d.form as MedForm) ?? 'liquid'
          base.medFormOther = (d.formOther as string) ?? ''
          base.medDose = (d.dose as string) ?? ''
          base.medScheduledAt = (d.scheduledAt as number) ?? null
          base.medTaken = d.taken !== false
          base.medAfter = (d.afterCondition as string) ?? ''
          break
        case 'mood':
          base.moods = (d.moods as string[]) ?? []
          base.moodOther = (d.moodOther as string) ?? ''
          break
        case 'health':
          base.healthConditions = (d.conditions as string[]) ?? []
          base.healthConditionOther = (d.conditionOther as string) ?? ''
          base.healthTimes = d.times != null ? String(d.times) : ''
          base.healthSeverity = d.severity as Severity
          base.healthHandling = (d.handling as string) ?? ''
          base.healthNotified = Boolean(d.notifiedParent)
          break
        case 'other':
          base.otherContent = (d.content as string) ?? ''
          break
        default:
          break
      }
    }

    setForm(base)
  }, [open, record, type, dateKey, wakeMode, settings.lastMilkMl, settings.lastMilkKind, settings.lastMealFood, settings.lastMealFoodTypes])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    dirtyRef.current = true
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev))
    if (errors[key as string]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[key as string]
        return next
      })
    }
  }

  /** 時間 ±5 分鐘。一定要用函式版更新，連按才不會每次都從同一個舊值算起。 */
  const stepTime = (key: 'at' | 'sleepStartAt' | 'sleepEndAt' | 'medScheduledAt', deltaMinutes: number) => {
    dirtyRef.current = true
    setForm((prev) => {
      if (!prev) return prev
      const current = prev[key]
      if (typeof current !== 'number') return prev
      return { ...prev, [key]: current + deltaMinutes * 60000 }
    })
  }

  const meta = RECORD_META[type]
  const sheetTitle = wakeMode ? WAKE_META.label : isEdit ? `修改${meta.label}` : meta.label
  const sheetIcon = wakeMode ? WAKE_META.icon : meta.icon

  /** 「使用目前時刻」保留正在補登的日期，不會把歷史紀錄搬到今天。 */
  const currentClockOnSelectedDate = () => {
    const parts = toTaipei(Date.now())
    return epochFrom(dateKey, parts.hour, parts.minute)
  }

  const currentEndTime = () => {
    if (!form) return currentClockOnSelectedDate()
    let next = currentClockOnSelectedDate()
    while (next <= form.sleepStartAt) next += 24 * 60 * 60 * 1000
    return next
  }

  async function requestClose() {
    if (saving) return
    if (!dirtyRef.current) {
      onClose()
      return
    }
    const ok = await confirm({
      icon: '✏️',
      title: '要放棄尚未儲存的內容嗎？',
      message: '剛才填寫或修改的內容還沒有儲存。',
      confirmText: '放棄內容',
      cancelText: '繼續填寫',
      danger: true,
    })
    if (ok) {
      dirtyRef.current = false
      onClose()
    }
  }

  const tempValue = form ? Number(form.tempCelsius) : NaN
  const tempInfo = useMemo(() => {
    if (!form || !form.tempCelsius || Number.isNaN(tempValue)) return null
    const level = tempLevel(tempValue, settings.tempMildThreshold, settings.tempAlertThreshold)
    return { level, label: TEMP_LEVEL_LABEL[level] }
  }, [form, tempValue, settings.tempMildThreshold, settings.tempAlertThreshold])

  function validate(f: FormState): Record<string, string> {
    const e: Record<string, string> = {}
    switch (type) {
      case 'milk': {
        const ml = Number(f.milkMl)
        if (!f.milkMl.trim()) e.milkMl = '請填寫奶量'
        else if (!Number.isFinite(ml) || ml <= 0) e.milkMl = '奶量請填寫大於 0 的數字'
        else if (ml > 1000) e.milkMl = '奶量看起來太大了，請再確認一次'
        if (f.milkLeftMl.trim()) {
          const left = Number(f.milkLeftMl)
          if (!Number.isFinite(left) || left < 0) e.milkLeftMl = '剩餘奶量請填寫 0 以上的數字'
          else if (left > ml) e.milkLeftMl = '剩餘奶量不能比總奶量多'
        }
        if (f.milkKind === 'other' && !f.milkKindOther.trim()) e.milkKindOther = '請補充奶的種類'
        break
      }
      case 'meal': {
        if (!f.mealAmount) e.mealAmount = '請選擇吃了多少'
        if (f.mealKind === 'other' && !f.mealKindOther.trim()) e.mealKindOther = '請補充餐別'
        if (f.mealFoodTypes.includes('other') && !f.mealFoodTypeOther.trim()) {
          e.mealFoodTypeOther = '請補充其他食物種類'
        }
        break
      }
      case 'water': {
        if (f.waterMl.trim()) {
          const ml = Number(f.waterMl)
          if (!Number.isFinite(ml) || ml < 0) e.waterMl = '飲用量請填寫 0 以上的數字'
          else if (ml > 2000) e.waterMl = '飲用量看起來太大了，請再確認一次'
        }
        break
      }
      case 'poop': {
        if (f.poopStatus === 'other' && !f.poopStatusOther.trim()) e.poopStatusOther = '請補充糞便狀態'
        break
      }
      case 'temp': {
        const t = Number(f.tempCelsius)
        if (!f.tempCelsius.trim()) e.tempCelsius = '請填寫體溫'
        else if (!Number.isFinite(t)) e.tempCelsius = '體溫請填寫數字'
        else if (t < 30 || t > 45) e.tempCelsius = '體溫請填寫 30 到 45 度之間的數值'
        if (f.tempMethod === 'other' && !f.tempMethodOther.trim()) e.tempMethodOther = '請補充測量方式'
        break
      }
      case 'sleep': {
        if (f.sleepEndAt != null && f.sleepEndAt <= f.sleepStartAt) {
          e.sleepEndAt = '起床時間要比入睡時間晚'
        }
        if (f.sleepQuality === 'other' && !f.sleepQualityOther.trim()) e.sleepQualityOther = '請補充睡眠狀況'
        break
      }
      case 'med': {
        if (f.medForm === 'other' && !f.medFormOther.trim()) e.medFormOther = '請補充藥品形式'
        break
      }
      case 'mood': {
        if (f.moods.length === 0) e.moods = '請至少選擇一項情緒'
        if (f.moods.includes('other') && !f.moodOther.trim()) e.moodOther = '請補充情緒狀況'
        break
      }
      case 'health': {
        if (f.healthConditions.length === 0) e.healthConditions = '請至少選擇一項健康狀況'
        if (f.healthConditions.includes('other') && !f.healthConditionOther.trim()) {
          e.healthConditionOther = '請補充健康狀況'
        }
        if (f.healthTimes.trim()) {
          const n = Number(f.healthTimes)
          if (!Number.isFinite(n) || n < 0 || n > 99) e.healthTimes = '次數請填寫 0 到 99'
        }
        break
      }
      case 'other': {
        if (!f.otherContent.trim()) e.otherContent = '請填寫紀錄內容'
        break
      }
      default:
        break
    }
    return e
  }

  function buildData(f: FormState): AnyRecord['data'] {
    switch (type) {
      case 'arrive':
      case 'bath':
        return {}
      case 'leave':
        return { pickedUpBy: f.pickedUpBy.trim() || undefined }
      case 'pee':
        return { amount: f.peeAmount }
      case 'poop':
        return {
          amount: f.poopAmount,
          status: f.poopStatus,
          statusOther: f.poopStatus === 'other' ? f.poopStatusOther.trim() : undefined,
          redBottom: f.poopRedBottom,
          smell: f.poopSmell,
        }
      case 'diaper':
        return { content: f.diaperContent }
      case 'milk':
        return {
          ml: Number(f.milkMl),
          kind: f.milkKind,
          kindOther: f.milkKind === 'other' ? f.milkKindOther.trim() : undefined,
          finished: f.milkFinished,
          leftMl: !f.milkFinished && f.milkLeftMl.trim() ? Number(f.milkLeftMl) : undefined,
          spitUp: f.milkSpitUp,
        }
      case 'meal':
        return {
          mealKind: f.mealKind,
          mealKindOther: f.mealKind === 'other' ? f.mealKindOther.trim() : undefined,
          foodName: f.mealFoodName.trim() || undefined,
          foodTypes: f.mealFoodTypes,
          foodTypeOther: f.mealFoodTypes.includes('other') ? f.mealFoodTypeOther.trim() : undefined,
          amount: f.mealAmount as EatAmount,
          discomfort: f.mealDiscomfort,
          discomfortNote: f.mealDiscomfort ? f.mealDiscomfortNote.trim() || undefined : undefined,
        }
      case 'water':
        return { ml: f.waterMl.trim() ? Number(f.waterMl) : undefined }
      case 'sleep':
        return {
          startAt: f.sleepStartAt,
          endAt: f.sleepEndAt ?? undefined,
          quality: f.sleepQuality,
          qualityOther: f.sleepQuality === 'other' ? f.sleepQualityOther.trim() : undefined,
        }
      case 'temp':
        return {
          celsius: Number(Number(f.tempCelsius).toFixed(1)),
          method: f.tempMethod,
          methodOther: f.tempMethod === 'other' ? f.tempMethodOther.trim() : undefined,
          rechecked: f.tempRechecked,
          notifiedParent: f.tempNotified,
        }
      case 'med':
        return {
          name: f.medName.trim(),
          form: f.medForm,
          formOther: f.medForm === 'other' ? f.medFormOther.trim() : undefined,
          dose: f.medDose.trim(),
          scheduledAt: f.medScheduledAt ?? undefined,
          taken: f.medTaken,
          afterCondition: f.medAfter.trim() || undefined,
        }
      case 'mood':
        return { moods: f.moods, moodOther: f.moods.includes('other') ? f.moodOther.trim() : undefined }
      case 'health':
        return {
          conditions: f.healthConditions,
          conditionOther: f.healthConditions.includes('other') ? f.healthConditionOther.trim() : undefined,
          times: f.healthTimes.trim() ? Number(f.healthTimes) : undefined,
          severity: f.healthSeverity,
          handling: f.healthHandling.trim() || undefined,
          notifiedParent: f.healthNotified,
        }
      case 'other':
        return { content: f.otherContent.trim() }
      default:
        return {}
    }
  }

  async function handleSave() {
    if (!form || submitLock.current) return
    if (record && (record.babyId !== babyId || record.type !== type)) {
      toast('目前寶寶或紀錄已切換，為避免存錯資料，請重新開啟表單', 'error')
      onClose()
      return
    }
    const e = validate(form)
    if (Object.keys(e).length > 0) {
      setErrors(e)
      toast('有欄位需要修正，請看紅色提示', 'error')
      window.requestAnimationFrame(() => {
        const firstInvalid = document.querySelector<HTMLElement>('.sheet [aria-invalid="true"]')
        firstInvalid?.focus()
        firstInvalid?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
      return
    }

    // 吃藥沒填藥名或劑量時，提醒確認但不替使用者猜測內容
    if (type === 'med' && (!form.medName.trim() || !form.medDose.trim())) {
      const ok = await confirm({
        icon: '💊',
        title: '藥品資料還沒填完整',
        message: `${!form.medName.trim() ? '藥品名稱' : '劑量'}尚未填寫。\n請確認後再儲存，App 不會替您填入內容。`,
        confirmText: '仍要儲存',
        cancelText: '回去填寫',
      })
      if (!ok) return
    }

    submitLock.current = true
    setSaving(true)
    try {
      const at = type === 'sleep' ? form.sleepStartAt : form.at
      const next: AnyRecord = {
        id: record?.id ?? uid('rec'),
        babyId,
        type,
        at,
        dateKey: dateKeyOf(at),
        data: buildData(form),
        note: form.note.trim() || undefined,
        createdAt: record?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
      }
      await saveRecord(next)

      // 記住常用值，下次少打字
      if (type === 'milk') {
        await updateSettings({ lastMilkMl: Number(form.milkMl), lastMilkKind: form.milkKind })
      } else if (type === 'meal') {
        await updateSettings({
          lastMealFood: form.mealFoodName.trim() || undefined,
          lastMealFoodTypes: form.mealFoodTypes,
        })
      }

      const okMsg = wakeMode
        ? `已記錄起床，這次睡了 ${formatDuration((form.sleepEndAt ?? Date.now()) - form.sleepStartAt)}`
        : isEdit
          ? '已修改紀錄'
          : `已記錄${meta.label} ${formatTime(at)}`
      toast(okMsg, 'ok')
      dirtyRef.current = false
      onSaved?.()
      onClose()
    } catch (err) {
      console.error(err)
      toast(err instanceof Error ? err.message : '儲存失敗，請再試一次', 'error')
      submitLock.current = false
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!record) return
    const ok = await confirm({
      icon: '🗑️',
      danger: true,
      title: '確定要刪除這筆紀錄嗎？',
      message: `${RECORD_META[record.type].label}　${formatTime(record.at)}\n刪除以後就找不回來了。`,
      confirmText: '確定刪除',
      cancelText: '不要刪除',
    })
    if (!ok) return
    try {
      await deleteRecord(record.id)
      toast('已刪除紀錄', 'ok')
      dirtyRef.current = false
      onSaved?.()
      onClose()
    } catch (err) {
      console.error(err)
      toast('刪除失敗，請再試一次', 'error')
    }
  }

  if (!open || !form) return null

  const showOtherInput = (list: string[], key: string) => list.includes(key)
  const setHealthConditions = (next: string[]) => {
    const hadGood = form.healthConditions.includes('good')
    if (!hadGood && next.includes('good')) {
      set('healthConditions', ['good'])
    } else if (next.some((condition) => condition !== 'good')) {
      set('healthConditions', next.filter((condition) => condition !== 'good'))
    } else {
      set('healthConditions', next)
    }
  }

  return (
    <Sheet
      open={open}
      title={sheetTitle}
      icon={sheetIcon}
      onClose={requestClose}
      footer={
        <>
          {isEdit && (
            <button type="button" className="btn btn-secondary" onClick={handleDelete} disabled={saving}>
              🗑️ 刪除
            </button>
          )}
          <button type="button" className="btn btn-primary grow-2" onClick={handleSave} disabled={saving}>
            {saving ? '儲存中…' : '💾 儲存'}
          </button>
        </>
      }
    >
      {/* ── 時間 ── */}
      {type === 'sleep' ? (
        <>
          <TimeField
            label="入睡時間"
            value={form.sleepStartAt}
            dateKey={dateKey}
            onChange={(v) => set('sleepStartAt', v)}
            onStep={(d) => stepTime('sleepStartAt', d)}
            onNow={() => set('sleepStartAt', currentClockOnSelectedDate())}
          />
          <div
            className="field"
            aria-invalid={Boolean(errors.sleepEndAt)}
            tabIndex={errors.sleepEndAt ? -1 : undefined}
          >
            {form.sleepEndAt == null ? (
              <>
                <span className="field-label">起床時間</span>
                <button type="button" className="btn btn-accent" onClick={() => set('sleepEndAt', currentEndTime())}>
                  ☀️ 填入目前時刻（記錄結束時間）
                </button>
              </>
            ) : (
              <>
                <TimeField
                  label="起床時間"
                  value={form.sleepEndAt}
                  dateKey={dateKey}
                  onChange={(v) => set('sleepEndAt', v)}
                  onStep={(d) => stepTime('sleepEndAt', d)}
                  onNow={() => set('sleepEndAt', currentEndTime())}
                  rollForwardAfter={form.sleepStartAt}
                />
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => set('sleepEndAt', null)}
                    style={{ width: '100%' }}
                  >
                    還沒起床，先不填
                  </button>
                </div>
              </>
            )}
            {errors.sleepEndAt && (
              <p className="error-text">
                <span aria-hidden="true">⚠️</span>
                {errors.sleepEndAt}
              </p>
            )}
            {form.sleepEndAt != null && form.sleepEndAt > form.sleepStartAt && (
              <div className="notice notice-ok mt-8" style={{ marginBottom: 0 }}>
                <span className="n-icon" aria-hidden="true">
                  ⏱️
                </span>
                <span>這次睡了 {formatDuration(form.sleepEndAt - form.sleepStartAt)}</span>
              </div>
            )}
          </div>
        </>
      ) : (
        <TimeField
          label={type === 'med' ? (form.medTaken ? '實際服藥時間' : '建立紀錄時間') : '時間'}
          value={form.at}
          dateKey={dateKey}
          onChange={(v) => set('at', v)}
          onStep={(d) => stepTime('at', d)}
          onNow={() => set('at', currentClockOnSelectedDate())}
        />
      )}

      {/* ── 到保母家 ── */}
      {type === 'arrive' && <Notice kind="ok">已自動帶入時間，直接按下面的「儲存」就好。</Notice>}

      {/* ── 回家 ── */}
      {type === 'leave' && (
        <TextField
          label="接送者"
          optional
          value={form.pickedUpBy}
          onChange={(v) => set('pickedUpBy', v)}
          placeholder="例如：媽媽、阿公"
          maxLength={30}
        />
      )}

      {/* ── 尿尿 ── */}
      {type === 'pee' && (
        <ChoiceField
          label="尿量"
          options={AMOUNT3}
          value={form.peeAmount}
          onChange={(v) => v && set('peeAmount', v)}
          columns={3}
        />
      )}

      {/* ── 便便 ── */}
      {type === 'poop' && (
        <>
          <ChoiceField
            label="份量"
            options={AMOUNT3}
            value={form.poopAmount}
            onChange={(v) => v && set('poopAmount', v)}
            columns={3}
          />
          <ChoiceField
            label="糞便狀態"
            options={POOP_STATUS}
            value={form.poopStatus}
            onChange={(v) => v && set('poopStatus', v)}
            columns={3}
          />
          {form.poopStatus === 'other' && (
            <TextField
              label="其他狀態，請補充"
              value={form.poopStatusOther}
              onChange={(v) => set('poopStatusOther', v)}
              placeholder="請簡單描述"
              error={errors.poopStatusOther}
            />
          )}
          <YesNoField
            label="紅屁股"
            value={form.poopRedBottom}
            onChange={(v) => set('poopRedBottom', v)}
            yesText="有紅屁股"
            noText="沒有"
            yesIcon="🔴"
            noIcon="👌"
          />
          <ChoiceField
            label="氣味"
            options={POOP_SMELL}
            value={form.poopSmell}
            onChange={(v) => v && set('poopSmell', v)}
            columns={2}
          />
        </>
      )}

      {/* ── 換尿布 ── */}
      {type === 'diaper' && (
        <ChoiceField
          label="尿布內容"
          options={DIAPER_CONTENT}
          value={form.diaperContent}
          onChange={(v) => v && set('diaperContent', v)}
          columns={3}
        />
      )}

      {/* ── 喝奶 ── */}
      {type === 'milk' && (
        <>
          <NumberField
            label="奶量"
            value={form.milkMl}
            onChange={(v) => set('milkMl', v)}
            unit="cc／ml"
            quickValues={MILK_QUICK_ML}
            placeholder="例如 150"
            error={errors.milkMl}
          />
          <ChoiceField
            label="奶的種類"
            options={MILK_KIND}
            value={form.milkKind}
            onChange={(v) => v && set('milkKind', v)}
            columns={2}
          />
          {form.milkKind === 'other' && (
            <TextField
              label="其他種類，請補充"
              value={form.milkKindOther}
              onChange={(v) => set('milkKindOther', v)}
              error={errors.milkKindOther}
            />
          )}
          <YesNoField
            label="是否喝完"
            value={form.milkFinished}
            onChange={(v) => set('milkFinished', v)}
            yesText="喝完了"
            noText="沒喝完"
            yesIcon="💯"
            noIcon="🥛"
          />
          {!form.milkFinished && (
            <NumberField
              label="剩餘奶量"
              optional
              value={form.milkLeftMl}
              onChange={(v) => set('milkLeftMl', v)}
              unit="cc／ml"
              placeholder="例如 30"
              error={errors.milkLeftMl}
            />
          )}
          <ChoiceField
            label="吐奶情況"
            optional
            options={SPIT_UP}
            value={form.milkSpitUp}
            onChange={(v) => v && set('milkSpitUp', v)}
            columns={3}
          />
        </>
      )}

      {/* ── 吃飯／點心 ── */}
      {type === 'meal' && (
        <>
          <ChoiceField
            label="餐別"
            options={MEAL_KIND}
            value={form.mealKind}
            onChange={(v) => v && set('mealKind', v)}
            columns={3}
          />
          {form.mealKind === 'other' && (
            <TextField
              label="其他餐別，請補充"
              value={form.mealKindOther}
              onChange={(v) => set('mealKindOther', v)}
              error={errors.mealKindOther}
            />
          )}
          <TextField
            label="餐點名稱或內容"
            optional
            value={form.mealFoodName}
            onChange={(v) => set('mealFoodName', v)}
            placeholder="例如：南瓜粥"
            maxLength={60}
            hint="上次填過的內容會自動帶入，可以直接使用或修改。"
          />
          <MultiChoiceField
            label="食物種類"
            optional
            options={FOOD_TYPE}
            values={form.mealFoodTypes}
            onChange={(v) => set('mealFoodTypes', v)}
          />
          {showOtherInput(form.mealFoodTypes, 'other') && (
            <TextField
              label="其他食物種類，請補充"
              value={form.mealFoodTypeOther}
              onChange={(v) => set('mealFoodTypeOther', v)}
              error={errors.mealFoodTypeOther}
            />
          )}
          <ChoiceField
            label="吃了多少"
            options={EAT_AMOUNT}
            value={form.mealAmount}
            onChange={(v) => set('mealAmount', v)}
            columns={3}
            error={errors.mealAmount}
          />
          <YesNoField
            label="是否出現不適或疑似過敏反應"
            value={form.mealDiscomfort}
            onChange={(v) => set('mealDiscomfort', v)}
            yesText="有，需留意"
            noText="沒有"
            yesIcon="⚠️"
            noIcon="👌"
          />
          {form.mealDiscomfort && (
            <TextField
              label="請描述情況"
              optional
              value={form.mealDiscomfortNote}
              onChange={(v) => set('mealDiscomfortNote', v)}
              placeholder="例如：嘴巴周圍有點紅"
              maxLength={60}
            />
          )}
        </>
      )}

      {/* ── 喝水 ── */}
      {type === 'water' && (
        <NumberField
          label="飲用量"
          optional
          value={form.waterMl}
          onChange={(v) => set('waterMl', v)}
          unit="cc／ml"
          quickValues={[30, 50, 80, 100, 150]}
          error={errors.waterMl}
        />
      )}

      {/* ── 睡眠狀況 ── */}
      {type === 'sleep' && (
        <>
          <ChoiceField
            label="睡眠狀況"
            optional
            options={SLEEP_QUALITY}
            value={form.sleepQuality}
            onChange={(v) => set('sleepQuality', v)}
            columns={2}
            allowClear
          />
          {form.sleepQuality === 'other' && (
            <TextField
              label="其他睡眠狀況，請補充"
              value={form.sleepQualityOther}
              onChange={(v) => set('sleepQualityOther', v)}
              error={errors.sleepQualityOther}
            />
          )}
        </>
      )}

      {/* ── 量體溫 ── */}
      {type === 'temp' && (
        <>
          <NumberField
            label="體溫"
            value={form.tempCelsius}
            onChange={(v) => set('tempCelsius', v)}
            unit="°C"
            decimal
            placeholder="例如 36.7"
            error={errors.tempCelsius}
            hint="請填寫 30 到 45 度之間的數值。"
          />
          {tempInfo && (
            <div className={`notice ${tempInfo.level === 'high' ? 'notice-warn' : tempInfo.level === 'mild' ? 'notice-info' : 'notice-ok'}`}>
              <span className="n-icon" aria-hidden="true">
                {tempInfo.level === 'high' ? '🌡️' : tempInfo.level === 'mild' ? '🤔' : '✅'}
              </span>
              <span>
                目前狀態：{tempInfo.label}
                {tempInfo.level === 'high' && (
                  <>
                    <br />
                    {TEMP_ALERT_TEXT}
                  </>
                )}
                <br />
                <span style={{ fontWeight: 600 }}>這只是一般照護提醒，不能取代醫療專業意見。</span>
              </span>
            </div>
          )}
          <ChoiceField
            label="測量方式"
            options={TEMP_METHOD}
            value={form.tempMethod}
            onChange={(v) => v && set('tempMethod', v)}
            columns={2}
          />
          {form.tempMethod === 'other' && (
            <TextField
              label="其他測量方式，請補充"
              value={form.tempMethodOther}
              onChange={(v) => set('tempMethodOther', v)}
              error={errors.tempMethodOther}
            />
          )}
          <YesNoField
            label="是否已再次測量"
            value={form.tempRechecked}
            onChange={(v) => set('tempRechecked', v)}
            yesText="已再量一次"
            noText="還沒"
            yesIcon="🔁"
            noIcon="⬜"
          />
          <YesNoField
            label="是否已通知家長"
            value={form.tempNotified}
            onChange={(v) => set('tempNotified', v)}
            yesText="已通知"
            noText="還沒通知"
            yesIcon="📣"
            noIcon="⬜"
          />
        </>
      )}

      {/* ── 吃藥 ── */}
      {type === 'med' && (
        <>
          <Notice kind="plain" icon="💊">
            這裡只是記錄家長交代的用藥，App 不會提供任何用藥建議。
          </Notice>
          <TextField
            label="藥品名稱"
            value={form.medName}
            onChange={(v) => set('medName', v)}
            placeholder="請照家長寫的名稱填寫"
            maxLength={60}
          />
          <ChoiceField
            label="藥品形式"
            options={MED_FORM}
            value={form.medForm}
            onChange={(v) => v && set('medForm', v)}
            columns={3}
          />
          {form.medForm === 'other' && (
            <TextField
              label="其他形式，請補充"
              value={form.medFormOther}
              onChange={(v) => set('medFormOther', v)}
              error={errors.medFormOther}
            />
          )}
          <TextField
            label="劑量"
            value={form.medDose}
            onChange={(v) => set('medDose', v)}
            placeholder="例如：5 ml、一包"
            maxLength={40}
          />
          <div className="field">
            {form.medScheduledAt == null ? (
              <>
                <span className="field-label">
                  預定服藥時間<span className="optional">選填</span>
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => set('medScheduledAt', form.at)}
                >
                  ➕ 填寫預定時間
                </button>
              </>
            ) : (
              <>
                <TimeField
                  label="預定服藥時間"
                  value={form.medScheduledAt}
                  dateKey={dateKey}
                  onChange={(v) => set('medScheduledAt', v)}
                  onStep={(d) => stepTime('medScheduledAt', d)}
                  onNow={() => set('medScheduledAt', currentClockOnSelectedDate())}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => set('medScheduledAt', null)}
                >
                  不填預定時間
                </button>
              </>
            )}
            <div className="hint-text">
              選「已服用」時，上方時間是實際服藥時間；選「尚未服用」時，報告會優先顯示預定時間。
            </div>
          </div>
          <YesNoField
            label="是否已服用"
            value={form.medTaken}
            onChange={(v) => set('medTaken', v)}
            yesText="已服用"
            noText="尚未服用"
            yesIcon="✅"
            noIcon="⏳"
          />
          <TextField
            label="餵藥後狀況"
            optional
            value={form.medAfter}
            onChange={(v) => set('medAfter', v)}
            placeholder="例如：沒有不舒服"
            maxLength={60}
          />
        </>
      )}

      {/* ── 情緒 ── */}
      {type === 'mood' && (
        <>
          <MultiChoiceField
            label="情緒狀況"
            options={MOOD}
            values={form.moods}
            onChange={(v) => set('moods', v)}
            columns={3}
            error={errors.moods}
          />
          {showOtherInput(form.moods, 'other') && (
            <TextField
              label="其他情緒，請補充"
              value={form.moodOther}
              onChange={(v) => set('moodOther', v)}
              error={errors.moodOther}
            />
          )}
        </>
      )}

      {/* ── 健康狀況 ── */}
      {type === 'health' && (
        <>
          <Notice kind="plain" icon="🩺">
            這裡是托育期間的觀察紀錄，不是疾病診斷。身體不適請由家長帶去看醫師。
          </Notice>
          <MultiChoiceField
            label="健康狀況"
            options={HEALTH}
            values={form.healthConditions}
            onChange={setHealthConditions}
            columns={2}
            error={errors.healthConditions}
          />
          {showOtherInput(form.healthConditions, 'other') && (
            <TextField
              label="其他狀況，請補充"
              value={form.healthConditionOther}
              onChange={(v) => set('healthConditionOther', v)}
              error={errors.healthConditionOther}
            />
          )}
          {form.healthConditions.some((c) => c !== 'good') && (
            <>
              <NumberField
                label="次數"
                optional
                value={form.healthTimes}
                onChange={(v) => set('healthTimes', v)}
                unit="次"
                quickValues={[1, 2, 3, 4, 5]}
                error={errors.healthTimes}
              />
              <ChoiceField
                label="程度"
                optional
                options={SEVERITY}
                value={form.healthSeverity}
                onChange={(v) => set('healthSeverity', v)}
                columns={3}
                allowClear
              />
              <TextField
                label="處理方式"
                optional
                value={form.healthHandling}
                onChange={(v) => set('healthHandling', v)}
                placeholder="例如：多喝水、先休息"
                maxLength={60}
              />
              <YesNoField
                label="是否已通知家長"
                value={form.healthNotified}
                onChange={(v) => set('healthNotified', v)}
                yesText="已通知"
                noText="還沒通知"
                yesIcon="📣"
                noIcon="⬜"
              />
            </>
          )}
        </>
      )}

      {/* ── 洗澡 ── */}
      {type === 'bath' && <Notice kind="ok">已自動帶入時間，直接按下面的「儲存」就好。</Notice>}

      {/* ── 其他紀錄 ── */}
      {type === 'other' && (
        <TextField
          label="紀錄內容"
          value={form.otherContent}
          onChange={(v) => set('otherContent', v)}
          placeholder="想記下來的事情"
          maxLength={200}
          error={errors.otherContent}
        />
      )}

      <NoteField value={form.note} onChange={(v) => set('note', v)} />
    </Sheet>
  )
}

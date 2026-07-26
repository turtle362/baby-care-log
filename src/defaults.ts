import type { Settings } from './types'

/** 新安裝與備份還原共用的安全預設值。 */
export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  fontScale: 'normal',
  tempMildThreshold: 37.5,
  tempAlertThreshold: 38,
  periods: {
    morningStart: '05:00',
    noonStart: '11:00',
    eveningStart: '17:00',
    nightStart: '21:00',
  },
  pinEnabled: false,
  demoLoaded: false,
  updatedAt: 0,
}

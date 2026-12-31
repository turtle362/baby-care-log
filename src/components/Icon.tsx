import type { RecordType } from '../types'

type IconName = RecordType | 'wake' | 'today' | 'history' | 'baby' | 'settings' | 'share'

const paths: Record<IconName, string> = {
  arrive: 'M3 11 12 3l9 8 M5 10v10h14V10 M12 20v-6h3v6',
  milk: 'M9 6V4a3 3 0 0 1 6 0v2 M6 6h12v3H6z M7 9v10q0 3 3 3h4q3 0 3-3V9 M7 13h4 M7 17h3',
  meal: 'M2 12h20c0 11-20 11-20 0Z M8 21h8 M10 10 20 3 M14 11l8-4',
  pee: 'M12 2C9 7 5 10 5 15a7 7 0 1 0 14 0c0-5-4-8-7-13Z M8.5 15q0 2 2 3',
  poop: 'M6 14c-3-2-1-6 2-6 0-2 4-2 2-6 5 1 6 4 6 6 3 0 5 4 2 6 5 0 5 7 0 7H6c-5 0-5-7 0-7Z M6 14h3 M8 8h3 M15 14h3',
  diaper: 'M2 5h20v5q0 10-10 10T2 10Z M2 9h4 M18 9h4 M3 12q6 0 6 7 M21 12q-6 0-6 7',
  water: 'M4 3h16l-2 18H6Z M5 11c6-4 8 4 14 0',
  sleep: 'M19 16A9 9 0 0 1 8 4a9 9 0 1 0 11 12Z M14 4h6l-6 6h6',
  wake: 'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1 1 M18 18l1 1 M5 19l1-1 M18 6l1-1',
  temp: 'M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0Z M12 10v7 M12 16v2 M18 5h2 M18 9h2',
  med: 'M4 12 12 4a5.66 5.66 0 0 1 8 8l-8 8a5.66 5.66 0 0 1-8-8Z M8 8l8 8',
  mood: 'M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0 M8.5 10v1 M15.5 10v1 M9 15q3 3 6 0',
  health: 'M12 21Q2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3q0 6-10 13Z M9 11h6 M12 8v6',
  bath: 'M2 12h20 M3 12q0 7 5 7h8q5 0 5-7 M5 12V5q0-5 5-1l1 1 M9 7l4-4 M7 19l-1 2 M17 19l1 2',
  leave: 'M3 11l3-6h12l3 6v7H3Z M3 11h18 M6 14.5h2 M16 14.5h2 M5 18v2 M19 18v2',
  other: 'M5 3h14v18H5Z M9 8h6 M9 12h6 M9 16h3',
  today: 'M4 5h16v16H4Z M8 3v4 M16 3v4 M4 10h16 M9 15l2 2 4-4',
  history: 'M3 10a9 9 0 1 1 1 7 M3 4v6h6 M12 7v6l3 2',
  baby: 'M4 10a8.2 8.2 0 0 1 16 0q4 2 0 5a8.5 8.5 0 0 1-16 0q-4-3 0-5Z M12 4q-3 4 1 3 M9 11v1 M15 11v1 M10 16q2 2 4 0',
  settings: 'M3 7h4 M13 7h8 M3 17h8 M17 17h4 M7 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M11 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  share: 'M12 15V2 M7 7l5-5 5 5 M4 11v10h16V11',
}

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}

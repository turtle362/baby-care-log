// 用開發相依套件 Vite 載入同一份 TypeScript，不需額外安裝測試框架。
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})

try {
  const load = name => server.ssrLoadModule('/src/' + name + '.ts')
  const { DEFAULT_SETTINGS: settings } = await load('defaults')
  const { dateKeyOf, epochFrom, formatAge } = await load('lib/datetime')
  const { consumedMilk, activeSleep, sleepInterval } = await load('lib/care')
  const { buildReport } = await load('lib/report')
  const { hasDayMetaContent } = await load('lib/summary')
  const { recordsToCsv } = await load('lib/csv')
  const { parseBackup, daysSinceBackup } = await load('lib/backup')

  const day = '2026-12-31'
  const now = epochFrom(day, 18, 0)
  const midnight = epochFrom('2027-01-01', 0, 0)
  const baby = { id: 'baby', nickname: '測試', createdAt: now, updatedAt: now }
  const record = (type, at, data) => ({
    id: type + at, babyId: baby.id, type, at, data, dateKey: dateKeyOf(at), createdAt: now, updatedAt: now,
  })
  const report = (records, time = now) => buildReport({
    baby, dateKey: day, records, meta: null, settings, now: time,
    supplies: [{ babyId: baby.id, status: 'pending', item: 'other', itemOther: '測試用品' }],
  })

  assert.equal(formatAge('2023-07-06', now), '3歲5個月25天')
  assert.equal(formatAge('2024-02-29', epochFrom('2025-02-28', 0, 0)), '1歲0個月0天')
  assert.equal(formatAge('2026-02-30', now), null)
  assert.equal(daysSinceBackup(midnight - 1000, midnight), 1)
  assert.equal(hasDayMetaContent({ note: '   ', weatherOther: '已刪除' }), false)
  assert.equal(hasDayMetaContent({ weather: 'sunny' }), true)

  const milk = { kind: 'formula', ml: 150, finished: false }
  assert.equal(consumedMilk({ ...milk, finished: true }), 150)
  assert.equal(consumedMilk({ ...milk, leftMl: 150 }), 0)
  assert.equal(consumedMilk(milk), null)
  const partial = record('milk', now - 60000, { ...milk, leftMl: 30 })
  const unknown = record('milk', now, milk)
  assert.match(report([unknown]).text, /實喝量未記錄/)
  const mixed = report([partial, unknown])
  assert.equal(mixed.summary.milkTotalMl, 120)
  assert.match(mixed.text, /已知 120 ml，另有 1 次實喝量不明/)
  assert.match(mixed.text, /請家長補充：測試用品/)
  const history = report([partial], midnight)
  assert.match(history.title, /2026年12月31日/)
  assert.doesNotMatch(history.text, /今日|測試用品/)
  assert.match(history.text, /實喝 120 ml/)

  const startAt = midnight - 600000
  const nap = record('sleep', startAt, { startAt })
  const endAt = midnight + 3600000
  assert.equal(activeSleep([nap], '2027-01-01', endAt), nap)
  assert.equal(activeSleep([nap], '2027-01-02', endAt + 86400000), undefined)
  assert.equal(activeSleep([nap, record('arrive', midnight, {})], '2027-01-01', endAt), undefined)
  assert.match(report([nap], endAt).text, /尚未記錄起床時間/)
  assert.equal(sleepInterval({ startAt, endAt }), '23:50～隔天 01:00')
  assert.equal(report([record('sleep', startAt, { startAt, endAt })], endAt).summary.sleepTotalMs, 4200000)

  const csv = recordsToCsv([{ ...partial, note: '=1+1' }, nap], [baby], [], settings)
  assert.equal(csv.charCodeAt(0), 0xfeff)
  assert.match(csv, /實喝 120 ml/)
  assert.match(csv, /尚未記錄起床時間/)
  assert.match(csv, /'=1\+1/)
  const backup = { app: 'baby-care-log', version: 1, exportedAt: now, babies: [baby],
    records: [partial, nap], dayMetas: [], supplies: [], settings: { pinEnabled: true, pinHash: 'test', lastMilkMl: 150 } }
  const parse = (overrides = {}) => parseBackup(JSON.stringify({ ...backup, ...overrides }))
  assert.equal(parse().recordCount, 2)
  assert.equal(parse().file.settings?.pinHash, undefined)
  assert.equal(parse().file.settings?.lastMilkMl, undefined)
  assert.throws(() => parse({ babies: [], records: [] }))
  assert.throws(() => parse({ exportedAt: 1e30 }))
  assert.throws(() => parse({ records: [{ ...nap, at: now }] }))
  assert.throws(() => parse({ records: [partial, partial] }))
  assert.throws(() => parse({ records: [{ ...nap, data: { startAt, endAt: 1e30 } }] }))
  console.log('通過：年齡與日期、喝奶統計、歷史報告、跨夜睡眠、CSV、備份驗證')
} finally {
  await server.close()
}

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { measureFile, measurementResult, parseEbur128 } from '../src/main/loudness'

const frame =
  '[Parsed_ebur128_0 @ 000001789820aac0] t: 4.899977   TARGET:-23 LUFS    M: -22.7 S: -22.7     I: -31.5 LUFS       LRA:   0.0 LU  FTPK: -19.0 dBFS  TPK: -19.0 dBFS'

function summary(lufs: string, peak: string): string {
  return `[Parsed_ebur128_0 @ 000001789820aac0] Summary:

  Integrated loudness:
    I:         ${lufs} LUFS
    Threshold: -20.1 LUFS

  Loudness range:
    LRA:         6.2 LU
    Threshold: -30.0 LUFS
    LRA low:   -14.3 LUFS
    LRA high:   -8.1 LUFS

  True peak:
    Peak:       ${peak} dBFS
[out#0/null @ 0000017898143180] video:0KiB audio:431KiB subtitle:0KiB
size=N/A time=00:00:05.00 bitrate=N/A speed= 379x elapsed=0:00:00.01
`
}

test('parseEbur128 reads the summary', () => {
  assert.deepEqual(parseEbur128(summary('-9.8', '0.3')), { lufs: -9.8, peak: 0.3 })
})

test('parseEbur128 ignores per-frame values before the summary', () => {
  const output = `${`${frame}\n`.repeat(200)}${summary('-22.7', '-19.0')}`
  assert.deepEqual(parseEbur128(output), { lufs: -22.7, peak: -19 })
})

test('parseEbur128 accepts Windows line endings', () => {
  assert.deepEqual(parseEbur128(summary('-9.8', '0.3').replaceAll('\n', '\r\n')), { lufs: -9.8, peak: 0.3 })
})

test('parseEbur128 marks silence as failed', () => {
  assert.deepEqual(parseEbur128(summary('-inf', '-inf')), { failed: true })
  assert.deepEqual(parseEbur128(summary('-70.0', '-inf')), { failed: true })
  assert.deepEqual(parseEbur128(summary('-70.0', '-68.2')), { failed: true })
})

test('parseEbur128 marks unusable output as failed', () => {
  assert.deepEqual(parseEbur128(''), { failed: true })
  assert.deepEqual(parseEbur128(`${frame}\n${frame}\n`), { failed: true })
  assert.deepEqual(parseEbur128(summary('nan', '0.3')), { failed: true })
})

test('measureFile rejects when ffmpeg cannot be spawned', async () => {
  await assert.rejects(measureFile('shockwave-no-such-ffmpeg', 'song.mp3'))
})

test('measureFile resolves failed when the process exits with an error', async () => {
  assert.deepEqual(await measureFile(process.execPath, 'song.mp3'), { failed: true })
})

test('measureFile does not spawn anything once aborted', async () => {
  const controller = new AbortController()
  controller.abort()
  assert.equal(await measureFile('shockwave-no-such-ffmpeg', 'song.mp3', controller.signal), null)
})

test('measureFile gives no result when aborted while running', async () => {
  const controller = new AbortController()
  const result = measureFile(process.execPath, 'song.mp3', controller.signal)
  controller.abort()
  assert.equal(await result, null)
})

test('measurementResult tells a terminated ffmpeg from one that could not decode', () => {
  assert.deepEqual(measurementResult(0, summary('-9.8', '0.3')), { lufs: -9.8, peak: 0.3 })
  assert.deepEqual(measurementResult(3199971767, 'Invalid data found when processing input'), { failed: true })
  assert.deepEqual(measurementResult(4294967274, 'Invalid argument'), { failed: true })
  assert.equal(measurementResult(null, frame), null)
  assert.equal(measurementResult(1, frame), null)
  assert.equal(measurementResult(4294967295, frame), null)
})

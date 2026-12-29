import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createClock } from '../src/renderer/src/playback/clock'

test('a clock starts at zero and returns the last time set', () => {
  const clock = createClock()
  assert.equal(clock.get(), 0)
  clock.set(12.5)
  assert.equal(clock.get(), 12.5)
})

test('subscribers hear changes until they unsubscribe', () => {
  const clock = createClock()
  const heard: number[] = []
  const stop = clock.subscribe(() => heard.push(clock.get()))
  clock.set(1)
  clock.set(1)
  clock.set(2)
  stop()
  clock.set(3)
  assert.deepEqual(heard, [1, 2])
})

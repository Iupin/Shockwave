import { build } from 'esbuild'
import { createServer, connect } from 'net'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const entry = process.argv[2] ? resolve(process.argv[2]) : resolve(root, 'src/main/sync-reader.ts')
const TIMEOUT = 2000

const bundled = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent' })
const { attachReader } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`)

function frame(payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  const header = Buffer.alloc(4)
  header.writeUInt32BE(body.length, 0)
  return Buffer.concat([header, body])
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

async function withConnection(serve, run) {
  const server = createServer((peer) => {
    peer.setNoDelay(true)
    peer.on('error', () => {})
    peer.once('data', () => serve(peer))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const socket = connect(server.address().port, '127.0.0.1')
  socket.setNoDelay(true)
  try {
    await new Promise((done, fail) => {
      socket.once('connect', done)
      socket.once('error', fail)
    })
    const reader = attachReader(socket)
    socket.write('x')
    let timer
    const timeout = new Promise((_, fail) => {
      timer = setTimeout(() => fail(new Error(`timed out after ${TIMEOUT} ms (hang)`)), TIMEOUT)
    })
    try {
      return await Promise.race([run(reader, socket), timeout])
    } finally {
      clearTimeout(timer)
    }
  } finally {
    socket.destroy()
    server.close()
  }
}

const accept = { v: 1, type: 'accept', update: false, files: [{ kind: 'audio', name: 'a.flac', size: 1234 }] }

function expectAccept(reply) {
  if (reply.type !== 'accept' || reply.files?.[0]?.name !== 'a.flac') throw new Error(`wrong reply ${JSON.stringify(reply)}`)
}

async function expectReject(promise, message) {
  try {
    await promise
  } catch (error) {
    if (error.message !== message) throw new Error(`rejected with "${error.message}", expected "${message}"`)
    return
  }
  throw new Error('resolved, expected a rejection')
}

const cases = [
  [
    'a) prefix and body in one write',
    (peer) => peer.write(frame(accept)),
    async (reader) => expectAccept(await reader.readJson())
  ],
  [
    'b) prefix, then body 50 ms later',
    async (peer) => {
      const bytes = frame(accept)
      peer.write(bytes.subarray(0, 4))
      await wait(50)
      peer.write(bytes.subarray(4))
    },
    async (reader) => expectAccept(await reader.readJson())
  ],
  [
    'c) body dribbled 3 bytes at a time',
    async (peer) => {
      const bytes = frame(accept)
      for (let offset = 0; offset < bytes.length; offset += 3) {
        peer.write(bytes.subarray(offset, offset + 3))
        await wait(5)
      }
    },
    async (reader) => expectAccept(await reader.readJson())
  ],
  [
    'd) two messages in one write',
    (peer) => peer.write(Buffer.concat([frame(accept), frame({ v: 1, type: 'installed' })])),
    async (reader) => {
      expectAccept(await reader.readJson())
      const second = await reader.readJson()
      if (second.type !== 'installed') throw new Error(`wrong second reply ${JSON.stringify(second)}`)
    }
  ],
  [
    'e) server closes mid-message',
    (peer) => {
      const bytes = frame(accept)
      peer.end(bytes.subarray(0, bytes.length - 5))
    },
    (reader) => expectReject(reader.readJson(), 'Aftershock closed the connection')
  ],
  [
    'f) read requested after the connection closed',
    (peer) => peer.end(),
    async (reader, socket) => {
      await new Promise((done) => (socket.destroyed ? done() : socket.once('close', done)))
      await expectReject(reader.readJson(), 'Aftershock closed the connection')
    }
  ],
  [
    'g) oversized length prefix',
    (peer) => {
      const header = Buffer.alloc(4)
      header.writeUInt32BE(64 * 1024 * 1024, 0)
      peer.write(header)
    },
    (reader) => expectReject(reader.readJson(), 'Unexpected reply from Aftershock')
  ]
]

let failed = 0
console.log(`Testing ${entry}`)
for (const [name, serve, run] of cases) {
  try {
    await withConnection(serve, run)
    console.log(`  ok    ${name}`)
  } catch (error) {
    failed += 1
    console.log(`  FAIL  ${name}: ${error.message}`)
  }
}
console.log(failed ? `${failed} of ${cases.length} failed` : `all ${cases.length} passed`)
process.exit(failed ? 1 : 0)

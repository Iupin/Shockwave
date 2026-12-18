import { Socket } from 'net'

const MAX_MESSAGE = 32 * 1024 * 1024

export interface SocketReader {
  readExact(size: number): Promise<Buffer>
  readJson(): Promise<Record<string, unknown>>
}

interface PendingRead {
  size: number
  resolve: (bytes: Buffer) => void
  reject: (error: Error) => void
}

export function attachReader(socket: Socket): SocketReader {
  let buffered: Buffer = Buffer.alloc(0)
  let failure: Error | null = socket.destroyed ? new Error('Aftershock closed the connection') : null
  const pending: PendingRead[] = []

  const settle = (): void => {
    while (pending.length > 0) {
      const next = pending[0]
      if (buffered.length >= next.size) {
        pending.shift()
        const bytes = buffered.subarray(0, next.size)
        buffered = buffered.subarray(next.size)
        next.resolve(bytes)
      } else if (failure) {
        pending.shift()
        next.reject(failure)
      } else {
        return
      }
    }
  }
  const ended = (): void => {
    failure ??= new Error('Aftershock closed the connection')
    settle()
  }

  socket.on('data', (chunk: Buffer) => {
    buffered = buffered.length > 0 ? Buffer.concat([buffered, chunk]) : chunk
    settle()
  })
  socket.on('error', (error: Error) => {
    failure ??= error
    settle()
  })
  socket.on('end', ended)
  socket.on('close', ended)

  const readExact = (size: number): Promise<Buffer> =>
    new Promise((resolve, reject) => {
      pending.push({ size, resolve, reject })
      settle()
    })

  const readJson = async (): Promise<Record<string, unknown>> => {
    const length = (await readExact(4)).readUInt32BE(0)
    if (length <= 0 || length > MAX_MESSAGE) throw new Error('Unexpected reply from Aftershock')
    const data: unknown = JSON.parse((await readExact(length)).toString('utf8'))
    if (!data || typeof data !== 'object') throw new Error('Unexpected reply from Aftershock')
    return data as Record<string, unknown>
  }

  return { readExact, readJson }
}

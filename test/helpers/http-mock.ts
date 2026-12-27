import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

export interface MockRequest {
  method: string
  url: string
  headers: IncomingMessage['headers']
  body: string
}

export interface MockResponse {
  status?: number
  body: string
  contentType?: string
}

/** A local HTTP server that records every request and answers through `handler`. */
export async function startMock(handler: (req: MockRequest) => MockResponse | Promise<MockResponse>) {
  const requests: MockRequest[] = []
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', async () => {
      const r: MockRequest = { method: req.method ?? '', url: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks).toString('utf8') }
      requests.push(r)
      const out = await handler(r)
      res.writeHead(out.status ?? 200, { 'content-type': out.contentType ?? 'text/plain' })
      res.end(out.body)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return { url, requests, close: () => new Promise<void>((resolve) => server.close(() => resolve())) }
}

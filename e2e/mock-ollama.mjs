import { createServer } from 'node:http'

const brief = {
  summary: 'Mock briefing from a fake local model.',
  bottleneck: 'Exam preparation',
  notices: [{ kind: 'SYSTEM NOTICE', text: 'Mock notice from the local model.', action: 'Do one revision block.' }],
  proposals: [{
    category: 'main', title: 'Mock past paper under time', narrative: '', objective: 'Do one past paper in 60 minutes.', attr: 'INT', secondaryAttr: null,
    difficulty: 'C', estMinutes: 60, mandatory: false, criteria: ['Timed', 'Marked'], evidenceRequired: 'self', contributesTo: 'Campaign I', reason: 'Mock reason.',
  }],
  unverified: [],
}

export function startMockOllama(port = 11499, origin = '*') {
  const server = createServer((req, res) => {
    res.setHeader('access-control-allow-origin', origin)
    res.setHeader('access-control-allow-headers', 'content-type')
    res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS')
    if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end() }
    res.setHeader('content-type', 'application/json')
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'gemma4:26b-a4b-it-qat' }] }))
    let b = ''
    req.on('data', (c) => (b += c))
    req.on('end', () => res.end(JSON.stringify({ message: { content: JSON.stringify(brief) } })))
  })
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r(server)))
}

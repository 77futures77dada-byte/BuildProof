// Local HTTPS in front of the fixture preview, so links the app builds from
// location.origin read like the real site. Chrome maps the site's host to this
// proxy only for the recording (--host-resolver-rules); nothing leaves the machine.
//   node capture/https-proxy.mjs <key.pem> <cert.pem> [listen=4443] [target=4340]
import https from 'node:https'
import http from 'node:http'
import { readFileSync } from 'node:fs'

const [key, cert, listen = '4443', target = '4340'] = process.argv.slice(2)
https.createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
  const up = http.request({ host: 'localhost', port: +target, path: req.url, method: req.method, headers: { ...req.headers, host: `localhost:${target}` } }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers)
    r.pipe(res)
  })
  up.on('error', () => { res.writeHead(502); res.end() })
  req.pipe(up)
}).listen(+listen, () => console.log(`https proxy :${listen} -> :${target}`))

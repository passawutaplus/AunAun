/** The marketplace's server on this computer, beside `vite preview` or `npm run dev`. Usage: node market/local.mjs [port] [address to pass everything else to] */
import http from "node:http";
import handler from "../api/market.js";

const [port = "8788", site = "http://127.0.0.1:4179"] = process.argv.slice(2);
http.createServer(async (req, res) => {
  if (!/^\/api\/market($|\?)/.test(req.url)) {
    const to = http.request(new URL(req.url, site), { method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    to.on("error", () => res.writeHead(502).end());
    return req.pipe(to);
  }
  let body = "";
  for await (const part of req) body += part;
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (data) => res.setHeader("Content-Type", "application/json").end(JSON.stringify(data));
  await handler(Object.assign(req, { body: body ? JSON.parse(body) : {} }), res);
}).listen(Number(port), "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));

import { createReadStream } from "node:fs"
import { readFile, stat, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { promisify } from "node:util"
import { brotliCompress, constants, gzip } from "node:zlib"
import type { Plugin } from "vite"

const compressBr = promisify(brotliCompress)
const compressGzip = promisify(gzip)
const hashedAsset = /^\/assets\/[\w.-]+-[\w-]{8}\.(js|css|woff2)$/
const types = { js: "text/javascript", css: "text/css", html: "text/html" }

function preferredEncoding(header = "") {
  const weights = new Map(header.toLowerCase().split(",").map((entry) => {
    const [name, quality = "1"] = entry.trim().split(/\s*;\s*q\s*=\s*/)
    return [name, Number(quality)]
  }))
  const quality = (name: string) => weights.get(name) ?? weights.get("*") ?? 0
  return ["br", "gzip"].filter((name) => quality(name) > 0)
    .sort((a, b) => quality(b) - quality(a))[0]
}

export function demoAssets(): Plugin {
  return {
    name: "demo-assets",
    async writeBundle({ dir }, bundle) {
      if (!dir) return
      // Limit concurrent compression to one asset at a time.
      for (const name of Object.keys(bundle)) {
        if (!/\.(js|css|html)$/.test(name)) continue
        const path = resolve(dir, name)
        const data = await readFile(path)
        if (data.length < 1024) continue
        const writeCompressed = async (suffix: string, compressed: Promise<Buffer>) => {
          const bytes = await compressed
          if (bytes.length < data.length) await writeFile(path + suffix, bytes)
        }
        await Promise.all([
          writeCompressed(".br", compressBr(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } })),
          writeCompressed(".gz", compressGzip(data, { level: 9 })),
        ])
      }
    },
    configurePreviewServer(server) {
      const dir = resolve(server.config.root, server.config.build.outDir)
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next()
        const url = req.url?.split("?")[0] ?? ""
        const html = url === "/" || url === "/index.html"
        const ext = html ? "html" : hashedAsset.exec(url)?.[1]
        if (!ext) return next()
        res.setHeader("Cache-Control", html ? "no-cache" : "public, max-age=31536000, immutable")
        if (ext === "woff2" || req.headers.range) return next()
        res.setHeader("Vary", "Accept-Encoding")
        const encoding = preferredEncoding(req.headers["accept-encoding"])
        if (!encoding) return next()
        const file = resolve(dir, html ? "index.html" : url.slice(1)) + (encoding === "br" ? ".br" : ".gz")
        const info = await stat(file).catch(() => null)
        if (!info?.isFile()) return next()
        res.setHeader("Content-Type", types[ext as keyof typeof types] + "; charset=utf-8")
        res.setHeader("Content-Encoding", encoding)
        res.setHeader("Content-Length", info.size)
        if (req.method === "HEAD") return res.end()
        createReadStream(file).on("error", next).pipe(res)
      })
    },
  }
}

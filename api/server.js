const http = require("http");

const server = http.createServer(async (req, res) => {
  const host = req.headers.host;
  const origin = `https://${host}`;
  const reqUrl = new URL(req.url, origin);

  // 1. トップ画面（超軽量入力フォーム）
  if (!reqUrl.searchParams.has("url") && !reqUrl.pathname.startsWith("/p/")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
      <h3>Web Proxy</h3>
      <form onsubmit="event.preventDefault();const u=document.getElementById('u').value.trim();if(u)location.href='/?url='+encodeURIComponent(u.startsWith('http')?u:'https://'+u)">
        <input id="u" type="text" placeholder="https://example.com" style="width:70%">
        <button>Go</button>
      </form>`);
  }

  // 2. URL取得
  let target = reqUrl.searchParams.get("url");
  if (!target && reqUrl.pathname.startsWith("/p/")) {
    target = decodeURIComponent(reqUrl.pathname.slice(3)) + reqUrl.search;
  }
  if (!target) {
    res.writeHead(400);
    return res.end("No URL");
  }

  try {
    const response = await fetch(target, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
      },
      redirect: "follow",
    });

    const finalUrl = response.url || target;
    const type = response.headers.get("content-type") || "application/octet-stream";

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", type);

    if (!type.includes("text/html")) {
      const buffer = Buffer.from(await response.arrayBuffer());
      res.writeHead(response.status);
      return res.end(buffer);
    }

    let html = await response.text();
    const toProxy = (raw) => {
      if (!raw || raw.startsWith("data:") || raw.startsWith("javascript:") || raw.startsWith("#")) return raw;
      try {
        return `${origin}/p/${encodeURIComponent(new URL(raw, finalUrl).href)}`;
      } catch {
        return raw;
      }
    };

    html = html.replace(/\b(href|action)\s*=\s*(["'])([^"']+)\2/gi, (_, a, q, v) => {
      if (v.match(/\.css(\?|$)/i)) return `${a}=${q}${new URL(v, finalUrl).href}${q}`;
      return `${a}=${q}${toProxy(v)}${q}`;
    });

    html = `<base href="${finalUrl}">` + html;
    res.writeHead(response.status);
    return res.end(html);
  } catch (e) {
    res.writeHead(500);
    return res.end("Error: " + e.message);
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("Proxy running on port", PORT));

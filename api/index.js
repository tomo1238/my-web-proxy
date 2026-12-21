export default async (req) => {
  const reqUrl = new URL(req.url);
  const origin = reqUrl.origin;

  if (!reqUrl.searchParams.has("url") && !reqUrl.pathname.startsWith("/p/")) {
    return new Response(
      `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
      <h3>Web Proxy</h3>
      <form onsubmit="event.preventDefault();const u=document.getElementById('u').value.trim();if(u)location.href='/?url='+encodeURIComponent(u.startsWith('http')?u:'https://'+u)">
        <input id="u" type="text" placeholder="https://example.com" style="width:70%">
        <button>Go</button>
      </form>`,
      { headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  let target = reqUrl.searchParams.get("url");
  if (!target && reqUrl.pathname.startsWith("/p/")) {
    target = decodeURIComponent(reqUrl.pathname.slice(3)) + reqUrl.search;
  }
  if (!target) return new Response("No URL", { status: 400 });

  try {
    const res = await fetch(target, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
      },
      redirect: "follow",
    });

    const finalUrl = res.url || target;
    const headers = new Headers(res.headers);
    headers.set("Access-Control-Allow-Origin", "*");
    headers.delete("Content-Security-Policy");
    headers.delete("X-Frame-Options");
    headers.delete("Content-Encoding");

    const type = headers.get("Content-Type") || "";

    if (!type.includes("text/html")) {
      return new Response(res.body, { status: res.status, headers });
    }

    let html = await res.text();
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
    return new Response(html, { status: res.status, headers });
  } catch (e) {
    return new Response("Error: " + e.message, { status: 500 });
  }
};

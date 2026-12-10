// Dev-only proxy: hold the fixture's document load until its async assertions
// finish. Impeccable can then capture the settled real app without a driver API.
import http from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
const pending = new Map();
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1:5174");
  if (url.pathname === "/__fixture_assets" && process.env.MCGUIDE_FIXTURE_JAR) {
    response.writeHead(200, { "content-type": "application/zip" });
    response.end(await readFile(process.env.MCGUIDE_FIXTURE_JAR));
    return;
  }
  if (url.pathname === "/__fixture_done") {
    if (request.method === "POST") {
      let body = "";
      for await (const chunk of request) body += chunk;
      if (body && body.length < 20000) console.log("Fixture evidence:", body);
    }
    pending.get(url.searchParams.get("token"))?.();
    response.writeHead(200).end("ok");
    return;
  }
  try {
    const upstream = await fetch(`http://127.0.0.1:5173${request.url}`);
    const headers = Object.fromEntries(upstream.headers);
    delete headers["content-length"];
    delete headers["content-encoding"];
    if (
      [
        "reader-regressions.html",
        "draft-tabs.html",
        "slice-inspection.html",
        "slice-colors.html",
        "slice-recovery.html",
      ].some((name) => url.pathname.endsWith(name)) &&
      headers["content-type"]?.includes("text/html")
    ) {
      const token = randomUUID();
      const html = (await upstream.text())
        .replace(/<script type="module"/g, '<script type="module" async')
        .replace(
          "<body>",
          `<body><script>window.__fixtureToken=${JSON.stringify(token)}</script>`,
        );
      response.writeHead(upstream.status, headers);
      response.write(html);
      const timer = setTimeout(
        () => {
          pending.delete(token);
          response.end();
        },
        url.pathname.endsWith("slice-inspection.html") ||
          ["wire-visual", "readme-build", "readme-slices"].includes(
            url.searchParams.get("view"),
          )
          ? 60000
          : 12000,
      );
      pending.set(token, () => {
        clearTimeout(timer);
        pending.delete(token);
        response.end();
      });
    } else {
      response.writeHead(upstream.status, headers);
      response.end(Buffer.from(await upstream.arrayBuffer()));
    }
  } catch (error) {
    response.writeHead(502).end(String(error));
  }
});
server.listen(5174, "127.0.0.1", () =>
  console.log(
    "Reader fixtures: http://127.0.0.1:5174/scripts/fixtures/reader-regressions.html?view=combined",
  ),
);

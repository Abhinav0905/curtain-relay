import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Database } from "@relate/relate";
import { readQueries } from "./src/planner.js";
import { versionQuery } from "./src/relate-shared.js";

const directory = fileURLToPath(new URL("./", import.meta.url));
const store = fileURLToPath(new URL("./data/production.rl", import.meta.url));
const database = Database.open(store, { readOnly: true });
const connection = database.connect();
const metadata = { mode: "Single file", version: connection.query(versionQuery).single().version };
const statements = new Set(Object.values(readQueries));
const mediaTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

function send(response, status, type, body) {
  response.writeHead(status, { "Content-Type": type, "X-Content-Type-Options": "nosniff" });
  response.end(body);
}

function json(response, status, value) {
  send(response, status, "application/json; charset=utf-8", JSON.stringify(value));
}

async function query(request, response) {
  let body = "";
  request.setEncoding("utf8");
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > 8192) return json(response, 413, { error: "Query request is too large." });
  }

  let input;
  try {
    input = JSON.parse(body);
  } catch {
    return json(response, 400, { error: "Expected a JSON query request." });
  }
  const { statement, params = {} } = input ?? {};
  if (!statements.has(statement) || !params || typeof params !== "object" || Array.isArray(params)) {
    return json(response, 400, { error: "Choose a supported planning query with named parameters." });
  }

  try {
    return json(response, 200, connection.query(statement, params).rows);
  } catch (error) {
    return json(response, 400, { error: error.message });
  }
}

function assetPath(pathname) {
  if (pathname === "/" || pathname === "/index.html") return resolve(directory, "index.html");
  if (pathname === "/styles.css") return resolve(directory, "styles.css");
  if (!/^\/(src|assets)\/[a-z0-9_./-]+$/i.test(pathname) || pathname.includes("..")) return undefined;
  return resolve(directory, pathname.slice(1));
}

async function route(request, response) {
  const { pathname } = new URL(request.url, "http://localhost");

  if (request.method === "GET" && pathname === "/api/status") return json(response, 200, metadata);
  if (request.method === "POST" && pathname === "/api/query") return query(request, response);
  if (request.method !== "GET") return json(response, 405, { error: "Method not allowed." });
  if (pathname === "/src/relate-config.js") {
    return send(response, 200, mediaTypes[".js"], 'export const backend = "native";\n');
  }

  const file = assetPath(pathname);
  const type = file && mediaTypes[extname(file)];
  if (!type) return json(response, 404, { error: "File not found." });

  try {
    return send(response, 200, type, await readFile(file));
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") {
      return json(response, 404, { error: "File not found." });
    }
    throw error;
  }
}

const port = Number(process.env.PORT ?? 4173);
const server = createServer((request, response) => {
  route(request, response).catch(error => {
    console.error(error);
    if (!response.headersSent) json(response, 500, { error: "Application error." });
    else response.destroy();
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Curtain Relay · Relate ${metadata.version} · http://127.0.0.1:${server.address().port}`);
});

import { backend } from "./relate-config.js";

async function request(path, options) {
  const response = await fetch(new URL(`../api/${path}`, import.meta.url), options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "The graph query failed.");
  return body;
}

async function openNative() {
  const metadata = await request("status");
  return {
    ...metadata,
    query(statement, params = {}) {
      return request("query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ statement, params }),
      });
    },
  };
}

async function openWasm() {
  const worker = new Worker(new URL("./relate-worker.js", import.meta.url), { type: "module" });
  const waiting = new Map();
  let nextId = 0;
  let failure;

  worker.addEventListener("message", ({ data }) => {
    const { id, result, error } = data;
    const pending = waiting.get(id);
    if (!pending) return;
    waiting.delete(id);
    if (error) pending.reject(new Error(error));
    else pending.resolve(result);
  });
  worker.addEventListener("error", () => {
    failure = new Error("The Relate WebAssembly worker could not run.");
    for (const pending of waiting.values()) pending.reject(failure);
    waiting.clear();
  });

  function send(action, statement, params) {
    if (failure) return Promise.reject(failure);
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, action, statement, params });
    });
  }

  try {
    const metadata = await send("status");
    return {
      ...metadata,
      query: (statement, params = {}) => send("query", statement, params),
    };
  } catch (error) {
    worker.terminate();
    throw error;
  }
}

export function openRelate() {
  return backend === "native" ? openNative() : openWasm();
}

import initializeWasm, { RelateDb } from "../vendor/relate/relate.js";
import { productionStatements } from "./production.js";
import { versionQuery } from "./relate-shared.js";

let runtime;

function rows(database, statement, params = {}) {
  const envelope = JSON.parse(database.execute(statement, JSON.stringify(params)));
  if (envelope.error) throw new Error(envelope.error);
  return envelope.rows;
}

async function open() {
  await initializeWasm();
  const database = new RelateDb();
  database.begin();
  try {
    for (const { statement, params } of productionStatements) rows(database, statement, params);
    database.commit();
  } catch (error) {
    database.rollback();
    database.free();
    throw error;
  }
  return { database, mode: "In memory", version: rows(database, versionQuery)[0].version };
}

self.addEventListener("message", async ({ data }) => {
  const { id, action, statement, params } = data;
  try {
    const { database, mode, version } = await (runtime ??= open());
    const result = action === "status" ? { mode, version } : rows(database, statement, params);
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
});

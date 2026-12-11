import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Database } from "@relate/relate";
import { productionStatements } from "../src/production.js";
import { countsQuery, versionQuery } from "../src/relate-shared.js";

const directory = fileURLToPath(new URL("../data/", import.meta.url));
const filename = "production.rl";
await mkdir(directory, { recursive: true });
const temporary = await mkdtemp(join(directory, ".seed-"));
const candidate = join(temporary, filename);
const destination = join(directory, filename);

try {
  const database = Database.open(candidate);
  const connection = database.connect();
  try {
    connection.begin();
    for (const { statement, params } of productionStatements) connection.query(statement, params);
    connection.commit();
    database.checkpoint();
  } finally {
    connection.close();
    database.close();
  }

  const readback = Database.open(candidate, { readOnly: true });
  let summary;
  try {
    const reader = readback.connect();
    try {
      const version = reader.query(versionQuery).single().version;
      const { nodes, relationships } = reader.query(countsQuery).single();
      if (!nodes || !relationships) throw new Error("Seed did not produce a connected graph.");
      summary = `Saved data/${filename} with ${nodes} nodes and ${relationships} relationships (Relate ${version}).`;
    } finally {
      reader.close();
    }
  } finally {
    readback.close();
  }
  await rename(candidate, destination);
  console.log(summary);
} finally {
  await rm(temporary, { recursive: true, force: true });
}

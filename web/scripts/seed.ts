// Imports the exam content files in content/*.json. Safe to re-run: content is upserted by ref.
// Usage: node scripts/seed.ts [--dry-run] [file ...]
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { loadEnv } from "./env.mjs";
import { importContent } from "../src/lib/importer.ts";

loadEnv();
const dryRun = process.argv.includes("--dry-run");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const dir = path.join(import.meta.dirname, "..", "content");
const files = args.length ? args : fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => path.join(dir, f));

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) throw new Error("Set DIRECT_URL or DATABASE_URL");
const sql = postgres(url, { max: 1, onnotice: () => {} });

let failed = false;
for (const f of files) {
  const report = await importContent(sql, JSON.parse(fs.readFileSync(f, "utf8")), { dryRun });
  if (report.errors.length) {
    failed = true;
    console.log(`${path.basename(f)}: ${report.errors.length} problem(s)`);
    for (const e of report.errors) console.log("  -", e);
  } else {
    console.log(`${path.basename(f)}: ${report.exam} ${dryRun ? "valid" : `created ${report.created}, updated ${report.updated}, case studies ${report.caseStudies}`}`);
  }
}
await sql.end();
if (failed) process.exit(1);

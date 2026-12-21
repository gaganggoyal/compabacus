import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createClient } from "@libsql/client";
import {
  generateSQLiteDrizzleJson,
  generateSQLiteMigration,
} from "drizzle-kit/api";
import * as schema from "@/lib/db/schema";

test("both progress upgrades preserve submitted attempts and leave push with no changes", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kc-upgrade-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const previous = await generateSQLiteDrizzleJson(schema);
  delete previous.tables.attempts.columns.answer_seq;
  delete previous.tables.attempts.columns.flash_played;
  const ddl = await generateSQLiteMigration(
    await generateSQLiteDrizzleJson({}),
    previous,
  );
  for (const method of ["push", "sql"]) {
    const url = "file:" + join(dir, method + ".db");
    const push = () =>
      execFileSync("node_modules/.bin/drizzle-kit", ["push", "--verbose"], {
        encoding: "utf8",
        env: { ...process.env, DATABASE_URL: url },
      });
    const db = createClient({ url });
    try {
      for (const query of ddl) await db.execute(query);
      await db.execute(
        "INSERT INTO registrations(id,reg_no,student_name,dob,grade,parent_name,phone,city,state,pin_hash,consent_at,created_at) VALUES ('r','1','Sam','2018-01-01','C3','Dev','9000000000','Agra','UP','x',1,1)",
      );
      await db.execute(
        "INSERT INTO attempts(id,registration_id,grade,seed,paper,status,score,started_at,deadline_at) VALUES ('a','r','C3',42,'[]','submitted',95,1,2)",
      );
      if (method === "push")
        assert.doesNotMatch(push(), /DROP |DELETE FROM|data.loss/i);
      else
        await db.executeMultiple(
          readFileSync("scripts/attempt-progress.sql", "utf8"),
        );
      const result = await db.execute(
        "SELECT id,score,answer_seq,flash_played FROM attempts",
      );
      assert.deepEqual(
        result.rows.map((row) => Array.from(row)),
        [["a", 95, 0, "[]"]],
      );
      assert.equal(
        (await db.execute("PRAGMA integrity_check")).rows[0][0],
        "ok",
      );
      assert.equal(
        (await db.execute("PRAGMA foreign_key_check")).rows.length,
        0,
      );
      assert.match(push(), /No changes detected/);
    } finally {
      db.close();
    }
  }
});

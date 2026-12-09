import {
  runRetention
} from "../services/retention.js";

import {
  pool,
  closeDatabase
} from "../services/database.js";

const apply = process.argv.includes("--apply");

try {
  const result = await pool.query(`
    SELECT current_database() AS database
  `);

  if (
    result.rows[0].database !== "system_monitor"
  ) {
    throw new Error(
      "Incorrect production database"
    );
  }

  console.log("===== DATABASE RETENTION =====");
  console.log("Database: system_monitor");
  console.log(
    "Mode:",
    apply ? "ACTIVE CLEANUP" : "DRY RUN"
  );

  const output = await runRetention({
    dryRun: !apply
  });

  console.log(
    JSON.stringify(output, null, 2)
  );

  if (output.skipped) {
    console.log(
      "SKIPPED: Another maintenance job is running"
    );
  } else {
    console.log(
      "SUCCESS: Retention job completed"
    );
  }

} catch (error) {
  console.error(
    "[RETENTION ERROR]",
    error.message
  );

  process.exitCode = 1;

} finally {
  await closeDatabase();
}

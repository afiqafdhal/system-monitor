import {
  runMaintenance
} from "../services/maintenance.js";

import {
  closeDatabase
} from "../services/database.js";

try {
  console.log(
    "===== SYSTEM MONITOR DATABASE MAINTENANCE ====="
  );

  const result = await runMaintenance();

  console.log(JSON.stringify(result, null, 2));

  console.log(
    "SUCCESS: Database maintenance completed"
  );

} catch (error) {
  console.error(
    "[MAINTENANCE ERROR]",
    error.message
  );

  process.exitCode = 1;

} finally {
  await closeDatabase();
}

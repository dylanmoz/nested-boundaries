/**
 * Runs dependency-cruiser through its internal CLI module, skipping only the
 * bin wrapper's Node-version gate (it rejects odd-numbered Node releases such
 * as v25; the library itself runs fine on them). Remove this wrapper and call
 * `depcruise` directly once an even-numbered Node is in use.
 */
import executeCli from "../node_modules/dependency-cruiser/src/cli/index.mjs";

const targets = process.argv.slice(2);
const exitCode = await executeCli(targets.length > 0 ? targets : ["src"], {
  config: true,
  outputType: "err",
  outputTo: "-",
  metrics: false,
});

process.exitCode = exitCode;

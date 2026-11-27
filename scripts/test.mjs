import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
try {
  const compile = spawnSync(process.execPath, ["node_modules/typescript/bin/tsc", "-p", "tsconfig.test.json"], {stdio:"inherit"});
  if (compile.status !== 0) process.exitCode = 1;
  else {
    mkdirSync(".test-build", {recursive:true});
    writeFileSync(".test-build/package.json", '{"type":"commonjs"}');
    const tests = spawnSync(process.execPath, ["--test","tests/core.test.mjs"], {stdio:"inherit"});
    process.exitCode = tests.status ?? 1;
  }
} finally { rmSync(".test-build", {recursive:true,force:true}); }

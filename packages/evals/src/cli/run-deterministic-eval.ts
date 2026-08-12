import { readFile } from "node:fs/promises";

import { createDeterministicEvalExecutor } from "../deterministic-fixtures.js";
import { writeRegressionReportArtifacts } from "../regression-report.js";
import { runDeterministicEvalCli } from "./commands.js";

const loadJson = async (path: string | URL): Promise<unknown> =>
  JSON.parse(await readFile(path, "utf8"));

const processArguments = process.argv.slice(2);
const commandArguments =
  processArguments[0] === "--" ? processArguments.slice(1) : processArguments;

process.exitCode = await runDeterministicEvalCli(commandArguments, {
  execute: createDeterministicEvalExecutor(),
  loadDeterministicPolicy: () =>
    loadJson(new URL("../../policies/deterministic.json", import.meta.url)),
  loadJson: (path) => loadJson(path),
  writeReports: writeRegressionReportArtifacts,
  stdout: (line) => console.log(line),
  stderr: (line) => console.error(line),
});

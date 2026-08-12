import { readFile } from "node:fs/promises";

import { runCheckRegressionCli } from "./commands.js";
import { writeRegressionReportArtifacts } from "../regression-report.js";

const loadJson = async (path: string): Promise<unknown> =>
  JSON.parse(await readFile(path, "utf8"));

const processArguments = process.argv.slice(2);
const commandArguments =
  processArguments[0] === "--" ? processArguments.slice(1) : processArguments;

process.exitCode = await runCheckRegressionCli(commandArguments, {
  loadJson,
  writeReports: writeRegressionReportArtifacts,
  stdout: (line) => console.log(line),
  stderr: (line) => console.error(line),
});

import { writeModelEvalReportArtifacts } from "../regression-report.js";
import { runModelEvaluation } from "../run-model-eval.js";
import { runModelEvalCli } from "./commands.js";

const processArguments = process.argv.slice(2);
const commandArguments =
  processArguments[0] === "--" ? processArguments.slice(1) : processArguments;

process.exitCode = await runModelEvalCli(commandArguments, {
  runEvaluation: runModelEvaluation,
  writeArtifacts: writeModelEvalReportArtifacts,
  stdout: (line) => console.log(line),
  stderr: (line) => console.error(line),
});

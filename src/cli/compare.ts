import { loadNormalized, writeOutput } from "../normalize";
import { applyLabels } from "./compare-labels";
import { buildCompareReport } from "./compare-report";
import { renderCompareSummary } from "./compare-render";
import { parseCompareArgs } from "./fit-path";

export async function runCompareCli(argv: string[]): Promise<void> {
  let args;
  try {
    args = parseCompareArgs(argv);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`Error: ${msg}`);
    console.error("");
    console.error(
      "Usage: normalize-fit-file compare <fileA> <fileB> [-f json|yaml] [-o path]"
    );
    console.error(
      "Example: normalize-fit-file compare race-garmin.json race-ffp.yaml -o report.yaml"
    );
    process.exit(1);
  }

  const { labelA, labelB, format, output } = args;

  const dataA = await loadNormalized(args.fileA);
  const dataB = await loadNormalized(args.fileB);
  const report = buildCompareReport(
    dataA,
    dataB,
    { a: args.fileA, b: args.fileB },
    new Date().toISOString()
  );
  await writeOutput(output, applyLabels(report, labelA, labelB), format);
  renderCompareSummary(report, { a: labelA, b: labelB }, output);
}

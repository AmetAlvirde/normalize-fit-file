import {
  loadNormalized,
  writeOutput,
} from "../normalize";
import { applyLabels, buildCompareReport } from "./compare-report";
import { parseCompareArgs } from "./fit-path";

/**
 * Comparison report JSON uses keys derived from each input filename (basename without
 * extension). For example, `race-garmin.json` → label `race-garmin`, so field coverage
 * includes `race-garminOnly` / `race-ffpOnly`, and scalar mismatches look like
 * `{ key, race-garmin: …, race-ffp: …, reason }` instead of fixed `garmin` / `ffp` keys.
 *
 * Optional follow-up: reduce camelCase vs snake_case noise — see docs/followup-key-aliasing.md
 */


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
  const labeledReport = applyLabels(report, labelA, labelB);

  await writeOutput(output, labeledReport, format);

  const fcMeta = report.fieldCoverage.metadata;
  const fcSess = report.fieldCoverage.session;
  const fcRec = report.fieldCoverage.records;
  const fcLaps = report.fieldCoverage.laps;
  const fcDev = report.fieldCoverage.deviceInfo;

  console.log("Comparison complete\n");
  console.log("Field coverage (unique keys per category)");
  console.log(
    "  metadata — both:",
    fcMeta.both,
    "|",
    labelA,
    "only:",
    fcMeta.aOnly.length,
    "|",
    labelB,
    "only:",
    fcMeta.bOnly.length
  );
  console.log(
    "  session  — both:",
    fcSess.both,
    "|",
    labelA,
    "only:",
    fcSess.aOnly.length,
    "|",
    labelB,
    "only:",
    fcSess.bOnly.length
  );
  console.log(
    "  records  — both:",
    fcRec.both,
    "|",
    labelA,
    "only:",
    fcRec.aOnly.length,
    "|",
    labelB,
    "only:",
    fcRec.bOnly.length
  );
  console.log(
    "  laps     — both:",
    fcLaps.both,
    "|",
    labelA,
    "only:",
    fcLaps.aOnly.length,
    "|",
    labelB,
    "only:",
    fcLaps.bOnly.length
  );
  console.log(
    "  device   — both:",
    fcDev.both,
    "|",
    labelA,
    "only:",
    fcDev.aOnly.length,
    "|",
    labelB,
    "only:",
    fcDev.bOnly.length
  );
  console.log("\nValue agreement (scalars)");
  console.log(
    "  metadata mismatches:",
    report.valueAgreement.metadata.mismatches.length,
    "/ shared keys:",
    report.valueAgreement.metadata.sharedKeys
  );
  console.log(
    "  session mismatches:",
    report.valueAgreement.session.mismatches.length,
    "/ shared keys:",
    report.valueAgreement.session.sharedKeys
  );
  console.log(
    "  record value mismatches (capped):",
    report.valueAgreement.records.sampleMismatches.length,
    "| index-aligned rows:",
    report.valueAgreement.records.comparedIndexPairs
  );
  console.log("\nRecord completeness");
  console.log(
    "  counts —",
    labelA + ":",
    report.recordCompleteness.a.count,
    labelB + ":",
    report.recordCompleteness.b.count,
    "delta:",
    report.recordCompleteness.countDelta
  );
  console.log(
    "  max timestamp gap (s) —",
    labelA + ":",
    report.recordCompleteness.a.maxGapSeconds.toFixed(3),
    labelB + ":",
    report.recordCompleteness.b.maxGapSeconds.toFixed(3)
  );
  console.log(
    "  shared record keys (for presence):",
    report.recordCompleteness.sharedRecordKeys.join(", ")
  );
  console.log("\nData type quality (fields with differing types)");
  console.log("  fields reported:", report.dataTypeQuality.length);
  console.log("\nReport written to", output);
}

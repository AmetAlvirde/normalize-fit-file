import type { CompareReport } from "./compare-report";

/**
 * Prints the human-readable comparison summary to stdout.
 * Reads from the internal CompareReport plus labels, not the label-keyed report.
 */
export function renderCompareSummary(
  report: CompareReport,
  labels: { a: string; b: string },
  outputPath: string
): void {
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
    labels.a,
    "only:",
    fcMeta.aOnly.length,
    "|",
    labels.b,
    "only:",
    fcMeta.bOnly.length
  );
  console.log(
    "  session  — both:",
    fcSess.both,
    "|",
    labels.a,
    "only:",
    fcSess.aOnly.length,
    "|",
    labels.b,
    "only:",
    fcSess.bOnly.length
  );
  console.log(
    "  records  — both:",
    fcRec.both,
    "|",
    labels.a,
    "only:",
    fcRec.aOnly.length,
    "|",
    labels.b,
    "only:",
    fcRec.bOnly.length
  );
  console.log(
    "  laps     — both:",
    fcLaps.both,
    "|",
    labels.a,
    "only:",
    fcLaps.aOnly.length,
    "|",
    labels.b,
    "only:",
    fcLaps.bOnly.length
  );
  console.log(
    "  device   — both:",
    fcDev.both,
    "|",
    labels.a,
    "only:",
    fcDev.aOnly.length,
    "|",
    labels.b,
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
    labels.a + ":",
    report.recordCompleteness.a.count,
    labels.b + ":",
    report.recordCompleteness.b.count,
    "delta:",
    report.recordCompleteness.countDelta
  );
  console.log(
    "  max timestamp gap (s) —",
    labels.a + ":",
    report.recordCompleteness.a.maxGapSeconds.toFixed(3),
    labels.b + ":",
    report.recordCompleteness.b.maxGapSeconds.toFixed(3)
  );
  console.log(
    "  shared record keys (for presence):",
    report.recordCompleteness.sharedRecordKeys.join(", ")
  );
  console.log("\nData type quality (fields with differing types)");
  console.log("  fields reported:", report.dataTypeQuality.length);
  console.log("\nReport written to", outputPath);
}

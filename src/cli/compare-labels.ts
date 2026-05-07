import type { CompareReport } from "./compare-report";

/**
 * Single boundary that swaps internal `a`/`b` keys for user-visible labels.
 * Returns the externally-visible shape produced today by `runCompareCli`.
 * No structural reshaping: only key renames.
 */
export function applyLabels(
  report: CompareReport,
  labelA: string,
  labelB: string
): Record<string, unknown> {
  return {
    generatedAt: report.generatedAt,
    sources: { [labelA]: report.sources.a, [labelB]: report.sources.b },
    floatTolerance: report.floatTolerance,
    fieldCoverage: {
      metadata: {
        [`${labelA}Only`]: report.fieldCoverage.metadata.aOnly,
        [`${labelB}Only`]: report.fieldCoverage.metadata.bOnly,
        both: report.fieldCoverage.metadata.both,
      },
      session: {
        [`${labelA}Only`]: report.fieldCoverage.session.aOnly,
        [`${labelB}Only`]: report.fieldCoverage.session.bOnly,
        both: report.fieldCoverage.session.both,
      },
      laps: {
        [`${labelA}Only`]: report.fieldCoverage.laps.aOnly,
        [`${labelB}Only`]: report.fieldCoverage.laps.bOnly,
        both: report.fieldCoverage.laps.both,
      },
      records: {
        [`${labelA}Only`]: report.fieldCoverage.records.aOnly,
        [`${labelB}Only`]: report.fieldCoverage.records.bOnly,
        both: report.fieldCoverage.records.both,
      },
      deviceInfo: {
        [`${labelA}Only`]: report.fieldCoverage.deviceInfo.aOnly,
        [`${labelB}Only`]: report.fieldCoverage.deviceInfo.bOnly,
        both: report.fieldCoverage.deviceInfo.both,
      },
    },
    valueAgreement: {
      metadata: {
        sharedKeys: report.valueAgreement.metadata.sharedKeys,
        mismatches: report.valueAgreement.metadata.mismatches.map((m) => ({
          key: m.key,
          [labelA]: m.a,
          [labelB]: m.b,
          reason: m.reason,
        })),
      },
      session: {
        sharedKeys: report.valueAgreement.session.sharedKeys,
        mismatches: report.valueAgreement.session.mismatches.map((m) => ({
          key: m.key,
          [labelA]: m.a,
          [labelB]: m.b,
          reason: m.reason,
        })),
      },
      records: {
        comparedIndexPairs: report.valueAgreement.records.comparedIndexPairs,
        sampleMismatches: report.valueAgreement.records.sampleMismatches.map((m) => ({
          index: m.index,
          field: m.field,
          [labelA]: m.a,
          [labelB]: m.b,
          reason: m.reason,
        })),
      },
    },
    recordCompleteness: {
      [labelA]: report.recordCompleteness.a,
      [labelB]: report.recordCompleteness.b,
      countDelta: report.recordCompleteness.countDelta,
      sharedRecordKeys: report.recordCompleteness.sharedRecordKeys,
      missingFieldRates: {
        [labelA]: report.recordCompleteness.missingFieldRates.a,
        [labelB]: report.recordCompleteness.missingFieldRates.b,
      },
    },
    dataTypeQuality: report.dataTypeQuality.map((row) => ({
      category: row.category,
      field: row.field,
      [`${labelA}Types`]: row.aTypes,
      [`${labelB}Types`]: row.bTypes,
      note: row.note,
    })),
    summary: {
      [`${labelA}MetadataFields`]: report.summary.aMetadataFields,
      [`${labelB}MetadataFields`]: report.summary.bMetadataFields,
      [`${labelA}RecordFields`]: report.summary.aRecordFields,
      [`${labelB}RecordFields`]: report.summary.bRecordFields,
      typeMismatchesReported: report.summary.typeMismatchesReported,
      sessionScalarMismatches: report.summary.sessionScalarMismatches,
      metadataScalarMismatches: report.summary.metadataScalarMismatches,
    },
  };
}

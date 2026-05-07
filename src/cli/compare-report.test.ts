import { describe, expect, test } from "bun:test";
import type { NormalizedFitData } from "../normalize";
import { applyLabels } from "./compare-labels";
import { buildCompareReport, type CompareReport } from "./compare-report";

const empty: NormalizedFitData = {
  metadata: {},
  deviceInfo: [],
  session: {},
  laps: [],
  records: [],
};

describe("compare-report seam", () => {
  test("buildCompareReport returns canonical empty report", () => {
    const report = buildCompareReport(empty, empty, { a: "a.json", b: "b.json" }, "t0");
    expect(report).toEqual({
      generatedAt: "t0",
      sources: { a: "a.json", b: "b.json" },
      floatTolerance: 0.001,
      fieldCoverage: {
        metadata: { aOnly: [], bOnly: [], both: 0 },
        session: { aOnly: [], bOnly: [], both: 0 },
        laps: { aOnly: [], bOnly: [], both: 0 },
        records: { aOnly: [], bOnly: [], both: 0 },
        deviceInfo: { aOnly: [], bOnly: [], both: 0 },
      },
      valueAgreement: {
        metadata: { sharedKeys: 0, mismatches: [] },
        session: { sharedKeys: 0, mismatches: [] },
        records: { comparedIndexPairs: 0, sampleMismatches: [] },
      },
      recordCompleteness: {
        a: { count: 0, timestampCount: 0, maxGapSeconds: 0, medianGapSeconds: 0 },
        b: { count: 0, timestampCount: 0, maxGapSeconds: 0, medianGapSeconds: 0 },
        countDelta: 0,
        sharedRecordKeys: [],
        missingFieldRates: { a: {}, b: {} },
      },
      dataTypeQuality: [],
      summary: {
        aMetadataFields: 0,
        bMetadataFields: 0,
        aRecordFields: 0,
        bRecordFields: 0,
        typeMismatchesReported: 0,
        sessionScalarMismatches: 0,
        metadataScalarMismatches: 0,
      },
    });
  });

  test("buildCompareReport carries sources and generatedAt unchanged", () => {
    const report = buildCompareReport(empty, empty, { a: "left.yaml", b: "right.yaml" }, "2020");
    expect(report.generatedAt).toBe("2020");
    expect(report.sources).toEqual({ a: "left.yaml", b: "right.yaml" });
  });

  test("buildCompareReport builds expected typed shape for synthetic pair", () => {
    const a: NormalizedFitData = {
      metadata: { sport: "running", device: "x" },
      deviceInfo: [{ manufacturer: "Garmin" }],
      session: { avgHeartRate: 145 },
      laps: [{ lapIndex: 0, lapCustom: 140 }],
      records: [
        { timestamp: "2020-01-01T00:00:00.000Z", heartRate: 120, cadence: 90 },
        { timestamp: "2020-01-01T00:00:01.000Z", heartRate: 121, cadence: 91 },
      ],
    };
    const b: NormalizedFitData = {
      metadata: { sport: "cycling", firmware: "1.2" },
      deviceInfo: [{ manufacturer: "Garmin", product: "Edge" }],
      session: { avgHeartRate: 148 },
      laps: [{ lapIndex: 0, lapCustom: "140" }],
      records: [
        { timestamp: "2020-01-01T00:00:00.000Z", heartRate: 120, power: 200 },
      ],
    };

    const report = buildCompareReport(a, b, { a: "a.json", b: "b.json" }, "t1");
    expect(report.fieldCoverage.metadata.aOnly).toEqual(["device"]);
    expect(report.fieldCoverage.metadata.bOnly).toEqual(["firmware"]);
    expect(report.valueAgreement.metadata.mismatches).toEqual([
      { key: "sport", a: "running", b: "cycling", reason: "value" },
    ]);
    expect(report.valueAgreement.session.mismatches).toEqual([
      { key: "avgHeartRate", a: 145, b: 148, reason: "value" },
    ]);
    expect(report.valueAgreement.records.comparedIndexPairs).toBe(1);
    expect(report.recordCompleteness.countDelta).toBe(1);
    expect(report.recordCompleteness.sharedRecordKeys).toEqual(["heartRate", "timestamp"]);
    expect(report.recordCompleteness.missingFieldRates.a).toEqual({
      heartRate: 1,
      timestamp: 1,
    });
    expect(report.recordCompleteness.missingFieldRates.b).toEqual({
      heartRate: 1,
      timestamp: 1,
    });
    expect(report.dataTypeQuality).toEqual([
        {
          category: "laps",
          field: "lapCustom",
          aTypes: ["number"],
          bTypes: ["string"],
          note: "numeric_vs_string_enum_like",
        },
    ]);
    expect(report.summary.aMetadataFields).toBe(2);
    expect(report.summary.bRecordFields).toBe(3);
  });

  test("applyLabels rewrites all boundary keys", () => {
    const fixture: CompareReport = {
      generatedAt: "g",
      sources: { a: "a", b: "b" },
      floatTolerance: 0.001,
      fieldCoverage: {
        metadata: { aOnly: ["x"], bOnly: ["y"], both: 1 },
        session: { aOnly: [], bOnly: [], both: 0 },
        laps: { aOnly: [], bOnly: [], both: 0 },
        records: { aOnly: ["cadence"], bOnly: ["power"], both: 2 },
        deviceInfo: { aOnly: [], bOnly: [], both: 0 },
      },
      valueAgreement: {
        metadata: { sharedKeys: 1, mismatches: [{ key: "sport", a: "run", b: "ride", reason: "value" }] },
        session: { sharedKeys: 1, mismatches: [{ key: "avgHeartRate", a: 145, b: 148, reason: "value" }] },
        records: {
          comparedIndexPairs: 1,
          sampleMismatches: [{ index: 0, field: "heartRate", a: 120, b: 125, reason: "value" }],
        },
      },
      recordCompleteness: {
        a: { count: 2, timestampCount: 2, maxGapSeconds: 1, medianGapSeconds: 1 },
        b: { count: 2, timestampCount: 2, maxGapSeconds: 1, medianGapSeconds: 1 },
        countDelta: 0,
        sharedRecordKeys: ["heartRate"],
        missingFieldRates: { a: { heartRate: 1 }, b: { heartRate: 1 } },
      },
      dataTypeQuality: [
        { category: "records", field: "power", aTypes: ["number"], bTypes: ["string"], note: "numeric_vs_string_enum_like" },
      ],
      summary: {
        aMetadataFields: 1,
        bMetadataFields: 1,
        aRecordFields: 2,
        bRecordFields: 2,
        typeMismatchesReported: 1,
        sessionScalarMismatches: 1,
        metadataScalarMismatches: 1,
      },
    };

    const out = applyLabels(fixture, "race-garmin", "race-ffp");
    const json = JSON.stringify(out);
    expect(json).toContain('"race-garminOnly"');
    expect(json).toContain('"race-ffpOnly"');
    expect(json).toContain('"race-garminTypes"');
    expect(json).toContain('"race-ffpTypes"');
    expect(json).toContain('"race-garminMetadataFields"');
    expect(json).toContain('"race-ffpRecordFields"');
  });

  test("applyLabels byte-for-byte json fixture", () => {
    const fixture: CompareReport = {
      generatedAt: "g",
      sources: { a: "a", b: "b" },
      floatTolerance: 0.001,
      fieldCoverage: {
        metadata: { aOnly: [], bOnly: [], both: 0 },
        session: { aOnly: [], bOnly: [], both: 0 },
        laps: { aOnly: [], bOnly: [], both: 0 },
        records: { aOnly: [], bOnly: [], both: 0 },
        deviceInfo: { aOnly: [], bOnly: [], both: 0 },
      },
      valueAgreement: {
        metadata: { sharedKeys: 0, mismatches: [] },
        session: { sharedKeys: 0, mismatches: [] },
        records: { comparedIndexPairs: 0, sampleMismatches: [] },
      },
      recordCompleteness: {
        a: { count: 0, timestampCount: 0, maxGapSeconds: 0, medianGapSeconds: 0 },
        b: { count: 0, timestampCount: 0, maxGapSeconds: 0, medianGapSeconds: 0 },
        countDelta: 0,
        sharedRecordKeys: [],
        missingFieldRates: { a: {}, b: {} },
      },
      dataTypeQuality: [],
      summary: {
        aMetadataFields: 0,
        bMetadataFields: 0,
        aRecordFields: 0,
        bRecordFields: 0,
        typeMismatchesReported: 0,
        sessionScalarMismatches: 0,
        metadataScalarMismatches: 0,
      },
    };
    const expected =
      '{"generatedAt":"g","sources":{"race-garmin":"a","race-ffp":"b"},"floatTolerance":0.001,"fieldCoverage":{"metadata":{"race-garminOnly":[],"race-ffpOnly":[],"both":0},"session":{"race-garminOnly":[],"race-ffpOnly":[],"both":0},"laps":{"race-garminOnly":[],"race-ffpOnly":[],"both":0},"records":{"race-garminOnly":[],"race-ffpOnly":[],"both":0},"deviceInfo":{"race-garminOnly":[],"race-ffpOnly":[],"both":0}},"valueAgreement":{"metadata":{"sharedKeys":0,"mismatches":[]},"session":{"sharedKeys":0,"mismatches":[]},"records":{"comparedIndexPairs":0,"sampleMismatches":[]}},"recordCompleteness":{"race-garmin":{"count":0,"timestampCount":0,"maxGapSeconds":0,"medianGapSeconds":0},"race-ffp":{"count":0,"timestampCount":0,"maxGapSeconds":0,"medianGapSeconds":0},"countDelta":0,"sharedRecordKeys":[],"missingFieldRates":{"race-garmin":{},"race-ffp":{}}},"dataTypeQuality":[],"summary":{"race-garminMetadataFields":0,"race-ffpMetadataFields":0,"race-garminRecordFields":0,"race-ffpRecordFields":0,"typeMismatchesReported":0,"sessionScalarMismatches":0,"metadataScalarMismatches":0}}';
    expect(JSON.stringify(applyLabels(fixture, "race-garmin", "race-ffp"))).toBe(expected);
  });
});

import type { NormalizedFitData, RecordData } from "../normalize";

const FLOAT_TOL = 0.001;

export type CoverageRow = { aOnly: string[]; bOnly: string[]; both: number };

export type ScalarMismatch = {
  key: string;
  a: unknown;
  b: unknown;
  reason: string;
};

export type RecordMismatch = {
  index: number;
  field: string;
  a: unknown;
  b: unknown;
  reason: string;
};

export type SideCompleteness = {
  count: number;
  timestampCount: number;
  maxGapSeconds: number;
  medianGapSeconds: number;
};

export type TypeQualityRow = {
  category: "metadata" | "session" | "laps" | "records" | "deviceInfo";
  field: string;
  aTypes: string[];
  bTypes: string[];
  note: string;
};

export type CompareReport = {
  generatedAt: string;
  sources: { a: string; b: string };
  floatTolerance: number;
  fieldCoverage: {
    metadata: CoverageRow;
    session: CoverageRow;
    laps: CoverageRow;
    records: CoverageRow;
    deviceInfo: CoverageRow;
  };
  valueAgreement: {
    metadata: { sharedKeys: number; mismatches: ScalarMismatch[] };
    session: { sharedKeys: number; mismatches: ScalarMismatch[] };
    records: { comparedIndexPairs: number; sampleMismatches: RecordMismatch[] };
  };
  recordCompleteness: {
    a: SideCompleteness;
    b: SideCompleteness;
    countDelta: number;
    sharedRecordKeys: string[];
    missingFieldRates: { a: Record<string, number>; b: Record<string, number> };
  };
  dataTypeQuality: TypeQualityRow[];
  summary: {
    aMetadataFields: number;
    bMetadataFields: number;
    aRecordFields: number;
    bRecordFields: number;
    typeMismatchesReported: number;
    sessionScalarMismatches: number;
    metadataScalarMismatches: number;
  };
};

type Category = "metadata" | "deviceInfo" | "session" | "laps" | "records";
type FieldTypeInfo = { types: Set<string>; samples: unknown[] };

function collectKeys(obj: Record<string, unknown> | undefined): Set<string> {
  if (!obj) return new Set();
  return new Set(Object.keys(obj));
}

function unionKeysFromArray(arr: Record<string, unknown>[] | undefined): Set<string> {
  const s = new Set<string>();
  if (!arr) return s;
  for (const row of arr) {
    for (const k of Object.keys(row)) s.add(k);
  }
  return s;
}

function setDiff(a: Set<string>, b: Set<string>): string[] {
  return [...a].filter((x) => !b.has(x)).sort();
}

function interSets(a: Set<string>, b: Set<string>): Set<string> {
  return new Set([...a].filter((k) => b.has(k)));
}

function toComparableNumber(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (!Number.isNaN(n)) return n;
    const d = Date.parse(v);
    if (!Number.isNaN(d)) return d / 1000;
  }
  return null;
}

function valuesAgree(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  if (typeof a === "number" && typeof b === "number") {
    return Math.abs(a - b) <= FLOAT_TOL;
  }
  const na = toComparableNumber(a);
  const nb = toComparableNumber(b);
  if (na != null && nb != null) {
    return Math.abs(na - nb) <= FLOAT_TOL;
  }
  return String(a) === String(b);
}

function valueMismatchKind(a: unknown, b: unknown): string {
  const ta = a === null || a === undefined ? "nullish" : typeof a;
  const tb = b === null || b === undefined ? "nullish" : typeof b;
  if (ta !== tb) return `type:${ta}_vs_${tb}`;
  if (!valuesAgree(a, b)) return "value";
  return "match";
}

function recordFieldTypes(
  rows: Record<string, unknown>[],
  field: string,
  maxSamples = 3
): FieldTypeInfo {
  const types = new Set<string>();
  const samples: unknown[] = [];
  for (const row of rows) {
    if (!(field in row)) continue;
    const v = row[field];
    const t =
      v === null || v === undefined
        ? "nullish"
        : Array.isArray(v)
          ? "array"
          : typeof v;
    types.add(t);
    if (samples.length < maxSamples) samples.push(v);
  }
  return { types, samples };
}

function analyzeTimestampGaps(records: RecordData[]): {
  sortedTimes: number[];
  gapsSeconds: number[];
  maxGapSeconds: number;
} {
  const times: number[] = [];
  for (const r of records) {
    const t = toComparableNumber(r.timestamp);
    if (t != null) times.push(t);
  }
  times.sort((x, y) => x - y);
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i++) {
    gaps.push(times[i]! - times[i - 1]!);
  }
  const maxGap = gaps.length ? Math.max(...gaps) : 0;
  return { sortedTimes: times, gapsSeconds: gaps, maxGapSeconds: maxGap };
}

function compareCategoryScalars(
  rowA: Record<string, unknown>,
  rowB: Record<string, unknown>
): { sharedKeys: string[]; mismatches: ScalarMismatch[] } {
  const keysA = collectKeys(rowA);
  const keysB = collectKeys(rowB);
  const shared = [...keysA].filter((k) => keysB.has(k)).sort();
  const mismatches: ScalarMismatch[] = [];
  for (const key of shared) {
    const va = rowA[key];
    const vb = rowB[key];
    if (!valuesAgree(va, vb)) {
      mismatches.push({
        key,
        a: va,
        b: vb,
        reason: valueMismatchKind(va, vb),
      });
    }
  }
  return { sharedKeys: shared, mismatches };
}

function compareRecordArrays(
  recA: RecordData[],
  recB: RecordData[],
  maxReport = 50
): { comparedPairs: number; valueMismatches: RecordMismatch[] } {
  const valueMismatches: RecordMismatch[] = [];
  const n = Math.min(recA.length, recB.length);
  let compared = 0;
  for (let i = 0; i < n; i++) {
    const rowA = recA[i]!;
    const rowB = recB[i]!;
    const keys = new Set([...Object.keys(rowA), ...Object.keys(rowB)]);
    for (const key of keys) {
      if (!(key in rowA) || !(key in rowB)) continue;
      const va = rowA[key];
      const vb = rowB[key];
      if (!valuesAgree(va, vb) && valueMismatches.length < maxReport) {
        valueMismatches.push({
          index: i,
          field: key,
          a: va,
          b: vb,
          reason: valueMismatchKind(va, vb),
        });
      }
    }
    compared++;
  }
  return { comparedPairs: compared, valueMismatches };
}

function median(arr: number[]): number {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function fieldPresenceRates(rows: Record<string, unknown>[], keys: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!rows.length) {
    for (const k of keys) out[k] = 0;
    return out;
  }
  for (const key of keys) {
    const n = rows.filter((r) => key in r && r[key] != null).length;
    out[key] = n / rows.length;
  }
  return out;
}

function fieldCoverageRow(setA: Set<string>, setB: Set<string>): CoverageRow {
  return {
    aOnly: setDiff(setA, setB),
    bOnly: setDiff(setB, setA),
    both: [...setA].filter((k) => setB.has(k)).length,
  };
}

export function buildCompareReport(
  a: NormalizedFitData,
  b: NormalizedFitData,
  sources: { a: string; b: string },
  generatedAt: string
): CompareReport {
  const metaA = collectKeys(a.metadata);
  const metaB = collectKeys(b.metadata);
  const sessA = collectKeys(a.session);
  const sessB = collectKeys(b.session);
  const lapA = unionKeysFromArray(a.laps);
  const lapB = unionKeysFromArray(b.laps);
  const recA = unionKeysFromArray(a.records);
  const recB = unionKeysFromArray(b.records);
  const devA = unionKeysFromArray(a.deviceInfo);
  const devB = unionKeysFromArray(b.deviceInfo);

  const fieldCoverage: CompareReport["fieldCoverage"] = {
    metadata: fieldCoverageRow(metaA, metaB),
    session: fieldCoverageRow(sessA, sessB),
    laps: fieldCoverageRow(lapA, lapB),
    records: fieldCoverageRow(recA, recB),
    deviceInfo: fieldCoverageRow(devA, devB),
  };

  const metaCmp = compareCategoryScalars(a.metadata, b.metadata);
  const sessCmp = compareCategoryScalars(a.session, b.session);
  const recCmp = compareRecordArrays(a.records, b.records);
  const gapA = analyzeTimestampGaps(a.records);
  const gapB = analyzeTimestampGaps(b.records);
  const sharedRecordKeys = [...interSets(recA, recB)].sort();

  const missingFieldRates = {
    a: fieldPresenceRates(a.records, sharedRecordKeys),
    b: fieldPresenceRates(b.records, sharedRecordKeys),
  };

  const typeQuality: TypeQualityRow[] = [];
  const checkTypes = (
    cat: Category,
    rowsA: Record<string, unknown>[],
    rowsB: Record<string, unknown>[],
    keys: Set<string>
  ) => {
    for (const field of [...keys].sort()) {
      const tA = recordFieldTypes(rowsA, field);
      const tB = recordFieldTypes(rowsB, field);
      const strA = [...tA.types].sort().join("|");
      const strB = [...tB.types].sort().join("|");
      if (strA !== strB) {
        let note = "types differ";
        const aNum = tA.types.has("number");
        const bStr = tB.types.has("string");
        const bNum = tB.types.has("number");
        const aStr = tA.types.has("string");
        if ((aNum && bStr) || (bNum && aStr)) {
          note = "numeric_vs_string_enum_like";
        }
        typeQuality.push({
          category: cat,
          field,
          aTypes: [...tA.types].sort(),
          bTypes: [...tB.types].sort(),
          note,
        });
      }
    }
  };

  checkTypes("metadata", [a.metadata], [b.metadata], interSets(metaA, metaB));
  checkTypes("session", [a.session], [b.session], interSets(sessA, sessB));
  checkTypes("laps", a.laps, b.laps, interSets(lapA, lapB));
  checkTypes("records", a.records, b.records, interSets(recA, recB));
  checkTypes("deviceInfo", a.deviceInfo, b.deviceInfo, interSets(devA, devB));

  return {
    generatedAt,
    sources,
    floatTolerance: FLOAT_TOL,
    fieldCoverage,
    valueAgreement: {
      metadata: {
        sharedKeys: metaCmp.sharedKeys.length,
        mismatches: metaCmp.mismatches,
      },
      session: {
        sharedKeys: sessCmp.sharedKeys.length,
        mismatches: sessCmp.mismatches,
      },
      records: {
        comparedIndexPairs: recCmp.comparedPairs,
        sampleMismatches: recCmp.valueMismatches,
      },
    },
    recordCompleteness: {
      a: {
        count: a.records.length,
        timestampCount: gapA.sortedTimes.length,
        maxGapSeconds: gapA.maxGapSeconds,
        medianGapSeconds: median(gapA.gapsSeconds),
      },
      b: {
        count: b.records.length,
        timestampCount: gapB.sortedTimes.length,
        maxGapSeconds: gapB.maxGapSeconds,
        medianGapSeconds: median(gapB.gapsSeconds),
      },
      countDelta: a.records.length - b.records.length,
      sharedRecordKeys,
      missingFieldRates,
    },
    dataTypeQuality: typeQuality,
    summary: {
      aMetadataFields: metaA.size,
      bMetadataFields: metaB.size,
      aRecordFields: recA.size,
      bRecordFields: recB.size,
      typeMismatchesReported: typeQuality.length,
      sessionScalarMismatches: sessCmp.mismatches.length,
      metadataScalarMismatches: metaCmp.mismatches.length,
    },
  };
}

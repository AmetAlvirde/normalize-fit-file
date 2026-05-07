import FitParser from "fit-file-parser";
import { renameRowArray } from "./ffp-garmin-field-names";
import { renameStrydRowArray } from "./ffp-stryd-second-pass";
import { type NormalizedFitData } from "./normalize";
import {
  type Extracted,
  type Pass,
  applyPasses,
  assembleNormalized,
} from "./normalize-shape";

/** Parsed FIT root shape returned by `fit-file-parser` v2 `parseAsync`. */
export type FfpParsedFit = Awaited<
  ReturnType<InstanceType<typeof FitParser>["parseAsync"]>
>;

function asObjectArray(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (x): x is Record<string, unknown> => x != null && typeof x === "object"
  );
}

const FFP_PASSES: readonly Pass[] = [renameRowArray, renameStrydRowArray];

function extractFromFfp(raw: Partial<FfpParsedFit>): Extracted {
  const root = raw as unknown as Record<string, unknown>;

  const rawSoftware = root.software;
  const software =
    rawSoftware != null &&
    typeof rawSoftware === "object" &&
    !Array.isArray(rawSoftware)
      ? applyPasses([rawSoftware as Record<string, unknown>], FFP_PASSES)[0]
      : undefined;

  return {
    sessions: applyPasses(asObjectArray(root.sessions), FFP_PASSES),
    laps: applyPasses(asObjectArray(root.laps), FFP_PASSES),
    records: applyPasses(asObjectArray(root.records), FFP_PASSES),
    fileIds: applyPasses(asObjectArray(root.file_ids), FFP_PASSES),
    devices: applyPasses(asObjectArray(root.device_infos), FFP_PASSES),
    sports: applyPasses(asObjectArray(root.sports), FFP_PASSES),
    software,
    rootName: root.name,
  };
}

/**
 * Normalize fit-file-parser output into the shared schema.
 * Accepts the parser result; uses `Partial` at the boundary because some FIT files omit sections.
 */
export function normalizeFFP(rawData: Partial<FfpParsedFit>): NormalizedFitData {
  return assembleNormalized(extractFromFfp(rawData));
}

/** Parse a FIT file buffer with fit-file-parser (list mode). */
export async function parseFitBuffer(buffer: ArrayBuffer): Promise<FfpParsedFit> {
  const parser = new FitParser({ mode: "list", force: true });
  return parser.parseAsync(buffer);
}

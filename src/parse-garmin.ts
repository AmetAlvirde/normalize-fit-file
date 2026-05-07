import { type NormalizedFitData } from "./normalize";
import {
  type Extracted,
  type Pass,
  applyPasses,
  assembleNormalized,
} from "./normalize-shape";

function firstRecord(obj: unknown): Record<string, unknown> | undefined {
  if (obj == null) return undefined;
  if (typeof obj === "object" && !Array.isArray(obj)) {
    return obj as Record<string, unknown>;
  }
  return undefined;
}

function asObjectArray(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (x): x is Record<string, unknown> => x != null && typeof x === "object"
  );
}

const GARMIN_PASSES: readonly Pass[] = [];

function extractFromGarmin(rawData: unknown): Extracted {
  const root = firstRecord(rawData);
  const messages = root?.messages;
  const msg =
    messages != null && typeof messages === "object"
      ? (messages as Record<string, unknown[]>)
      : ({} as Record<string, unknown[]>);

  return {
    sessions:         applyPasses(asObjectArray(msg.sessionMesgs),             GARMIN_PASSES),
    laps:             applyPasses(asObjectArray(msg.lapMesgs),                 GARMIN_PASSES),
    records:          applyPasses(asObjectArray(msg.recordMesgs),              GARMIN_PASSES),
    fileIds:          applyPasses(asObjectArray(msg.fileIdMesgs),              GARMIN_PASSES),
    devices:          applyPasses(asObjectArray(msg.deviceInfoMesgs),          GARMIN_PASSES),
    sports:           applyPasses(asObjectArray(msg.sportMesgs),               GARMIN_PASSES),
    activities:       applyPasses(asObjectArray(msg.activityMesgs),            GARMIN_PASSES),
    software:         applyPasses(asObjectArray(msg.softwareMesgs),            GARMIN_PASSES),
    deviceAuxBattery: applyPasses(asObjectArray(msg.deviceAuxBatteryInfoMesgs), GARMIN_PASSES),
  };
}

export function normalizeGarmin(rawData: unknown): NormalizedFitData {
  return assembleNormalized(extractFromGarmin(rawData));
}

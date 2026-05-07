import { type NormalizedFitData, objectToHybrid } from "./normalize";

/** A row-key transformation. Pure; idempotent on already-passed rows. */
export type Pass = (
  rows: Record<string, unknown>[]
) => Record<string, unknown>[];

/**
 * Run an ordered pass list once over a row collection.
 * An empty pass list returns a new array with the same elements.
 */
export function applyPasses(
  rows: Record<string, unknown>[],
  passes: readonly Pass[]
): Record<string, unknown>[] {
  if (passes.length === 0) return [...rows];
  let result = rows;
  for (const pass of passes) {
    result = pass(result);
  }
  return result;
}

/**
 * Vendor-agnostic intermediate bundle. Each field is already
 * pass-applied; the assembler does not transform keys.
 *
 * Optional fields exist where one vendor surfaces a message family the
 * other does not (e.g. Garmin `activities`, FFP `software` /
 * `deviceAuxBattery`). Adapters supply `[]` or `undefined` for absent
 * families.
 */
export type Extracted = {
  sessions: Record<string, unknown>[];
  laps: Record<string, unknown>[];
  records: Record<string, unknown>[];
  fileIds: Record<string, unknown>[];
  devices: Record<string, unknown>[];
  sports: Record<string, unknown>[];
  activities?: Record<string, unknown>[];
  software?: Record<string, unknown>[];
  deviceAuxBattery?: Record<string, unknown>[];
  /**
   * Top-level `name` fallback used by the FFP path
   * (fit-file-parser sometimes exposes it at root).
   */
  rootName?: unknown;
};

/** Build the normalized shape from an Extracted bundle. */
export function assembleNormalized(extracted: Extracted): NormalizedFitData {
  const {
    sessions,
    laps,
    records,
    fileIds,
    devices,
    sports,
    activities,
    software,
    deviceAuxBattery,
    rootName,
  } = extracted;

  const session0 = sessions[0];
  const file0 = fileIds[0];
  const sport0 = sports[0];
  const activity0 = activities?.[0];

  const metadata = {
    ...objectToHybrid(file0),
    // activities spread only when present (Garmin path)
    ...(activities !== undefined ? objectToHybrid(activity0) : {}),
    ...objectToHybrid(sport0),
    sport: session0?.sport ?? sport0?.sport,
    subSport: session0?.subSport ?? sport0?.subSport,
    name: session0?.name ?? activity0?.name ?? rootName,
    timestamp: session0?.timestamp ?? activity0?.timestamp ?? file0?.timeCreated,
    totalTimerTime: session0?.totalTimerTime,
    startTime: session0?.startTime,
  } as NormalizedFitData["metadata"];

  const deviceInfo: NormalizedFitData["deviceInfo"] = [
    ...fileIds.map((d, i) => ({
      _source: "fileId",
      _index: i,
      ...objectToHybrid(d),
    })),
    ...devices.map((d, i) => ({
      _source: "deviceInfo",
      _index: i,
      ...objectToHybrid(d),
    })),
  ];

  if (software != null) {
    deviceInfo.push(
      ...software.map((s, i) => ({
        _source: "software",
        _index: i,
        ...objectToHybrid(s),
      }))
    );
  }

  if (deviceAuxBattery) {
    deviceInfo.push(
      ...deviceAuxBattery.map((d, i) => ({
        _source: "deviceAuxBatteryInfo",
        _index: i,
        ...objectToHybrid(d),
      }))
    );
  }

  const session: NormalizedFitData["session"] = session0
    ? { ...objectToHybrid(session0) }
    : {};

  const lapsNorm: NormalizedFitData["laps"] = laps.map((lap, i) => ({
    ...objectToHybrid(lap),
    lapIndex: typeof lap.lapIndex === "number" ? lap.lapIndex : i,
  }));

  const recordsNorm: NormalizedFitData["records"] = records.map((r) =>
    objectToHybrid(r)
  ) as NormalizedFitData["records"];

  return {
    metadata,
    deviceInfo,
    session,
    laps: lapsNorm,
    records: recordsNorm,
  };
}

import { describe, expect, test } from "bun:test";
import { normalizeGarmin } from "./parse-garmin";

/**
 * Synthetic raw payload mirroring Garmin SDK decoder output.
 * Two softwareMesgs exercise the multi-row path.
 * Session carries timestamp and name so assembler fallbacks are never reached.
 */
const FULL_GARMIN_RAW = {
  messages: {
    sessionMesgs: [
      {
        sport: "running",
        subSport: "street",
        name: "Morning Run",
        timestamp: "2024-01-01T08:05:00Z",
        totalTimerTime: 3600,
        startTime: "2024-01-01T08:00:00Z",
      },
    ],
    lapMesgs: [
      { lapIndex: 0, totalTimerTime: 900, totalDistance: 1000 },
      { lapIndex: 1, totalTimerTime: 900, totalDistance: 1000 },
      { totalTimerTime: 1800, totalDistance: 2000 }, // no lapIndex → positional fallback
    ],
    recordMesgs: [
      { timestamp: "2024-01-01T08:00:00Z", heartRate: 140 },
      { timestamp: "2024-01-01T08:01:00Z", heartRate: 145 },
    ],
    fileIdMesgs: [
      {
        manufacturer: "garmin",
        product: 3549,
        serialNumber: 12345,
        timeCreated: "2024-01-01T07:59:00Z",
      },
    ],
    deviceInfoMesgs: [
      { deviceIndex: 0, manufacturer: "garmin", product: 3549, softwareVersion: 12.0 },
    ],
    activityMesgs: [{ timestamp: "2024-01-01T09:05:00Z", name: "Activity Name" }],
    sportMesgs: [{ sport: "running", subSport: "street" }],
    softwareMesgs: [
      { manufacturer: "garmin", version: "12.00" },
      { manufacturer: "stryd", version: "2.0" },
    ],
    deviceAuxBatteryInfoMesgs: [{ deviceIndex: 1, batteryStatus: "good" }],
  },
};

describe("normalizeGarmin — degenerate inputs", () => {
  test("undefined → canonical empty shape", () => {
    expect(normalizeGarmin(undefined)).toEqual({
      metadata: {},
      deviceInfo: [],
      session: {},
      laps: [],
      records: [],
    });
  });

  test("{} → canonical empty shape", () => {
    expect(normalizeGarmin({})).toEqual({
      metadata: {},
      deviceInfo: [],
      session: {},
      laps: [],
      records: [],
    });
  });

  test("messages: null → canonical empty shape", () => {
    expect(normalizeGarmin({ messages: null })).toEqual({
      metadata: {},
      deviceInfo: [],
      session: {},
      laps: [],
      records: [],
    });
  });

  test("messages: non-object string → canonical empty shape", () => {
    expect(normalizeGarmin({ messages: "not-an-object" })).toEqual({
      metadata: {},
      deviceInfo: [],
      session: {},
      laps: [],
      records: [],
    });
  });
});

describe("normalizeGarmin — metadata", () => {
  test("sport and subSport from session (session beats sport row)", () => {
    const result = normalizeGarmin(FULL_GARMIN_RAW);
    expect(result.metadata.sport).toBe("running");
    expect(result.metadata.subSport).toBe("street");
  });

  test("name from session (session beats activity row)", () => {
    const result = normalizeGarmin(FULL_GARMIN_RAW);
    expect(result.metadata.name).toBe("Morning Run");
  });

  test("timestamp from session (session beats activity row)", () => {
    const result = normalizeGarmin(FULL_GARMIN_RAW);
    expect(result.metadata.timestamp).toBe("2024-01-01T08:05:00Z");
  });

  test("totalTimerTime and startTime from session", () => {
    const result = normalizeGarmin(FULL_GARMIN_RAW);
    expect(result.metadata.totalTimerTime).toBe(3600);
    expect(result.metadata.startTime).toBe("2024-01-01T08:00:00Z");
  });

  test("name falls back to activity when session has none", () => {
    const raw = {
      messages: {
        sessionMesgs: [{ sport: "running", timestamp: "2024-01-01T08:05:00Z" }],
        activityMesgs: [{ name: "Activity Name" }],
        lapMesgs: [],
        recordMesgs: [],
        fileIdMesgs: [],
        deviceInfoMesgs: [],
        sportMesgs: [],
        softwareMesgs: [],
        deviceAuxBatteryInfoMesgs: [],
      },
    };
    expect(normalizeGarmin(raw).metadata.name).toBe("Activity Name");
  });

  test("timestamp falls back to activity when session has none", () => {
    const raw = {
      messages: {
        sessionMesgs: [{ sport: "running" }],
        activityMesgs: [{ timestamp: "2024-01-01T08:05:00Z" }],
        lapMesgs: [],
        recordMesgs: [],
        fileIdMesgs: [],
        deviceInfoMesgs: [],
        sportMesgs: [],
        softwareMesgs: [],
        deviceAuxBatteryInfoMesgs: [],
      },
    };
    expect(normalizeGarmin(raw).metadata.timestamp).toBe("2024-01-01T08:05:00Z");
  });
});

describe("normalizeGarmin — deviceInfo order and tagging", () => {
  test("order: fileId, deviceInfo, software×2, deviceAuxBatteryInfo", () => {
    const result = normalizeGarmin(FULL_GARMIN_RAW);
    const sources = result.deviceInfo.map(
      (d) => `${String(d._source)}:${String(d._index)}`
    );
    expect(sources).toEqual([
      "fileId:0",
      "deviceInfo:0",
      "software:0",
      "software:1",
      "deviceAuxBatteryInfo:0",
    ]);
  });

  test("software rows carry their payload", () => {
    const result = normalizeGarmin(FULL_GARMIN_RAW);
    const sw = result.deviceInfo.filter((d) => d._source === "software");
    expect(sw).toHaveLength(2);
    expect(sw[0]).toMatchObject({
      _source: "software",
      _index: 0,
      manufacturer: "garmin",
      version: "12.00",
    });
    expect(sw[1]).toMatchObject({
      _source: "software",
      _index: 1,
      manufacturer: "stryd",
      version: "2.0",
    });
  });
});

describe("normalizeGarmin — software rows", () => {
  test("single softwareMesgs entry → one _source:software row at _index: 0", () => {
    const raw = {
      messages: {
        sessionMesgs: [],
        lapMesgs: [],
        recordMesgs: [],
        fileIdMesgs: [],
        deviceInfoMesgs: [],
        activityMesgs: [],
        sportMesgs: [],
        softwareMesgs: [{ version: "1.0" }],
        deviceAuxBatteryInfoMesgs: [],
      },
    };
    const result = normalizeGarmin(raw);
    const sw = result.deviceInfo.filter((d) => d._source === "software");
    expect(sw).toHaveLength(1);
    expect(sw[0]).toMatchObject({ _source: "software", _index: 0, version: "1.0" });
  });

  test("empty softwareMesgs → no _source:software rows in deviceInfo", () => {
    const raw = {
      messages: {
        sessionMesgs: [],
        lapMesgs: [],
        recordMesgs: [],
        fileIdMesgs: [],
        deviceInfoMesgs: [],
        activityMesgs: [],
        sportMesgs: [],
        softwareMesgs: [],
        deviceAuxBatteryInfoMesgs: [],
      },
    };
    const result = normalizeGarmin(raw);
    expect(result.deviceInfo.filter((d) => d._source === "software")).toHaveLength(0);
  });
});

describe("normalizeGarmin — laps", () => {
  test("numeric lapIndex from row is used; missing lapIndex falls back to position", () => {
    const result = normalizeGarmin(FULL_GARMIN_RAW);
    expect(result.laps).toHaveLength(3);
    expect(result.laps[0]?.lapIndex).toBe(0); // from row
    expect(result.laps[1]?.lapIndex).toBe(1); // from row
    expect(result.laps[2]?.lapIndex).toBe(2); // positional — no lapIndex key on row
  });

  test("null lapIndex falls back to positional index", () => {
    // Garmin SDK never emits null lapIndex; this confirms the assembler's
    // positional-fallback rule for non-numeric values.
    const raw = {
      messages: {
        sessionMesgs: [],
        lapMesgs: [
          { lapIndex: null, totalTimerTime: 300 },
          { lapIndex: 1, totalTimerTime: 600 },
        ],
        recordMesgs: [],
        fileIdMesgs: [],
        deviceInfoMesgs: [],
        activityMesgs: [],
        sportMesgs: [],
        softwareMesgs: [],
        deviceAuxBatteryInfoMesgs: [],
      },
    };
    const result = normalizeGarmin(raw);
    expect(result.laps[0]?.lapIndex).toBe(0); // null → positional
    expect(result.laps[1]?.lapIndex).toBe(1); // numeric → kept
  });
});

describe("normalizeGarmin — records", () => {
  test("records length matches recordMesgs; keys preserved (no FFP rename)", () => {
    const result = normalizeGarmin(FULL_GARMIN_RAW);
    expect(result.records).toHaveLength(2);
    expect(result.records[0]).toMatchObject({
      timestamp: "2024-01-01T08:00:00Z",
      heartRate: 140,
    });
  });
});

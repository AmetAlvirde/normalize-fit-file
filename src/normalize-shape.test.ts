import { describe, expect, test } from "bun:test";
import { type Extracted, type Pass, applyPasses, assembleNormalized } from "./normalize-shape";

const EMPTY_EXTRACTED: Extracted = {
  sessions: [],
  laps: [],
  records: [],
  fileIds: [],
  devices: [],
  sports: [],
};

describe("applyPasses", () => {
  test("empty pass list returns a structurally-equal new array", () => {
    const input = [{ a: 1 }, { b: 2 }];
    const result = applyPasses(input, []);
    expect(result).toEqual(input);
    expect(result).not.toBe(input);
  });

  test("single pass is applied exactly once", () => {
    const callLog: number[] = [];
    const track: Pass = (rows) => {
      callLog.push(rows.length);
      return rows.map((r) => ({ ...r, tagged: true }));
    };
    const result = applyPasses([{ a: 1 }], [track]);
    expect(callLog).toEqual([1]);
    expect(result[0]).toMatchObject({ a: 1, tagged: true });
  });

  test("two passes are applied left-to-right", () => {
    const order: string[] = [];
    const passA: Pass = (rows) => {
      order.push("A");
      return rows.map((r) => ({ ...r, fromA: true }));
    };
    const passB: Pass = (rows) => {
      order.push("B");
      return rows.map((r) => ({ ...r, fromB: true }));
    };
    const result = applyPasses([{ x: 1 }], [passA, passB]);
    expect(order).toEqual(["A", "B"]);
    expect(result[0]).toMatchObject({ x: 1, fromA: true, fromB: true });
  });

  test("empty rows through any pass list returns empty array", () => {
    const identity: Pass = (rows) => rows;
    const result = applyPasses([], [identity]);
    expect(result).toEqual([]);
  });
});

describe("assembleNormalized", () => {
  test("empty Extracted yields the canonical empty shape", () => {
    const result = assembleNormalized(EMPTY_EXTRACTED);
    expect(result.deviceInfo).toEqual([]);
    expect(result.session).toEqual({});
    expect(result.laps).toEqual([]);
    expect(result.records).toEqual([]);
    expect(result.metadata.sport).toBeUndefined();
    expect(result.metadata.name).toBeUndefined();
    expect(result.metadata.timestamp).toBeUndefined();
  });

  test("metadata — session name and timestamp take precedence over all fallbacks", () => {
    const result = assembleNormalized({
      ...EMPTY_EXTRACTED,
      sessions: [{ name: "Session Name", timestamp: "2020-01-01T00:10:00Z" }],
      fileIds: [{ timeCreated: "2020-01-01T00:00:00Z" }],
      rootName: "Root Name",
    });
    expect(result.metadata.name).toBe("Session Name");
    expect(result.metadata.timestamp).toBe("2020-01-01T00:10:00Z");
  });

  test("metadata — fileId.timeCreated used when session has no timestamp", () => {
    const result = assembleNormalized({
      ...EMPTY_EXTRACTED,
      fileIds: [{ timeCreated: "2020-01-01T00:00:00Z" }],
    });
    expect(result.metadata.timestamp).toBe("2020-01-01T00:00:00Z");
  });

  test("metadata — rootName used when session has no name", () => {
    const result = assembleNormalized({
      ...EMPTY_EXTRACTED,
      rootName: "Root Name",
    });
    expect(result.metadata.name).toBe("Root Name");
  });

  test("session-zero spreads correctly; lapIndex falls back to position when missing", () => {
    const result = assembleNormalized({
      ...EMPTY_EXTRACTED,
      sessions: [{ totalDistance: 5000, sport: "running" }],
      laps: [
        { totalTimerTime: 300 },
        { lapIndex: 2, totalTimerTime: 600 },
      ],
    });
    expect(result.session).toMatchObject({ totalDistance: 5000 });
    expect(result.laps[0]?.lapIndex).toBe(0);
    expect(result.laps[1]?.lapIndex).toBe(2);
  });

  test("deviceInfo — fileIds, devices, single-element software array, and deviceAuxBattery tagged correctly", () => {
    const result = assembleNormalized({
      ...EMPTY_EXTRACTED,
      fileIds: [{ manufacturer: "garmin" }],
      devices: [{ product: "forerunner" }],
      software: [{ version: "1.0" }],
      deviceAuxBattery: [{ status: "good" }],
    });
    const bySource = Object.fromEntries(
      result.deviceInfo.map((d) => [String(d._source), d])
    );
    expect(bySource["fileId"]).toMatchObject({ manufacturer: "garmin", _source: "fileId", _index: 0 });
    expect(bySource["deviceInfo"]).toMatchObject({ product: "forerunner", _source: "deviceInfo", _index: 0 });
    expect(bySource["software"]).toMatchObject({ version: "1.0", _source: "software", _index: 0 });
    expect(bySource["deviceAuxBatteryInfo"]).toMatchObject({ status: "good", _source: "deviceAuxBatteryInfo", _index: 0 });
  });

  test("deviceInfo — two-element software array produces two rows with _index 0 and 1", () => {
    const result = assembleNormalized({
      ...EMPTY_EXTRACTED,
      software: [{ version: "1.0" }, { version: "2.0" }],
    });
    const sw = result.deviceInfo.filter((d) => d._source === "software");
    expect(sw).toHaveLength(2);
    expect(sw[0]).toMatchObject({ _source: "software", _index: 0, version: "1.0" });
    expect(sw[1]).toMatchObject({ _source: "software", _index: 1, version: "2.0" });
  });

  test("deviceInfo — empty software array produces no _source:software rows", () => {
    const result = assembleNormalized({
      ...EMPTY_EXTRACTED,
      software: [],
    });
    expect(result.deviceInfo.filter((d) => d._source === "software")).toHaveLength(0);
  });
});

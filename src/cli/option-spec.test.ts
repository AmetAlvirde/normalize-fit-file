import { describe, expect, test } from "bun:test";
import { mkdirSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseTokens, resolveFormatAndOutput, type ParseSpec } from "./option-spec";

const valueFlagSpec: ParseSpec = {
  positionals: { min: 0, max: 1, missingMessage: "Missing positional" },
  flags: [
    {
      long: "--flag",
      short: "-f",
      value: "required",
      key: "flag",
      parse: raw => raw,
      onValue: (state, parsed) => {
        state.flag = parsed;
      },
    },
    {
      long: "--raw",
      short: "-r",
      value: "none",
      key: "raw",
      onPresent: state => {
        state.raw = true;
      },
    },
  ],
};

describe("parseTokens", () => {
  test("boolean flag sets state on presence and stays unset when absent", () => {
    const spec: ParseSpec = {
      positionals: { min: 0, max: 1, missingMessage: "Missing positional" },
      flags: [
        {
          long: "--raw",
          short: "-r",
          value: "none",
          key: "raw",
          onPresent: state => {
            state.raw = true;
          },
        },
      ],
    };

    expect(parseTokens(["--raw", "activity.fit"], spec)).toEqual({
      positionals: ["activity.fit"],
      state: { raw: true },
    });
    expect(parseTokens(["activity.fit"], spec)).toEqual({
      positionals: ["activity.fit"],
      state: {},
    });
    expect(parseTokens(["-r"], spec)).toEqual({
      positionals: [],
      state: { raw: true },
    });
  });

  test("required-value flag accepts separated and equals syntax", () => {
    expect(parseTokens(["--flag", "one"], valueFlagSpec).state).toEqual({ flag: "one" });
    expect(parseTokens(["--flag=two"], valueFlagSpec).state).toEqual({ flag: "two" });
    expect(parseTokens(["-f", "three"], valueFlagSpec).state).toEqual({ flag: "three" });
    expect(parseTokens(["-f=four"], valueFlagSpec).state).toEqual({ flag: "four" });
  });

  test("required-value flag rejects empty equals RHS", () => {
    expect(() => parseTokens(["--flag="], valueFlagSpec)).toThrow(/--flag requires a value/);
    expect(() => parseTokens(["-f="], valueFlagSpec)).toThrow(/-f requires a value/);
  });

  test("unknown long flag throws", () => {
    expect(() => parseTokens(["--verbose"], valueFlagSpec)).toThrow(/Unknown option: --verbose/);
  });

  test("value-required flag with no value throws for long and short labels", () => {
    expect(() => parseTokens(["--flag"], valueFlagSpec)).toThrow(/--flag requires a value/);
    expect(() => parseTokens(["--flag", "-r"], valueFlagSpec)).toThrow(
      /--flag requires a value/
    );
    expect(() => parseTokens(["-f"], valueFlagSpec)).toThrow(/-f requires a value/);
    expect(() => parseTokens(["-f", "--raw"], valueFlagSpec)).toThrow(/-f requires a value/);
  });

  test("positionals below min throw the spec missing message", () => {
    const spec: ParseSpec = {
      positionals: { min: 1, max: 1, missingMessage: "Missing FIT file path" },
      flags: [],
    };

    expect(() => parseTokens([], spec)).toThrow(/Missing FIT file path/);
  });

  test("positionals above max throw extra arguments", () => {
    const spec: ParseSpec = {
      positionals: { min: 1, max: 1, missingMessage: "Missing FIT file path" },
      flags: [],
    };

    expect(() => parseTokens(["a.fit", "b.fit", "c.fit"], spec)).toThrow(
      /Unexpected extra arguments: b.fit c.fit/
    );
  });
});

describe("resolveFormatAndOutput", () => {
  const cwd = process.cwd();

  test("explicit format conflicts with a different output file extension", () => {
    expect(() =>
      resolveFormatAndOutput({
        defaultBasename: "activity",
        formatExplicit: "json",
        outputOpt: "out.yaml",
      })
    ).toThrow(/--format json conflicts with output file extension \(inferred yaml\)/);
  });

  test("output ending in slash appends the default basename", () => {
    expect(
      resolveFormatAndOutput({ defaultBasename: "activity", outputOpt: "exports/" })
    ).toEqual({
      format: "json",
      output: resolve(cwd, "exports", "activity.json"),
    });
  });

  test("existing output directory appends the default basename", () => {
    const dir = join(cwd, "_option_spec_tmp_dir");
    mkdirSync(dir, { recursive: true });
    try {
      expect(resolveFormatAndOutput({ defaultBasename: "thing", outputOpt: dir })).toEqual({
        format: "json",
        output: resolve(dir, "thing.json"),
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("default basename function receives positionals", () => {
    expect(
      resolveFormatAndOutput({
        defaultBasename: positionals => basename(positionals[0]!).replace(/\.fit$/i, "") || "activity",
        positionals: ["data/ride.fit"],
        formatExplicit: "yaml",
      })
    ).toEqual({
      format: "yaml",
      output: resolve(cwd, "ride.yaml"),
    });
  });

  test("literal default basename is used for default output", () => {
    expect(resolveFormatAndOutput({ defaultBasename: "comparison-report" })).toEqual({
      format: "json",
      output: resolve(cwd, "comparison-report.json"),
    });
  });
});

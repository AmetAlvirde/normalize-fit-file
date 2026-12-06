import { basename } from "node:path";
import {
  parseFormatValue as parseOptionFormatValue,
  parseTokens,
  resolveFormatAndOutput,
  type ParseSpec,
} from "./option-spec";

export type CliArgs = {
  fitPath: string;
  format: "json" | "yaml";
  output: string;
  raw: boolean;
  sample: number | undefined;
};

export type CompareArgs = {
  fileA: string;
  fileB: string;
  labelA: string;
  labelB: string;
  format: "json" | "yaml";
  output: string;
};

function labelFromPath(filePath: string): string {
  const base = basename(filePath);
  return base.replace(/\.[^.]+$/, "") || base;
}

/**
 * Report labels for the two compare inputs. When both basenames give the same
 * label (e.g. `garmin/race.json` vs `ffp/race.json`), the report keys would
 * collide and side A would be overwritten, so `-a` / `-b` is appended.
 */
function compareLabels(fileA: string, fileB: string): { labelA: string; labelB: string } {
  const labelA = labelFromPath(fileA);
  const labelB = labelFromPath(fileB);
  if (labelA !== labelB) return { labelA, labelB };
  return { labelA: `${labelA}-a`, labelB: `${labelB}-b` };
}

/**
 * Inserts `-raw` before the file extension (e.g. `a.json` → `a-raw.json`).
 * Paths without a usable extension get `-raw` appended.
 */
export function rawOutputPath(outputPath: string): string {
  const dot = outputPath.lastIndexOf(".");
  const base = dot === -1 ? outputPath : outputPath.slice(0, dot);
  const hasExtension =
    dot > 0 &&
    dot < outputPath.length - 1 &&
    base.length > 0 &&
    !base.endsWith("/") &&
    !base.endsWith("\\");
  if (!hasExtension) return `${outputPath}-raw`;
  return `${outputPath.slice(0, dot)}-raw${outputPath.slice(dot)}`;
}

const parseCliArgsSpec: ParseSpec = {
  positionals: {
    min: 1,
    max: 1,
    missingMessage: "Missing FIT file path (positional argument)",
  },
  flags: [
    {
      long: "--format",
      short: "-f",
      value: "required",
      key: "format",
      parse: parseOptionFormatValue,
      onValue: (state, parsed) => {
        state.format = parsed;
      },
    },
    {
      long: "--output",
      short: "-o",
      value: "required",
      key: "output",
      parse: raw => raw,
      onValue: (state, parsed) => {
        state.output = parsed;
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
    {
      long: "--sample",
      short: "-s",
      value: "required",
      key: "sample",
      parse: raw => {
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 1) {
          throw new Error(`Invalid --sample value: ${raw}`);
        }
        return Math.floor(n);
      },
      onValue: (state, parsed) => {
        state.sample = parsed;
      },
    },
  ],
};

const parseCompareArgsSpec: ParseSpec = {
  positionals: {
    min: 2,
    max: 2,
    missingMessage: "Missing normalized file paths (need two positional arguments)",
  },
  flags: [
    {
      long: "--format",
      short: "-f",
      value: "required",
      key: "format",
      parse: parseOptionFormatValue,
      onValue: (state, parsed) => {
        state.format = parsed;
      },
    },
    {
      long: "--output",
      short: "-o",
      value: "required",
      key: "output",
      parse: raw => raw,
      onValue: (state, parsed) => {
        state.output = parsed;
      },
    },
  ],
};

/**
 * Parses parse-ffp / parse-garmin argv (subcommand args only, not full `process.argv`).
 */
export function parseCliArgs(argv: string[]): CliArgs {
  const parsed = parseTokens(argv, parseCliArgsSpec);
  const fitPath = parsed.positionals[0]!;
  const { format, output } = resolveFormatAndOutput({
    positionals: parsed.positionals,
    defaultBasename: positionals => basename(positionals[0]!).replace(/\.fit$/i, "") || "activity",
    formatExplicit: parsed.state.format as "json" | "yaml" | undefined,
    outputOpt: parsed.state.output as string | undefined,
  });

  return {
    fitPath,
    format,
    output,
    raw: parsed.state.raw === true,
    sample: parsed.state.sample as number | undefined,
  };
}

/**
 * Parses compare subcommand argv (two normalized files, optional -f/-o).
 */
export function parseCompareArgs(argv: string[]): CompareArgs {
  const parsed = parseTokens(argv, parseCompareArgsSpec);
  const fileA = parsed.positionals[0]!;
  const fileB = parsed.positionals[1]!;
  const { format, output } = resolveFormatAndOutput({
    defaultBasename: "comparison-report",
    formatExplicit: parsed.state.format as "json" | "yaml" | undefined,
    outputOpt: parsed.state.output as string | undefined,
  });

  return {
    fileA,
    fileB,
    ...compareLabels(fileA, fileB),
    format,
    output,
  };
}

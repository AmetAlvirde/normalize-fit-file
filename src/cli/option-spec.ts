import { existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

export type FlagLong = `--${string}`;
export type FlagShort = `-${string}`;

export type FlagSpec<T> =
  | {
      long: FlagLong;
      short?: FlagShort;
      value: "none";
      key: string;
      onPresent: (state: Record<string, unknown>) => void;
    }
  | {
      long: FlagLong;
      short?: FlagShort;
      value: "required";
      key: string;
      parse: (raw: string) => T;
      onValue: (state: Record<string, unknown>, parsed: T) => void;
    };

export type Positionals = {
  min: number;
  max: number;
  missingMessage: string;
};

export type ParseSpec = {
  positionals: Positionals;
  flags: ReadonlyArray<FlagSpec<unknown>>;
};

export type ParsedTokens = {
  positionals: string[];
  state: Record<string, unknown>;
};

export type FormatOutput = {
  format: "json" | "yaml";
  output: string;
};

export type OutputResolution = {
  defaultBasename: string | ((positionals: string[]) => string);
  positionals?: string[];
  formatExplicit?: "json" | "yaml" | undefined;
  outputOpt?: string | undefined;
};

export function parseFormatValue(value: string): "json" | "yaml" {
  const v = value.toLowerCase();
  if (v === "json") return "json";
  if (v === "yaml") return "yaml";
  throw new Error(`Invalid --format value: ${value} (expected json or yaml)`);
}

export function parseTokens(argv: string[], spec: ParseSpec): ParsedTokens {
  const flags = new Map<string, FlagSpec<unknown>>();
  for (const flag of spec.flags) {
    flags.set(flag.long, flag);
    if (flag.short != null) flags.set(flag.short, flag);
  }

  const positionals: string[] = [];
  const state: Record<string, unknown> = {};

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    const eq = token.indexOf("=");
    const optionKey = eq === -1 ? token : token.slice(0, eq);
    const flag = flags.get(optionKey);

    if (flag != null) {
      if (flag.value === "none") {
        if (eq !== -1) throw new Error(`Unknown option: ${token}`);
        flag.onPresent(state);
        continue;
      }

      const { value, endIndex } = readOptionValue(argv, i, optionKey);
      flag.onValue(state, flag.parse(value));
      i = endIndex;
      continue;
    }

    if (token.startsWith("-")) {
      throw new Error(`Unknown option: ${token}`);
    }

    positionals.push(token);
  }

  if (positionals.length < spec.positionals.min) {
    throw new Error(spec.positionals.missingMessage);
  }
  if (positionals.length > spec.positionals.max) {
    throw new Error(`Unexpected extra arguments: ${positionals.slice(spec.positionals.max).join(" ")}`);
  }

  return { positionals, state };
}

export function resolveFormatAndOutput(r: OutputResolution): FormatOutput {
  const positionals = r.positionals ?? [];
  const defaultBase =
    typeof r.defaultBasename === "function" ? r.defaultBasename(positionals) : r.defaultBasename;
  const inferredFromOutput =
    r.outputOpt != null && !isOutputDirectory(r.outputOpt)
      ? inferFormatFromOutputPath(r.outputOpt)
      : undefined;

  if (
    r.formatExplicit != null &&
    inferredFromOutput != null &&
    r.formatExplicit !== inferredFromOutput
  ) {
    throw new Error(
      `--format ${r.formatExplicit} conflicts with output file extension (inferred ${inferredFromOutput})`
    );
  }

  const format = r.formatExplicit ?? inferredFromOutput ?? "json";

  let output: string;
  if (r.outputOpt == null) {
    output = resolve(process.cwd(), `${defaultBase}.${format}`);
  } else if (isOutputDirectory(r.outputOpt)) {
    const dir = r.outputOpt.replace(/[/\\]+$/, "") || ".";
    output = resolve(process.cwd(), join(dir, `${defaultBase}.${format}`));
  } else {
    output = resolve(process.cwd(), r.outputOpt);
  }

  return { format, output };
}

function readOptionValue(
  argv: string[],
  i: number,
  flagLabel: string
): { value: string; endIndex: number } {
  const token = argv[i]!;
  const eq = token.indexOf("=");
  if (eq !== -1) {
    const value = token.slice(eq + 1);
    if (value === "") throw new Error(`${flagLabel} requires a value`);
    return { value, endIndex: i };
  }
  const next = argv[i + 1];
  if (next == null || next.startsWith("-")) {
    throw new Error(`${flagLabel} requires a value`);
  }
  return { value: next, endIndex: i + 1 };
}

function inferFormatFromOutputPath(outputPath: string): "json" | "yaml" | undefined {
  const lower = outputPath.toLowerCase();
  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) return "yaml";
  if (lower.endsWith(".json")) return "json";
  return undefined;
}

function isOutputDirectory(outputPath: string): boolean {
  if (outputPath.endsWith("/") || outputPath.endsWith("\\")) return true;
  try {
    return existsSync(outputPath) && statSync(outputPath).isDirectory();
  } catch {
    return false;
  }
}

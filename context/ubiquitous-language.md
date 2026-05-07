# Ubiquitous language

Terms used in code, docs, PRDs, ADRs, and conversation. The source of truth
for runtime types is `src/index.ts`; this file defines the shared vocabulary
that surrounds them.

## Core domain

- **Normalized shape / `NormalizedFitData`** — the vendor-neutral object
  produced by any adapter: `{ metadata, deviceInfo, session, laps, records }`.
- **Adapter (vendor adapter)** — code that turns a vendor-specific parser
  result into the normalized shape. Today: `normalizeFFP`,
  `normalizeGarmin`. Future adapters share the same target shape.
- **Extractor** — the part of an adapter that pulls raw row arrays and
  first-of objects from a parser result. Distinct from the assembly step
  that builds the normalized shape.
- **Extracted** — the vendor-agnostic intermediate bundle returned by an
  extractor. Carries already-pass-applied row arrays plus first-of objects,
  ready for the assembler to consume.
- **Assembler** — the shared function (`assembleNormalized`) that takes
  an `Extracted` bundle and produces a `NormalizedFitData`. Lives in one
  module; every vendor adapter routes through it.
- **Pass** — a row-key transformation applied to an array of rows. Pass 1
  maps FIT `snake_case` → camelCase. Pass 2 maps Stryd-style display labels
  → camelCase. Passes are ordered.
- **Field rename / collision policy** — sorted iteration; first write
  wins; equal duplicates skipped; conflicting target keeps existing value.
  Identical across pass 1 and pass 2.

## Comparison

- **Compare report / `CompareReport`** — the structured diff between two
  normalized files. Includes field coverage, value agreement, record
  completeness, type-quality drift.
- **Label** — a human-readable name for one side of a comparison, derived
  from the input file's basename (e.g. `race-garmin`). Labels appear in
  the report's external shape; internal computation uses stable `a`/`b`.
- **Internal keys (`a`/`b`)** — fixed property names used by comparison
  computation inside `CompareReport` (`sources.a`, `recordCompleteness.b`,
  `aOnly`/`bOnly`, `aTypes`/`bTypes`). They are stable and label-agnostic.
- **Label boundary** — the single `applyLabels(report, labelA, labelB)` step
  that rewrites internal `a`/`b`-based keys into user-visible label-keyed
  fields without changing report structure or values.
- **Float tolerance** — fixed 0.001 for numeric value agreement.

## Vendors

- **FFP** — `fit-file-parser`, the npm package. Not the FIT spec itself.
  When this glossary says "FFP output" it means `parser.parseAsync(...)`'s
  return value.
- **Garmin SDK** — `@garmin/fitsdk`, optional dependency. Provides
  `Decoder` + `Stream`.
- **Stryd** — running power vendor whose developer fields are exposed by
  FFP under human-readable display labels (e.g. `"Air Power"`).

## SDP terms

- **Cycle** — a bounded unit of work with one PRD. Has a numbered slug
  (e.g. `01-foundations`) under `context/cycles/`.
- **Parent issue** — a structural piece of the cycle's PRD. Tracks code
  change, not scaffolding.
- **Sub-issue** — a slice of a parent issue, sized for a single
  implementation pass.
- **ADR** — Architectural Decision Record. Used when a decision is
  hard-to-reverse and was a real trade-off, not a default.

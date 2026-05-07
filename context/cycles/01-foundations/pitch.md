# Cycle 01-foundations — Elevator pitch

**Problem:** the package's vendor handling, compare reporting, and CLI option
parsing each carry duplication and tangled concerns that make any future vendor,
report-shape, or CLI change cost more than it should.

**Who:** the maintainer (single-author project today) and the package's one real
npm consumer who depends on `src/index.ts` exports and the current CLI flag
surface.

**Gap:** every vendor adapter (`normalizeFFP`, `normalizeGarmin`) reassembles the
same `{ metadata, deviceInfo, session, laps, records }` shape with parallel
metadata-merge logic. The compare module is a 539-line async function where
computation, label-keying, and console rendering are interleaved, so any rename
of the report shape ripples through five helpers and the test suite. The two
CLI argument parsers (`parseCliArgs`, `parseCompareArgs`) are ~80% identical.
None of these are bugs — they are structural friction that compounds with each
new vendor or feature.

**Distinction:** this cycle is **internal refactor only**. Public exports from
`src/index.ts`, the three CLI subcommands, the flag set, and the report's
externally-visible shape are unchanged. What changes is the seams behind them:
a single `assembleNormalized` consumed by extractors, a typed `CompareReport`
with stable internal keys plus a label-applying boundary, and one shared
option-spec CLI parser. Subsequent cycles (new vendor, `developerFields`
parity, new metrics) become additive rather than invasive.

**Form / access surface:** unchanged. ESM + CJS library exports from
`src/index.ts`. CLI subcommands `parse-ffp`, `parse-garmin`, `compare` with the
same flags. Same default output paths and report semantics.

## Architectural friction (for a future maintainer)

If you are reading this six months from now wondering why this cycle existed:

1. **No vendor seam.** `normalizeFFP` and `normalizeGarmin` independently
   extract raw rows *and* assemble the normalized shape. Adding a third vendor
   today means duplicating the assembly. The "vendor adapter" concept is
   implicit in two parallel files.
2. **No report data model.** `compare.ts` builds the user-visible report as it
   computes, mixing label-keyed property names with the diffing logic. The
   label scheme cannot be changed without touching every helper.
3. **CLI parser duplication.** `parseCliArgs` and `parseCompareArgs` share
   format inference, output-path resolution, `=`-syntax handling, and dir-vs-file
   detection — duplicated, with their own duplicated test coverage.
4. **Pass ordering as call-site convention.** `normalizeFFP` calls pass 1 then
   pass 2 across six row collections. The ordering is not a first-class concept;
   adding a third pass means hunting six call sites.

This cycle introduces one explicit seam for each: vendor adapter, report
model, option-spec parser, and a small ordered pass list. None of them changes
what the package does — only how the inside is shaped.

# Architectural Decision Records

ADRs capture decisions that are hard to reverse, surprising without
context, and the result of a real trade-off. They are not change logs.

## Index

- **[ADR-0001 — Vendor adapter seam](./0001-vendor-adapter-seam.md).** Split
  each vendor adapter into an extractor + a shared assembler that builds the
  normalized shape. Drives parent P2 of cycle `01-foundations`. Accepted in
  sub-issue #04a. Amended in sub-issue #04b: `Extracted.software` widened to an
  array to preserve all Garmin software rows without dropping data.

- **[ADR-0002 — Stable internal report keys with labels at the boundary](./0002-stable-internal-report-keys.md).**
  The compare report computes against fixed internal keys (`a` / `b`) and
  applies user-facing labels in a single boundary step. Drives parent P3 of
  cycle `01-foundations`.

## Planned (cycle `01-foundations`)

## Format

Each ADR lives in `NNNN-short-slug.md` with: context, decision, status,
consequences, alternatives considered. Add the link to the index above
when it lands.

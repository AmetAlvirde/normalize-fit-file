# AAR -- Cycle 01-foundations

1. **Did it go as planned? Yes** -- the cycle established the vendor adapter seam, typed compare report boundary, and shared CLI option parser while preserving the public library and CLI surfaces.

2. **What changed from the PRD plan:**

- Parent numbering in the implemented issue folders is `#04`, `#05`, and `#09`, while the PRD goal notes refer to the earlier P2/P3/P4 planning labels. The scope still maps cleanly: vendor adapter seam, typed compare report, and shared CLI option parser.
- The vendor seam widened `Extracted.software` from a single object to an array to preserve Garmin's multi-row software messages. ADR-0001 was amended for that decision.
- The compare carve-up used a flat module split (`compare-report.ts`, `compare-labels.ts`, `compare-render.ts`) instead of deeper category-scoped compute modules.
- The CLI parser uses a declarative `ParseSpec` object rather than a builder or broader tagged union. No ADR was added because the design is internal, recoverable, and self-explanatory after both parser migrations.
- The raw parent #09 LOC criterion was not met as written: `fit-path.ts` plus `option-spec.ts` is 348 lines after closure. The substantive objective was met: duplicated option-token parsing, `=` value parsing, format/output conflict logic, directory-vs-file detection, and default-path resolution now live in one module.

3. **ADRs made during this cycle:**

- ADR-0001 -- Vendor adapter seam. See `context/adr/README.md`.
- ADR-0002 -- Stable internal report keys with labels at the boundary. See `context/adr/README.md`.

4. **New considerations or constraints surfaced:**

- Behavior preservation was the controlling constraint across all parents; unchanged regression tests plus new seam tests were the executable guardrails.
- Garmin's decoded shape can expose message families as arrays where FFP exposes a singleton-like object. Future adapter work should audit message family cardinality before choosing `Extracted` field shapes.
- The compare module split is intentionally shallow until a second caller or larger compute surface creates pressure for category-level modules.
- The shared parser reports the full token for unknown options with `=value` syntax. For compare, this is a narrow wording difference for rejected flags such as `--sample=3`, accepted to avoid reintroducing command-specific rejected-flag parsing.

5. **Proposed future features or ideas:**

- Add another vendor adapter using the extractor-plus-assembler seam.
- Revisit `developerFields` shape parity from `docs/followup-key-aliasing.md` in a later cycle.
- Extract shared tiny adapter helpers such as object-array coercion if a third adapter creates rule-of-three pressure.

6. **Patterns across parent issue AARs:**

- Each parent shipped as an independently publishable additive minor and left the existing public API stable.
- Internal types and parser primitives stayed out of `src/index.ts`.
- New seam tests were added only where they made the internal boundary executable; existing CLI-facing tests remained the behavior-preservation guard.

7. **Carry-forward to the next cycle:**

- No required carry-forward flags.
- Release prep for `1.5.0` is included with this closure: `package.json` is bumped and `CHANGELOG.md` has a `1.5.0` entry.
- Tag `1.5.0` after this release-prep commit is merged.

8. **Cycle decision: feature complete** -- the `01-foundations` structural-seam cycle is complete and the product still matches `context/product.md`; the next work can start as a new feature or refactor cycle without reframing the product.

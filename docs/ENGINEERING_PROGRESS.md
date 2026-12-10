# Engineering progress — 2026-12-09

## Completed in this iteration

- Installed the pinned Python toolchain in an ignored `.venv` and Chromium via
  Playwright.
- Restored and ran all synthetic browser assertions: 61 contract/UI checks
  pass. The unpacked MV3 installation check passes too (62 total).
- Ran real Angular fixtures for 12, 14–22. Each passed development, production,
  standalone where supported, and zoneless where supported.
- Fixed test harnesses to supply the schema-1 wire envelope and to load the
  protocol module when evaluating compiled panel code. These were test harness
  defects caused by the protocol boundary change; no behavioral assertions were
  relaxed.

## Deliberately open work

Performance benchmarks for 100/1,000/5,000 real components, coverage reporting,
full DevTools-panel E2E automation, lazy-route/dynamic/projection/deferred/SSR
fixtures, and a build-time bundled runtime remain incomplete. They are tracked
as release blockers, not claimed as complete.

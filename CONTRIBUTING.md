# Contributing

Use Node 20+ and Python 3.12+. Run `npm ci`, then `npm run format:check`,
`npm test`, `npm run test:browser`, and `npm run test:angular` before opening a
pull request. Do not commit `dist/` or generated Angular fixtures.

Changes crossing the inspected-page boundary need bounded runtime validation,
privacy review and a regression test. The collector must remain serializable as
a self-contained function because Chrome evaluates it in the inspected page.

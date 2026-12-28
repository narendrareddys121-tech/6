# Git Workflow

1. Update from `main`, then create a focused branch such as
   `feature/booking-estimates`.
2. Keep changes scoped; run the applicable tests, `npm run build`, and
   `npx prisma validate` when database schema changes.
3. Review `git status` and `git diff` before staging. Keep `.env`, credentials,
   generated output, and dependency folders out of commits.
4. Commit with a short, imperative summary. Include related migration and test
   updates in the same logical change.
5. Push the branch and open a pull request against `main`. CI runs dependency
   installation, Prisma generation, the workspace build, and the tests.
6. Review CI and the diff, then merge through GitHub. Avoid force-pushing shared
   history or committing directly to `main` for routine changes.

The workflow is defined in `.github/workflows/ci.yml`. CI passing proves the
automated checks pass in that runner; it does not certify external credentials,
provider services, or production deployment.

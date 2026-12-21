# Contributing to EventFlow AI

Thanks for helping improve EventFlow AI. This guide collects the workflow and checks already described in the README so a new contributor can get started without hunting through the documentation.

## Before you start

- Read the [README](README.md) for the architecture, local setup, and known limitations.
- Keep changes scoped to one concern per pull request.
- Never commit secrets. Local configuration belongs in `.env` (see `.env.example`); shared development secrets are managed through Infisical.

## Branch and commit conventions

- Branch from `master` using `feature/<task-id>-short-name` for feature work. Use a similarly short, descriptive prefix for fixes and documentation (for example `docs/contributing-guide`).
- Use [Conventional Commits](https://www.conventionalcommits.org/) and reference the task ID when one exists, for example `docs: add contributing guide`.

## Run and test locally

Start the backend stack and frontend as described in the README's "Run locally" section, then run the checks that match your change:

- Frontend: `npm test` in `frontend/angular-app`.
- Backend: `mvn test` in each service you changed.
- Documentation-only changes: verify every command, path, and link you touched against the repository.

## Pull requests

- Explain what changed and why, and note any behavior or configuration impact.
- Link the related issue or task when there is one.
- Make sure the relevant tests pass before requesting review.

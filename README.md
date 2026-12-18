# FHIR-IG-Workflows

Shared GitHub Actions workflows for building and releasing FHIR Implementation Guides created from [fhir-ig-template](https://github.com/regionstockholm/fhir-ig-template) (graphic profile: [fhir-graphic-profile](https://github.com/regionstockholm/fhir-graphic-profile)).

Based on [Inera-AB/fhir-ig-workflows](https://github.com/Inera-AB/fhir-ig-workflows). An IG repo keeps only short caller workflows that point here.

## Build and release are separate

- **Build** (`build.yml`, `pr-qa.yml`, `validate.yml`, `cleanup.yml`) runs on branches and pull requests and deploys only to the IG repo's own GitHub Pages.
- **Release** (`release.yml`) runs on a version tag and creates a GitHub Release **in the IG repo**. It never writes to `regionstockholm/pub`. The release is uploaded there manually, as a separate step.

## Workflows

| Workflow | What it does | Caller permissions |
|---|---|---|
| `build.yml` | Deploys `main` to the root and other branches to `branches/<branch>/` of the IG repo's GitHub Pages | `contents: write` |
| `release.yml` | Builds the IG and runs IG Publisher's publication mode (`-go-publish`) against a read-only copy of the web root in `regionstockholm/pub`. On a tag it creates a GitHub Release with `<package-id>-<version>-publication.zip` (new/changed files, paths from the root of the pub repo) and the package `.tgz`. On a branch it only saves the same files as a workflow artifact | `contents: write` |
| `prepare-release.yml` | Builds and packages the IG output without reading or modifying `regionstockholm/pub`. A tag creates a GitHub Release; a manual run on a branch saves workflow artifacts only | `contents: write` |
| `validate.yml` | Runs SUSHI and keeps the output as an artifact | — |
| `pr-qa.yml` | Builds the IG of a pull request and posts the QA summary as a comment | `contents: read`, `pull-requests: write` |
| `cleanup.yml` | Removes a deleted branch's build directory from `gh-pages` | `contents: write` |

Composite actions: `actions/setup-ig-tools` (Node, SUSHI, Java, Jekyll, package cache, pinned IG Publisher), `actions/qa-comment`, `actions/history-assets`.

## Releasing an IG

1. Set `version` in `sushi-config.yaml` and fill in `publication-request.json` (`desc` must be new for every release).
2. Tag without `v` prefix, matching the version: `git tag 1.0.0 && git push origin 1.0.0`.
3. Download `<package-id>-<version>-publication.zip` from the GitHub Release.
4. Manually unpack it from the root of a checkout of `regionstockholm/pub` (default web root `docs/fhir/implementationguide/<ig>`), review, and commit.

`pub-repo`, `pub-branch` and `web-dir` are inputs of `release.yml`; the IG folder is the last segment of the IG's `canonical`.

## Caller examples

```yaml
# .github/workflows/release.yml
name: Release
on:
  push:
    tags:
      - '[0-9]+.[0-9]+.[0-9]+'
      - '[0-9]+.[0-9]+.[0-9]+-*'
  workflow_dispatch:
permissions:
  contents: write
jobs:
  release:
    uses: regionstockholm/fhir-ig-workflows/.github/workflows/release.yml@v1
```

```yaml
# .github/workflows/publish.yml
name: Build IG
on:
  push:
    branches: [main, develop, 'feature/**', 'support/**']
  workflow_dispatch:
permissions:
  contents: write
jobs:
  build:
    uses: regionstockholm/fhir-ig-workflows/.github/workflows/build.yml@v1
```

`validate.yml`, `pr-qa.yml` and `cleanup.yml` are called the same way (see the permissions above; `cleanup` on `delete`, `pr-qa` on `pull_request`, `validate` on `push`/`pull_request`).

Other inputs: `tx-server` (`build`, `release`, `pr-qa`; defaults to R4, use `https://tx.fhir.org/r5` for R5), `publisher-version` (empty = pinned version in `actions/setup-ig-tools`), `java-memory` (`release`).

`prepare-release.yml` accepts `tx-server` (default `https://tx.fhir.org/r4`) and `publisher-version` (empty = pinned version).

PR QA uses FHIR R4 terminology validation by default. It retries a failed build once with the same server and falls back to `-tx n/a` only if a separate probe shows that the server is unavailable. The PR comment, workflow warning, and job summary explicitly flag that terminology validation was skipped; a clean but incomplete result is yellow, not green. If the server responds but the build fails, the check fails rather than falling back. Release preparation still requires the configured terminology server. Branch previews may also fall back without terminology validation and show a warning.

The pinned IG Publisher 3.0.11 includes the updated FHIR tooling package that defines `path-image-source`; older publisher builds can incorrectly report that base-template parameter as an unknown terminology code.

## Versions

Callers pin a major version, `@v1`, a moving tag to the latest `v1.x.y`. Breaking changes go to `v2`. Workflows refer to the composite actions by the same major version; to test a change, point a caller at a commit (`@<sha>`) and change the action references to the same commit.

## Development

```bash
node --test actions/qa-build/*.test.js actions/qa-comment/*.test.js
actionlint
```

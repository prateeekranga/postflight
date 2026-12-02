# Bitbucket Pipelines recipe

Use PostFlight as a content-quality gate before Bitbucket Pipelines accepts campaign changes. The step below installs the published CLI, scans `campaigns/`, and fails when strict-mode diagnostics block release.

Add this pipeline to `bitbucket-pipelines.yml`:

```yaml
image: node:20-bookworm-slim

pipelines:
  default:
    - step:
        name: Check campaign drafts
        script:
          - npm install --global @postflight/cli
          - postflight check campaigns/ --strict
```

Change `campaigns/` to the file or directory containing your drafts. The check runs locally and does not need publishing credentials or social-platform API keys.

For reproducible builds, replace `@postflight/cli` with a version your team has validated, such as `@postflight/cli@1.0.0`.

## Run only when campaign files change

For a large repository, add a `changesets` condition so the step runs only when Markdown campaign files are modified:

```yaml
pipelines:
  default:
    - step:
        name: Check campaign drafts
        condition:
          changesets:
            includePaths:
              - "campaigns/**"
        script:
          - npm install --global @postflight/cli
          - postflight check campaigns/ --strict
```

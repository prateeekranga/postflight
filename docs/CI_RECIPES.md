# CI recipes

PostFlight can reject a pipeline when a campaign contains an error-severity finding. The examples below install the published CLI, scan the repository's `campaigns/` directory, and use `--strict` so the job exits non-zero on blocking findings.

## GitLab CI

Add this job to `.gitlab-ci.yml`:

```yaml
postflight:
  image: node:20-bookworm-slim
  stage: test
  before_script:
    - npm install --global @postflight/cli
  script:
    - postflight check campaigns/ --strict
```

Change `campaigns/` to the file or directory that contains your drafts. The job does not need publishing credentials or platform API keys.

For reproducible builds, pin `@postflight/cli` to a version already validated by your team, for example `@postflight/cli@1.0.0`.

### Save a machine-readable report

To keep a SARIF report as a GitLab job artifact while still enforcing strict mode:

```yaml
postflight:
  image: node:20-bookworm-slim
  stage: test
  before_script:
    - npm install --global @postflight/cli
  script:
    - postflight check campaigns/ --format sarif --out postflight.sarif --strict
  artifacts:
    when: always
    paths:
      - postflight.sarif
```

`when: always` preserves the report even when PostFlight correctly blocks the job.

# CircleCI recipe

Use PostFlight as a content-quality gate before campaign files can move through a CircleCI workflow. The job below installs the published CLI, scans `campaigns/`, and fails when strict-mode diagnostics block release.

Add this job and workflow to `.circleci/config.yml`:

```yaml
version: 2.1

jobs:
  postflight:
    docker:
      - image: cimg/node:20.18
    steps:
      - checkout
      - run:
          name: Install PostFlight
          command: npm install --global @postflight/cli
      - run:
          name: Check campaign drafts
          command: postflight check campaigns/ --strict

workflows:
  verify-content:
    jobs:
      - postflight
```

Change `campaigns/` to the repository path containing your drafts. The check is local and does not need social-platform credentials or API keys.

For reproducible builds, replace `@postflight/cli` with a version your team has validated, such as `@postflight/cli@1.0.0`.


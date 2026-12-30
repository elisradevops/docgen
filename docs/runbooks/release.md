# Release and roll back

1. `npm run affected` lists what changed since each service's last tag.
2. `npm run bump -- <service>` on a branch; merge it by pull request. A library change means releasing content-control.
3. Run `pipelines/release.yml` with `dryRun` on, check the log, then run it with `dryRun` off.
4. Set the exact image tag in the deployment. Never deploy `latest`.

The build identity needs **Create tag**. Helper images (download-manager, s3-initializer, mongodb-initializer) have their version in a `VERSION` file.

**Roll back:** set the previous image tag. Back up MongoDB before any release that touches `mongodb-initializer`; an older image may not read upgraded data.

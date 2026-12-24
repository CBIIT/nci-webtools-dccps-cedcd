# Deploying CEDCD

The two manual workflows follow the [CBIIT Fargate app and worker template](https://github.com/CBIIT/nci-webtools-github-actions/blob/main/workflow-templates/fargate-app-worker-deploy.yml).
CEDCD builds a separate database image and runs it only on request. Both workflows use
the selected GitHub environment (`dev`, `qa`, `stage` or `prod`), its existing `AWS_ACCOUNT_ID`
and the OIDC role in `us-east-1`.

## Release order

1. Select a fixed release tag or keep the branch at the same commit throughout the release.
   For a coordinated procedure change, pause writes and preserve the previous app revision,
   images, routines and views. The workflows do not put the site into maintenance mode.
2. Run [Deploy CEDCD](../.github/workflows/deploy-app.yml) with the target `tier`. Wait for the
   job to finish, then verify the new web deployment is healthy in ECS. The workflow builds
   all three images, registers the web and importer task definitions and requests a web rollout.
   It does not wait for the service to stabilize.
3. When SQL changes are required, run [Run Database Update](../.github/workflows/update-db.yml)
   on the **same commit and tier**. Leave `db_script` blank for the React 19 release including
   P-33, P-34 and P-35. This refreshes procedures and views. Only enter a filename from
   [deploy_scripts](../database/deploy_scripts) when a reviewed migration is needed.
   Supply the basename alone, without a directory or quotes. It runs before procedures and views.
4. Open the task ARN printed by the database launch step in ECS. Check for a stopped task,
   exit code **0** from `data_import` and both completed schema files in CloudWatch.
   Check the affected application behavior
   before resuming writes. Refresh open browser tabs.

**Both workflows are launch-only.** Run them sequentially. They do not prevent overlapping
runs or verify that the revisions match. The database job launches the latest active revision
of the configured importer family, even if you select a different branch in Actions.

## AWS checklist

| Check | Expected configuration |
| --- | --- |
| GitHub role `power-user-github-actions-cicd` | Keep existing ECR push, SSM reads, ECS deployment, task launch, cleanup and `iam:PassRole` permissions. Neither workflow reads CloudWatch logs. |
| [Task execution role](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_execution_IAM_role.html) from `role_arn` | Verify ECR pull, `logs:CreateLogStream`, `logs:PutLogEvents`, `ssm:GetParameters` for task secrets and `kms:Decrypt` where a customer-managed key is used. The worker now needs the Datadog API key reference too. |
| SSM under `/analysistools/<tier>/cedcd/` | Retain `ecs_cluster`, `ecs_web_service`, `ecs_web_task`, `ecs_web_task_cpu_units`, `ecs_web_task_memory_units`, `data_import_task`, `role_arn`, `efs_filesystem_id`, `efs_access_point_id`, `subnet_ids` and `security_group_ids`. Use task family names without a revision and comma-separated IDs without brackets. Keep the app and MySQL secrets referenced by the [task definitions](../.github/aws). |
| CloudWatch Logs | The groups `/analysistools/<tier>/cedcd/web` and `/analysistools/<tier>/cedcd/data-import` must already exist. Worker stdout goes to `data-import/data_import/<task-id>`. Agent diagnostics use the `datadog-agent` prefix in each group. |
| Datadog and networking | Verify `api_key`, `log_endpoint_host` and `log_level` under `/analysistools/<tier>/datadog/`. Allow the Fargate tasks to pull the public Agent image and reach Datadog Gov (`ddog-gov.com`) and the configured log endpoint over HTTPS. Each Agent reserves 256 MiB. Check spare task memory and CPU, especially on the web service. The tracer connects to loopback inside each task. No public APM port is needed. |
| ECR | Keep timestamped images for rollback. The task definitions reference mutable `<component>-<ref>-latest` tags. Rolling back only the task revision may still pull a newer image. |

## Verification and recovery

- If the launch step returns `None` or no task ARN, check ECS for launch failures even if
  Actions is green. The database workflow does not check the worker exit code.
- On timeout, cancellation or a lost launch response,
  check ECS for a running task and verify the database before retrying. A worker can outlive
  Actions. Never assume a migration is safe to rerun. DDL can leave partial changes, so restore
  matching database definitions and web revision together if rollback is necessary.
- Check [Fargate Agent health](https://docs.datadoghq.com/integrations/aws-fargate/) and filter
  by `env:<tier>` and the release SHA in `version`. Update dashboards and monitors that used
  tier-prefixed service names. FireLens forwards Apache and backend stdout as `cedcd-frontend`
  and `cedcd-backend`. The [Node tracer](https://docs.datadoghq.com/tracing/trace_collection/dd_libraries/nodejs/)
  adds trace IDs to backend JSON logs and emits a `database.update` span for `cedcd-worker`.
  Worker logs stay in CloudWatch. SQL file contents are excluded from worker tracing.
  The backend no longer uses `log_dir` or a direct HTTP log transport. Keep the EFS mount for attachments.

## Local checks

Use Node 22+ (the images use Node 24) and Docker for the disposable MySQL suite.

```sh
actionlint .github/workflows/*.yml
npm --prefix database ci
npm --prefix server ci
npm --prefix server test
npm --prefix server run test:mysql
```

# FinSight repository instructions

FinSight turns financial statements into verifiable records and evidence-backed answers. The first public MVP supports bank and credit card statements. Read the [system design](docs/architecture/system-design.md), the relevant decision records, and the [project management guide](docs/PROJECT_MANAGEMENT.md) before changing a component.

## Native Codex development

- Start a backlog run only when the user authorizes it. The primary Codex session acts as the sole lead for FinSight. Follow the [multi-agent workflow](docs/CODEX_WORKFLOW.md) to select, claim, deliver, and verify one implementation issue at a time. After handing off the current issue, continue to the next eligible issue from the verified default branch. Keep prerequisites gated on verified delivery to that branch.
- The lead delegates independent work to the native specialists in `.codex/agents/`. Use at most three open subagent threads, including QA and review. Subagents execute their assignments and report back. They do not delegate further, claim issues, publish changes, or change GitHub state.
- The lead assigns exclusive write paths, coordinates shared contracts and owner-specific migrations, and integrates changes. Delegate verification to QA and review to a specialist who did not implement the change. The lead owns GitHub updates and delivery.
- Get explicit human approval for the specific architectural change, destructive operation, production deployment, or PR merge before acting. Escalate conflicts with an ADR or proposed changes to service boundaries, data ownership, or product milestones. Honor the current sandbox and permission settings.

## GitHub issue lifecycle

Implement one issue at a time. The lead can delegate independent subtasks within that issue. Read its scope, dependencies, and acceptance criteria. Use the **Status** field on the [FinSight Engineering project](https://github.com/users/sandeep-raj-saimon/projects/2/views/1) for every issue you pick up.

1. Before editing, verify ownership, add the issue to the project if needed, and set its status to **In Progress**. Verify the saved status and record the claim and branch as described in the workflow.
2. Reference the issue in the delivery commit or pull request. If acceptance still depends on review, checks, or additional work, keep the issue open. Use **In Review** while awaiting a required review.
3. Once the acceptance criteria and required checks are satisfied and the changes are on the default branch, set the project status to **Done** and verify it. Then close the GitHub issue as **Completed** and verify the closure. Use a plain issue reference such as `Refs #10` when a pull request or commit would otherwise auto-close the issue before the status update.
4. If a status update or closure fails, report the issue and the outstanding update. On retry, verify the current status and resume from the first incomplete step.

## Architecture and data protection

- Follow the [repository layout](README.md#repository-layout). Keep domain logic, data access, and migrations with the owning service.
- Use application interfaces, authorized APIs, or events across service boundaries. Only the owning service reads and writes its tables. Enforce tenant authorization server-side.
- Keep financial calculations deterministic and preserve source provenance. Treat document extraction and AI output as proposals until validated by the owning domain.
- Keep secrets and sensitive financial data out of source control, logs, and fixtures. Use synthetic fixtures and safe example configuration values.

## Checks

- Run `git diff --check` and the relevant component checks documented alongside the code. The root [README](README.md) describes the current development setup.
- Add or update tests for changed behavior, including relevant failure paths. When an API or event contract changes, update its schema, tests, and documentation in the same change.
- Record which checks ran and any gaps when handing off the issue.

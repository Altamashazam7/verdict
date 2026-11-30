# Runtime configuration

The Forge resolver selects a runtime for each assessment:

- If all live Jira, JSM, and Confluence settings are present and valid, it
  collects one `AssessmentContext` with `JiraIssueContextSource` and passes that
  same snapshot to all three repositories.
- If any required setting is missing, it uses the all-in-memory demo engine.
  The presentation model reports `runtimeMode: "demo"` and the Jira view labels
  the result **DEMO MODE**.
- If supplied settings are malformed or invalid, evaluation fails explicitly;
  invalid configuration does not silently select demo or return `READY`.

Set these variables in the Forge environment where the app is deployed.

## Required variables

| Variable | Format |
| --- | --- |
| `VERDICT_JIRA_APPROVAL_MODE` | `workflow-status` or `custom-field` |
| `VERDICT_JIRA_APPROVAL_FIELD_ID` | Required for `custom-field`, e.g. `customfield_12345` |
| `VERDICT_JIRA_APPROVAL_COMPLETE_VALUES` | Comma-separated complete status IDs or field values |
| `VERDICT_JIRA_APPROVAL_INCOMPLETE_VALUES` | Comma-separated incomplete status IDs or field values; use `__NULL__` for an unset custom field |
| `VERDICT_JIRA_ADR_FIELD_ID` | Jira custom field containing ADR IDs, content IDs, or canonical URLs |
| `VERDICT_JIRA_SERVICE_FIELD_ID` | Jira custom field containing service/system IDs |
| `VERDICT_JIRA_REQUIREMENT_FIELDS` | Non-empty JSON array described below |
| `VERDICT_JSM_PROJECT_KEY` | JSM service project key |
| `VERDICT_JSM_INCIDENT_ISSUE_TYPE_ID` | Numeric Jira issue type ID |
| `VERDICT_JSM_BLOCKING_PRIORITIES` | Comma-separated numeric priority IDs or exact priority names, e.g. `P1` |
| `VERDICT_JSM_REVIEW_PRIORITIES` | Comma-separated numeric priority IDs or exact priority names, e.g. `P2` |
| `VERDICT_JSM_SERVICE_COMPONENT_IDS` | Comma-separated numeric component IDs used for applicability |
| `VERDICT_CONFLUENCE_SPACE_KEY` | ADR Confluence space key |
| `VERDICT_CONFLUENCE_ADR_PROPERTY_KEY` | Content property key containing ADR metadata |
| `VERDICT_CONFLUENCE_ADR_SCHEMA_VERSION` | Currently must be `1` |

`VERDICT_JIRA_REQUIREMENT_FIELDS` is JSON with one entry per proposed
requirement. Its `valueType` must be `enum-id`, matching the current Confluence
comparison support:

```json
[
  {
    "key": "oauth.protocol",
    "fieldId": "customfield_10003",
    "valueType": "enum-id",
    "aliases": {
      "OAuth 2.0": "2.0",
      "OAuth 2.1": "2.1"
    },
    "normalizationRule": "oauth-protocol-enum-v1"
  }
]
```

The `aliases` map is optional. When provided, every Jira option must map to a
stable enum ID. Without aliases, the field's ID/value is used as-is.

## Optional variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `VERDICT_JIRA_SERVICE_KIND` | `service` | May be `service` or `system` |
| `VERDICT_JIRA_SERVICE_ALIASES` | none | JSON object mapping Jira service values to stable ADR service IDs |
| `VERDICT_JSM_SERVICE_NAME` | `configured service` | Human-readable service label in incident evidence |

JSM priority values can be numeric IDs or exact Jira priority names. The
blocking and review sets must not overlap. Other returned priority values are
unclassified and fail evidence collection rather than being ignored. Matching
blocking priorities produce blocking incident evidence; matching review
priorities such as P2 produce non-blocking evidence.

The built-in demo scenario selector and fixture repositories remain available
when live configuration is incomplete. A fully configured live assessment
uses the authenticated user's Jira and Confluence permissions.

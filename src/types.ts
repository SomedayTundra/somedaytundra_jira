// Payload shapes served by the server's read-only Jira proxy (/api/jira/{project}/..., app/routes/jira.py in
// nhl_stats_server_fastapi). The server trims Jira's own payloads down to these, so nothing here is a raw Jira type.

/** Jira's statusCategory key: every status, whatever its name, falls into one of these three. */
export type JiraStatusCategory = 'new' | 'indeterminate' | 'done'

export type JiraStatus = {
    name: string
    category: JiraStatusCategory | null
}

export type JiraUser = {
    displayName: string | null
    avatarUrl: string | null
}

export type JiraIssueRef = {
    key: string
    summary: string | null
    status: JiraStatus | null
    issueType: string | null
    /** Loads through /api/jira/{project}/issuetype-icons/{id}: an avatar id, or a built-in icon's name (epic); null for a type with neither. */
    issueTypeIconId: string | null
}

export type JiraIssueSummary = JiraIssueRef & {
    components: string[]
    priority: string | null
    assignee: JiraUser | null
    created: string | null
    updated: string | null
}

export type JiraComment = {
    id: string
    author: JiraUser | null
    bodyHtml: string
    created: string | null
    updated: string | null
}

export type JiraIssueDetail = JiraIssueSummary & {
    reporter: JiraUser | null
    labels: string[]
    fixVersions: string[]
    parent: JiraIssueRef | null
    subtasks: JiraIssueRef[]
    links: { relation: string | null, issue: JiraIssueRef }[]
    resolved: string | null
    descriptionHtml: string
    comments: JiraComment[]
}

/** Which Jira space to show, and where the server's proxy for it lives. */
export type JiraSource = {
    /** The server's API root, the part before `/jira`: `https://api.somedaytundra.com/api`, or `http://localhost:8000/api` locally. */
    apiBaseUrl: string
    /** The space's key, as the server's JIRA_PROJECT_KEYS allows it: `NHL`, `DSH`. */
    project: string
}

/**
 * The colors a component pill can take. Each app maps its own Jira components onto these (`componentTones`); a
 * component it doesn't map is grey. None of them is the status pills' blue or green, so a component never reads as a
 * status.
 */
export type JiraTone = 'grey' | 'amber' | 'orange' | 'rose' | 'pink' | 'purple' | 'sky' | 'teal'

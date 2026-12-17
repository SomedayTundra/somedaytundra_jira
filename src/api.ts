import {queryOptions, useQuery} from '@tanstack/react-query'

import type {JiraIssueDetail, JiraIssueSummary, JiraSource, JiraStatus} from './types.ts'

// the server caches Jira for five minutes, so refetching any sooner than that can't turn up anything new
const JIRA_STALE_TIME_MS = 5 * 60 * 1000

/** The base of one space's routes on the server: `<apiBaseUrl>/jira/<project>`. */
export function jiraSpaceUrl({apiBaseUrl, project}: JiraSource): string {
    return `${apiBaseUrl.replace(/\/+$/, '')}/jira/${encodeURIComponent(project)}`
}

/** Where an issue type's icon loads from: the server fetches it from Jira, which serves it only to a logged-in user. */
export function jiraIconUrl(source: JiraSource, iconId: string): string {
    return `${jiraSpaceUrl(source)}/issuetype-icons/${encodeURIComponent(iconId)}`
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
    const response = await fetch(url, {signal})
    if (!response.ok) {
        // the server explains itself in FastAPI's { detail } ("Jira is not configured on this server", ...)
        let message = `The server answered ${response.status}.`
        try {
            const body = (await response.json()) as { detail?: unknown }
            if (typeof body.detail === 'string') message = body.detail
        } catch {
            // not JSON; keep the status
        }
        throw new Error(message)
    }
    return (await response.json()) as T
}

/** GET /api/jira/{project}/issues: every issue in the space, most recently updated first. */
export function jiraIssuesQueryOptions(source: JiraSource) {
    return queryOptions({
        queryKey: ['stJira', source.apiBaseUrl, source.project, 'issues'],
        queryFn: ({signal}) => fetchJson<JiraIssueSummary[]>(`${jiraSpaceUrl(source)}/issues`, signal),
        staleTime: JIRA_STALE_TIME_MS,
    })
}

/** GET /api/jira/{project}/statuses: every status the space's workflows define, including ones no issue is in right now. */
export function jiraStatusesQueryOptions(source: JiraSource) {
    return queryOptions({
        queryKey: ['stJira', source.apiBaseUrl, source.project, 'statuses'],
        queryFn: ({signal}) => fetchJson<JiraStatus[]>(`${jiraSpaceUrl(source)}/statuses`, signal),
        staleTime: JIRA_STALE_TIME_MS,
    })
}

/** GET /api/jira/{project}/issues/{key}: one issue's full detail, description and comments included. */
export function jiraIssueQueryOptions(source: JiraSource, key: string) {
    return queryOptions({
        queryKey: ['stJira', source.apiBaseUrl, source.project, 'issue', key],
        queryFn: ({signal}) => fetchJson<JiraIssueDetail>(`${jiraSpaceUrl(source)}/issues/${encodeURIComponent(key)}`, signal),
        staleTime: JIRA_STALE_TIME_MS,
    })
}

export function useJiraIssues(source: JiraSource) {
    return useQuery(jiraIssuesQueryOptions(source))
}

export function useJiraStatuses(source: JiraSource) {
    return useQuery(jiraStatusesQueryOptions(source))
}

export function useJiraIssue(source: JiraSource, key: string) {
    return useQuery(jiraIssueQueryOptions(source, key))
}

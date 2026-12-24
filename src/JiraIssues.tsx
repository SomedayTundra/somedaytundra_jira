import {type ReactNode, useEffect, useMemo, useState} from 'react'
import {useQueryClient} from '@tanstack/react-query'

import {jiraIssueQueryOptions, useJiraIssues, useJiraStatuses} from './api.ts'
import JiraIssueOverlay from './JiraIssueOverlay.tsx'
import {
    distinctStatuses,
    filterIssuesByStatus,
    formatJiraDate,
    JIRA_COLUMNS,
    type JiraColumnId,
    nextSorting,
    sortIssues,
    validSorting,
} from './jira.ts'
import {JiraStatusSelect} from './JiraStatusSelect.tsx'
import {JiraComponentPill, JiraContext, type JiraContextValue, JiraIssueTypeIcon, JiraStatusPill} from './parts.tsx'
import type {JiraIssueSummary, JiraSource, JiraStatus, JiraTone} from './types.ts'
import {useLocalStorageState} from './useLocalStorageState.ts'

export type JiraIssuesProps = JiraSource & {
    /** The key of the issue open in the overlay, if any. Keep it in the URL (`?issue=DSH-12`) so an issue can be linked to. */
    selectedKey?: string
    /** Opens an issue in the overlay, or closes it (undefined). The app writes it back to wherever `selectedKey` comes from. */
    onSelectKey: (key: string | undefined) => void
    /** Where the page's choices are kept in localStorage: `<prefix>.hiddenStatuses` and `<prefix>.sorting`. */
    storageKeyPrefix: string
    /** The pill color for each of the space's components, by its exact name; any other is grey. Keep it a module-level constant. */
    componentTones?: Readonly<Record<string, JiraTone>>
}

const COLUMN_HEADERS: Record<JiraColumnId, string> = {
    key: 'Key', summary: 'Summary', status: 'Status', type: 'Type', components: 'Components', updated: 'Updated',
}

function cell(column: JiraColumnId, issue: JiraIssueSummary): ReactNode {
    switch (column) {
        case 'key':
            return <span className='st-jira-key'>{issue.key}</span>
        case 'summary':
            return (
                <span className='st-jira-with-icon'>
                    <JiraIssueTypeIcon iconId={issue.issueTypeIconId} typeName={issue.issueType}/>
                    {issue.summary}
                </span>
            )
        case 'status':
            return issue.status && <JiraStatusPill status={issue.status}/>
        case 'type':
            return (
                <span className='st-jira-with-icon'>
                    <JiraIssueTypeIcon iconId={issue.issueTypeIconId} typeName={issue.issueType}/>
                    {issue.issueType}
                </span>
            )
        case 'components':
            return (
                <span className='st-jira-pills'>
                    {issue.components.map(name => <JiraComponentPill key={name} name={name}/>)}
                </span>
            )
        case 'updated':
            return formatJiraDate(issue.updated)
    }
}

const EMPTY_ISSUES: JiraIssueSummary[] = []
const NO_STATUSES: readonly string[] = []
const NO_TONES: Readonly<Record<string, JiraTone>> = {}

// the status filter's "To Do (ALL)" group; every other status goes under "Done (ALL)"
const TO_DO_GROUP_STATUSES = ['To Do', 'In Progress']

const validHiddenStatuses = (saved: unknown): string[] =>
    Array.isArray(saved) ? saved.filter((name): name is string => typeof name === 'string') : []

/**
 * A read-only window onto one Jira space, served through the server's /api/jira/{project} proxy (the Jira token lives
 * there, never in the app's bundle). The list sorts by any column and filters by status; clicking a row opens that
 * issue in an overlay, whose key the app keeps (`selectedKey`/`onSelectKey`) so an open issue can be linked to.
 */
export default function JiraIssues({apiBaseUrl, project, selectedKey, onSelectKey, storageKeyPrefix, componentTones = NO_TONES}: JiraIssuesProps) {
    const context = useMemo<JiraContextValue>(
        () => ({source: {apiBaseUrl, project}, componentTones}),
        [apiBaseUrl, project, componentTones],
    )
    const {source} = context

    const {data: issues, isPending, error} = useJiraIssues(source)
    const {data: workflowStatuses} = useJiraStatuses(source)
    // the statuses filtered *out*, rather than in, so a status added to the workflow later shows up by default
    const [hiddenStatuses, setHiddenStatuses] = useLocalStorageState(`${storageKeyPrefix}.hiddenStatuses`, validHiddenStatuses)
    const [sorting, setSorting] = useLocalStorageState(`${storageKeyPrefix}.sorting`, validSorting)

    // every status the workflow defines, so an empty one still shows with a zero count, plus any status an issue is
    // in that the workflow lookup didn't return (or hasn't returned yet)
    const allIssues = issues ?? EMPTY_ISSUES
    const statuses = distinctStatuses([...(workflowStatuses ?? []), ...allIssues.map(issue => issue.status)])
    const statusNames = statuses.map(status => status.name)

    // An issue opened from a link (a patch note's ticket pill, say) that the saved filter hides would sit outside the
    // list, with no previous or next. So the list shows every status instead, for this visit only: nothing is saved,
    // and the page comes back with the saved filter. It's checked each time the open issue changes, once the list has
    // loaded, so stepping through issues or changing the filter with one open never flips it back on.
    const [showingAllStatuses, setShowingAllStatuses] = useState(false)
    const [checkedKey, setCheckedKey] = useState<string>()
    if (issues && selectedKey !== checkedKey) {
        setCheckedKey(selectedKey)
        if (!showingAllStatuses && selectedKey && issues.some(issue => issue.key === selectedKey)
            && !filterIssuesByStatus(issues, statusNames, hiddenStatuses).some(issue => issue.key === selectedKey)) {
            setShowingAllStatuses(true)
        }
    }

    const effectiveHiddenStatuses = showingAllStatuses ? NO_STATUSES : hiddenStatuses
    const selectedStatuses = statusNames.filter(name => !effectiveHiddenStatuses.includes(name))
    const filteredIssues = filterIssuesByStatus(allIssues, statusNames, effectiveHiddenStatuses)
    // a filter the user picks is saved as usual, and ends the show-everything visit above
    const setSelectedStatuses = (selected: string[]) => {
        setShowingAllStatuses(false)
        setHiddenStatuses(statusNames.filter(name => !selected.includes(name)))
    }

    // "To Do" and "In Progress" under "To Do (ALL)"; every other status (In Review, Done, Won't Do, and any added to
    // the workflow later) under "Done (ALL)"
    const statusOption = (status: JiraStatus) => ({
        name: status.name,
        count: allIssues.filter(issue => issue.status?.name === status.name).length,
    })
    const isToDoStatus = (status: JiraStatus) => TO_DO_GROUP_STATUSES.includes(status.name)
    const statusGroups = [
        {name: 'To Do (ALL)', statuses: statuses.filter(isToDoStatus).map(statusOption)},
        {name: 'Done (ALL)', statuses: statuses.filter(status => !isToDoStatus(status)).map(statusOption)},
    ].filter(group => group.statuses.length > 0)

    const rows = sortIssues(filteredIssues, sorting)
    const [{id: sortedColumn, desc: sortedDesc}] = sorting

    // prev/next walk the list exactly as it's currently shown, filtered and sorted (an issue opened from a link that the
    // saved filter hides is in it, since the list then shows every status)
    const selectedIndex = rows.findIndex(issue => issue.key === selectedKey)
    const previousKey = selectedIndex > 0 ? rows[selectedIndex - 1].key : undefined
    const nextKey = selectedIndex >= 0 && selectedIndex < rows.length - 1 ? rows[selectedIndex + 1].key : undefined

    // warm the neighbours so stepping through issues doesn't wait on Jira each time
    const queryClient = useQueryClient()
    useEffect(() => {
        for (const key of [previousKey, nextKey]) {
            if (key) {
                void queryClient.prefetchQuery(jiraIssueQueryOptions(source, key))
            }
        }
    }, [queryClient, source, previousKey, nextKey])

    let tableBody: ReactNode
    if (isPending) {
        tableBody = <tr><td colSpan={JIRA_COLUMNS.length} className='st-jira-table-message'>Loading...</td></tr>
    } else if (error) {
        tableBody = <tr><td colSpan={JIRA_COLUMNS.length} className='st-jira-table-message'>An error occurred: {error.message}</td></tr>
    } else if (rows.length === 0) {
        tableBody = <tr><td colSpan={JIRA_COLUMNS.length} className='st-jira-table-message'>No issues</td></tr>
    } else {
        tableBody = rows.map(issue => (
            <tr
                key={issue.key}
                onClick={() => onSelectKey(issue.key)}
                className='st-jira-row'
                data-selected={issue.key === selectedKey || undefined}
            >
                {JIRA_COLUMNS.map(column => (
                    <td key={column} data-column={column}>{cell(column, issue)}</td>
                ))}
            </tr>
        ))
    }

    return (
        <JiraContext value={context}>
            <div className='st-jira-page'>
                <div className='st-jira-controls'>
                    <JiraStatusSelect groups={statusGroups} selected={selectedStatuses} onChange={setSelectedStatuses}/>
                </div>
                <div className='st-jira-table-frame'>
                    <div className='st-jira-table-scroll'>
                        <table className='st-jira-table'>
                            <thead>
                            <tr>
                                {JIRA_COLUMNS.map(column => {
                                    const sorted = column === sortedColumn
                                    return (
                                        <th
                                            key={column}
                                            aria-sort={sorted ? (sortedDesc ? 'descending' : 'ascending') : undefined}
                                            onClick={() => setSorting(nextSorting(sorting, column))}
                                        >
                                            {COLUMN_HEADERS[column]}
                                            {sorted && (sortedDesc ? ' ▼' : ' ▲')}
                                        </th>
                                    )
                                })}
                            </tr>
                            </thead>
                            <tbody>{tableBody}</tbody>
                        </table>
                    </div>
                </div>
                {/* the issue window's grab cursors are KIRUPAicons, whose license (free for personal, non-commercial
                    use) asks for this credit */}
                <p className='st-jira-credit'>
                    Icons by <a href='https://www.kirupa.com/icons.htm' target='_blank' rel='noreferrer'>kirupa.com</a>
                </p>
                {selectedKey && (
                    <JiraIssueOverlay
                        issueKey={selectedKey}
                        listEntry={allIssues.find(issue => issue.key === selectedKey)}
                        onClose={() => onSelectKey(undefined)}
                        onPrevious={previousKey ? () => onSelectKey(previousKey) : undefined}
                        onNext={nextKey ? () => onSelectKey(nextKey) : undefined}
                        previousEntry={selectedIndex > 0 ? rows[selectedIndex - 1] : undefined}
                        nextEntry={nextKey ? rows[selectedIndex + 1] : undefined}
                        position={selectedIndex >= 0 ? {index: selectedIndex, total: rows.length} : undefined}
                    />
                )}
            </div>
        </JiraContext>
    )
}

import DOMPurify, {type DOMPurify as Purifier} from 'dompurify'

import type {JiraIssueSummary, JiraStatus, JiraStatusCategory} from './types.ts'

const STATUS_CATEGORY_ORDER: Record<JiraStatusCategory, number> = {new: 0, indeterminate: 1, done: 2}

/** Where a status falls in the workflow: to do, then in progress, then done, and by name within each of those. */
export function compareStatuses(a: JiraStatus, b: JiraStatus): number {
    const rank = (status: JiraStatus) => status.category ? STATUS_CATEGORY_ORDER[status.category] : 3
    return rank(a) - rank(b) || a.name.localeCompare(b.name)
}

/** One entry per status name, in workflow order. */
export function distinctStatuses(statuses: (JiraStatus | null)[]): JiraStatus[] {
    const byName = new Map<string, JiraStatus>()
    for (const status of statuses) {
        if (status && !byName.has(status.name)) {
            byName.set(status.name, status)
        }
    }
    return [...byName.values()].sort(compareStatuses)
}

/**
 * The issues the status filter shows: those in a status it doesn't hide. An issue with no status at all only shows
 * when none of `statusNames` is hidden.
 */
export function filterIssuesByStatus(
    issues: JiraIssueSummary[], statusNames: readonly string[], hiddenStatuses: readonly string[],
): JiraIssueSummary[] {
    const hidden = new Set(hiddenStatuses)
    const hidesNone = statusNames.every(name => !hidden.has(name))
    return issues.filter(issue => issue.status ? !hidden.has(issue.status.name) : hidesNone)
}

// Jira's default priority scheme, highest first; anything custom sorts after these
const PRIORITY_ORDER = ['Highest', 'High', 'Medium', 'Low', 'Lowest']

export function priorityRank(priority: string | null): number {
    const index = priority ? PRIORITY_ORDER.indexOf(priority) : -1
    return index === -1 ? PRIORITY_ORDER.length : index
}

/** The number after the dash, so NHL-9 sorts before NHL-10. */
export function issueNumber(key: string): number {
    return Number(key.slice(key.lastIndexOf('-') + 1))
}

// ---------- sorting the list ----------

/** The list's columns, in display order. */
export const JIRA_COLUMNS = ['key', 'summary', 'status', 'type', 'components', 'updated'] as const
export type JiraColumnId = typeof JIRA_COLUMNS[number]

/**
 * The list's sort, saved as a one-entry array so it reads the same as what NHL Stats saved when the page used
 * TanStack Table (`[{id: 'updated', desc: true}]`).
 */
export type JiraSorting = [{ id: JiraColumnId, desc: boolean }]

export const DEFAULT_SORTING: JiraSorting = [{id: 'updated', desc: true}]

const naturalOrder = (a: string, b: string) => a.localeCompare(b, undefined, {numeric: true, sensitivity: 'base'})
// a missing status sorts after every real one
const NO_STATUS: JiraStatus = {name: '￿', category: null}

const COMPARE: Record<JiraColumnId, (a: JiraIssueSummary, b: JiraIssueSummary) => number> = {
    key: (a, b) => issueNumber(a.key) - issueNumber(b.key),
    summary: (a, b) => naturalOrder(a.summary ?? '', b.summary ?? ''),
    // in workflow order (to do, in progress, done) rather than alphabetically
    status: (a, b) => compareStatuses(a.status ?? NO_STATUS, b.status ?? NO_STATUS),
    type: (a, b) => naturalOrder(a.issueType ?? '', b.issueType ?? ''),
    components: (a, b) => naturalOrder(a.components.join(', '), b.components.join(', ')),
    updated: (a, b) => isoTime(a.updated) - isoTime(b.updated),
}

/**
 * Which way a column sorts on its first click: newest and highest-numbered first for Updated and Key, A to Z (or to
 * do to done) for the rest.
 */
export const SORTS_DESCENDING_FIRST: Record<JiraColumnId, boolean> = {
    key: true, summary: false, status: false, type: false, components: false, updated: true,
}

/** A copy of `issues` in the given order. Ties keep the order they came in (the server's: most recently updated first). */
export function sortIssues(issues: JiraIssueSummary[], sorting: JiraSorting): JiraIssueSummary[] {
    const [{id, desc}] = sorting
    const compare = COMPARE[id]
    return [...issues].sort((a, b) => (desc ? -1 : 1) * compare(a, b))
}

/** The sort after clicking a column's header: the same column flips; another starts its own first direction. */
export function nextSorting(current: JiraSorting, id: JiraColumnId): JiraSorting {
    const [{id: currentId, desc}] = current
    return [{id, desc: id === currentId ? !desc : SORTS_DESCENDING_FIRST[id]}]
}

/** A saved sort as read back from localStorage, or the default when it isn't one (an old shape, or edited by hand). */
export function validSorting(value: unknown): JiraSorting {
    if (Array.isArray(value) && value.length > 0) {
        const [first] = value as unknown[]
        if (first && typeof first === 'object') {
            const {id, desc} = first as Record<string, unknown>
            if ((JIRA_COLUMNS as readonly unknown[]).includes(id) && typeof desc === 'boolean') {
                return [{id: id as JiraColumnId, desc}]
            }
        }
    }
    return DEFAULT_SORTING
}

// ---------- dates ----------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Jira's timestamps end in an offset with no colon (`2026-12-17T10:20:30.123-0600`), which isn't one of the forms
 * Date is required to parse; with the colon put in, it is.
 */
export function parseJiraDate(iso: string): Date {
    return new Date(iso.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))
}

function isoTime(iso: string | null): number {
    return iso ? parseJiraDate(iso).getTime() : 0
}

/** `Dec 17, 2026`, in the viewer's time zone. */
export function formatJiraDate(iso: string | null): string {
    if (!iso) return ''
    const date = parseJiraDate(iso)
    return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
}

/** `Dec 17, 2026 3:04 PM`, in the viewer's time zone. */
export function formatJiraTimestamp(iso: string | null): string {
    if (!iso) return ''
    const date = parseJiraDate(iso)
    const hours = date.getHours()
    const minutes = String(date.getMinutes()).padStart(2, '0')
    return `${formatJiraDate(iso)} ${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`
}

// ---------- Jira's HTML ----------

// Jira's rendered HTML points images and some links at paths relative to the (authenticated) Jira API, which mean
// nothing on our origin, so those images are dropped and those anchors un-linked rather than rendered broken.
// Absolute links open in a new tab so following one doesn't navigate away from the page. This is the package's own
// DOMPurify instance, made on first use, so its hook never touches the app's own DOMPurify.
let purify: Purifier | undefined

function jiraPurify(): Purifier {
    if (!purify) {
        purify = DOMPurify(window)
        purify.addHook('afterSanitizeAttributes', (node) => {
            if (node.tagName === 'IMG' && !/^https?:\/\//i.test(node.getAttribute('src') ?? '')) {
                node.remove()
            } else if (node.tagName === 'A') {
                if (/^https?:\/\//i.test(node.getAttribute('href') ?? '')) {
                    node.setAttribute('target', '_blank')
                    node.setAttribute('rel', 'noopener noreferrer')
                } else {
                    node.removeAttribute('href')
                }
            }
        })
    }
    return purify
}

/** Jira's rendered HTML, made safe to hand to React: sanitized, with links and images that can't work removed. */
export function sanitizeJiraHtml(html: string): string {
    return jiraPurify().sanitize(html)
}

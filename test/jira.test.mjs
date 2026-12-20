// The page's pure logic, run against the built dist/ (npm test builds first).
import assert from 'node:assert/strict'
import {test} from 'node:test'

import {
    distinctStatuses,
    filterIssuesByStatus,
    formatJiraDate,
    formatJiraTimestamp,
    nextSorting,
    parseJiraDate,
    sortIssues,
    validSorting,
} from '../dist/jira.js'

const issue = (key, fields = {}) => ({
    key,
    summary: null,
    status: null,
    issueType: null,
    issueTypeIconId: null,
    components: [],
    priority: null,
    assignee: null,
    created: null,
    updated: null,
    ...fields,
})

const keys = (issues) => issues.map((i) => i.key)

test('keys sort by number, not as text', () => {
    const issues = [issue('NHL-10'), issue('NHL-9'), issue('NHL-100')]
    assert.deepEqual(keys(sortIssues(issues, [{id: 'key', desc: false}])), ['NHL-9', 'NHL-10', 'NHL-100'])
    assert.deepEqual(keys(sortIssues(issues, [{id: 'key', desc: true}])), ['NHL-100', 'NHL-10', 'NHL-9'])
})

test('statuses sort in workflow order, with no status last', () => {
    const issues = [
        issue('DSH-1', {status: {name: 'Done', category: 'done'}}),
        issue('DSH-2', {status: null}),
        issue('DSH-3', {status: {name: 'In Progress', category: 'indeterminate'}}),
        issue('DSH-4', {status: {name: 'To Do', category: 'new'}}),
    ]
    assert.deepEqual(keys(sortIssues(issues, [{id: 'status', desc: false}])), ['DSH-4', 'DSH-3', 'DSH-1', 'DSH-2'])
})

test('updated sorts by time, whatever the offset says', () => {
    const issues = [
        issue('DSH-1', {updated: '2026-12-17T10:00:00.000-0600'}), // 16:00 UTC
        issue('DSH-2', {updated: '2026-12-17T15:00:00.000+0000'}), // 15:00 UTC
        issue('DSH-3', {updated: null}),
    ]
    assert.deepEqual(keys(sortIssues(issues, [{id: 'updated', desc: true}])), ['DSH-1', 'DSH-2', 'DSH-3'])
})

test('ties keep the order the server sent, in both directions', () => {
    const issues = [issue('DSH-3', {issueType: 'Task'}), issue('DSH-1', {issueType: 'Task'}), issue('DSH-2', {issueType: 'Bug'})]
    assert.deepEqual(keys(sortIssues(issues, [{id: 'type', desc: false}])), ['DSH-2', 'DSH-3', 'DSH-1'])
    assert.deepEqual(keys(sortIssues(issues, [{id: 'type', desc: true}])), ['DSH-3', 'DSH-1', 'DSH-2'])
})

test('summaries sort naturally and ignore case', () => {
    const issues = [issue('A-1', {summary: 'item 10'}), issue('A-2', {summary: 'Item 9'}), issue('A-3', {summary: 'apple'})]
    assert.deepEqual(keys(sortIssues(issues, [{id: 'summary', desc: false}])), ['A-3', 'A-2', 'A-1'])
})

test('a header click flips its own column, and starts another in its first direction', () => {
    assert.deepEqual(nextSorting([{id: 'updated', desc: true}], 'updated'), [{id: 'updated', desc: false}])
    assert.deepEqual(nextSorting([{id: 'updated', desc: true}], 'summary'), [{id: 'summary', desc: false}])
    assert.deepEqual(nextSorting([{id: 'summary', desc: false}], 'key'), [{id: 'key', desc: true}])
})

test('a saved sort is kept only when it names a real column', () => {
    assert.deepEqual(validSorting([{id: 'status', desc: false}]), [{id: 'status', desc: false}])
    assert.deepEqual(validSorting([{id: 'priority', desc: false}]), [{id: 'updated', desc: true}])
    assert.deepEqual(validSorting('nonsense'), [{id: 'updated', desc: true}])
    assert.deepEqual(validSorting(undefined), [{id: 'updated', desc: true}])
})

test("Jira's colon-less offsets parse", () => {
    assert.equal(parseJiraDate('2026-12-17T10:20:30.123-0600').getTime(), Date.UTC(2026, 11, 17, 16, 20, 30, 123))
    assert.equal(parseJiraDate('2026-12-17T10:20:30.123+0530').getTime(), Date.UTC(2026, 11, 17, 4, 50, 30, 123))
})

test('dates read the way NHL Stats showed them (date-fns MMM d, yyyy h:mm a)', () => {
    // no offset, so these are local times and the output doesn't depend on the machine's time zone
    assert.equal(formatJiraDate('2026-12-07T15:04:00.000'), 'Dec 7, 2026')
    assert.equal(formatJiraTimestamp('2026-12-17T15:04:00.000'), 'Dec 17, 2026 3:04 PM')
    assert.equal(formatJiraTimestamp('2026-01-05T00:07:00.000'), 'Jan 5, 2026 12:07 AM')
    assert.equal(formatJiraTimestamp('2026-01-05T12:00:00.000'), 'Jan 5, 2026 12:00 PM')
    assert.equal(formatJiraDate(null), '')
})

test('distinct statuses come out once each, in workflow order', () => {
    const done = {name: 'Done', category: 'done'}
    const todo = {name: 'To Do', category: 'new'}
    assert.deepEqual(distinctStatuses([done, null, todo, done]), [todo, done])
})

test('the status filter hides its hidden statuses, and issues with no status unless it hides none', () => {
    const issues = [
        issue('DSH-1', {status: {name: 'To Do', category: 'new'}}),
        issue('DSH-2', {status: {name: 'Done', category: 'done'}}),
        issue('DSH-3', {status: null}),
    ]
    const names = ['To Do', 'Done']
    assert.deepEqual(keys(filterIssuesByStatus(issues, names, [])), ['DSH-1', 'DSH-2', 'DSH-3'])
    assert.deepEqual(keys(filterIssuesByStatus(issues, names, ['Done'])), ['DSH-1'])
    assert.deepEqual(keys(filterIssuesByStatus(issues, names, ['To Do', 'Done'])), [])
    // a saved status the workflow no longer has hides nothing
    assert.deepEqual(keys(filterIssuesByStatus(issues, names, ['Retired'])), ['DSH-1', 'DSH-2', 'DSH-3'])
})

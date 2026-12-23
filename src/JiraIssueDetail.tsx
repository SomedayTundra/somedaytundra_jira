import type {ReactNode, Ref} from 'react'

import {formatJiraTimestamp, sanitizeJiraHtml} from './jira.ts'
import {JiraComponentPill, JiraIssueTypeIcon, JiraStatusPill, UserChip} from './parts.tsx'
import type {JiraIssueDetail, JiraIssueRef, JiraIssueSummary} from './types.ts'

// An issue's detail, whatever frame it's drawn in: the crumb for the frame's title bar, and the scrolling body.

function IssueRefLine({issue}: { issue: JiraIssueRef }) {
    return (
        <span className='st-jira-issue-ref'>
            <span className='st-jira-key'>{issue.key}</span>
            <span>{issue.summary}</span>
            {issue.status && <JiraStatusPill status={issue.status}/>}
        </span>
    )
}

function DetailRow({label, children}: { label: string, children: ReactNode }) {
    return (
        <>
            <dt className='st-jira-muted'>{label}</dt>
            <dd>{children}</dd>
        </>
    )
}

const none = <span className='st-jira-muted'>None</span>

function listOrNone(values: string[]) {
    return values.length > 0 ? values.join(', ') : none
}

/** The issue type's icon and name, then the key: "Improvement / DSH-44". */
export function IssueCrumb({issueKey, header}: { issueKey: string, header?: JiraIssueSummary }) {
    return (
        <span className='st-jira-overlay-crumb'>
            <JiraIssueTypeIcon iconId={header?.issueTypeIconId ?? null} typeName={header?.issueType ?? null}/>
            {header?.issueType && `${header.issueType} / `}
            <span className='st-jira-key'>{issueKey}</span>
        </span>
    )
}

export type IssueDetailBodyProps = {
    /** The full detail if it's loaded, else the list's row, so the title shows straight away. */
    header?: JiraIssueSummary
    detail?: JiraIssueDetail
    isPending: boolean
    error: Error | null
    bodyRef?: Ref<HTMLDivElement>
}

export function IssueDetailBody({header, detail, isPending, error, bodyRef}: IssueDetailBodyProps) {
    return (
        <div className='st-jira-overlay-body' ref={bodyRef}>
            {header?.summary && <h1 className='st-jira-overlay-title'>{header.summary}</h1>}

            {error && <p>An error occurred: {error.message}</p>}
            {isPending && !error && <p className='st-jira-muted'>Loading...</p>}

            {detail && (
                <div className='st-jira-overlay-columns'>
                    <div className='st-jira-overlay-main'>
                        <section>
                            <h2 className='st-jira-overlay-section-heading'>Description</h2>
                            {detail.descriptionHtml
                                ? <div className='st-jira-rich-text' dangerouslySetInnerHTML={{__html: sanitizeJiraHtml(detail.descriptionHtml)}}/>
                                : <p className='st-jira-muted'>No description</p>}
                        </section>

                        {detail.subtasks.length > 0 && (
                            <section>
                                <h2 className='st-jira-overlay-section-heading'>Subtasks</h2>
                                <ul className='st-jira-ref-list'>
                                    {detail.subtasks.map(subtask => <li key={subtask.key}><IssueRefLine issue={subtask}/></li>)}
                                </ul>
                            </section>
                        )}

                        {detail.links.length > 0 && (
                            <section>
                                <h2 className='st-jira-overlay-section-heading'>Linked work items</h2>
                                <ul className='st-jira-ref-list'>
                                    {detail.links.map(link => (
                                        <li key={`${link.relation}-${link.issue.key}`}>
                                            <span className='st-jira-muted st-jira-relation'>{link.relation}</span>
                                            <IssueRefLine issue={link.issue}/>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        <section>
                            <h2 className='st-jira-overlay-section-heading'>Comments ({detail.comments.length})</h2>
                            {detail.comments.length === 0 && <p className='st-jira-muted'>No comments</p>}
                            <ol className='st-jira-comments'>
                                {detail.comments.map(comment => (
                                    <li key={comment.id} className='st-jira-comment'>
                                        <div className='st-jira-comment-header'>
                                            <span className='st-jira-comment-author'><UserChip user={comment.author}/></span>
                                            <span className='st-jira-muted'>{formatJiraTimestamp(comment.created)}</span>
                                        </div>
                                        <div className='st-jira-rich-text' dangerouslySetInnerHTML={{__html: sanitizeJiraHtml(comment.bodyHtml)}}/>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    </div>

                    <aside className='st-jira-overlay-aside'>
                        {detail.status && <div><JiraStatusPill status={detail.status}/></div>}
                        <dl className='st-jira-overlay-details'>
                            <DetailRow label='Assignee'><UserChip user={detail.assignee}/></DetailRow>
                            <DetailRow label='Reporter'><UserChip user={detail.reporter}/></DetailRow>
                            <DetailRow label='Priority'>{detail.priority ?? none}</DetailRow>
                            <DetailRow label='Labels'>{listOrNone(detail.labels)}</DetailRow>
                            <DetailRow label='Components'>
                                {detail.components.length > 0
                                    ? (
                                        // the list's pills; they may wrap here, since this column is narrow
                                        <span className='st-jira-pills st-jira-pills-wrap'>
                                            {detail.components.map(name => <JiraComponentPill key={name} name={name}/>)}
                                        </span>
                                    )
                                    : none}
                            </DetailRow>
                            <DetailRow label='Fix versions'>{listOrNone(detail.fixVersions)}</DetailRow>
                            <DetailRow label='Parent'>{detail.parent ? <IssueRefLine issue={detail.parent}/> : none}</DetailRow>
                        </dl>
                        <div className='st-jira-overlay-dates st-jira-muted'>
                            <div>Created {formatJiraTimestamp(detail.created)}</div>
                            <div>Updated {formatJiraTimestamp(detail.updated)}</div>
                            {detail.resolved && <div>Resolved {formatJiraTimestamp(detail.resolved)}</div>}
                        </div>
                    </aside>
                </div>
            )}
        </div>
    )
}

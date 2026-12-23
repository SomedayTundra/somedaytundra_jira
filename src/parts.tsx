import {createContext, useContext} from 'react'

import {jiraIconUrl} from './api.ts'
import type {JiraSource, JiraStatus, JiraTone, JiraUser} from './types.ts'

/** What every part of the page needs to know: the space, and the app's colors for its components. */
export type JiraContextValue = {
    source: JiraSource
    componentTones: Readonly<Record<string, JiraTone>>
}

export const JiraContext = createContext<JiraContextValue | null>(null)

export function useJiraContext(): JiraContextValue {
    const value = useContext(JiraContext)
    if (value === null) {
        throw new Error('A @somedaytundra/jira part was rendered outside <JiraIssues>')
    }
    return value
}

export function JiraStatusPill({status}: { status: JiraStatus }) {
    return <span className='st-jira-status' data-category={status.category ?? undefined} data-status={status.name}>{status.name}</span>
}

export function JiraComponentPill({name}: { name: string }) {
    const {componentTones} = useJiraContext()
    return <span className='st-jira-component' data-tone={componentTones[name] ?? 'grey'}>{name}</span>
}

/**
 * Jira's own icon for an issue type, loaded through the server since Jira only serves it to a logged-in user. If it
 * can't be loaded it just disappears, leaving the type's name to stand on its own.
 */
export function JiraIssueTypeIcon({iconId, typeName}: { iconId: string | null, typeName: string | null }) {
    const {source} = useJiraContext()
    if (!iconId) {
        return null
    }
    return (
        <img
            src={jiraIconUrl(source, iconId)}
            alt=''
            title={typeName ?? undefined}
            className='st-jira-type-icon'
            onError={(event) => {
                event.currentTarget.style.display = 'none'
            }}
        />
    )
}

export function UserChip({user}: { user: JiraUser | null }) {
    if (!user) {
        return <span className='st-jira-muted'>Unassigned</span>
    }
    return (
        <span className='st-jira-user'>
            {user.avatarUrl && <img src={user.avatarUrl} alt=''/>}
            {user.displayName}
        </span>
    )
}

// Lucide's icons, drawn inline so the package needs no icon library
const ICON_PROPS = {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
} as const

export function ChevronUpIcon({className}: { className?: string }) {
    return <svg {...ICON_PROPS} className={className}><path d='m18 15-6-6-6 6'/></svg>
}

export function ChevronDownIcon({className}: { className?: string }) {
    return <svg {...ICON_PROPS} className={className}><path d='m6 9 6 6 6-6'/></svg>
}

export function CheckIcon({className}: { className?: string }) {
    return <svg {...ICON_PROPS} className={className}><path d='M20 6 9 17l-5-5'/></svg>
}

export function CloseIcon({className}: { className?: string }) {
    return <svg {...ICON_PROPS} className={className}><path d='M18 6 6 18'/><path d='m6 6 12 12'/></svg>
}

export function MaximizeIcon({className}: { className?: string }) {
    return <svg {...ICON_PROPS} className={className}><path d='M15 3h6v6'/><path d='m21 3-7 7'/><path d='m3 21 7-7'/><path d='M9 21H3v-6'/></svg>
}

export function RestoreIcon({className}: { className?: string }) {
    return <svg {...ICON_PROPS} className={className}><path d='m14 10 7-7'/><path d='M20 10h-6V4'/><path d='m3 21 7-7'/><path d='M4 14h6v6'/></svg>
}

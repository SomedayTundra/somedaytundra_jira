import {type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'

import {useJiraIssue} from './api.ts'
import {IssueCrumb, IssueDetailBody} from './JiraIssueDetail.tsx'
import {ChevronDownIcon, ChevronUpIcon, CloseIcon, MaximizeIcon, RestoreIcon, useJiraContext} from './parts.tsx'
import type {JiraIssueSummary} from './types.ts'

export type JiraIssueOverlayProps = {
    issueKey: string
    /** The issue's row from the list, if it has one: shown straight away so the header isn't blank while the full detail loads. */
    listEntry?: JiraIssueSummary
    onClose: () => void
    /** Undefined when there's no issue in that direction, which disables the button. */
    onPrevious?: () => void
    onNext?: () => void
    /** The neighbours' rows, named in Previous's and Next's tooltips. */
    previousEntry?: JiraIssueSummary
    nextEntry?: JiraIssueSummary
    /** Where the issue sits in the list as shown, for "3 of 45"; undefined if it isn't in the list. */
    position?: { index: number, total: number }
}

// ---------- the window's size and place ----------

type Geometry = { x: number, y: number, w: number, h: number }
type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

const EDGES: readonly Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
const MIN_WIDTH = 360
const MIN_HEIGHT = 260
const MARGIN = 16
// how much of the title bar has to stay on screen, so the window can always be dragged back
const KEEP_VISIBLE = 120
const TITLE_BAR_HEIGHT = 48

// the window opens where it was last left, for as long as the page stays loaded
let rememberedGeometry: Geometry | undefined

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max))

function defaultGeometry(): Geometry {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    const w = Math.min(64 * rem, window.innerWidth - 2 * MARGIN)
    const h = Math.min(48 * rem, window.innerHeight - 2 * MARGIN)
    return {x: (window.innerWidth - w) / 2, y: (window.innerHeight - h) / 2, w, h}
}

function fitToViewport({x, y, w, h}: Geometry): Geometry {
    const width = Math.min(w, window.innerWidth)
    const height = Math.min(h, window.innerHeight)
    return {
        x: clamp(x, KEEP_VISIBLE - width, window.innerWidth - KEEP_VISIBLE),
        y: clamp(y, 0, window.innerHeight - TITLE_BAR_HEIGHT),
        w: width,
        h: height,
    }
}

function resized(start: Geometry, edge: Edge, dx: number, dy: number): Geometry {
    let {x, y, w, h} = start
    if (edge.includes('e')) {
        w = Math.max(MIN_WIDTH, start.w + dx)
    }
    if (edge.includes('s')) {
        h = Math.max(MIN_HEIGHT, start.h + dy)
    }
    if (edge.includes('w')) {
        w = Math.max(MIN_WIDTH, start.w - dx)
        x = start.x + start.w - w
    }
    if (edge.includes('n')) {
        h = Math.max(MIN_HEIGHT, start.h - dy)
        y = start.y + start.h - h
    }
    return {x, y, w, h}
}

/** Drags with pointer capture, calling `onMove` with how far the pointer has moved since it went down. */
function startPointerDrag(event: ReactPointerEvent<HTMLElement>, onMove: (dx: number, dy: number) => void, onEnd: () => void) {
    const handle = event.currentTarget
    const {clientX: startX, clientY: startY, pointerId} = event
    handle.setPointerCapture(pointerId)
    const move = (moveEvent: PointerEvent) => onMove(moveEvent.clientX - startX, moveEvent.clientY - startY)
    const end = () => {
        handle.removeEventListener('pointermove', move)
        handle.removeEventListener('pointerup', end)
        handle.removeEventListener('pointercancel', end)
        onEnd()
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', end)
}

// ---------- stepping with the mouse wheel ----------

// one issue per flick of the wheel: a step loads an issue, so a little slower than a select's 120 ms
const WHEEL_STEP_COOLDOWN_MS = 250

/** Whether the pointer is over something, between `target` and `root`, that scrolls vertically right now. */
function overScrollable(target: EventTarget | null, root: Element): boolean {
    for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
        const {overflowY} = getComputedStyle(element)
        if ((overflowY === 'auto' || overflowY === 'scroll') && element.scrollHeight > element.clientHeight + 1) {
            return true
        }
        if (element === root) {
            return false
        }
    }
    return false
}

/**
 * The mouse wheel anywhere over `ref` steps to the previous (up) or next (down) issue, except where it would scroll
 * something: a long description still scrolls as usual, and a short one doesn't scroll at all, so there the wheel steps.
 */
function useWheelToStep(ref: RefObject<HTMLElement | null>, onPrevious?: () => void, onNext?: () => void) {
    // the latest callbacks in a ref, so the listener is bound once rather than on every step
    const latest = useRef({onPrevious, onNext})
    useEffect(() => {
        latest.current = {onPrevious, onNext}
    })

    // a native, non-passive listener: React's onWheel is passive, so it can't stop the page scrolling
    useEffect(() => {
        const root = ref.current
        if (!root) {
            return
        }
        let lastStepAt = -Infinity
        const onWheel = (event: WheelEvent) => {
            if (event.ctrlKey || Math.abs(event.deltaY) < 1 || Math.abs(event.deltaX) > Math.abs(event.deltaY)
                || overScrollable(event.target, root)) {
                return
            }
            event.preventDefault()
            if (event.timeStamp - lastStepAt < WHEEL_STEP_COOLDOWN_MS) {
                return
            }
            const step = event.deltaY > 0 ? latest.current.onNext : latest.current.onPrevious
            if (step) {
                step()
                lastStepAt = event.timeStamp
            }
        }
        root.addEventListener('wheel', onWheel, {passive: false})
        return () => root.removeEventListener('wheel', onWheel)
    }, [ref])
}

// ---------- the window ----------

function WindowButton({label, onClick, children}: { label: string, onClick: () => void, children: ReactNode }) {
    return (
        <button type='button' className='st-jira-window-button' aria-label={label} title={label} onClick={onClick}>
            {children}
        </button>
    )
}

const neighbourTitle = (entry: JiraIssueSummary | undefined, fallback: string) => entry ? `${entry.key}: ${entry.summary}` : fallback

/**
 * The detail view for one issue, in a window over the page. It's modeless: there's no backdrop, so the list behind
 * stays usable, and clicking a row opens that issue here. Drag it by its title bar and resize it from any edge or
 * corner; double-click the title bar (or use its button) to maximize. Previous and Next sit in the middle of the title
 * bar, and the mouse wheel steps too wherever it wouldn't scroll anything. The X or Escape closes it.
 */
export default function JiraIssueOverlay({issueKey, listEntry, onClose, onPrevious, onNext, previousEntry, nextEntry, position}: JiraIssueOverlayProps) {
    const {source} = useJiraContext()
    const {data: detail, isPending, error} = useJiraIssue(source, issueKey)
    const header = detail ?? listEntry

    const windowRef = useRef<HTMLDivElement>(null)
    const bodyRef = useRef<HTMLDivElement>(null)
    useWheelToStep(windowRef, onPrevious, onNext)

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose()
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [onClose])

    useEffect(() => {
        windowRef.current?.focus({preventScroll: true})
    }, [])

    useEffect(() => {
        // a new issue starts at its top, rather than wherever the last one was scrolled to
        bodyRef.current?.scrollTo({top: 0})
        // and with the list in view behind the window, its row comes into view as the window steps
        document.querySelector('.st-jira-row[data-selected]')?.scrollIntoView({block: 'nearest'})
    }, [issueKey])

    const [geometry, setGeometry] = useState(() => fitToViewport(rememberedGeometry ?? defaultGeometry()))
    const [maximized, setMaximized] = useState(false)
    const [dragging, setDragging] = useState(false)
    useEffect(() => {
        rememberedGeometry = geometry
    }, [geometry])
    useEffect(() => {
        const onResize = () => setGeometry(fitToViewport)
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
    }, [])

    const dragBy = (event: ReactPointerEvent<HTMLElement>, update: (start: Geometry, dx: number, dy: number) => Geometry) => {
        if (event.button !== 0 || maximized) {
            return
        }
        event.preventDefault()
        const start = geometry
        setDragging(true)
        startPointerDrag(event, (dx, dy) => setGeometry(fitToViewport(update(start, dx, dy))), () => setDragging(false))
    }
    const onTitleBar = (event: { target: EventTarget }) => !(event.target as Element).closest('button')

    return createPortal(
        <div
            ref={windowRef}
            className='st-jira-window'
            role='dialog'
            aria-modal='false'
            aria-label={issueKey}
            tabIndex={-1}
            data-maximized={maximized || undefined}
            style={maximized ? undefined : {left: geometry.x, top: geometry.y, width: geometry.w, height: geometry.h}}
        >
            {!maximized && EDGES.map(edge => (
                <div
                    key={edge}
                    className='st-jira-window-resize'
                    data-edge={edge}
                    aria-hidden='true'
                    onPointerDown={(event) => dragBy(event, (start, dx, dy) => resized(start, edge, dx, dy))}
                />
            ))}
            <div className='st-jira-window-frame'>
                <div
                    className='st-jira-window-titlebar'
                    data-draggable={!maximized || undefined}
                    data-dragging={dragging || undefined}
                    onPointerDown={(event) => {
                        if (onTitleBar(event)) {
                            dragBy(event, (start, dx, dy) => ({...start, x: start.x + dx, y: start.y + dy}))
                        }
                    }}
                    onDoubleClick={(event) => {
                        if (onTitleBar(event)) {
                            setMaximized(value => !value)
                        }
                    }}
                >
                    <IssueCrumb issueKey={issueKey} header={header}/>
                    <div className='st-jira-overlay-nav'>
                        {/* the labels hide in a narrow window, so the buttons carry their names in aria-label too */}
                        <button type='button' className='st-jira-overlay-nav-button' disabled={!onPrevious} onClick={onPrevious}
                                aria-label='Previous issue' title={neighbourTitle(previousEntry, 'No previous issue')}>
                            <ChevronUpIcon/><span className='st-jira-overlay-nav-label'>Previous</span>
                        </button>
                        {position && <span className='st-jira-overlay-position'>{position.index + 1} of {position.total}</span>}
                        <button type='button' className='st-jira-overlay-nav-button' disabled={!onNext} onClick={onNext}
                                aria-label='Next issue' title={neighbourTitle(nextEntry, 'No next issue')}>
                            <span className='st-jira-overlay-nav-label'>Next</span><ChevronDownIcon/>
                        </button>
                    </div>
                    <div className='st-jira-window-buttons'>
                        <WindowButton label={maximized ? 'Restore' : 'Maximize'} onClick={() => setMaximized(value => !value)}>
                            {maximized ? <RestoreIcon/> : <MaximizeIcon/>}
                        </WindowButton>
                        <WindowButton label='Close' onClick={onClose}><CloseIcon/></WindowButton>
                    </div>
                </div>
                <IssueDetailBody header={header} detail={detail} isPending={isPending} error={error} bodyRef={bodyRef}/>
            </div>
        </div>,
        document.body,
    )
}

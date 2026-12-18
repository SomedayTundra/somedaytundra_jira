import type {SVGProps} from 'react'

// The Jira mark (its three stacked chevrons), drawn in currentColor so it sits beside lucide icons and takes the
// surrounding text color, an app's active nav-link color included. The path is Atlassian's own, from the white mark
// inside the blue tile of JiraIcon in @atlaskit/logo 23.4 (Apache-2.0; the logo itself is an Atlassian trademark). The
// viewBox crops away the tile's 24x24 box to the mark plus a margin, so the mark fills the icon the way a lucide glyph
// does.
export default function JiraIcon(props: SVGProps<SVGSVGElement>) {
    return (
        <svg xmlns='http://www.w3.org/2000/svg' viewBox='2.2 3.3 19 19' fill='currentColor' {...props}>
            <path d='M9.051 15.434H7.734c-1.988 0-3.413-1.218-3.413-3h7.085c.367 0 .605.26.605.63v7.13c-1.772 0-2.96-1.435-2.96-3.434zm3.5-3.543h-1.318c-1.987 0-3.413-1.196-3.413-2.978h7.085c.367 0 .627.239.627.608v7.13c-1.772 0-2.981-1.435-2.981-3.434zm3.52-3.522h-1.317c-1.987 0-3.413-1.217-3.413-3h7.085c.367 0 .605.262.605.61v7.129c-1.771 0-2.96-1.435-2.96-3.434z'/>
        </svg>
    )
}

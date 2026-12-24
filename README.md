# @somedaytundra/jira

The SomedayTundra Jira page, shared by NHL Stats (its NHL space) and the SomedayTundra dashboard (its DSH space): a
read-only list of one Jira space that sorts by any column and filters by status, with an overlay for each issue's
detail. The data comes from the server's read-only Jira proxy (`app/routes/jira.py` in `nhl_stats_server_fastapi`),
which holds the Jira token; nothing here ever sees it.

| Import | What it gives you |
|---|---|
| `@somedaytundra/jira` | `JiraIssues` (the page), the query helpers (`useJiraIssues`, `jiraIssueQueryOptions`, ...), `sanitizeJiraHtml()`, the date and status helpers, the payload types, and `JiraIcon`: the Jira mark as an SVG in `currentColor`, sized and placed like a lucide icon, for an app's link to its Jira page. |
| `@somedaytundra/jira/jira.css` | The page, filter, pills and overlay, in the theme's `--st-*` colors, so they follow Glacier Forest and Aurora. |

Each app keeps only its choice of space, where the open issue lives in its URL, its localStorage prefix and its
components' pill colors. Everything else lives here, so a fix lands in both apps with one release.

## How it works

- **Data.** The server serves each space in its `JIRA_PROJECT_KEYS` as `GET /api/jira/{project}/issues` (the whole
  space, most recently updated first), `/statuses` (every status the workflow defines), `/issues/{key}` (one issue,
  with its description and comments as Jira-rendered HTML) and `/issuetype-icons/{id}`. It caches Jira for five
  minutes, so the queries here are fresh for five minutes too. They're React Query queries, so the app's
  `QueryClientProvider` is required.
- **The list** sorts by any column: click a header, click again to reverse. Key sorts by issue number, Status in
  workflow order, Updated by time; ties keep the server's order. The status filter is a checkbox tree (All Statuses,
  "To Do (ALL)" for To Do and In Progress, "Done (ALL)" for the rest, then each status with its count). Its mousewheel
  steps through all, each group, then each status. The sort and the statuses filtered *out* are saved in localStorage
  (so a status added to the workflow later shows up selected).
- **The overlay** opens on a row click, as a modeless window (DSH-44): no backdrop, so the list behind stays usable,
  and a row click there opens that issue in the window, whose row is highlighted and scrolled into view. Drag it by its
  title bar, resize it from any edge or corner, and double-click the title bar (or use its button) to maximize; it
  keeps its size and place while the page is loaded. Previous and Next, centered in the title bar with "3 of 45"
  between them, walk the list as it's filtered and sorted, and the neighbours are prefetched. The mouse wheel steps
  too, one issue per flick, wherever it isn't over something that scrolls (so a long description still scrolls). The
  X or Escape closes it. The detail's side column moves under the description when the window is narrow. An issue opened
  from a link (`selectedKey`) that the saved filter hides switches the list to All Statuses, so it has neighbours too.
  That switch is for this visit only: it isn't saved, and the page comes back with the saved filter. Picking a filter
  ends it and is saved as usual.
- **The window's grab cursors** (open hand over the title bar, fist while dragging) are
  [KIRUPAicons](https://www.kirupa.com/icons.htm) PNGs in its Smooooth style, in place of the browser's own grainy
  ones (DSH-44), embedded in `jira.css` as
  data URIs (32 px, plus 64 px for high-DPI screens). They're free for personal, non-commercial use with the credit
  "Icons by kirupa.com", which the page shows under the table (`.st-jira-credit`); keep it while they're used.
  Commercial use needs KIRUPAicons Pro.
- **Jira's HTML** always goes through `sanitizeJiraHtml()`: the package's own DOMPurify instance, which also drops
  images and un-links anchors that point into the authenticated Jira API, and opens real links in a new tab.

## Using it in an app

1. **Install** a tagged release: `npm install "github:SomedayTundra/somedaytundra_jira#v0.1.0"`. Its `prepare` builds
   `dist/`, so an app with `strict-allow-scripts` approves it by repo in `allowScripts`:
   `"github:SomedayTundra/somedaytundra_jira": true`. It needs `react`, `react-dom` and `@tanstack/react-query` from
   the app.
2. **CSS**, after Tailwind and the theme:

   ```css
   @import "tailwindcss";
   @import "@somedaytundra/theme/theme.css";
   @import "@somedaytundra/jira/jira.css";
   ```

   To fit the page into a frame of your own, set `--st-jira-inset` (1rem; 0 sits it flush in a card),
   `--st-jira-table-bg` (transparent) or `--st-jira-table-radius` (0.625rem) on an ancestor. The page fills its
   container's height, and its table scrolls inside it.
3. **The page**, on a route whose search params hold the open issue (`validateSearch` keeping a string `issue`):

   ```tsx
   import {JiraIssues, type JiraTone} from '@somedaytundra/jira'

   const COMPONENT_TONES: Record<string, JiraTone> = {'CI/CD': 'amber', SERVER: 'teal', TEST: 'rose'}

   export default function Jira() {
       const {issue} = useSearch({from: '/jira'})
       const navigate = useNavigate()
       return (
           <JiraIssues
               apiBaseUrl='https://api.somedaytundra.com/api'
               project='NHL'
               selectedKey={issue}
               onSelectKey={(key) => navigate({to: '/jira', search: {issue: key}, replace: true})}
               storageKeyPrefix='nhlStats.jira'
               componentTones={COMPONENT_TONES}
           />
       )
   }
   ```

   `apiBaseUrl` is the server's API root, the part before `/jira`. `componentTones` maps each component's exact name
   to `grey`, `amber`, `orange`, `rose`, `pink`, `purple`, `sky` or `teal` (none of them the status pills' blue or
   green); a component it leaves out is grey. Keep it a module-level constant.
4. **The server** must allow the space (`JIRA_PROJECT_KEYS`, default `NHL,DSH`), and its `CORS_ALLOW_ORIGINS` must
   list the app's origin.
5. **Local development**, as with the theme: the apps' `vite.config.ts` alias `@somedaytundra/jira` and its CSS to
   `../somedaytundra_jira` when its `dist/` is built (`ST_JIRA_SOURCE=github` uses the release), and dedupe
   `@tanstack/react-query` so the page shares the app's query client. `tsconfig.app.json` lists the checkout's types
   first. Run `npm run dev` here to rebuild on save.

## Working on it

- `npm install` once, then `npm run build` (or `npm run dev` to watch) builds `dist/`. `npm test` builds and runs the
  tests of the list's logic (`node --test`).
- The look follows what NHL Stats had before the page moved here; the e2e tests in NHL Stats hover its tooltip by
  `data-slot="tooltip-trigger"` and `data-slot="tooltip-content"`, so keep those.
- **Releasing:** bump `version` in `package.json`, tag `vX.Y.Z` and push the tag, then bump the `#vX.Y.Z` in both apps'
  `package.json` and run `npm install` in each. Keep NHL Stats and the dashboard on the same version.

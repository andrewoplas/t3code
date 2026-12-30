# Fork patches

This fork runs as a custom frontend for the installed T3 Code desktop app (`docs/user/custom-frontends.md`). Keep the branch based on the release tag that matches the installed version.

When updating, follow "Keep your fork up to date" in that guide. For conflicts in `apps/web/src/i18n/translations/*.json`, take upstream's file and re-insert the fork keys listed below. Don't run `i18n:generate`, because it reorders every catalog.

## Agent summary (Thread details → Summary)

The agent ends each reply with a hidden `<!-- t3-summary ... -->` block, and the Thread details card shows the latest one. It's frontend-only.

- New files in `apps/web/src/components/chat/`: `ThreadDetailsSummary.tsx`, `threadSummary.logic.ts`, `threadSummary.logic.test.ts`.
- Touch points:
  - `threadDetailsItems.ts`: a `summary` entry in `THREAD_DETAILS_ITEMS` and in `THREAD_DETAILS_BLOCKS`.
  - `ThreadDetailsPanel.tsx`: one import and a `summary:` entry in `blocks`.
  - `threadDetailsItems.test.ts`: the default order starts with `summary`.
  - `ThreadDetailsCard.tsx`: the summary block joins the lists left out of the height that decides the card's density. Counted, a long summary made the whole card compact and lost its own Steps and References.
- i18n: 11 keys inserted after `"1cbc8b5db51b4c77"` in every catalog: `bdaf4441e16700cb`, `84ec6d04f0752f9d`, `36065b0ca418e69c`, `cfaf6ac0319d5e3a`, `fdda83fe3d1f946b`, `c2ac7c1578f73bd0`, `3fba3c28d2bfd86e`, `797d283146611709`, `5eb8c8980296dbfb`, `e04f13145dc71ca0`, `41b2d6f82bac02d8`.

## Collapsible Thread details sections

Every card section has a header that shows or hides it. Summary draws its own header and starts open; the other sections start collapsed, and the ones you open are remembered on this device in localStorage (`t3code:fork:thread-details-expanded`).

- New file: `apps/web/src/components/chat/ThreadDetailsCollapsible.tsx`.
- Touch point: `ThreadDetailsBlocks.tsx`, where each unit's content is wrapped in `<ThreadDetailsCollapsible>`, plus one import.
- i18n: `f34eb6a7e4485ad2`, `8350e66272738e8f`, `25ef2167ada3b652` and `643a4e5e7965e0ff`, inserted after `"41b2d6f82bac02d8"`.

## Chief board and summary facts

A thread whose group has the same name as its title (a chief such as "🐞 Chief Bug Officer") shows a **Threads** board above Summary. It lists the group's other threads: needs you, working, open, then settled (hidden behind a toggle). Summary blocks can also carry a `facts:` list (`- Label: value`), which renders as key/value rows.

- New files in `apps/web/src/components/chat/`: `ThreadDetailsChiefBoard.tsx`, `chiefBoard.logic.ts`, `chiefBoard.logic.test.ts`.
- Touch point: `ThreadDetailsPanel.tsx`, where the `summary:` block renders the board and the Summary together.
- i18n: 8 keys inserted after `"643a4e5e7965e0ff"`.

## Next action card

An agent's `💡 Next (owner)` blockquote renders as a glow banner (1px accent-to-green gradient frame, a 💡 Next header with an owner pill, the agent's own heading hidden, a halo on the recommended button), accented when the next step is yours. On the thread's latest reply, its short `code` reply keywords become buttons that send that keyword as your message; a keyword followed by "(recommended)" gets the primary style.

- New files in `apps/web/src/components/chat/`: `NextActionCard.tsx`, `nextActionContext.ts`, `nextAction.logic.ts`, `nextAction.logic.test.ts`.
- Touch points:
  - `ChatMarkdown.tsx`: two imports, two lines at the top of the `blockquote` renderer, and the `blockquote` case of `isIsland` (Next blockquotes must render through React, not as static HTML).
  - `TimelineAssistantRows.tsx`: one import, a `useIsLatestReply` line, and `<NextActionContext>` around the assistant row's `ChatMarkdown`.
- i18n: `be57d31c00297a03`, inserted after `"643a4e5e7965e0ff"`.

## References

A **References** section under Summary lists the thread's tickets, pull requests, docs, designs and other links. It combines the PRs and issues T3 links to the thread with links found in its messages, deduplicated and grouped by kind. Each message is scanned once, local addresses are skipped, and the first 6 show before "Show N more".

- New files in `apps/web/src/components/chat/`: `ThreadDetailsReferences.tsx`, `threadReferences.logic.ts`, `threadReferences.logic.test.ts`.
- Touch point: `ThreadDetailsPanel.tsx`, where the `summary:` block also renders `<ThreadDetailsReferences>`.
- Brand logos: `referenceBrandLogos.ts` (with a test) matches a link's address to Jira, Confluence, Bitbucket, GitHub, GitLab, Figma, Google Docs, Sheets and Drive, Linear, Notion, Vercel, Sentry or Loom. It holds their Simple Icons paths (CC0) copied from `simple-icons@16.39.0`, so no dependency is added. Other links keep the icon for their kind.
- i18n: 4 keys inserted after `"643a4e5e7965e0ff"`.

## Need you in the sidebar

A **Need you** row at the foot of the sidebar, above the footer icons, shows Portfolio's count and opens Portfolio Bar's own panel in a centered dialog over the whole app, on the blurred dialog backdrop. It's the menu bar's page itself, not a copy: design and animation changes belong in `scripts/portfolio_glance.html` in `agent-skills`, and both places get them.

- The Portfolio map job writes `glance.json` (count, time, `inbox`) and `glance.html` (the page with its data) to `~/Documents/Knowledge/Portfolio/` every 15 minutes. Both are read through the local T3 server's `projects.readFile`, which serves absolute and `~/` host paths to a full-access session. The row stays hidden wherever they don't exist.
- The page runs in a `sandbox="allow-scripts"` frame. `hostPanelPage` sets `window.PORTFOLIO_HOST`, which switches the page to its wide mode (every tab open at once), gives it T3's light or dark setting, and stands in for `localStorage`. The page and the sidebar talk by `postMessage`.
- Chat rows open their thread in place. Emails, pull requests and tickets open in the browser.
- This window can't clear items, move tickets, stop servers or read usage itself, so `portfolioRequests.ts` writes a request file to `.portfolio/requests/` in the `inbox` folder (the `agent-skills` checkout, which must be a T3 project, because the server only writes inside known projects). Portfolio Bar does the work and answers in `.portfolio/results/`. The Christmas theme is shared through `.portfolio/theme.json`.
- The panel animates for as long as the dialog is open, which breaks this repo's "no continuously repainting animations" rule. Drew asked for it to match the menu bar.

- New files in `apps/web/src/components/sidebar/`: `SidebarPortfolio.tsx`, `portfolioRequests.ts`, `portfolioGlance.logic.ts`, `portfolioGlance.logic.test.ts`.
- Touch point: `Sidebar.tsx`, with one import and `<SidebarPortfolio />` between `</SidebarContent>` and `<SidebarChromeFooter />`.
- i18n: 2 keys inserted after `"643a4e5e7965e0ff"`.

## Device tabs in the sidebar

With two or more devices connected, tabs above the thread list show **All** or one device. A dot marks a device with a thread waiting for an approval or an answer. The choice is kept in localStorage (`t3code:fork:sidebar-device`). The tabs hide, and the list shows everything, when fewer than two devices are connected. A device that drops keeps its tab for 15 seconds while it reconnects; one turned off loses it at once.

The sidebar already scopes threads by a set of `<environment>:<project>` keys, so the picked device only narrows that set. Pinned, Active, Working, Snoozed, Settled and search all follow it, and it combines with the project filter. Opening a thread the tabs hide switches back to **All**, as T3 does for its project filter.

While one device is connected, thread rows drop its name (`rowDeviceLabel`, passed as `environmentLabel` at both row call sites in `Sidebar.tsx`). Threads left from a disconnected device keep theirs.

A row with no device name is also slimmer (`slim` in `SidebarThreadRow.tsx`): a grouped row puts its badges and provider icon at the end of the title's line instead of on a second line, and a card loses 2px of padding (6px above, 8px below, which reads as even) and the 4px gap between its lines.

- New files in `apps/web/src/components/sidebar/`: `SidebarDeviceSwitch.tsx`, `sidebarDevice.logic.ts`, `sidebarDevice.logic.test.ts`.
- Touch points, all in `Sidebar.tsx`: one import; `chosenScopeProjectKeys` renamed to `pickedScopeProjectKeys` where it is built, then rebuilt by `useSidebarDevice` after `listedThreads`; `setSidebarDevice(null)` in the reveal effect; `searchedEnvironmentIds` passed to `useThreadSearch`; `<SidebarDeviceSwitch>` after `<SidebarThreadHeader>`.
- i18n: 3 keys inserted after `"643a4e5e7965e0ff"`.

## Project folders that keep thread groups

Changes T3's own **Settings → Labs → Boring sidebar (group by project)** as follows:

- A thread group stays whole, listed above the folders. Upstream splits its threads into their projects.
- Folders show only with **All projects**. With a project filter on, its threads list flat, with the Working section.
- With a device tab picked, empty folders of pinned projects are hidden, and a folder's **+** starts the thread on that device.

- Touch points, all in `Sidebar.tsx`: `groupedActiveThreads` in `useSidebarThreads` (built, listed in `orderedThreads`, returned, and used for the `active` outline section); `folderGroups` and `keepEmptyFolders`; the preferred project in `startThreadInProjectFolder`; `activeRows` pushed before the `active-placeholder` marker in folder mode; the `!item.group` check where thread rows are drawn.
- No new files or i18n keys.

## About and original request in Summary

Summary leads with the story. It shows the block's `about:` text, then `summary:` labelled **Now**. A block without `about:` keeps the one an earlier reply gave. A thread that never had one shows its first message as **Original request**, once its whole history is loaded.

- Files: `ThreadDetailsSummary.tsx`, `threadSummary.logic.ts` and its test.
- The agents' side of the format is the "Thread summary block" rule in `agent-skills/instructions/personal.md`.

## How the last update went

`v0.1.18-nightly.20261222.6627` to `v0.1.19-nightly.20261226.6833`, 27 Dec 2026. The fork before it is the tag `backup/pre-1226`.

- Catalogs: `.git/info/attributes` gives `translations/*.json` the local merge driver `keepcurrent` (`true`), so the rebase keeps upstream's catalogs. Afterwards run `vp run i18n:generate` in `apps/web`, note the keys it adds to `en.json`, restore the catalogs with git, and insert only those keys after `"1cbc8b5db51b4c77"` in every file. All fork keys sit there.
- Run `node scripts/check-changed.ts <tag>` so the checks compare against the new base.
- Rebase on a side branch (`update/<date>`), then fast-forward `misc/custom-frontend` and push with `--force-with-lease`. Build into `apps/web/dist` only once the app runs the new version.
- An interrupted rebase can leave untracked folders from the new tag (`.repos/alchemy` is 25,000 files). Abort, delete them, and start again.
- What conflicted this time: imports in `ChatMarkdown.tsx` and `Sidebar.tsx`, the footer buttons in `SidebarChrome.tsx`, the search results (now `SidebarSearchResults.tsx`), and the route reveal in `Sidebar.tsx`. Opening a hidden thread now adds its project to the filter instead of clearing it, so the fork's `revealDevice` and `scopeShowsRevealed` decide whether the device tab, the project filter or both give way.
- Use the Node version in `package.json` (`engines.node`, 26.15.1 now) for installs, checks, builds and commits. The commit hook fails on Node 22.
- `@t3tools/contracts` has no root import any more. Use a subpath such as `/baseSchemas` (ids) or `/environment` (`ScopedThreadRef`), and import `Atom` with `import * as Atom from "effect/reactivity/Atom"`.
- `ThreadDetailsPanel.browser.test.tsx` carries one fork-only mock that keeps the card's sections open, because its tests look inside them.
- `<ChatMarkdown>` in `TimelineAssistantRows.tsx` now carries a `prettier-ignore` comment inside the fork's `<NextActionContext>`, like `<SidebarContent>`. Don't remove either comment.

## Project rail

A narrow rail on the sidebar's left edge lists every open project by icon: an **All projects** button, the pinned projects, a divider, then the rest. Two or more unpinned projects share one folder tile, as in Discord: closed, it shows up to four small icons and one badge for all of them; a click opens it in place, and the folder icon at its top closes it. Its state is kept in localStorage with the card sections (`railOtherProjects`). A click shows one project and a second click shows all again. Shift or Cmd/Ctrl click adds a project to the ones shown. The rail sets the same project filter as T3's own menu, which stays in the header.

The look follows Discord's server list: each project's icon fills a rounded tile, a folder is one gray capsule whether open or closed, and an open one is headed by a solid folder in the primary color. Names show in tooltips only. A white pill on the window's edge is tall beside what the sidebar shows, short on hover, and a dot when a thread finished and hasn't been opened.

Each icon can carry a badge at its bottom right:

- a red count of threads that need Drew: waiting on an approval, an answer or a usage limit, or with a status of needs you;
- else a red `!` when a thread failed.

The rail follows the device tabs: it lists and counts only the picked device, or every connected device when none is picked. A project whose threads all sit on another device stays off it.

Settled and archived threads count for nothing. Icons use `ProjectFavicon`'s `defer`, so one loads only after its button has been on screen for a moment. Without it, T3's "defers offscreen and flyby favicons" sidebar test fails.

A right click on a project offers **Move to group**, with Drew's own groups (such as Personal and Symph) and **New group…**. Each group is a named folder tile between the pinned projects and the rest, and takes its projects off both, pinned or not. A right click on its tile shows only its projects, renames it, moves it up or down, or ungroups it. A project is in one group at most, and a group goes away with its last project. A group whose projects are all on a disconnected device waits off the rail. Groups are kept in this browser's localStorage (`t3code:fork:project-groups`).

- New files for groups: `projectGroups.logic.ts`, `projectGroups.logic.test.ts`, `ProjectGroupNameDialog.tsx`.
- New files in `apps/web/src/components/sidebar/`: `SidebarProjectRail.tsx`, `sidebarProjectRail.logic.ts`, `sidebarProjectRail.logic.test.ts`.
- Touch points in `Sidebar.tsx`: one import, and two wrapper `div`s around `<SidebarContent>` and `<SidebarPortfolio />`. `<SidebarContent>` carries a `prettier-ignore` comment and keeps upstream's indentation, so its 700 lines still merge line for line. Don't remove that comment.
- i18n: 4 keys.

## Chat status colors

A thread row has a colored dot in its right gutter for its chat's status: red needs you (with a soft tint), yellow working, blue waiting on someone else, green finished, none when paused or unknown. A collapsed group shows its most urgent color, and the hover card says the status and next step in words. The project rail's count and the chief board use the same status.

- Source: `~/Documents/Knowledge/Portfolio/thread-status.json`, written by the Portfolio map (`scripts/thread_status.py` and `scripts/chat_status.py` in agent-skills) and read every 5 seconds while the window is visible. T3's own live state (a pending request, a running turn) comes first, then the file, then a 🔴🟡🟢 still on the raw title, which is all a chat on another machine has.
- Titles: `presentThreadShell` in `packages/client-runtime/src/state/models.ts` drops a leading status circle from thread and group names, so no screen shows it. The raw title stays in `source.title`.
- New files in `apps/web/src/components/sidebar/`: `chatStatus.tsx`, `chatStatus.logic.ts`, `chatStatus.logic.test.ts`.
- Touch points: `SidebarThreadRow.tsx` (one import, `chatStatusLabel`, `<ChatStatusMark>` and `CHAT_STATUS_GUTTER` in both row shapes, `<ChatStatusDetail>` in the hover card), `SidebarThreadGroup.tsx` (one import, `<ChatStatusGroupMark>`, a wider right padding), and `models.ts`.
- i18n: 3 keys.

## Watched threads

**Watch** and **Unwatch** in a thread's menus put it on a personal list, across projects and machines. An eye on the project rail, under All projects, lists those threads in the sidebar the way a project's icon lists that project: normal rows, with the project and device filters set aside until the view is left. Its badge counts the watched threads that need Drew in red, else all of them in gray. A second click brings the earlier filter back, and picking a project or opening a thread that is not watched leaves the view. Searching looks through every thread. Cmd/Ctrl+Shift+W switches the view and opens a collapsed sidebar; it is fixed in `SidebarWatchedThreads.tsx`, because the server rejects command names it does not know. The list and the view are kept in this browser's localStorage (`t3code:fork:watched-threads`, `t3code:fork:watch-view`). Archived threads, and ones T3 has not loaded, are left out but stay on the list.

- New files in `apps/web/src/components/sidebar/`: `SidebarWatchedThreads.tsx`, `watchedThreads.logic.ts`, `watchedThreads.logic.test.ts`.
- Touch points: `threadActionMenu.logic.ts` (two ids, `isWatched`, `watchMenuItems`), `useThreadActionMenu.ts` (`isWatched` and both ids), the `eye` icons in `contextMenuFallback.ts` and `CommandPaletteThreadActions.tsx`, and `Sidebar.tsx`: `watchView` next to `setProjectScopeKeys`, `listsWatched` and what reads it (scope key, threads, `onlyLoadedSettled`, folders, `draftProjectKeys`, the empty message), the device tabs hidden while watching, `isWatched` and both ids.
- i18n: 4 keys.

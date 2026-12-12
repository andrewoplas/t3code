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
- Touch point: `ThreadDetailsPanel.tsx`, where the `summary:` block also renders `<ThreadDetailsReferences>` in the full-density card.
- Brand logos: `referenceBrandLogos.ts` (with a test) matches a link's address to Jira, Confluence, Bitbucket, GitHub, GitLab, Figma, Google Docs, Sheets and Drive, Linear, Notion, Vercel, Sentry or Loom. It holds their Simple Icons paths (CC0) copied from `simple-icons@16.39.0`, so no dependency is added. Other links keep the icon for their kind.
- i18n: 4 keys inserted after `"643a4e5e7965e0ff"`.

## Need you in the sidebar

A **Need you** row at the foot of the sidebar, above the footer icons, shows Portfolio's count and opens a dashboard in a centered dialog over the whole app, on the blurred dialog backdrop. It wears Portfolio Bar's design: a header with the robot head, the count and three pills, then Need you (people, then chats) and Working on the left, and Pull requests and Out of sync on the right.

- The data is `~/Documents/Knowledge/Portfolio/dashboard.json`, which the Portfolio map job in `agent-skills` (`dashboard()` in `scripts/portfolio_map.py`) rewrites every 15 minutes. It's read through the local T3 server's `projects.readFile`, which serves absolute and `~/` host paths to a full-access session, every minute and on window focus.
- Chat rows open their thread in place. Emails, pull requests and tickets open in the browser.
- The check on a row clears it, and **Move to QA** moves an out-of-sync ticket. This window can't do either itself, so `portfolioRequests.ts` writes a request file to `.portfolio/requests/` in the folder the data file names as `inbox` (the `agent-skills` checkout, which must be a T3 project, because the server only writes inside known projects). Portfolio Bar watches that folder, does the work, and answers a move in `.portfolio/results/`. Refresh and stopping servers stay in the menu bar app.
- The row stays hidden wherever the file doesn't exist.
- The palette is Portfolio Bar's, set as `--pf-*` variables on the dialog. Project logos come inline in the data file; only `data:image/` values are shown.
- The robot moves for 7 seconds when the dialog opens or the pointer reaches it, then holds still, because this repo avoids animations that repaint continuously. It thinks when something needs you, looks confused when only tickets are out of sync, celebrates when all is clear, and sleeps when the data is over 45 minutes old.

- New files in `apps/web/src/components/sidebar/`: `SidebarPortfolio.tsx`, `PortfolioRobot.tsx`, `portfolioGlyphs.ts`, `portfolioRequests.ts`, `portfolioGlance.logic.ts`, `portfolioGlance.logic.test.ts`.
- Vendored: `apps/web/src/vendor/robot-heads/` holds the robot renderer (MIT, loaded on first open). `robotHeads.js` is an esbuild ESM bundle of `RobotRenderer`, `RobotSim`, `frameFor`, `getShape`, `palette` and `restPose` from `scripts/vendor/robot-heads/src/vanilla.ts` in `agent-skills`; `robotHeads.d.ts` is written by hand.
- Touch point: `Sidebar.tsx`, with one import and `<SidebarPortfolio />` between `</SidebarContent>` and `<SidebarChromeFooter />`. `vite.config.ts` ignores `apps/web/src/vendor/**` in format and lint.
- i18n: 24 keys inserted after `"643a4e5e7965e0ff"`.

# NEON DASH

An original neon rhythm-platformer prototype built with vanilla HTML, CSS, JavaScript, and Canvas. It is designed to run directly in a modern browser with no build step or external runtime dependencies.

## Play

Open [NEON DASH on GitHub Pages](https://milo-code-ui.github.io/Geometry-Dash-2/).

## Features

- 20 stages with progressive difficulty.
- Seven movement modes: cube, ship, ball, UFO, wave, robot, and spider.
- Keyboard, pointer, and touch controls.
- Practice mode with checkpoints.
- Shards, progress tracking, player statistics, and achievements.
- Local player profiles and a device-only leaderboard.
- Icon customization and synthesized sound effects.
- Level workshop with object placement, selection, dragging, undo/redo, delete, clear, test, save, import, and export.
- Responsive layout and reduced-motion support.

## Controls

- **Space / W / Arrow Up:** jump or activate the current mode.
- **Mouse click / screen tap:** activate the current mode.
- **Hold:** control ship and wave movement.
- **Escape:** pause or resume.
- **Editor:** select an object type, click/tap the timeline to place it, drag placed objects to move them, and use the mouse wheel or trackpad to scroll.

## Accounts and saved data

Regular player profiles are stored in the browser's local storage on the current device. The device leaderboard is local and is not shared across browsers or users. Clearing browser storage or changing devices can remove access to those profiles unless the user exports and preserves their custom level files.

The reserved **Nguyen Long** username opens an administrator-verification placeholder. Admin password checks and email one-time codes are intentionally not simulated in client-side code. They require a trusted server-side authentication service; do not put passwords, email credentials, or verification secrets in this public repository.

## Level files

Custom levels can be exported as JSON and imported later. Imported files are validated and limited in size and object count before being loaded.

## Development notes

- Main game: `index.html`
- No package installation or local server is required; opening the HTML file is sufficient.
- This project uses original visuals and synthesized sound effects. It does not include Geometry Dash game assets or music.


## Automated checks

GitHub Actions runs Chromium browser smoke tests on pushes and pull requests. The suite checks account creation and login, reserved-admin routing, gameplay pause/resume, level-editor placement and history, custom-level save/import/export, test-run statistics, and a narrow mobile layout.

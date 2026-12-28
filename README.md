# Pi Annotations

Quote part of a Pi transcript and attach your own note to it. Pending annotations appear in a compact strip above the editor without changing your draft or replacing Pi’s footer.

## Install

```sh
pi install git:github.com/lucasamonrc/pi-annotations
```

Run `/reload` if Pi is already open. Tested with Pi 1.12.0 on macOS.

## Use

1. Highlight the text you want to quote. Pi fullscreen copies selections by default; otherwise, copy it manually.
2. Press **Alt+A** (Option+A on Mac) or run `/annotate`. Check the clipboard preview and write your note. Enter adds it, Shift+Enter inserts a newline, and Esc cancels. You can also use `/annotate <note>` to add a one-line note directly.
3. Send a regular message to prepend the numbered annotations, each with **Quote** and **My note** labels, inside an `<annotations>` block.

Use `/annotate list` to review, edit, or remove pending annotations, or `/annotate clear` to discard them. Slash commands do not consume pending annotations. Pending annotations are kept in memory, so send them before reloading or switching sessions.

The extension reads your system clipboard only when you invoke an add action. Check the preview if you aren’t sure what was copied. Linux clipboard support depends on your session and available tools (such as `wl-paste`, `xclip`, or `xsel`); Windows uses Pi’s native clipboard helper.

## Develop

Clone the repository, then run `npm test` to check formatting (Node.js 22.18+). To try your changes without altering your global install, run from the checkout:

```sh
pi --no-extensions -e ./src/index.ts
```

To update a normal GitHub installation after changes are pushed:

```sh
pi update git:github.com/lucasamonrc/pi-annotations
```

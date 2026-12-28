import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { truncateToWidth } from "@earendil-works/pi-tui";
import { readSystemClipboardText } from "./clipboard.ts";
import {
	type AnnotationEntry,
	formatAnnotationsBlock,
	formatQuoteOneLine,
	formatQuotePreview,
	MAX_QUOTE_LENGTH,
	sanitizeNote,
	sanitizeQuote,
} from "./format.ts";

const WIDGET = "pending-annotations";
const SUBCOMMANDS = [
	{ value: "list", label: "list", description: "View, edit, or remove pending annotations" },
	{ value: "clear", label: "clear", description: "Discard all pending annotations" },
];

export default function annotateExtension(pi: ExtensionAPI) {
	let pending: AnnotationEntry[] = [];
	let submission: { text: string; entries: Set<AnnotationEntry> } | undefined;
	let dialogOpen = false;

	function renderPanel(ctx: ExtensionContext) {
		if (pending.length === 0) {
			ctx.ui.setWidget(WIDGET, undefined);
			return;
		}
		const count = pending.length;
		// Above the editor keeps Pi's footer (model, cwd, context) visible and unsqueezed.
		ctx.ui.setWidget(WIDGET, (_tui, theme) => ({
			render: (width) => [truncateToWidth(
				`${theme.fg("accent", "✎ ")}${theme.bold(theme.fg("accent", `Your annotations · ${count}`))}${theme.fg("dim", "  attached to next message  ·  /annotate list")}`,
				width,
			)],
			invalidate() {},
		}));
	}

	pi.on("input", (event, ctx) => {
		if (ctx.mode !== "tui" || event.source !== "interactive" || !pending.length) return;
		const text = event.text.trimStart();
		// Skill and template commands are expanded *after* input hooks. Leave their prefixes intact.
		if ((!text && !event.images?.length) || text.startsWith("/")) return;

		const block = formatAnnotationsBlock(pending);
		const annotated = event.text.trim() ? `${block}\n\n${event.text}` : block;
		if (event.streamingBehavior) {
			// Pi's queue now owns the annotated text; aborting restores that text to the editor.
			pending = [];
			submission = undefined;
			renderPanel(ctx);
		} else {
			// Keep the panel if Pi rejects the prompt before it enters the conversation (e.g. no model).
			submission = { text: annotated, entries: new Set(pending) };
		}
		return { action: "transform", text: annotated };
	});

	pi.on("message_start", ({ message }, ctx) => {
		if (!submission || message.role !== "user") return;
		const first = typeof message.content === "string" ? message.content : message.content[0];
		const text = typeof first === "string" ? first : first?.type === "text" ? first.text : undefined;
		// Pi may append image-processing hints to the submitted text.
		if (text !== submission.text && !text?.startsWith(`${submission.text}\n\n`)) return;
		const { entries } = submission;
		submission = undefined;
		pending = pending.filter((entry) => !entries.has(entry));
		renderPanel(ctx);
	});

	async function addFromClipboard(ctx: ExtensionContext, inlineNote?: string): Promise<void> {
		const clip = await readSystemClipboardText();
		if (!clip.ok) {
			ctx.ui.notify(clip.reason === "empty"
				? "No clipboard text. Highlight transcript text and copy it first."
				: (clip.detail ?? "Could not read clipboard text. Copy a short selection and try again."), "warning");
			return;
		}
		const quote = sanitizeQuote(clip.text);
		if (!quote.trim()) {
			ctx.ui.notify("No clipboard text. Highlight transcript text and copy it first.", "warning");
			return;
		}
		if (quote.length > MAX_QUOTE_LENGTH) {
			ctx.ui.notify(`Clipboard text is too long (max ${MAX_QUOTE_LENGTH.toLocaleString()} chars). Copy a shorter selection.`, "warning");
			return;
		}
		const entered = inlineNote ?? await ctx.ui.editor(`Annotate clipboard text:\n${formatQuotePreview(quote)}`);
		if (entered === undefined) return;
		const note = sanitizeNote(entered);
		if (!note) {
			ctx.ui.notify("Annotation note was empty; nothing added.", "info");
			return;
		}
		pending.push({ quote, note });
		renderPanel(ctx);
	}

	async function manageAnnotations(ctx: ExtensionContext): Promise<void> {
		if (!pending.length) {
			ctx.ui.notify("No pending annotations.", "info");
			return;
		}
		const entries = [...pending];
		const labels = entries.map(({ quote, note }, i) =>
			`${i + 1}. “${formatQuoteOneLine(quote, 46)}” — ${formatQuoteOneLine(note, 36)}`,
		);
		const picked = await ctx.ui.select("Pending annotations (select to edit or remove)", labels);
		const entry = picked ? entries[labels.indexOf(picked)] : undefined;
		if (!entry) return;

		const action = await ctx.ui.select("Manage annotation", ["Edit note", "Remove annotation"]);
		if (action === "Remove annotation") {
			pending = pending.filter((item) => item !== entry);
		} else if (action === "Edit note") {
			const updated = await ctx.ui.editor(`Edit annotation:\n${formatQuotePreview(entry.quote)}`, entry.note);
			if (updated === undefined) return;
			const note = sanitizeNote(updated);
			if (!note) {
				ctx.ui.notify("Annotation note was empty; kept existing note.", "info");
				return;
			}
			pending = pending.map((item) => item === entry ? { ...entry, note } : item);
		} else {
			return;
		}
		renderPanel(ctx);
	}

	async function clearAnnotations(ctx: ExtensionContext): Promise<void> {
		if (!pending.length) {
			ctx.ui.notify("No pending annotations.", "info");
			return;
		}
		if (!await ctx.ui.confirm("Clear annotations?", "Discard all pending annotations?")) return;
		pending = [];
		submission = undefined;
		renderPanel(ctx);
	}

	async function run(ctx: ExtensionContext, args?: string) {
		if (ctx.mode !== "tui" || dialogOpen) return;
		dialogOpen = true;
		try {
			if (args === "list") await manageAnnotations(ctx);
			else if (args === "clear") await clearAnnotations(ctx);
			else await addFromClipboard(ctx, args);
		} finally {
			dialogOpen = false;
		}
	}

	pi.registerShortcut("alt+a", { description: "Add a pending annotation from the clipboard", handler: (ctx) => run(ctx) });
	pi.registerCommand("annotate", {
		description: "Add or manage pending annotations (Alt+A, /annotate [note | list | clear])",
		getArgumentCompletions: (prefix) => SUBCOMMANDS.filter(({ value }) => value.startsWith(prefix.trim().toLowerCase())),
		handler: (args, ctx) => run(ctx, args.trim() || undefined),
	});
}

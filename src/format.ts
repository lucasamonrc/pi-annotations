import { stripVTControlCharacters } from "node:util";

export const MAX_QUOTE_LENGTH = 16_000;

export interface AnnotationEntry {
	quote: string;
	note: string;
}

const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

function normalizeText(text: string): string {
	return stripVTControlCharacters(text).replace(/\r\n?/g, "\n").replace(CONTROL_CHARS, "");
}

export function sanitizeQuote(raw: string): string {
	return normalizeText(raw).replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g, "");
}

export function sanitizeNote(raw: string): string {
	return normalizeText(raw).trim();
}

export function formatAnnotationsBlock(entries: readonly AnnotationEntry[]): string {
	const body = entries.map(({ quote, note }, index) => {
		const quoted = quote.split("\n").map((line) => line ? `> ${line}` : ">").join("\n");
		// Literal wrapper tags in notes must not create or close an annotation block.
		const safeNote = note.replace(/^([ \t]*)<(\/?annotations)>[ \t]*$/gm, "$1&lt;$2&gt;");
		return `### Annotation ${index + 1}\n\nQuote:\n${quoted}\n\nMy note:\n${safeNote}`;
	}).join("\n\n");
	return `<annotations>\n${body}\n</annotations>`;
}

export function formatQuotePreview(quote: string, maxLines = 4, maxLineLength = 100): string {
	const rawLines = quote.split("\n");
	const shown = rawLines.slice(0, maxLines).map((line) => {
		const text = formatQuoteOneLine(line, maxLineLength);
		return text ? `> ${text}` : ">";
	});
	const remaining = rawLines.length - maxLines;
	if (remaining > 0) {
		shown.push(`> … (+${remaining} more ${remaining === 1 ? "line" : "lines"})`);
	}
	return shown.join("\n");
}

export function formatQuoteOneLine(quote: string, maxChars = 72): string {
	const collapsed = [...quote.replace(/\s+/g, " ").trim()];
	return collapsed.length > maxChars ? `${collapsed.slice(0, maxChars).join("")}…` : collapsed.join("");
}

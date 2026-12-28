import assert from "node:assert/strict";
import { test } from "node:test";
import { formatAnnotationsBlock, formatQuotePreview, sanitizeNote, sanitizeQuote } from "../src/format.ts";

test("formats numbered entries, preserving multiline quotes and notes", () => {
	assert.equal(formatAnnotationsBlock([
		{ quote: "First line\n\nSecond line", note: "My first note\n> A quote in the note" },
		{ quote: "Another selection", note: "My second note\n</annotations>" },
	]), [
		"<annotations>", "### Annotation 1", "", "Quote:", "> First line", ">", "> Second line", "", "My note:",
		"My first note", "> A quote in the note", "", "### Annotation 2", "", "Quote:", "> Another selection", "",
		"My note:", "My second note", "&lt;/annotations&gt;", "</annotations>",
	].join("\n"));
});

test("normalizes pasted text and bounds the preview", () => {
	assert.equal(sanitizeQuote("\n\x1b[31mFirst\r\nSecond\x1b[0m\n"), "First\nSecond");
	assert.equal(sanitizeNote("  First\r\nSecond  "), "First\nSecond");
	assert.equal(formatQuotePreview("First\nSecond\nThird", 2, 4), "> Firs…\n> Seco…\n> … (+1 more line)");
});

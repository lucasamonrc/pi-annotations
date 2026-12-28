import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getNativeClipboard } from "@earendil-works/pi-tui";

const execFileAsync = promisify(execFile);

const CLIPBOARD_TIMEOUT_MS = 2_000;
const CLIPBOARD_MAX_BUFFER = 1024 * 1024;

export type ClipboardReadResult =
	| { ok: true; text: string }
	| { ok: false; reason: "empty" | "unavailable"; detail?: string };

async function runCommand(file: string, args: readonly string[]): Promise<string | undefined> {
	try {
		const { stdout } = await execFileAsync(file, args, {
			encoding: "utf8",
			timeout: CLIPBOARD_TIMEOUT_MS,
			maxBuffer: CLIPBOARD_MAX_BUFFER,
		});
		return stdout;
	} catch {
		return undefined;
	}
}

/**
 * Read plain text from the system clipboard across macOS, Linux (Wayland/X11/Termux), and Windows.
 */
export async function readSystemClipboardText(
	platform: NodeJS.Platform = process.platform,
	env: NodeJS.ProcessEnv = process.env,
): Promise<ClipboardReadResult> {
	const commands: Array<[string, readonly string[]]> = [];

	if (env.TERMUX_VERSION) {
		commands.push(["termux-clipboard-get", []]);
	} else if (platform === "darwin") {
		commands.push(["/usr/bin/pbpaste", ["-Prefer", "txt"]]);
	} else if (platform === "linux") {
		if (env.WAYLAND_DISPLAY) {
			commands.push(["wl-paste", ["--no-newline", "--type", "text"]]);
		}
		if (env.DISPLAY) {
			commands.push(
				["xclip", ["-selection", "clipboard", "-out"]],
				["xsel", ["--clipboard", "--output"]],
			);
		}
	}

	// On non-Linux desktop platforms, try Pi's native clipboard first for speed, then command fallback.
	let backendSucceeded = false;
	if (platform !== "linux") {
		try {
			const native = getNativeClipboard();
			if (native?.getText) {
				const text = await native.getText();
				backendSucceeded = true;
				if (text) return { ok: true, text };
			}
		} catch {
			// Fall back to CLI tools below.
		}
	}

	for (const [cmd, args] of commands) {
		const output = await runCommand(cmd, args);
		if (output !== undefined) {
			backendSucceeded = true;
			if (output) return { ok: true, text: output };
		}
	}

	// On Linux, try native X11 helper if CLI commands were unavailable.
	if (platform === "linux" && !backendSucceeded) {
		try {
			const native = getNativeClipboard();
			if (native?.getText) {
				const text = await native.getText();
				backendSucceeded = true;
				if (text) return { ok: true, text };
			}
		} catch {
			// Handled below.
		}
	}

	if (backendSucceeded) {
		return { ok: false, reason: "empty" };
	}

	return {
		ok: false,
		reason: "unavailable",
		detail:
			platform === "linux"
				? "No clipboard tool found (install wl-clipboard, xclip, or xsel)."
				: "Could not read clipboard text.",
	};
}

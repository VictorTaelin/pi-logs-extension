import { mkdirSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

const HISTORY_DIR = join(homedir(), ".ai", "pi_history");

export default function (pi: ExtensionAPI) {
  mkdirSync(HISTORY_DIR, { recursive: true });

  let currentFile: string | null = null;

  function timestamp(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return (
      `${d.getFullYear()}y${pad(d.getMonth() + 1)}m${pad(d.getDate())}d` +
      `.${pad(d.getHours())}h${pad(d.getMinutes())}m${pad(d.getSeconds())}s`
    );
  }

  function sep(label: string): string {
    return `\n${"=".repeat(80)}\n${label}\n${"=".repeat(80)}\n\n`;
  }

  // ── request formatting ────────────────────────────────────────────────

  function formatPayload(payload: any): string {
    const out: string[] = [];

    // --- system prompt (Anthropic puts it in `system`, OpenAI as a message) ---
    if (payload.system) {
      out.push(sep("SYSTEM PROMPT"));
      if (typeof payload.system === "string") {
        out.push(payload.system);
      } else if (Array.isArray(payload.system)) {
        for (const b of payload.system) out.push(b.type === "text" ? b.text : JSON.stringify(b, null, 2));
      } else {
        out.push(JSON.stringify(payload.system, null, 2));
      }
    }

    const msgs: any[] | undefined = payload.messages ?? payload.input;

    // OpenAI-style system/developer message
    if (Array.isArray(msgs) && !payload.system) {
      const sys = msgs.find((m: any) => m.role === "system" || m.role === "developer");
      if (sys) {
        out.push(sep("SYSTEM PROMPT"));
        out.push(typeof sys.content === "string" ? sys.content : JSON.stringify(sys.content, null, 2));
      }
    }

    // --- messages ---
    out.push(sep("MESSAGES"));
    if (Array.isArray(msgs)) {
      for (const msg of msgs) {
        if (msg.role === "system" || msg.role === "developer") continue;
        out.push(`--- ${(msg.role ?? "unknown").toUpperCase()} ---`);
        formatContent(msg.content, out);

        if (Array.isArray(msg.tool_calls)) {
          for (const tc of msg.tool_calls) {
            out.push(`[tool_call: ${tc.function?.name ?? tc.name}] ${tc.function?.arguments ?? JSON.stringify(tc.input)}`);
          }
        }
        out.push("");
      }
    } else {
      out.push(JSON.stringify(msgs, null, 2));
    }

    // --- metadata (model, tools, temperature …) ---
    out.push(sep("REQUEST METADATA"));
    const meta: Record<string, any> = {};
    for (const [k, v] of Object.entries(payload)) {
      if (k === "system" || k === "messages" || k === "input") continue;
      meta[k] = v;
    }
    out.push(JSON.stringify(meta, null, 2));

    return out.join("\n");
  }

  function formatContent(content: any, out: string[]): void {
    if (content == null) return;
    if (typeof content === "string") { out.push(content); return; }
    if (!Array.isArray(content)) { out.push(JSON.stringify(content, null, 2)); return; }

    for (const p of content) {
      switch (p.type) {
        case "text":
          out.push(p.text); break;
        case "tool_use":
          out.push(`[tool_use: ${p.name}] ${JSON.stringify(p.input)}`); break;
        case "tool_result":
          out.push(`[tool_result: ${p.tool_use_id}]`);
          formatContent(p.content, out);
          break;
        case "thinking":
          out.push(`[thinking] ${p.thinking ?? ""}`); break;
        case "image": case "image_url":
          out.push(`[image: ${p.source?.media_type ?? p.image_url?.url?.slice(0, 60) ?? "…"}]`); break;
        default:
          out.push(JSON.stringify(p, null, 2));
      }
    }
  }

  // ── response formatting ───────────────────────────────────────────────

  function formatResponse(message: any): string {
    const out: string[] = [];
    out.push(sep("RESPONSE"));
    if (!message) { out.push("(no message)"); return out.join("\n"); }

    out.push(`Role: ${message.role ?? "unknown"}`);
    formatContent(message.content, out);

    return out.join("\n");
  }

  function formatToolResults(results: any[]): string {
    const out: string[] = [sep("TOOL RESULTS")];
    for (const tr of results) {
      out.push(`--- ${tr.toolName ?? "unknown"} (${tr.toolCallId ?? "?"}) ---`);
      formatContent(tr.content, out);
      out.push("");
    }
    return out.join("\n");
  }

  // ── event hooks ───────────────────────────────────────────────────────

  pi.on("before_provider_request", (event) => {
    const file = join(HISTORY_DIR, `${timestamp()}.txt`);
    currentFile = file;
    try { appendFileSync(file, formatPayload(event.payload), "utf8"); } catch {}
  });

  pi.on("turn_end", async (event) => {
    if (!currentFile) return;
    try {
      appendFileSync(currentFile, formatResponse(event.message), "utf8");
      if (event.toolResults?.length) {
        appendFileSync(currentFile, formatToolResults(event.toolResults), "utf8");
      }
    } catch {}
    currentFile = null;
  });
}

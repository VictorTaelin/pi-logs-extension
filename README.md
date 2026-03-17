# pi-logs-extension

A [pi](https://github.com/badlogic/pi) extension that dumps every LLM API call to plain-text log files.

Each request/response pair is saved to `~/.ai/pi_history/YYYYyMMmDDd.HHhMMmSSs.txt`, including:

- **System prompt** (Anthropic and OpenAI formats)
- **All messages** (user, assistant, tool calls, tool results, images)
- **Request metadata** (model, temperature, max tokens, tool schemas, etc.)
- **Full response** (assistant text, thinking blocks, tool uses)
- **Tool results** from the turn

## Install

### As a global extension (always on)

```bash
# Clone into pi's global extensions directory
git clone https://github.com/VictorTaelin/pi-logs-extension ~/.pi/agent/extensions/pi-logs-extension
```

### Via settings.json

Add to `~/.pi/agent/settings.json`:

```json
{
  "extensions": ["/path/to/pi-logs-extension"]
}
```

### One-off test

```bash
pi -e /path/to/pi-logs-extension/index.ts
```

## Output

Logs are written to `~/.ai/pi_history/`. Each API call gets its own timestamped file:

```
~/.ai/pi_history/
├── 2026y03m17d.14h30m05s.txt
├── 2026y03m17d.14h30m22s.txt
└── ...
```

## License

MIT

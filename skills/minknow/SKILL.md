---
name: minknow
description: "Dual-output knowledge alignment engine: generate both an interactive HTML knowledge brief and a structured plain-text brief for any task. The caller (parent agent) decides which format to deliver based on the user's channel. HTML version supports text selection and annotation with submission. Text version is directly readable in chat. Use when a task is complex enough that human-AI alignment prevents costly mistakes. Not for simple lookups."
license: MIT
---

# MinKnow — Minimal Knowledge Before Action (v1.2)

Generate a knowledge brief in two formats simultaneously. The caller picks which format to deliver based on the user's channel. No auto-detection, no mode guessing — just clean dual output.

## Outputs

| File | Format | Use Case |
|---|---|---|
| `brief.html` | Interactive webpage | Desktop users: text selection → annotation → submit |
| `brief_text.txt` | Structured plain text | Chat users (Feishu/WeChat/etc.): directly readable |

## Usage

```bash
python scripts/minknow.py --task "帮我开发一个网站" --content-file brief.json --outdir ./out
```

Outputs:
- `./out/brief.html` — interactive knowledge brief (open in browser)
- `./out/brief_text.txt` — plain text version (send via chat)

Optional: `--open-browser` to open the HTML automatically.

## Content Format

Pass a `brief.json` file to `--content-file`:

```json
{
  "title": "网站开发 · 知识对齐",
  "sections": [
    {
      "tag": "concept",
      "title": "💡 核心概念",
      "cards": [
        {"title": "卡片标题", "body": "正文内容（支持中文）"}
      ]
    },
    {
      "tag": "method",
      "title": "⚙ 落地方法",
      "cards": [...]
    },
    {
      "tag": "framework",
      "title": "🧠 思维框架",
      "cards": [...]
    }
  ]
}
```

## Integration

Parent agent flow:
1. Generate `brief.json` with task-specific knowledge content (LLM output)
2. Call `python minknow.py --task "..." --content-file brief.json --outdir ./out`
3. Read `./out/brief_text.txt` → send via Feishu API (for chat users)
4. Or open `./out/brief.html` in browser (for desktop users)
5. User reviews and provides adjustments
6. Agent executes task with aligned context

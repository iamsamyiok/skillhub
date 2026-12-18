#!/usr/bin/env python
# -*- coding: utf-8 -*-
<<<<<<< HEAD
"""minknow.py — MinKnow 双输出知识对齐引擎 (v1.2)

每次调用同时产出两种格式，由调用方决定发送哪种：
  ① brief.html  — 交互式网页(框选批注+提交) → 桌面用户浏览器打开
  ② stdout      — 纯文本知识简报 → 飞书/聊天渠道直接发送

调用方(上层 Agent)根据用户所在渠道决定:
  用户在电脑前 → 打开 brief.html（浏览器自动弹出）
  用户在飞书 → 把 stdout 内容通过飞书 API 发给用户 → 用户文字回复 → Agent 读取回复

用法:
  python minknow.py --task "任务" --content-file brief.json --outdir ./out
=======
"""minknow.py — MinKnow 知识对齐引擎 v1.2 (桌面纯净版)

生成知识简报网页 + 纯文本简报，两条产物同时输出：
  brief.html      — 交互式网页（浏览器打开，框选批注+提交按钮）
  brief_text.txt  — 结构化纯文本（Agent 直接读取）
  stdout          — 同纯文本（供管道使用）

用法:
  python minknow.py --task "帮我做XXX" --content-file brief.json --outdir ./out
  python minknow.py --task "任务" --content-file brief.json --outdir ./out --open-browser
>>>>>>> c832d51 (Add minknow skill: dual-output knowledge alignment engine)
"""
import argparse
import json
import os
import sys
import webbrowser

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
<<<<<<< HEAD
PORT = 8977


# ═══ 数据加载 ═══

=======


>>>>>>> c832d51 (Add minknow skill: dual-output knowledge alignment engine)
def load_content(fp):
    if fp and os.path.isfile(fp):
        return json.load(open(fp, encoding="utf-8"))
    return {"title": "知识简报", "sections": [
        {"tag": "concept", "title": "💡 核心概念", "cards": [
            {"title": "待填充", "body": "上层 Agent 通过 --content-file 传入。"}]},
        {"tag": "method", "title": "⚙ 落地方法", "cards": [
            {"title": "待填充", "body": "同上"}]},
        {"tag": "framework", "title": "🧠 思维框架", "cards": [
            {"title": "待填充", "body": "同上"}]},
    ]}


<<<<<<< HEAD
# ═══ 产物①: HTML（桌面交互版） ═══

def render_html(template, title, content_data):
=======
def render_html(title, content_data):
    tpl_path = os.path.join(HERE, "template.html")
    if not os.path.isfile(tpl_path):
        return None
    template = open(tpl_path, encoding="utf-8").read()
>>>>>>> c832d51 (Add minknow skill: dual-output knowledge alignment engine)
    html = template.replace("{{TITLE}}", title)
    sections_html = []
    for sec in content_data.get("sections", []):
        sh = f'<div class="kb-section"><h2>{sec["title"]}</h2>'
        for card in sec.get("cards", []):
            sh += f'<div class="kb-card"><h3>{card["title"]}</h3><p>{card["body"]}</p></div>'
        sh += '</div>'
        sections_html.append(sh)
    return html.replace("{{CONTENT}}", "\n".join(sections_html))


<<<<<<< HEAD
# ═══ 产物②: 纯文本（飞书/聊天版） ═══

=======
>>>>>>> c832d51 (Add minknow skill: dual-output knowledge alignment engine)
def render_text(title, content_data):
    lines = [f"📋 {title}", ""]
    icons = {"concept": "💡", "method": "⚙", "framework": "🧠"}
    for sec in content_data.get("sections", []):
        icon = icons.get(sec.get("tag", ""), "📌")
        lines.append(f"{icon} {sec['title']}")
        for card in sec.get("cards", []):
            lines.append(f"  ▸ {card['title']}")
<<<<<<< HEAD
            body = card.get("body", "")
            # 按。拆行缩进
            for sentence in body.replace("。", "。\n").split("\n"):
=======
            for sentence in card.get("body", "").replace("。", "。\n").split("\n"):
>>>>>>> c832d51 (Add minknow skill: dual-output knowledge alignment engine)
                sentence = sentence.strip()
                if sentence:
                    lines.append(f"    {sentence}")
        lines.append("")
    lines.append("─" * 30)
    lines.append("💬 请回复你的调整意见（如: 重点做第2部分 / 技术栈换Rust）")
    lines.append("   Agent 将根据你的回复直接执行任务。")
    return "\n".join(lines)


<<<<<<< HEAD
# ═══ 主流程 ═══

def main():
    ap = argparse.ArgumentParser(description="MinKnow 双输出知识对齐引擎 v1.2")
    ap.add_argument("--task", required=True)
    ap.add_argument("--content-file", default=None)
    ap.add_argument("--outdir", default="./minknow_output")
    ap.add_argument("--port", type=int, default=PORT)
    ap.add_argument("--open-browser", action="store_true",
                     help="同时打开浏览器(桌面场景)")
=======
def main():
    ap = argparse.ArgumentParser(description="MinKnow 知识对齐引擎 v1.2 桌面纯净版")
    ap.add_argument("--task", required=True, help="任务描述")
    ap.add_argument("--content-file", default=None, help="知识简报 JSON 文件")
    ap.add_argument("--outdir", default="./minknow_output", help="输出目录")
    ap.add_argument("--open-browser", action="store_true", help="自动打开 HTML 简报")
>>>>>>> c832d51 (Add minknow skill: dual-output knowledge alignment engine)
    args = ap.parse_args()

    os.makedirs(args.outdir, exist_ok=True)
    content = load_content(args.content_file)
    title = content.get("title", "知识对齐 · " + args.task[:30])

<<<<<<< HEAD
    # ── 产物①: HTML ──
    template_path = os.path.join(HERE, "template.html")
    if os.path.isfile(template_path):
        template = open(template_path, encoding="utf-8").read()
        html = render_html(template, title, content)
        html_file = os.path.join(args.outdir, "brief.html")
        open(html_file, "w", encoding="utf-8", newline="\n").write(html)

    # ── 产物②: 纯文本 ──
=======
    # 产物① HTML
    html = render_html(title, content)
    html_file = None
    if html:
        html_file = os.path.join(args.outdir, "brief.html")
        open(html_file, "w", encoding="utf-8", newline="\n").write(html)

    # 产物② 纯文本
>>>>>>> c832d51 (Add minknow skill: dual-output knowledge alignment engine)
    text = render_text(title, content)
    text_file = os.path.join(args.outdir, "brief_text.txt")
    open(text_file, "w", encoding="utf-8", newline="\n").write(text)

<<<<<<< HEAD
    # ── 输出摘要 ──
    print(f"✓ MinKnow 双产物已生成:")
    print(f"  HTML: {html_file}")
    print(f"  Text: {text_file}")
    print(f"  纯文本预览:")
    print(text)

    # ── 可选: 打开浏览器 ──
    if args.open_browser:
        webbrowser.open(f"file://{os.path.abspath(html_file)}")
        print(f"\n✓ 浏览器已打开")

    print(f"\n输出目录: {args.outdir}")

=======
    # 摘要
    print(f"✓ MinKnow 双产物:")
    if html_file:
        print(f"  HTML: {html_file}")
    print(f"  Text: {text_file}")
    print(f"\n{text}")
    print(f"\n输出目录: {args.outdir}")

    if args.open_browser and html_file:
        webbrowser.open(f"file://{os.path.abspath(html_file)}")

>>>>>>> c832d51 (Add minknow skill: dual-output knowledge alignment engine)

if __name__ == "__main__":
    main()

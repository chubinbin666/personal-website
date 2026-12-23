"""Check the project handoff files and relative Markdown links."""
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

root = Path(__file__).resolve().parents[1]
required = ["README.md", "AGENTS.md", "CHANGELOG.md", "docs/NOTES.md"]
required.append("docs/modules/YONGHEGONG.md")
required += [f"docs/{name}.md" for name in (
    "ARCHITECTURE", "DATABASE", "DECISIONS", "DEPLOYMENT", "PROGRESS",
    "PROJECT_CONTEXT", "REQUIREMENTS", "ROADMAP", "SECURITY", "UI_DESIGN",
)]
required += ["docs/HANDOVER.md", "docs/COST.md", "docs/modules/NOTES.md", "docs/modules/PUBLIC.md"]
required = sorted(set(required) | {str(p.relative_to(root)) for p in (root / "docs").rglob("*.md")})
links = 0
for name in required:
    source = root / name
    content = source.read_text(encoding="utf-8")
    if not content.strip():
        raise SystemExit(f"Empty document: {name}")
    for href in re.findall(r"\]\(([^)]+)\)", content):
        url = urlsplit(href)
        if url.scheme or url.netloc or not url.path:
            continue
        target = (source.parent / unquote(url.path)).resolve()
        if not target.is_relative_to(root) or not target.exists():
            raise SystemExit(f"Broken link in {name}: {href}")
        links += 1
print(f"OK: {len(required)} documents, {links} relative links")

"""Opt-in local adapter for the pinned official Lark MCP CLI."""
import asyncio
import json
import os
from pathlib import Path
from urllib.parse import urlparse
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


def summaries(raw):
    if raw.get("code", 0) != 0:
        raise ValueError("provider failure")
    rows = raw.get("data", raw).get("docs_entities")
    if not isinstance(rows, list):
        raise ValueError("unknown search response")
    result = []
    for row in rows[:5]:
        title = row["title"]
        if not isinstance(title, str) or not title.strip():
            raise ValueError("invalid title")
        url = row.get("url") or ""
        parsed = urlparse(url)
        if parsed.scheme != "https" or not (parsed.hostname or "").endswith(".feishu.cn") or parsed.username:
            url = ""
        result.append({"title": title[:160], "url": url[:500]})
    return result


async def search(term):
    cli = Path(os.environ["LAB_LARK_CLI"]).resolve(strict=True)
    package = json.loads((cli.parent.parent / "package.json").read_text())
    if (package["name"], package["version"]) != ("@larksuiteoapi/lark-mcp", "0.5.1"):
        raise ValueError("unverified SDK version")
    config = StdioServerParameters(
        command="node", cwd=cli.parent,
        args=[str(cli), "mcp", "-t", "docx.builtin.search", "--token-mode",
              "user_access_token", "--tool-name-case", "snake"],
        env={k: os.environ[k] for k in ("APP_ID", "APP_SECRET", "USER_ACCESS_TOKEN", "PATH")}
    )
    async with stdio_client(config) as streams:
        async with ClientSession(*streams) as client:
            await client.initialize()
            name = "docx_builtin_search"
            if not any(t.name == name for t in (await client.list_tools()).tools):
                raise ValueError("missing search tool")
            answer = await client.call_tool(name, {"data": {"search_key": term, "count": 5}, "useUAT": True})
            if answer.isError or not answer.content or answer.content[0].type != "text":
                raise ValueError("search failed")
            return summaries(json.loads(answer.content[0].text))


if __name__ == "__main__":
    print(json.dumps(asyncio.run(asyncio.wait_for(search(os.environ["SEARCH_TERM"]), 18))))

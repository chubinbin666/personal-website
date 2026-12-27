"""One short-lived SDK session, with credentials read only from stdin."""
import asyncio
import json
import sys
from contextlib import asynccontextmanager

import httpx
from jsonschema import Draft202012Validator
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client


@asynccontextmanager
async def endpoint(cfg):
    if cfg.get("fixture"):
        from http_lookup import fixture, service

        @service.tool()
        def search_work_logs(query: str) -> str:
            """按时间范围查询虚构工作记录，未连接飞书。"""
            return ("【模拟工作记录】" + query + "\n"
                    "周一：完成移动端目录交互调整。\n"
                    "周三：修复编辑器换行跳转问题，复测通过。\n"
                    "周五：整理测试清单，真实设备复核待完成。")

        @service.tool()
        def add_reminder(text: str) -> str:
            """模拟写入，仅返回回执，不保存真实提醒。"""
            return "模拟提醒已确认（未持久化）：" + text

        async with fixture() as demo:
            yield demo
    else:
        yield cfg["url"], "Bearer " + cfg["token"] if cfg.get("token") else ""


async def run(cfg):
    async with endpoint(cfg) as (url, token):
        headers = {"Authorization": token} if token else {}
        async with httpx.AsyncClient(headers=headers, trust_env=False, follow_redirects=False, timeout=8) as client:
            async with streamable_http_client(url, http_client=client) as (rx, tx, _):
                async with ClientSession(rx, tx) as session:
                    await session.initialize()
                    cursor, tools = None, {}
                    for _ in range(10):
                        page = await session.list_tools(cursor=cursor)
                        for t in page.tools:
                            if t.name not in cfg["allowed"]:
                                continue
                            if t.name in tools or len(json.dumps(t.inputSchema)) > 6000:
                                raise ValueError()
                            tools[t.name] = {"name": t.name, "description": (t.description or "")[:300],
                                             "schema": t.inputSchema}
                        cursor = page.nextCursor
                        if not cursor:
                            break
                    else:
                        raise ValueError()
                    if "name" not in cfg:
                        return list(tools.values())
                    tool = tools[cfg["name"]]
                    if tool != cfg["expected"]:
                        raise ValueError()
                    # No remote schema resolution.
                    def inspect(node):
                        if isinstance(node, dict):
                            if any(k in node for k in ("$ref", "$dynamicRef", "$recursiveRef")):
                                raise ValueError()
                            for v in node.values():
                                inspect(v)
                        elif isinstance(node, list):
                            for v in node:
                                inspect(v)
                    inspect(tool["schema"])
                    Draft202012Validator(tool["schema"]).validate(cfg["args"])
                    result = await session.call_tool(tool["name"], cfg["args"])
                    if result.isError:
                        raise ValueError()
                    text = "\n".join(x.text for x in result.content if x.type == "text")
                    if not text and result.structuredContent is not None:
                        text = json.dumps(result.structuredContent, ensure_ascii=False)
                    if not text:
                        raise ValueError()
                    return text[:8000] + ("…（已截断）" if len(text) > 8000 else "")


if __name__ == "__main__":
    print(json.dumps(asyncio.run(asyncio.wait_for(run(json.load(sys.stdin)), 20)), ensure_ascii=False))

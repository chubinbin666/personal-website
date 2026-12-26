"""One isolated Streamable HTTP round trip. The endpoint is never user input."""
import asyncio
import hmac
import json
import secrets
import socket
import sys
from contextlib import asynccontextmanager

import httpx
import uvicorn
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from mcp.server.fastmcp import FastMCP

from catalog import lookup

service = FastMCP("旅行示例库", stateless_http=True, json_response=True)
service.tool()(lookup)


@asynccontextmanager
async def fixture():
    app = service.streamable_http_app()
    token = "Bearer " + secrets.token_urlsafe(32)

    async def protected(scope, receive, send):
        if scope["type"] == "http":
            headers = dict(scope["headers"])
            if not hmac.compare_digest(headers.get(b"authorization", b""), token.encode()):
                await send({"type": "http.response.start", "status": 401, "headers": []})
                await send({"type": "http.response.body", "body": b""})
                return
        await app(scope, receive, send)

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{sock.getsockname()[1]}/mcp"
        server = uvicorn.Server(uvicorn.Config(protected, log_level="error", access_log=False))
        task = asyncio.create_task(server.serve(sockets=[sock]))
        try:
            while not server.started:
                if task.done():
                    raise RuntimeError("fixture failed")
                await asyncio.sleep(0.01)
            yield url, token
        finally:
            server.should_exit = True
            await task


async def query(destination):
    async with fixture() as (url, token):
        async with httpx.AsyncClient(trust_env=False, follow_redirects=False, timeout=5) as client:
            if (await client.post(url, json={})).status_code != 401:
                raise RuntimeError("expected authentication challenge")
            client.headers["Authorization"] = token
            async with streamable_http_client(url, http_client=client) as (rx, tx, _):
                async with ClientSession(rx, tx) as session:
                    await session.initialize()
                    if not any(t.name == "lookup" for t in (await session.list_tools()).tools):
                        raise RuntimeError("tool unavailable")
                    result = await session.call_tool("lookup", {"destination": destination})
                    if result.isError or not result.content or result.content[0].type != "text":
                        raise RuntimeError("invalid result")
                    return result.content[0].text


if __name__ == "__main__":
    print(json.dumps(asyncio.run(asyncio.wait_for(query(sys.argv[1]), 12))))

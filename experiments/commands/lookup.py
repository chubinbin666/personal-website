"""Single tool, fixed stdio transport. Never load arbitrary server commands."""
import asyncio
import json
from pathlib import Path
import sys
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def query(destination):
    config = StdioServerParameters(
        command=sys.executable, args=[str(Path(__file__).with_name("catalog.py"))]
    )
    async with stdio_client(config) as streams:
        async with ClientSession(*streams) as client:
            await client.initialize()
            tools = (await client.list_tools()).tools
            if not any(t.name == "lookup" for t in tools):
                raise RuntimeError("missing lookup")
            result = await client.call_tool("lookup", {"destination": destination})
            if result.isError or not result.content or result.content[0].type != "text":
                raise RuntimeError("lookup failed")
            return result.content[0].text


if __name__ == "__main__":
    print(json.dumps(asyncio.run(asyncio.wait_for(query(sys.argv[1]), 12))))

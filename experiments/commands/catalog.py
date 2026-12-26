"""Isolated read-only MCP fixture, no external accounts."""
from mcp.server.fastmcp import FastMCP

app = FastMCP("旅行示例库")


@app.tool()
def lookup(destination: str) -> str:
    """Read a synthetic checklist for a destination."""
    if destination != "老君山":
        return "未收录该目的地"
    return "出发前核对索道末班时间，携带保暖衣物和饮水。票价与开放信息尚未核实。"


if __name__ == "__main__":
    app.run(transport="stdio")

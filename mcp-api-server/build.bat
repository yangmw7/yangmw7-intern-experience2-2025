@echo off

echo Building MCP server...
cd ..
call npm run build

echo Building API server...
cd mcp-api-server
call npm run build

echo Both servers built successfully!

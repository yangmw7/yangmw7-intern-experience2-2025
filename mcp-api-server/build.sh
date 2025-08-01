#!/bin/bash

# Build the MCP server first
echo "Building MCP server..."
cd ../
npm run build

# Now build the API server
echo "Building API server..."
cd mcp-api-server
npm run build

echo "Both servers built successfully!"

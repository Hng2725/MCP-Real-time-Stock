# MCP Real-time Stock System Monitor

MCP server theo dõi thông số CPU hệ thống theo thời gian thực.

## Tính năng
- Theo dõi CPU usage real-time (cập nhật mỗi 3 giây)
- 3 tools: `get_cpu_usage`, `start_cpu_monitoring`, `stop_cpu_monitoring`
- Tự động subscribe khi gọi tools
- Resources với real-time notifications

## Cài đặt
```bash
npm install
npm run build
```

## Cấu hình Claude Desktop
Thêm vào `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "system_monitor": {
      "command": "node",
      "args": ["ĐƯỜNG_DẪN_DIST\\server.js"]
    }
  }
}
```

## Chạy
```bash
npm start
```
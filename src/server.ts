import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  SubscribeRequestSchema,
  UnsubscribeRequestSchema,
  ListToolsRequestSchema,
  CallToolRequestSchema
} from "@modelcontextprotocol/sdk/types.js";

// 1. Khởi tạo MCP Server và bật tính năng Đăng ký theo dõi (Subscribe)
const server = new Server(
  {
    name: "System-Monitor-Server",
    version: "1.0.0",
  },
  {
    capabilities: {
      resources: {
        subscribe: true, // Cho phép Client đăng ký nhận thông báo real-time
      },
      tools: {}, // Thêm capability cho tools
    },
  }
);

// Danh sách quản lý các URI đang được theo dõi và giá trị CPU giả lập ban đầu
const activeSubscriptions = new Set<string>();
let currentCpuUsage = 35.0; // % sử dụng CPU ban đầu

// 2. Khai báo "Menu tài nguyên" để Claude biết Server đang có những gì
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: "system://metrics/cpu",
        name: "Thông số CPU Hệ thống",
        mimeType: "application/json",
        description: "Theo dõi thông số sử dụng % CPU của hệ thống theo thời gian thực"
      }
    ]
  };
});

// 3. Xử lý yêu cầu Đọc dữ liệu (Read Resource)
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri;

  if (uri === "system://metrics/cpu") {
    // 🔥 CHIẾN THUẬT: Tự động đưa Client vào Set theo dõi ngay khi vừa gọi lệnh Đọc
    activeSubscriptions.add(uri);
    console.error(`[System Log] 📥 Client đã gọi hàm Đọc và tự động kích hoạt Đăng ký cho: ${uri}`);

    return {
      contents: [
        {
          uri: uri,
          mimeType: "application/json",
          text: JSON.stringify({
            status: "Online",
            cpu_load: `${currentCpuUsage}%`,
            updated_at: new Date().toISOString()
          }),
        },
      ],
    };
  }
  throw new Error(`Không tìm thấy tài nguyên yêu cầu: ${uri}`);
});

// 4. Xử lý yêu cầu Đăng ký (Subscribe) thủ công từ Client
server.setRequestHandler(SubscribeRequestSchema, async (request) => {
  activeSubscriptions.add(request.params.uri);
  console.error(`[System Log] ✅ Client gửi lệnh Subscribe trực tiếp cho: ${request.params.uri}`);
  return {};
});

// 5. Xử lý yêu cầu Hủy đăng ký (Unsubscribe) từ Client
server.setRequestHandler(UnsubscribeRequestSchema, async (request) => {
  activeSubscriptions.delete(request.params.uri);
  console.error(`[System Log] ❌ Client gửi lệnh Unsubscribe cho: ${request.params.uri}`);
  return {};
});

// 6. Khai báo danh sách Tools để Claude có thể gọi
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "get_cpu_usage",
        description: "Lấy thông tin sử dụng CPU hiện tại của hệ thống",
        inputSchema: {
          type: "object",
          properties: {},
          required: [],
        },
      },
      {
        name: "start_cpu_monitoring",
        description: "Bắt đầu theo dõi CPU theo thời gian thực (cập nhật mỗi 3 giây)",
        inputSchema: {
          type: "object",
          properties: {},
          required: [],
        },
      },
      {
        name: "stop_cpu_monitoring",
        description: "Dừng theo dõi CPU",
        inputSchema: {
          type: "object",
          properties: {},
          required: [],
        },
      },
    ],
  };
});

// 7. Xử lý khi Claude gọi các Tools
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case "get_cpu_usage":
      // Tự động đăng ký theo dõi khi get CPU usage
      activeSubscriptions.add("system://metrics/cpu");
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              status: "Online",
              cpu_load: `${currentCpuUsage}%`,
              updated_at: new Date().toISOString(),
              message: "Đã tự động bật theo dõi real-time"
            }, null, 2),
          },
        ],
      };

    case "start_cpu_monitoring":
      activeSubscriptions.add("system://metrics/cpu");
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              status: "Monitoring started",
              cpu_load: `${currentCpuUsage}%`,
              message: "Đã bắt đầu theo dõi CPU real-time. Cập nhật mỗi 3 giây."
            }, null, 2),
          },
        ],
      };

    case "stop_cpu_monitoring":
      activeSubscriptions.delete("system://metrics/cpu");
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              status: "Monitoring stopped",
              message: "Đã dừng theo dõi CPU"
            }, null, 2),
          },
        ],
      };

    default:
      throw new Error(`Tool không tồn tại: ${name}`);
  }
});

// 6. LUỒNG REAL-TIME: Giả lập CPU biến động liên tục mỗi 3 giây
setInterval(() => {
  // Biến động ngẫu nhiên tăng hoặc giảm trong khoảng -5% đến +5%
  const fluctuation = (Math.random() - 0.5) * 10;
  // Giữ thông số CPU luôn nằm trong khoảng an toàn từ 10% đến 95%
  currentCpuUsage = Math.max(10, Math.min(95, parseFloat((currentCpuUsage + fluctuation).toFixed(1))));

  const targetUri = "system://metrics/cpu";

  // Kiểm tra nếu có Client nào đang đăng ký theo dõi thì lập tức PUSH thông báo đổi dữ liệu
  if (activeSubscriptions.has(targetUri)) {
    server.notification({
      method: "notifications/resources/updated",
      params: { uri: targetUri }
    }).catch(err => {
      console.error("Lỗi ngầm khi phát tín hiệu thông báo:", err);
    });

    console.error(`[Broadcasting] 🚀 Đã đẩy thông báo! Chỉ số CPU mới cập nhật: ${currentCpuUsage}%`);
  }
}, 3000);

// 7. Kích hoạt kết nối Server qua luồng Standard I/O
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("🚀 MCP System Monitor Server đã khởi động thành công!");
}

main().catch(console.error);
import { defineConfig } from "vite";
import uni from "@dcloudio/vite-plugin-uni";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [uni()],
  // H5 预览端口固定 5175，避免和网页端 frontend（5173）打架
  // host: true 监听 0.0.0.0（默认只绑 IPv6 ::1，模拟器/手机经 IPv4 访问会被拒）
  server: { port: 5175, host: true },
});

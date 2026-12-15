import { defineConfig } from 'vite';
import { handleApi } from './server/api.js';

// โหมด dev: ให้ Vite เสิร์ฟ API เดียวกับเซิร์ฟเวอร์จริง → รันคำสั่งเดียว `npm run dev`
const apiPlugin = () => ({
  name: 'boss-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => { if (!(await handleApi(req, res))) next(); });
  },
});
export default defineConfig({
  plugins: [apiPlugin()],
  server: { port: 5173 },
  build: { chunkSizeWarningLimit: 2000 },
});

// t:\KIDAPro\client\vite.config.js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { visualizer } from 'rollup-plugin-visualizer'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    visualizer({
      template: 'treemap', // شكل الخريطة المرئية
      open: false, // يفتح التقرير التفاعلي تلقائياً في المتصفح بعد انتهاء عملية البناء
      gzipSize: true, // يوضح لك الحجم الحقيقي الذي سيحمله الزبون بعد الضغط
      filename: 'bundle-analysis.html' // اسم الملف الذي سيتم حفظ التقرير فيه
    })
  ],
  resolve: {
    // هذا الإعداد يحل مشكلة "Cannot read properties of null (reading 'useId')"
    // عن طريق إجبار جميع المكتبات على استخدام نفس نسخة React
    dedupe: ['react', 'react-dom'],
  },
  server: {
    proxy: {
      '/api': 'http://localhost:8787',
      '/uploads': 'http://localhost:8787'
    }
  },
  build: {
    sourcemap: true, // يساعد في معرفة مكان الخطأ بدقة
    emptyOutDir: true, // ينظف مجلد البناء القديم تلقائياً
    chunkSizeWarningLimit: 1000, // رفع حد التحذير إلى 1000 كيلوبايت (1 ميجابايت)
    rollupOptions: {
      output: {
        manualChunks(id) {
          // فصل المكتبات الثقيلة جداً في حزم مستقلة لتسريع التحميل الأولي
          if (id.includes('node_modules/framer-motion')) {
            return 'vendor-framer';
          }
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3')) {
            return 'vendor-charts';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/@fortawesome')) {
            return 'vendor-icons';
          }
        }
      }
    }
    },
    esbuild: {
      drop: ['console', 'debugger'],
  }
})

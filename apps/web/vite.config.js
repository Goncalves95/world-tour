export default {
  server: { port: 5173, proxy: { '/api': 'http://localhost:3001' } },
  build: {
    target: 'es2022',
    // three.js num ficheiro à parte: o browser guarda-o em cache entre versões do site
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
    // o chunk do three sozinho tem ~520 kB minificado (~130 kB gzip): é a biblioteca, não código nosso
    chunkSizeWarningLimit: 800,
  }
};

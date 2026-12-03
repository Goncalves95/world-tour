// Mede quanto tempo a GPU demora a desenhar uma frame, com EXT_disjoint_timer_query_webgl2.
//
// Porquê: o FPS (ou o delta do requestAnimationFrame) mede o ritmo de apresentação, que
// fica preso ao vsync (120 Hz) ou, sem vsync, mede só o tempo de SUBMISSÃO no CPU.
// Uma timer query é colocada na fila de comandos da GPU: begin/end à volta do render e
// a GPU escreve o tempo decorrido. O resultado só fica disponível umas frames depois
// (a GPU trabalha de forma assíncrona), por isso guardamos queries pendentes e
// recolhemos as que já terminaram. "disjoint" = a medição foi invalidada (ex.: mudança
// de frequência da GPU) e deve ser descartada.
export function createGpuTimer(renderer) {
  const gl = renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return { available: false, begin() {}, end() {}, ms: null };

  const pending = [];
  const samples = [];
  const timer = {
    available: true,
    ms: null, // média móvel das últimas 60 medições, em milissegundos
    begin() {
      // no máximo 1 query ativa; se houver muitas pendentes, salta esta frame
      if (pending.length > 4) { this._q = null; return; }
      this._q = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, this._q);
    },
    end() {
      if (this._q) { gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push(this._q); }
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = pending.shift();
        const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
        gl.deleteQuery(q);
        if (!disjoint) { samples.push(ns / 1e6); if (samples.length > 60) samples.shift(); }
      }
      if (samples.length) this.ms = samples.reduce((a, b) => a + b, 0) / samples.length;
    },
  };
  return timer;
}

import { defineConfig } from 'vite';
import { resolve } from 'path';
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide';
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit';

export default defineConfig({
  worker: { format: 'es' as const },
  plugins: [
    pyodideAssets(),
    pythonKit({ directory: 'python', fileName: 'zk-proof-lab-python-kit.zip', prefix: 'zk-proof-lab-python-kit' }),
  ],
  base: '/crypto-lab-zk-proof-lab/',
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        cave: resolve(__dirname, 'exhibits/cave.html'),
        commitReveal: resolve(__dirname, 'exhibits/commit-reveal.html'),
        fiatShamir: resolve(__dirname, 'exhibits/fiat-shamir.html'),
        graphColoring: resolve(__dirname, 'exhibits/graph-coloring.html'),
        scenarioPresets: resolve(__dirname, 'exhibits/scenario-presets.html'),
        schnorr: resolve(__dirname, 'exhibits/schnorr.html'),
        sigmaFamily: resolve(__dirname, 'exhibits/sigma-family.html'),
        sumcheckGkr: resolve(__dirname, 'exhibits/sumcheck-gkr.html'),
        snark: resolve(__dirname, 'exhibits/snark.html'),
        transcriptLab: resolve(__dirname, 'exhibits/transcript-lab.html'),
        logicSmoke: resolve(__dirname, 'tests/logic-smoke.html'),
        qualityGates: resolve(__dirname, 'tests/quality-gates.html'),
      },
    },
  },
});

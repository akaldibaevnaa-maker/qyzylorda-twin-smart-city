import React from 'react';
import ReactDOM from 'react-dom/client';
import * as maplibregl from 'maplibre-gl';
import App from './App';
import './index.css';

const base = (import.meta as any).env?.BASE_URL || './';
maplibregl.setWorkerUrl(`${base.endsWith('/') ? base : `${base}/`}maplibre-gl-worker.mjs`);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

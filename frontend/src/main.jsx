import "@fontsource-variable/inter";
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import "./styles/signature-refinement.css";
import "./styles/signature-final-overview.css";
import "./styles/corporate-light.css";
import "./styles/signature-device-refinement.css";
import "./styles/signature-device-drawer.css";
import "./styles/signature-device-polish.css";
import "./styles/signature-drawer-final.css";

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

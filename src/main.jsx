import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";

const root = document.getElementById("root");

try {
  createRoot(root).render(
    <React.StrictMode><App /></React.StrictMode>
  );
} catch (error) {
  root.innerHTML = '<div style="min-height:100vh;display:grid;place-content:center;text-align:center;padding:24px;font-family:Arial,sans-serif;color:#23415f"><strong style="font-size:21px;color:#174e8c">VIAL AGRO</strong><p>No se pudo iniciar la aplicación. Volvé a cargar la página.</p></div>';
  console.error("Error al iniciar VIAL AGRO:", error);
}

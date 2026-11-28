import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./fichaje.css";
import { supabase } from "./lib/supabase.js";

function FichajeApp() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [time, setTime] = useState(new Date());
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [deviceToken, setDeviceToken] = useState(() => localStorage.getItem("vialagro_device_token") || "");
  const [activationCode, setActivationCode] = useState("");
  const [deviceName, setDeviceName] = useState("Tablet VIAL AGRO");
  const [activating, setActivating] = useState(false);
  const [activationError, setActivationError] = useState("");

  useEffect(() => {
    const tick = window.setInterval(() => setTime(new Date()), 1000);
    const beforeInstall = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const installedEvent = () => { setInstalled(true); setInstallPrompt(null); };
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", installedEvent);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", installedEvent);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function activateDevice(event) {
    event.preventDefault();
    setActivating(true);
    setActivationError("");
    try {
      const { data, error } = await supabase.functions.invoke("kiosk-api", { body: { action: "activate", code: activationCode.trim().toUpperCase(), device_name: deviceName } });
      if (error) throw new Error(data?.error || error.message || "No se pudo activar el dispositivo.");
      if (data?.error) throw new Error(data.error);
      if (!data?.data?.device_token) throw new Error("La activación no devolvió una autorización válida.");
      localStorage.setItem("vialagro_device_token", data.data.device_token);
      localStorage.setItem("vialagro_device_id", data.data.device_id);
      setDeviceToken(data.data.device_token);
      setActivationCode("");
    } catch (error) {
      setActivationError(error.message || "No se pudo activar. Revisá el código.");
    } finally {
      setActivating(false);
    }
  }

  async function openCamera() {
    if (!deviceToken) return;
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite abrir la cámara. Abrí la página desde HTTPS.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamera(true);
    } catch (error) {
      setCameraError(error.message || "No se pudo abrir la cámara. Revisá los permisos del navegador.");
    }
  }

  function closeCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamera(false);
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  }

  return <main className="kiosk-page">
    <header className="kiosk-header">
      <div className="kiosk-brand"><div className="kiosk-logo">VA</div><div><b>VIAL AGRO</b><span>CONTROL DE ASISTENCIA</span></div></div>
      {installPrompt && <button className="install-button" onClick={installApp}>Instalar aplicación</button>}
      {installed && <span className="installed-label">Aplicación instalada</span>}
    </header>
    <section className="kiosk-main">
      <div className="kiosk-eyebrow">FICHAJE DEL PERSONAL</div>
      <h1>Control de asistencia</h1>
      <p className="kiosk-subtitle">Acercate a la cámara para identificarte.</p>
      <div className="kiosk-clock">{new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(time)}</div>
      <div className="kiosk-date">{new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(time)}</div>
      {!deviceToken ? <section className="device-activation">
        <div className="activation-symbol">🔒</div>
        <h2>Activar dispositivo</h2>
        <p>Ingresá el código privado generado desde el panel de administración de VIAL AGRO.</p>
        <form onSubmit={activateDevice}>
          <label>Nombre del dispositivo</label>
          <input value={deviceName} onChange={(e) => setDeviceName(e.target.value)} maxLength="80" required />
          <label>Código de activación</label>
          <input value={activationCode} onChange={(e) => setActivationCode(e.target.value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0,12))} placeholder="12 caracteres" maxLength="12" autoComplete="one-time-code" required />
          {activationError && <p className="kiosk-error" role="alert">{activationError}</p>}
          <button className="camera-button" disabled={activating || activationCode.length !== 12}>{activating ? "Activando…" : "Vincular dispositivo"}</button>
        </form>
        <small>El código es de un solo uso y vence a los 10 minutos.</small>
      </section> : <>
        <div className="device-linked">✓ Dispositivo vinculado a VIAL AGRO</div>
        <div className="kiosk-camera">
          <video ref={videoRef} autoPlay muted playsInline className={camera ? "kiosk-video visible" : "kiosk-video"} />
          {!camera && <div className="kiosk-camera-placeholder"><div className="face-frame"><span>◎</span></div><b>Cámara lista para iniciar</b><small>Presioná el botón para habilitar la cámara.</small></div>}
        </div>
        {cameraError && <p className="kiosk-error" role="alert">{cameraError}</p>}
        {!camera ? <button className="camera-button" onClick={openCamera}>Activar cámara</button> : <button className="camera-button secondary-camera" onClick={closeCamera}>Cerrar cámara</button>}
        <div className="kiosk-notice"><span>ⓘ</span><p>El dispositivo ya está autorizado. El reconocimiento facial y el registro automático de entradas y salidas todavía deben conectarse antes de usarlo para fichar.</p></div>
      </>}
    </section>
    <footer className="kiosk-footer">VIAL AGRO · Sistema de asistencia</footer>
  </main>;
}

createRoot(document.getElementById("fichaje-root")).render(<React.StrictMode><FichajeApp /></React.StrictMode>);
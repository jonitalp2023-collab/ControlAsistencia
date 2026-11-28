import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./fichaje.css";

function FichajeApp() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [time, setTime] = useState(new Date());
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);

  async function openCamera() {
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Este navegador no permite abrir la cámara. Abrí la página desde HTTPS.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } }
      });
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
    openCamera();
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", installedEvent);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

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
      <div className="kiosk-camera">
        <video ref={videoRef} autoPlay muted playsInline className={camera ? "kiosk-video visible" : "kiosk-video"} />
        {!camera && <div className="kiosk-camera-placeholder"><div className="face-frame"><span>◎</span></div><b>Cámara lista para iniciar</b><small>Permití el acceso a la cámara para continuar.</small></div>}
      </div>
      {cameraError && <p className="kiosk-error" role="alert">{cameraError}</p>}
      {!camera ? <button className="camera-button" onClick={openCamera}>Activar cámara</button> : <button className="camera-button secondary-camera" onClick={closeCamera}>Cerrar cámara</button>}
      <div className="kiosk-notice"><span>ⓘ</span><p>La pantalla de fichaje ya abre sin códigos ni inicio de sesión. Falta conectar el reconocimiento de rostros registrados y el guardado automático de entradas y salidas para habilitar el fichaje real.</p></div>
    </section>
    <footer className="kiosk-footer">VIAL AGRO · Sistema de asistencia</footer>
  </main>;
}

createRoot(document.getElementById("fichaje-root")).render(<React.StrictMode><FichajeApp /></React.StrictMode>);

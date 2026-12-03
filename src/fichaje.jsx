import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { adminRequest, supabase } from "./lib/supabase.js";
import FaceEnrollment from "./components/FaceEnrollment.jsx";
import "./styles.css";
import "./fichaje.css";

const SUPABASE_URL = "https://psyxqjtufcokpolsfkps.supabase.co";
const SUPABASE_KEY = "sb_publishable_wXT97nh-FwYupFzAa5BLIA__LdzFEMs";
const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model";
let faceApiPromise;

function loadFaceApi() {
  if (window.faceapi) return Promise.resolve(window.faceapi);
  if (!faceApiPromise) {
    faceApiPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js";
      script.async = true;
      script.onload = () => window.faceapi ? resolve(window.faceapi) : reject(new Error("No se pudo iniciar el reconocimiento facial."));
      script.onerror = () => { faceApiPromise = null; reject(new Error("No se pudo descargar el motor facial. Revisá la conexión a internet.")); };
      document.head.appendChild(script);
    });
  }
  return faceApiPromise;
}

function FichajeApp() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const busyRef = useRef(false);
  const scanBusyRef = useRef(false);
  const selectedKindRef = useRef(null);
  const faceDescriptorRef = useRef(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [time, setTime] = useState(new Date());
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [faceApi, setFaceApi] = useState(null);
  const [modelsReady, setModelsReady] = useState(false);
  const [working, setWorking] = useState(false);
  const [selectedKind, setSelectedKind] = useState("");
  const [message, setMessage] = useState({ type: "", text: "" });
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [gearOpen, setGearOpen] = useState(false);
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminError, setAdminError] = useState("");
  const [enrollmentOpen, setEnrollmentOpen] = useState(false);
  const [enrollmentEmployees, setEnrollmentEmployees] = useState([]);
  const [adminSessionActive, setAdminSessionActive] = useState(false);

  async function openCamera() {
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite abrir la cámara. Abrí la página desde HTTPS.");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 }, aspectRatio: { ideal: 0.75 } }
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

  useEffect(() => {
    let alive = true;
    const tick = window.setInterval(() => setTime(new Date()), 1000);
    const beforeInstall = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const installedEvent = () => { setInstalled(true); setInstallPrompt(null); };
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", installedEvent);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
    openCamera();
    loadFaceApi().then(async (api) => {
      await Promise.all([
        api.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        api.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        api.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
      ]);
      if (alive) { setFaceApi(api); setModelsReady(true); }
    }).catch((error) => {
      if (alive) setMessage({ type: "error", text: error.message || "No se pudo preparar el reconocimiento facial." });
    });
    return () => {
      alive = false;
      window.clearInterval(tick);
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", installedEvent);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!camera || !modelsReady || !faceApi || !videoRef.current) return;
    let active = true;
    const scan = async () => {
      if (!active || scanBusyRef.current || busyRef.current || !videoRef.current || videoRef.current.readyState < 2) return;
      scanBusyRef.current = true;
      try {
        const faces = await faceApi.detectAllFaces(videoRef.current, new faceApi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 })).withFaceLandmarks().withFaceDescriptors();
        if (!active) return;
        if (faces.length === 1) {
          const detected = { descriptor: Array.from(faces[0].descriptor), at: Date.now() };
          faceDescriptorRef.current = detected;
          setFaceDetected(true);
          const kind = selectedKindRef.current;
          if (kind && !busyRef.current) await record(kind, detected);
        } else { faceDescriptorRef.current = null; setFaceDetected(false); }
      } catch { faceDescriptorRef.current = null; setFaceDetected(false); }
      finally { scanBusyRef.current = false; }
    };
    const timer = window.setInterval(scan, 300);
    scan();
    return () => { active = false; window.clearInterval(timer); };
  }, [camera, modelsReady, faceApi]);
  function speakStatus(text) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "es-AR";
    utterance.rate = 0.92;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  }

  async function openEnrollmentAccess(event) {
    event.preventDefault();
    setAdminBusy(true);
    setAdminError("");
    try {
      const { data, error } = await supabase.functions.invoke("admin-login", {
        body: { username: adminUsername.trim().toLowerCase(), password: adminPassword }
      });
      if (error || !data?.access_token || !data?.refresh_token) throw new Error(data?.error || "Usuario o contraseña incorrectos.");
      const { error: sessionError } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (sessionError) throw new Error("No se pudo iniciar la sesión administrativa.");
      const profile = await adminRequest("profile.me");
      if (!["owner", "admin"].includes(profile?.data?.role)) {
        await supabase.auth.signOut();
        throw new Error("Tu cuenta no tiene permiso para enrolar rostros.");
      }
      const employeesResult = await adminRequest("employees.list");
      setEnrollmentEmployees(employeesResult.data || []);
      setAdminSessionActive(true);
      setAdminPassword("");
      setGearOpen(false);
      setEnrollmentOpen(true);
    } catch (error) {
      setAdminError(error.message || "No se pudo validar el acceso.");
      await supabase.auth.signOut().catch(() => {});
    } finally { setAdminBusy(false); }
  }

  async function closeEnrollment() {
    setEnrollmentOpen(false);
    setEnrollmentEmployees([]);
    setAdminSessionActive(false);
    await supabase.auth.signOut().catch(() => {});
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  }

  function chooseAttendance(kind) {
    if (busyRef.current || selectedKindRef.current || !camera || !modelsReady) return;
    selectedKindRef.current = kind;
    setSelectedKind(kind);
    setMessage({ type: "info", text: "Ahora mirá de frente a la cámara. El fichaje se registrará automáticamente al reconocer tu rostro." });
    speakStatus("Acercate a la cámara para verificar tu rostro.");
  }

  async function record(kind, detectedDescriptor = null) {
    if (busyRef.current || !camera || !modelsReady || !faceApi || !videoRef.current) return;
    busyRef.current = true;
    setWorking(true);
    setMessage({ type: "info", text: "Verificando el rostro. Mirá de frente a la cámara…" });
    try {
      let descriptor = detectedDescriptor || faceDescriptorRef.current;
      if (!descriptor || Date.now() - descriptor.at > 1800) {
        const detections = await faceApi.detectAllFaces(videoRef.current, new faceApi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 })).withFaceLandmarks().withFaceDescriptors();
        if (detections.length === 0) throw new Error("No detectamos un rostro. Acercate un poco y probá otra vez.");
        if (detections.length !== 1) throw new Error("Debe aparecer una sola persona frente a la cámara.");
        descriptor = { descriptor: Array.from(detections[0].descriptor), at: Date.now() };
      }
      if (!descriptor || Date.now() - descriptor.at > 1800) throw new Error("No detectamos un rostro. Mirá de frente e intentá de nuevo.");
      const response = await fetch(SUPABASE_URL + "/functions/v1/kiosk-face-attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
        body: JSON.stringify({ descriptor: descriptor.descriptor, event_kind: kind })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.error) {
        const failure = new Error(result.error || "No se pudo registrar el fichaje.");
        failure.status = response.status;
        throw failure;
      }
      const data = result.data;
      const label = kind === "entry" ? "ENTRADA" : "SALIDA";
      const formatted = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(data.occurred_at));
      setMessage({ type: "success", text: "Acceso correcto · " + label + " registrada · " + data.employee_name + " · " + formatted });
      speakStatus("Acceso correcto. " + (kind === "entry" ? "Entrada" : "Salida") + " registrada.");
    } catch (error) {
      const detail = error.message || "";
      const retry = /no detectamos|una sola persona|rostro.*(luz|frente|cámara)|intente|conexión|network|fetch/i.test(detail);
      const duplicate = /duplicad|ya (existe|registr|realiz)|entrada.*registrad|salida.*registrad|already exists/i.test(detail);
      const visible = duplicate
        ? (detail || "Este fichaje ya está registrado para el turno. No hace falta repetirlo.")
        : (detail || "No se pudo completar el fichaje.");
      setMessage({ type: "error", text: visible });
      speakStatus(duplicate ? "Este fichaje ya está registrado para el turno." : retry ? "No se pudo verificar el rostro. Intente de nuevo." : "No se pudo completar el fichaje.");
    } finally {
      busyRef.current = false;
      selectedKindRef.current = null;
      setSelectedKind("");
      setWorking(false);
    }
  }

  return <main className="kiosk-page">
    <header className="kiosk-header">
      <div className="kiosk-brand"><div className="kiosk-logo">VA</div><div><b>VIAL AGRO</b><span>CONTROL DE ASISTENCIA</span></div></div>
      <div className="kiosk-header-right">
        <div className="kiosk-clock-block">
          <div className="kiosk-clock">{new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(time)}</div>
          <div className="kiosk-date">{new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(time)}</div>
        </div>
        <button className="kiosk-gear" type="button" aria-label="Acceso de administración" onClick={() => { setAdminError(""); setAdminPassword(""); setGearOpen(true); }}>⚙</button>
      </div>
      {installPrompt && <button className="install-button" onClick={installApp}>Instalar</button>}
      {installed && <span className="installed-label">Aplicación instalada</span>}
    </header>
    <section className="kiosk-main">
      <div className="kiosk-camera">
        <video ref={videoRef} autoPlay muted playsInline className={camera ? "kiosk-video visible" : "kiosk-video"} />
        {!camera && <div className="kiosk-camera-placeholder"><div className="face-frame"><span>◎</span></div><b>Iniciando cámara…</b><small>Permití el acceso a la cámara cuando el navegador lo solicite.</small></div>}
        <div className="kiosk-camera-overlay">
          <div className="kiosk-camera-title">CONTROL DE ASISTENCIA</div>
          <div className={"face-status " + (faceDetected ? "face-found" : "face-waiting")}><span className="face-status-dot" />{!camera ? "Esperando cámara" : !modelsReady ? "Preparando reconocimiento…" : faceDetected ? "Rostro detectado · listo para fichar" : "Buscando rostro…"}</div>
        </div>
      </div>
      {cameraError && <p className="kiosk-error" role="alert">{cameraError}</p>}
      <div className="kiosk-bottom">
        <div className="kiosk-actions">
          <button className="attendance-button entry-button" disabled={!camera || !modelsReady || working || !!selectedKind} onClick={() => chooseAttendance("entry")}>{working ? "Verificando…" : selectedKind === "entry" ? "MIRÁ A LA CÁMARA…" : "ENTRADA"}</button>
          <button className="attendance-button exit-button" disabled={!camera || !modelsReady || working || !!selectedKind} onClick={() => chooseAttendance("exit")}>{working ? "Verificando…" : selectedKind === "exit" ? "MIRÁ A LA CÁMARA…" : "SALIDA"}</button>
        </div>
        {!modelsReady && <p className="kiosk-model-status">Preparando reconocimiento facial…</p>}
        {message.text && <><div className={"kiosk-result " + message.type} role="status" aria-live="polite">{message.text}</div><div className="kiosk-sr-only">{message.text}</div></>}
      </div>
    </section>
    {gearOpen && <div className="kiosk-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !adminBusy) setGearOpen(false); }}>
      <section className="kiosk-access-modal" role="dialog" aria-modal="true" aria-labelledby="kiosk-admin-title">
        <button className="kiosk-modal-close" type="button" aria-label="Cerrar" disabled={adminBusy} onClick={() => setGearOpen(false)}>×</button>
        <div className="kiosk-modal-symbol">⚙</div>
        <h2 id="kiosk-admin-title">Acceso de administración</h2>
        <p>Ingresá tus credenciales para enrolar empleados.</p>
        <form onSubmit={openEnrollmentAccess}>
          <label htmlFor="kiosk-admin-user">Usuario</label>
          <input id="kiosk-admin-user" autoComplete="username" value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} required />
          <label htmlFor="kiosk-admin-password">Contraseña</label>
          <input id="kiosk-admin-password" type="password" autoComplete="current-password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} required />
          {adminError && <p className="kiosk-admin-error" role="alert">{adminError}</p>}
          <button className="kiosk-admin-submit" type="submit" disabled={adminBusy}>{adminBusy ? "Verificando…" : "Ingresar"}</button>
        </form>
      </section>
    </div>}
    {enrollmentOpen && adminSessionActive && <div className="kiosk-modal-backdrop kiosk-enrollment-backdrop">
      <section className="kiosk-enrollment-modal" role="dialog" aria-modal="true" aria-label="Enrolamiento facial">
        <div className="kiosk-enrollment-head"><div><b>VIAL AGRO</b><span>ENROLAMIENTO FACIAL</span></div><button type="button" className="kiosk-modal-close" onClick={closeEnrollment}>×</button></div>
        <FaceEnrollment employees={enrollmentEmployees} onNotice={(notice) => setMessage({ type: "success", text: notice })} />
        <button type="button" className="kiosk-enrollment-done" onClick={closeEnrollment}>Cerrar enrolamiento</button>
      </section>
    </div>}
  </main>;
}

createRoot(document.getElementById("fichaje-root")).render(<React.StrictMode><FichajeApp /></React.StrictMode>);

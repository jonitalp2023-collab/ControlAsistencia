import { useEffect, useRef, useState } from "react";
import { adminRequest } from "../lib/supabase.js";

const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model";
let faceApiPromise;

function loadFaceApi() {
  if (window.faceapi) return Promise.resolve(window.faceapi);
  if (!faceApiPromise) {
    faceApiPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js";
      script.async = true;
      script.onload = () => window.faceapi ? resolve(window.faceapi) : reject(new Error("No se pudo iniciar el motor facial."));
      script.onerror = () => { faceApiPromise = null; reject(new Error("No se pudo descargar el motor de reconocimiento facial. Revisá la conexión a internet.")); };
      document.head.appendChild(script);
    });
  }
  return faceApiPromise;
}

export default function FaceEnrollment({ employees, onNotice }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const samplesRef = useRef([]);
  const [employeeId, setEmployeeId] = useState("");
  const [mode, setMode] = useState("new");
  const [consent, setConsent] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState("Seleccioná un empleado para comenzar.");
  const [error, setError] = useState("");
  const [samples, setSamples] = useState(0);
  const [faceApi, setFaceApi] = useState(null);

  const activeEmployees = employees.filter((employee) => employee.status === "active");

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function startCamera() {
    setError("");
    setWorking(true);
    try {
      const api = await loadFaceApi();
      await Promise.all([
        api.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        api.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        api.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
      ]);
      setFaceApi(api);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 }, aspectRatio: { ideal: 0.75 } }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
      setSamples(0);
      setStatus("Ubicá el rostro dentro del recuadro y mirá a la cámara.");
    } catch (e) {
      stopCamera();
      setError(e.message || "No se pudo abrir la cámara. Revisá los permisos del navegador.");
    } finally {
      setWorking(false);
    }
  }

  async function captureSample() {
    if (!faceApi || !videoRef.current || working) return;
    setError("");
    setWorking(true);
    try {
      const detections = await faceApi
        .detectAllFaces(videoRef.current, new faceApi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
        .withFaceLandmarks()
        .withFaceDescriptors();

      if (detections.length === 0) {
        setStatus("No se detectó un rostro. Acercate un poco, mejorá la iluminación e intentá nuevamente.");
        return;
      }
      if (detections.length !== 1) {
        setStatus("Debe aparecer una sola persona frente a la cámara. Volvé a intentar.");
        return;
      }

      const descriptor = Array.from(detections[0].descriptor);
      const nextSamples = [...samplesRef.current, descriptor];
      samplesRef.current = nextSamples;
      setSamples(nextSamples.length);

      if (nextSamples.length < 3) {
        setStatus(`Rostro detectado correctamente. Captura ${nextSamples.length} de 3; mantené la misma posición.`);
        return;
      }

      const average = descriptor.map((_, index) =>
        nextSamples.reduce((sum, sample) => sum + sample[index], 0) / nextSamples.length
      );
      const norm = Math.sqrt(average.reduce((sum, value) => sum + value * value, 0));
      const normalized = average.map((value) => value / (norm || 1));

      await adminRequest("biometric.enroll", {
        employee_id: employeeId,
        descriptor: normalized,
        consent_confirmed: true
      });
      samplesRef.current = [];
      setSamples(0);
      stopCamera();
      setConsent(false);
      setStatus("Enrolamiento completado.");
      onNotice?.("Rostro enrolado correctamente. La plantilla biométrica quedó cifrada.");
    } catch (e) {
      setError(e.message || "No se pudo completar el enrolamiento.");
    } finally {
      setWorking(false);
    }
  }

  function resetSamples() {
    samplesRef.current = [];
    setSamples(0);
    setStatus("Podés volver a capturar las tres muestras.");
    setError("");
  }

  return (
    <section className="panel-card face-enrollment">
      <div className="panel-heading">
        <div><h3>{mode === "replace" ? "Modificar enrolamiento facial" : "Enrolar rostro de empleado"}</h3><p className="muted">{mode === "replace" ? "Se reemplazará el rostro anterior solo cuando la nueva captura se guarde correctamente." : "El registro lo realiza un administrador desde el dispositivo de la empresa."}</p></div>
      </div>
      <div className="face-instructions">
        <div className="face-step"><b>1</b><span>Seleccioná al empleado activo.</span></div>
        <div className="face-step"><b>2</b><span>Confirmá que el empleado fue informado y dio su consentimiento.</span></div>
        <div className="face-step"><b>3</b><span>El empleado mira a la cámara para tomar tres muestras.</span></div>
      </div>
      <div className="face-actions"><button type="button" className={mode === "new" ? "primary" : "secondary"} disabled={cameraOn || working} onClick={() => setMode("new")}>Agregar enrolamiento</button><button type="button" className={mode === "replace" ? "primary" : "secondary"} disabled={cameraOn || working} onClick={() => setMode("replace")}>Modificar enrolamiento</button></div>
      <label className="face-label" htmlFor="face-employee">Empleado</label>
      <select id="face-employee" disabled={cameraOn || working} value={employeeId} onChange={(e) => { setEmployeeId(e.target.value); setConsent(false); setError(""); }}>
        <option value="">Seleccionar empleado…</option>
        {activeEmployees.map((employee) => <option key={employee.id} value={employee.id}>{employee.last_name}, {employee.first_name} — Legajo {employee.employee_code}</option>)}
      </select>
      <label className="face-consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Confirmo que el empleado fue informado y prestó su consentimiento para el tratamiento de su plantilla biométrica.</label>
      <div className="face-camera">
        <><video ref={videoRef} autoPlay muted playsInline className={cameraOn ? "face-video-live" : "face-video-hidden"} />{!cameraOn && <div className="camera-placeholder"><span>◎</span><p>La cámara se activará al iniciar el enrolamiento.</p></div>}</>
      </div>
      {cameraOn && <div className="face-progress"><span>Muestras capturadas</span><strong>{samples}/3</strong><div><i style={{ width: `${(samples / 3) * 100}%` }} /></div></div>}
      <p className="face-status" role="status">{status}</p>
      {error && <p className="error face-error">{error}</p>}
      <div className="face-actions">
        {!cameraOn
          ? <button className="primary" disabled={!employeeId || !consent || working} onClick={startCamera}>{working ? "Preparando cámara…" : "Abrir cámara"}</button>
          : <>
              <button className="primary" disabled={working} onClick={captureSample}>{working ? "Procesando…" : samples === 2 ? "Capturar y guardar" : "Capturar rostro"}</button>
              <button className="secondary" disabled={working} onClick={resetSamples}>Reiniciar muestras</button>
              <button className="secondary" disabled={working} onClick={() => { samplesRef.current = []; stopCamera(); setSamples(0); }}>Cerrar cámara</button>
            </>}
      </div>
      <p className="face-privacy">No se guarda la fotografía ni el video. Se genera una plantilla matemática del rostro y se cifra antes de almacenarla. La cámara requiere conexión segura (HTTPS) y permiso del dispositivo.</p>
    </section>
  );
}

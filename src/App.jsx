import { useEffect, useMemo, useState } from "react";
import { adminRequest, supabase } from "./lib/supabase.js";
import FaceEnrollment from "./components/FaceEnrollment.jsx";

const sections = [
  ["inicio", "Inicio", "⌂"],
  ["empleados", "Empleados", "♙"],
  ["facial", "Registro facial", "◎"],
  ["turnos", "Turnos y horarios", "◷"],
  ["asistencia", "Asistencia", "▤"],
  ["informes", "Informes", "▥"],
  ["administradores", "Administradores", "♧"]
];

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [loginUsername, setLoginUsername] = useState("");
  const [adminProfile, setAdminProfile] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [showNewAdmin, setShowNewAdmin] = useState(false);
  const [adminForm, setAdminForm] = useState({ email: "", username: "", display_name: "", password: "", role: "admin" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [section, setSection] = useState("inicio");
  const [employees, setEmployees] = useState([]);
  const [showNew, setShowNew] = useState(false);
  const emptyEmployeeForm = { employee_code: "", first_name: "", last_name: "", document_number: "", hired_on: "", sector: "", category: "" };
  const [form, setForm] = useState(emptyEmployeeForm);
  const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
  const [newEmployeeShiftId, setNewEmployeeShiftId] = useState("");
  const [newEmployeeShiftDate, setNewEmployeeShiftDate] = useState(todayLocal());
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [shifts, setShifts] = useState([]);
  const [attendanceEvents, setAttendanceEvents] = useState([]);
  const [attendanceSearch, setAttendanceSearch] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [reportMode, setReportMode] = useState("week");
  const [reportEmployeeId, setReportEmployeeId] = useState("all");
  const [reportDate, setReportDate] = useState(todayLocal());
  const [eventToDelete, setEventToDelete] = useState(null);
  const [eventToPermanentlyDelete, setEventToPermanentlyDelete] = useState(null);
  const [employeeToDeactivate, setEmployeeToDeactivate] = useState(null);
  const [employeeToDeletePermanently, setEmployeeToDeletePermanently] = useState(null);
  const [permanentDeleteReason, setPermanentDeleteReason] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const [showNewShift, setShowNewShift] = useState(false);
  const [shiftForm, setShiftForm] = useState({ name: "", start_time: "08:00", end_time: "17:00", break_minutes: 60, crosses_midnight: false });
  const [showAssignment, setShowAssignment] = useState(false);
  const [assignmentForm, setAssignmentForm] = useState({ employee_id: "", shift_template_id: "", shift_date: todayLocal() });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecking(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadAdminProfile() {
    const result = await adminRequest("profile.me");
    setAdminProfile(result.data);
    return result.data;
  }

  async function loadAdmins() {
    const result = await adminRequest("admins.list");
    setAdmins(result.data || []);
  }

  async function loadEmployees() {
    const result = await adminRequest("employees.list");
    setEmployees(result.data || []);
    return result.data || [];
  }

  async function loadShifts() {
    const result = await adminRequest("shifts.list");
    setShifts(result.data || []);
  }

  async function loadAttendance() {
    const result = await adminRequest("attendance.list");
    setAttendanceEvents(result.data || []);
  }

  async function loadAssignments() {
    const result = await adminRequest("assignments.list");
    setAssignments(result.data || []);
  }

  useEffect(() => {
    if (session) {
      Promise.all([loadAdminProfile(), loadEmployees()]).catch((e) => {
        setError(e.message);
        supabase.auth.signOut();
      });
    } else {
      setAdminProfile(null);
      setAdmins([]);
    }
  }, [session]);

  useEffect(() => {
    if (session && section === "administradores" && adminProfile?.role === "owner") loadAdmins().catch((e) => setError(e.message));
    if (session && section === "turnos") loadShifts().catch((e) => setError(e.message));
    if (session && (section === "inicio" || section === "asistencia" || section === "informes")) loadAttendance().catch((e) => setError(e.message));
    if (session && section === "informes") loadAssignments().catch((e) => setError(e.message));
  }, [session, section]);

  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { data, error: loginError } = await supabase.functions.invoke("admin-login", {
      body: { username: loginUsername.trim().toLowerCase(), password }
    });
    if (!loginError && data?.access_token && data?.refresh_token) {
      const { error: sessionError } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (sessionError) setError("No se pudo iniciar la sesión. Intentá nuevamente.");
      else { setPassword(""); setLoginUsername(""); }
    } else setError(data?.error || "Usuario o contraseña incorrectos.");
    setBusy(false);
  }

  async function logout() {
    await supabase.auth.signOut();
    setEmployees([]);
    setAdminProfile(null);
    setAdmins([]);
    setSection("inicio");
  }

  async function createAdmin(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await adminRequest("admins.create", {
        email: adminForm.email.trim().toLowerCase(),
        username: adminForm.username.trim().toLowerCase(),
        display_name: adminForm.display_name.trim(),
        password: adminForm.password,
        role: adminForm.role
      });
      setAdminForm({ email: "", username: "", display_name: "", password: "", role: "admin" });
      setShowNewAdmin(false);
      setNotice("Administrador creado correctamente. Ya puede ingresar con su usuario y contraseña.");
      await loadAdmins();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function setAdminActive(admin, is_active) {
    setSaving(true);
    setError("");
    try {
      await adminRequest("admins.set_active", { user_id: admin.user_id, is_active });
      setNotice(is_active ? "Acceso del administrador reactivado." : "Administrador desactivado. Ya no podrá ingresar al panel.");
      await loadAdmins();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function createEmployee(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    let employeeCreated = false;
    try {
      await adminRequest("employees.create", form);
      employeeCreated = true;
      let message = "Empleado creado correctamente.";
      if (newEmployeeShiftId) {
        const refreshedEmployees = await loadEmployees();
        const createdEmployee = refreshedEmployees.find((employee) =>
          String(employee.employee_code).trim() === String(form.employee_code).trim()
        );
        if (!createdEmployee) {
          throw new Error("El empleado se creó, pero no se pudo localizar para asignarle el horario. Podés asignarlo desde Turnos y horarios.");
        }
        await adminRequest("assignments.set", {
          employee_id: createdEmployee.id,
          shift_template_id: newEmployeeShiftId,
          shift_date: newEmployeeShiftDate,
          is_day_off: false
        });
        message = "Empleado creado y horario asignado correctamente.";
      } else {
        await loadEmployees();
      }
      setForm(emptyEmployeeForm);
      setNewEmployeeShiftId("");
      setNewEmployeeShiftDate(todayLocal());
      setShowNew(false);
      setNotice(message);
    } catch (e) {
      if (employeeCreated) {
        setForm(emptyEmployeeForm);
        setNewEmployeeShiftId("");
        setNewEmployeeShiftDate(todayLocal());
        setShowNew(false);
        await loadEmployees().catch(() => {});
        setNotice("El empleado se creó, pero no se pudo asignar el horario. Podés asignarlo desde Turnos y horarios.");
      }
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function createShift(e) {
    e.preventDefault();
    if (shiftForm.start_time === shiftForm.end_time) {
      setError("La hora de entrada y salida no pueden ser iguales.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await adminRequest("shifts.create", {
        name: shiftForm.name,
        start_time: shiftForm.start_time,
        end_time: shiftForm.end_time,
        break_minutes: Number(shiftForm.break_minutes || 0),
        crosses_midnight: shiftForm.end_time < shiftForm.start_time
      });
      setShiftForm({ name: "", start_time: "08:00", end_time: "17:00", break_minutes: 60, crosses_midnight: false });
      setShowNewShift(false);
      setNotice("Turno creado correctamente.");
      await loadShifts();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function createAssignment(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await adminRequest("assignments.set", {
        employee_id: assignmentForm.employee_id,
        shift_template_id: assignmentForm.shift_template_id,
        shift_date: assignmentForm.shift_date,
        is_day_off: false
      });
      setShowAssignment(false);
      setNotice("Horario asignado correctamente al empleado.");
      setAssignmentForm({ employee_id: "", shift_template_id: "", shift_date: todayLocal() });
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function changeEmployeeStatus(employee, status) {
    setSaving(true);
    setError("");
    try {
      await adminRequest("employees.set_status", {
        id: employee.id,
        status,
        terminated_on: status === "inactive" ? new Date().toISOString().slice(0, 10) : null,
        reason: status === "inactive" ? "Baja desde el panel de empleados" : "Reactivación desde el panel de empleados"
      });
      setEmployeeToDeactivate(null);
      setNotice(status === "inactive" ? "Empleado dado de baja. Se conservó su historial." : "Empleado reactivado correctamente.");
      await loadEmployees();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function permanentlyDeleteEmployee() {
    if (!employeeToDeletePermanently || permanentDeleteReason.trim().length < 5) return;
    setSaving(true);
    setError("");
    try {
      const { error: deleteError } = await supabase.rpc("admin_delete_terminated_employee", {
        p_employee_id: employeeToDeletePermanently.id,
        p_reason: permanentDeleteReason.trim()
      });
      if (deleteError) throw deleteError;
      const deletedName = employeeToDeletePermanently.first_name + " " + employeeToDeletePermanently.last_name;
      setEmployeeToDeletePermanently(null);
      setPermanentDeleteReason("");
      setNotice("Se eliminó definitivamente a " + deletedName + " junto con sus datos y registros asociados.");
      await loadEmployees();
      await loadAttendance().catch(() => {});
      await loadAssignments().catch(() => {});
    } catch (e) { setError(e.message || "No se pudo eliminar definitivamente al empleado."); }
    finally { setSaving(false); }
  }

  async function permanentlyDeleteAttendance() {
    if (!eventToPermanentlyDelete || deleteReason.trim().length < 5) return;
    setSaving(true);
    setError("");
    try {
      await adminRequest("attendance.delete", { id: eventToPermanentlyDelete.id, reason: deleteReason.trim() });
      setEventToPermanentlyDelete(null);
      setDeleteReason("");
      setNotice("Asistencia eliminada definitivamente.");
      await loadAttendance();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function invalidateAttendance() {
    if (!eventToDelete || deleteReason.trim().length < 5) return;
    setSaving(true);
    try {
      await adminRequest("attendance.invalidate", { id: eventToDelete.id, reason: deleteReason.trim() });
      setEventToDelete(null);
      setDeleteReason("");
      setNotice("Fichaje anulado. El empleado ya puede volver a registrarlo.");
      await loadAttendance();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }

  const filteredAttendanceEvents = useMemo(() => {
    const normalize = (value) => String(value || "").toLocaleLowerCase("es-AR").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "");
    const term = normalize(attendanceSearch.trim());
    if (!term) return attendanceEvents;
    return attendanceEvents.filter((event) =>
      normalize(event.employee_name).includes(term) ||
      normalize(event.employee_code).includes(term)
    );
  }, [attendanceEvents, attendanceSearch]);

  const activeCount = useMemo(() => employees.filter((x) => x.status === "active").length, [employees]);

  const liveAttendanceSummary = useMemo(() => {
    const argentinaDate = (value) => new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires"
    }).format(new Date(value));
    const today = todayLocal();
    const validEvents = attendanceEvents.filter((event) => event.is_valid);
    const todayEvents = validEvents.filter((event) => argentinaDate(event.occurred_at) === today);
    const latestByEmployee = new Map();
    validEvents.forEach((event) => {
      const previous = latestByEmployee.get(event.employee_id);
      if (!previous || new Date(event.occurred_at) > new Date(previous.occurred_at)) {
        latestByEmployee.set(event.employee_id, event);
      }
    });
    return {
      entries: todayEvents.filter((event) => event.event_kind === "entry").length,
      exits: todayEvents.filter((event) => event.event_kind === "exit").length,
      inside: employees.filter((employee) => employee.status === "active" &&
        latestByEmployee.get(employee.id)?.event_kind === "entry").length
    };
  }, [employees, attendanceEvents]);

  const dailyReport = useMemo(() => {
    const active = employees.filter((employee) => employee.status === "active");
    return active.map((employee) => {
      const events = attendanceEvents
        .filter((event) => event.employee_id === employee.id && event.is_valid)
        .filter((event) => {
          const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(event.occurred_at));
          return localDate === reportDate;
        })
        .sort((a, b) => new Date(a.occurred_at) - new Date(b.occurred_at));
      const entry = events.find((event) => event.event_kind === "entry");
      const exits = events.filter((event) => event.event_kind === "exit");
      const exit = exits.length ? exits[exits.length - 1] : null;
      const workedMinutes = entry && exit
        ? Math.max(0, Math.floor((new Date(exit.occurred_at) - new Date(entry.occurred_at)) / 60000))
        : null;
      return { employee, entry, exit, workedMinutes };
    });
  }, [employees, attendanceEvents, reportDate]);

  const reportRange = useMemo(() => {
    const selected = new Date(reportDate + "T12:00:00");
    const fmt = (d) => d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
    if (reportMode === "month") {
      const start = new Date(selected.getFullYear(), selected.getMonth(), 1, 12);
      const end = new Date(selected.getFullYear(), selected.getMonth() + 1, 0, 12);
      return { start: fmt(start), end: fmt(end), label: selected.toLocaleDateString("es-AR", { month: "long", year: "numeric" }) };
    }
    const day = (selected.getDay() + 6) % 7;
    const start = new Date(selected); start.setDate(selected.getDate() - day);
    const end = new Date(start); end.setDate(start.getDate() + 6);
    return { start: fmt(start), end: fmt(end), label: fmt(start) + " al " + fmt(end) };
  }, [reportDate, reportMode]);

  const periodReport = useMemo(() => {
    const active = employees.filter((employee) => employee.status === "active" &&
      (reportEmployeeId === "all" || employee.id === reportEmployeeId));
    const today = todayLocal();
    return active.map((employee) => {
      const days = assignments.filter((a) => a.employee_id === employee.id &&
        a.shift_date >= reportRange.start && a.shift_date <= reportRange.end && !a.is_day_off);
      let workedMinutes = 0, overtimeMinutes = 0, lateMinutes = 0, absences = 0, incomplete = 0, completed = 0;
      days.forEach((assignment) => {
        const shift = assignment.shift || assignment.shift_templates || {};
        const startTime = assignment.assigned_start_time || shift.start_time;
        const endTime = assignment.assigned_end_time || shift.end_time;
        const crosses = assignment.assigned_crosses_midnight ?? shift.crosses_midnight ?? (endTime < startTime);
        const breakMinutes = Number(shift.break_minutes || 0);
        if (!startTime || !endTime) return;
        const eventRows = attendanceEvents.filter((event) => event.employee_id === employee.id && event.is_valid &&
          String(event.metadata?.shift_date || new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(event.occurred_at))) === assignment.shift_date)
          .sort((a,b) => new Date(a.occurred_at) - new Date(b.occurred_at));
        const entry = eventRows.find((event) => event.event_kind === "entry");
        const exits = eventRows.filter((event) => event.event_kind === "exit");
        const exit = exits.length ? exits[exits.length - 1] : null;
        if (!entry) { if (assignment.shift_date <= today) absences++; return; }
        const scheduledStart = new Date(assignment.shift_date + "T" + startTime);
        const scheduledEnd = new Date(assignment.shift_date + "T" + endTime);
        if (crosses) scheduledEnd.setDate(scheduledEnd.getDate() + 1);
        const actualEntry = new Date(entry.occurred_at);
        if (actualEntry > scheduledStart) lateMinutes += Math.floor((actualEntry - scheduledStart) / 60000);
        if (!exit) { incomplete++; return; }
        const actualExit = new Date(exit.occurred_at);
        const elapsed = Math.max(0, Math.floor((actualExit - actualEntry) / 60000));
        workedMinutes += Math.max(0, elapsed - breakMinutes);
        completed++;
        if (actualExit > scheduledEnd) overtimeMinutes += Math.floor((actualExit - scheduledEnd) / 60000);
      });
      return { employee, assignedDays: days.length, workedMinutes, overtimeMinutes, lateMinutes, absences, incomplete, completed };
    }).filter((row) => row.assignedDays > 0);
  }, [employees, assignments, attendanceEvents, reportRange, reportEmployeeId]);

  const periodTotals = useMemo(() => periodReport.reduce((sum, row) => ({
    workedMinutes: sum.workedMinutes + row.workedMinutes,
    overtimeMinutes: sum.overtimeMinutes + row.overtimeMinutes,
    lateMinutes: sum.lateMinutes + row.lateMinutes,
    absences: sum.absences + row.absences,
    incomplete: sum.incomplete + row.incomplete
  }), { workedMinutes: 0, overtimeMinutes: 0, lateMinutes: 0, absences: 0, incomplete: 0 }), [periodReport]);

  const formatMinutes = (minutes) => Math.floor(minutes / 60) + " h " + (minutes % 60) + " min";


  if (checking) return <div className="screen-center"><div className="loader" /><span>Preparando VIAL AGRO…</span></div>;

  if (!session) return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand-mark">VA</div>
        <p className="eyebrow">SISTEMA DE GESTIÓN</p>
        <h1>VIAL AGRO</h1>
        <p className="muted login-copy">Control de asistencia y personal</p>
        <form onSubmit={login} className="login-form">
          <label>Usuario</label>
          <input type="text" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} placeholder="Ingresá tu usuario" autoComplete="username" maxLength="24" required />
          <label>Contraseña</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Ingresá tu contraseña" autoComplete="current-password" required />
          {error && <p className="error">{error}</p>}
          <button className="primary full" disabled={busy || !password || !loginUsername.trim()}>{busy ? "Ingresando…" : "Iniciar sesión"}</button>
        </form>
        <p className="login-foot">Acceso exclusivo para personal autorizado</p>
      </section>
    </main>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand"><div className="brand-small">VA</div><div><strong>VIAL AGRO</strong><small>Administración</small></div></div>
        <div className="side-caption">MENÚ PRINCIPAL</div>
        <nav>{sections.map(([id, label, icon]) => (
          <button key={id} className={section === id ? "nav-item selected" : "nav-item"} onClick={() => { setSection(id); setNotice(""); }}>
            <span className="nav-icon">{icon}</span><span>{label}</span>
          </button>
        ))}</nav>
        <div className="sidebar-bottom"><span className="online-dot" /> Sistema conectado</div>
      </aside>
      <main className="main-area">
        <header className="topbar"><div><span className="top-label">VIAL AGRO</span><h2>{sections.find((s) => s[0] === section)?.[1]}</h2></div><div className="account"><div className="avatar">{(adminProfile?.display_name || "A").slice(0,1).toUpperCase()}</div><div><strong>{adminProfile?.display_name || session.user.email}</strong><small>{adminProfile?.role === "owner" ? "Propietario" : adminProfile?.role === "admin" ? "Administrador" : "Supervisor"}</small></div><button className="logout" onClick={logout}>Salir</button></div></header>
        <div className="content">
          {error && <div className="alert error-box">{error}<button onClick={() => setError("")}>×</button></div>}
          {notice && <div className="alert success-box">{notice}<button onClick={() => setNotice("")}>×</button></div>}
          {section === "inicio" && <>
            <div className="welcome"><div><p className="eyebrow">PANEL DE CONTROL</p><h1>Buen día, Admin</h1><p className="muted">Resumen general del sistema de asistencia.</p></div><div className="date-chip">{new Intl.DateTimeFormat("es-AR", { dateStyle: "long" }).format(new Date())}</div></div>
            <div className="stats-grid"><article className="stat-card"><span className="stat-icon blue">♙</span><p>Empleados registrados</p><strong>{employees.length}</strong><small>Personal cargado</small></article><article className="stat-card"><span className="stat-icon green">✓</span><p>Empleados activos</p><strong>{activeCount}</strong><small>Con estado activo</small></article><article className="stat-card"><span className="stat-icon amber">↘</span><p>Entradas de hoy</p><strong>{liveAttendanceSummary.entries}</strong><small>Fichajes válidos</small></article><article className="stat-card"><span className="stat-icon blue">↗</span><p>Salidas de hoy</p><strong>{liveAttendanceSummary.exits}</strong><small>Fichajes válidos</small></article><article className="stat-card"><span className="stat-icon green">●</span><p>Dentro de la empresa</p><strong>{liveAttendanceSummary.inside}</strong><small>Último fichaje: entrada</small></article></div>
            <section className="panel-card"><div className="panel-heading"><div><h3>Accesos rápidos</h3><p className="muted">Administrá la información de VIAL AGRO.</p></div></div><div className="quick-grid"><button onClick={() => setSection("empleados")}>＋ <span><b>Gestionar empleados</b><small>Altas y datos del personal</small></span></button><button onClick={() => setSection("turnos")}>◷ <span><b>Configurar turnos</b><small>Horarios y calendarios</small></span></button><button onClick={() => setSection("informes")}>▥ <span><b>Ver informes</b><small>Reportes de asistencia</small></span></button></div></section>
          </>}
          {section === "empleados" && <section className="panel-card"><div className="panel-heading"><div><h3>Empleados</h3><p className="muted">Listado del personal registrado.</p></div><button className="primary" onClick={() => { setError(""); setNewEmployeeShiftId(""); setNewEmployeeShiftDate(todayLocal()); setShowNew(true); loadShifts().catch((e) => setError(e.message)); }}>＋ Nuevo empleado</button></div><div className="table-wrap"><table><thead><tr><th>Legajo</th><th>Apellido y nombre</th><th>DNI</th><th>Sector</th><th>Categoría</th><th>Estado</th><th>Ingreso</th><th>Acción</th></tr></thead><tbody>{employees.map((emp) => <tr key={emp.id}><td>{emp.employee_code}</td><td><strong>{emp.last_name}, {emp.first_name}</strong></td><td>{emp.document_number || "—"}</td><td>{emp.sector || "—"}</td><td>{emp.category || "—"}</td><td><span className={emp.status === "active" ? "status active" : "status inactive"}>{emp.status === "active" ? "Activo" : "Inactivo"}</span></td><td>{emp.hired_on || "—"}</td><td>{emp.status === "active" ? <button className="danger-small" disabled={saving} onClick={() => setEmployeeToDeactivate(emp)}>Dar de baja</button> : <><button className="secondary" disabled={saving} onClick={() => changeEmployeeStatus(emp, "active")}>Reactivar</button><button className="danger-small" disabled={saving} onClick={() => { setEmployeeToDeletePermanently(emp); setPermanentDeleteReason(""); }}>Eliminar definitivamente</button></>}</td></tr>)}{employees.length === 0 && <tr><td colSpan="8" className="empty">Todavía no hay empleados cargados.</td></tr>}</tbody></table></div></section>}
          {section === "turnos" && <section className="panel-card"><div className="panel-heading"><div><h3>Turnos y horarios</h3><p className="muted">Plantillas de horarios para asignar a los empleados.</p></div><div className="panel-actions"><button className="secondary" onClick={() => { setAssignmentForm({ employee_id: "", shift_template_id: "", shift_date: todayLocal() }); setShowAssignment(true); }}>＋ Asignar horario</button><button className="primary" onClick={() => setShowNewShift(true)}>＋ Crear turno</button></div></div><div className="table-wrap"><table><thead><tr><th>Nombre</th><th>Entrada</th><th>Salida</th><th>Descanso</th><th>Jornada</th></tr></thead><tbody>{shifts.map((shift) => <tr key={shift.id}><td><strong>{shift.name}</strong></td><td>{String(shift.start_time).slice(0,5)}</td><td>{String(shift.end_time).slice(0,5)}</td><td>{shift.break_minutes || 0} min</td><td>{shift.crosses_midnight ? "Cruza medianoche" : "Mismo día"}</td></tr>)}{shifts.length === 0 && <tr><td colSpan="6" className="empty">Todavía no hay turnos creados.</td></tr>}</tbody></table></div></section>}
          {section === "asistencia" && <section className="panel-card"><div className="panel-heading"><div><h3>Registro de asistencia</h3><p className="muted">Entradas y salidas registradas. Podés anular o eliminar definitivamente un fichaje.</p></div><button className="secondary" onClick={() => loadAttendance().catch((e) => setError(e.message))}>Actualizar</button></div><div className="panel-actions" style={{ marginBottom: 16 }}><input type="search" value={attendanceSearch} onChange={(e) => setAttendanceSearch(e.target.value)} placeholder="Buscar por nombre, apellido o legajo..." aria-label="Buscar asistencias por empleado o legajo" /><span className="form-hint">{filteredAttendanceEvents.length} fichaje(s) encontrado(s)</span>{attendanceSearch && <button className="secondary" onClick={() => setAttendanceSearch("")}>Limpiar</button>}</div><div className="table-wrap"><table><thead><tr><th>Empleado</th><th>Fecha y hora</th><th>Tipo</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{filteredAttendanceEvents.map((event) => <tr key={event.id}><td><strong>{event.employee_name}</strong><small>{event.employee_code || ""}</small></td><td>{new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "medium" }).format(new Date(event.occurred_at))}</td><td>{event.event_kind === "entry" ? "Entrada" : "Salida"}</td><td>{event.is_valid ? "Válido" : "Anulado"}</td><td><div className="panel-actions">{event.is_valid && <button className="secondary" disabled={saving} onClick={() => { setEventToDelete(event); setDeleteReason(""); }}>Anular</button>}<button className="danger-small" disabled={saving} onClick={() => { setEventToPermanentlyDelete(event); setDeleteReason(""); }}>Eliminar</button></div></td></tr>)}{filteredAttendanceEvents.length === 0 && <tr><td colSpan="5" className="empty">{attendanceEvents.length === 0 ? "Todavía no hay fichajes registrados." : "No se encontraron fichajes para esa búsqueda."}</td></tr>}</tbody></table></div></section>}

          {section === "informes" && <section className="panel-card">
            <div className="panel-heading"><div><h3>Informe diario de asistencia</h3><p className="muted">Entradas, salidas y tiempo transcurrido entre ambos fichajes.</p></div><div className="panel-actions"><input aria-label="Fecha del informe" type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} /><button className="secondary" onClick={() => loadAttendance().catch((e) => setError(e.message))}>Actualizar</button></div></div>
            <div className="stats-grid">
              <article className="stat-card"><p>Empleados activos</p><strong>{dailyReport.length}</strong><small>Personal incluido</small></article>
              <article className="stat-card"><p>Jornadas completas</p><strong>{dailyReport.filter((row) => row.entry && row.exit).length}</strong><small>Con entrada y salida</small></article>
              <article className="stat-card"><p>Salidas pendientes</p><strong>{dailyReport.filter((row) => row.entry && !row.exit).length}</strong><small>Entrada sin salida</small></article>
            </div>
            <div className="table-wrap"><table><thead><tr><th>Legajo</th><th>Empleado</th><th>Entrada</th><th>Salida</th><th>Tiempo registrado</th><th>Estado</th></tr></thead><tbody>
              {dailyReport.map(({ employee, entry, exit, workedMinutes }) => <tr key={employee.id}><td>{employee.employee_code}</td><td><strong>{employee.last_name}, {employee.first_name}</strong><small>{employee.sector || ""}</small></td><td>{entry ? new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", timeStyle: "short" }).format(new Date(entry.occurred_at)) : "—"}</td><td>{exit ? new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", timeStyle: "short" }).format(new Date(exit.occurred_at)) : "—"}</td><td>{workedMinutes == null ? "—" : Math.floor(workedMinutes / 60) + " h " + (workedMinutes % 60) + " min"}</td><td><span className={entry && exit ? "status active" : entry ? "status pending" : "status inactive"}>{entry && exit ? "Completo" : entry ? "Salida pendiente" : "Sin fichajes"}</span></td></tr>)}
              {dailyReport.length === 0 && <tr><td colSpan="6" className="empty">No hay empleados activos para mostrar.</td></tr>}
            </tbody></table></div>
            <p className="form-hint">El informe diario muestra el tiempo entre entrada y salida. El detalle semanal y mensual calcula horas netas descontando el descanso del turno.</p>
          </section>}
          {section === "informes" && <section className="panel-card">
            <div className="panel-heading"><div><h3>Informe {reportMode === "week" ? "semanal" : "mensual"}</h3><p className="muted">Período: {reportRange.label}. Las horas extras se calculan automáticamente al superar la hora de salida asignada.</p></div></div>
            <div className="panel-actions" style={{ marginBottom: 16 }}>
              <label>Tipo de período <select value={reportMode} onChange={(e) => setReportMode(e.target.value)}><option value="week">Semanal</option><option value="month">Mensual</option></select></label>
              <label>Fecha de referencia <input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} /></label>
              <label>Empleado <select value={reportEmployeeId} onChange={(e) => setReportEmployeeId(e.target.value)}><option value="all">Todos los empleados</option>{employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.last_name}, {emp.first_name}</option>)}</select></label>
              <button className="secondary" onClick={() => { loadAttendance().catch((e) => setError(e.message)); loadAssignments().catch((e) => setError(e.message)); }}>Actualizar</button>
            </div>
            <div className="stats-grid">
              <article className="stat-card"><p>Horas trabajadas</p><strong>{formatMinutes(periodTotals.workedMinutes)}</strong><small>Descontando descansos</small></article>
              <article className="stat-card"><p>Horas extras</p><strong>{formatMinutes(periodTotals.overtimeMinutes)}</strong><small>Después del horario previsto</small></article>
              <article className="stat-card"><p>Ausencias</p><strong>{periodTotals.absences}</strong><small>Días asignados sin entrada</small></article>
              <article className="stat-card"><p>Llegadas tarde</p><strong>{formatMinutes(periodTotals.lateMinutes)}</strong><small>Minutos posteriores al inicio</small></article>
            </div>
            <div className="table-wrap"><table><thead><tr><th>Legajo</th><th>Empleado</th><th>Días asignados</th><th>Horas trabajadas</th><th>Horas extras</th><th>Tardanzas</th><th>Ausencias</th><th>Sin salida</th></tr></thead><tbody>
              {periodReport.map((row) => <tr key={row.employee.id}><td>{row.employee.employee_code}</td><td><strong>{row.employee.last_name}, {row.employee.first_name}</strong><small>{row.employee.sector || ""}</small></td><td>{row.assignedDays}</td><td>{formatMinutes(row.workedMinutes)}</td><td>{formatMinutes(row.overtimeMinutes)}</td><td>{formatMinutes(row.lateMinutes)}</td><td>{row.absences}</td><td>{row.incomplete}</td></tr>)}
              {periodReport.length === 0 && <tr><td colSpan="8" className="empty">No hay horarios asignados para este período.</td></tr>}
            </tbody></table></div>
            <p className="form-hint">Las horas extras se cuentan desde la hora de salida prevista hasta la salida real. Las ausencias solo se cuentan en días ya transcurridos. Los días sin horario asignado no se consideran ausencias.</p>
          </section>}
          {section === "facial" && <FaceEnrollment employees={employees} onNotice={setNotice} />}
          {section === "administradores" && <section className="panel-card">
            <div className="panel-heading"><div><h3>Administradores y accesos</h3><p className="muted">Gestioná quiénes pueden ingresar al panel de VIAL AGRO.</p></div>
              {adminProfile?.role === "owner" && <button className="primary" onClick={() => { setError(""); setAdminForm({ email: "", username: "", display_name: "", password: "", role: "admin" }); setShowNewAdmin(true); }}>＋ Agregar administrador</button>}
            </div>
            {adminProfile?.role !== "owner" ? <p className="form-hint">Esta sección está disponible únicamente para el propietario del sistema.</p> : <>
              <div className="stats-grid">
                <article className="stat-card"><p>Administradores activos</p><strong>{admins.filter((a) => a.is_active).length}</strong><small>Con acceso habilitado</small></article>
                <article className="stat-card"><p>Accesos desactivados</p><strong>{admins.filter((a) => !a.is_active).length}</strong><small>Sin acceso al panel</small></article>
              </div>
              <div className="table-wrap"><table><thead><tr><th>Nombre</th><th>Usuario</th><th>Correo electrónico</th><th>Permiso</th><th>Estado</th><th>Acción</th></tr></thead><tbody>
                {admins.map((admin) => <tr key={admin.user_id}><td><strong>{admin.display_name}</strong>{admin.role === "owner" && <small>Cuenta principal</small>}</td><td><strong>{admin.username}</strong></td><td>{admin.email}</td><td>{admin.role === "owner" ? "Propietario" : admin.role === "admin" ? "Administrador" : "Supervisor"}</td><td><span className={admin.is_active ? "status active" : "status inactive"}>{admin.is_active ? "Activo" : "Desactivado"}</span></td><td>{admin.role !== "owner" && <button className={admin.is_active ? "danger-small" : "secondary"} disabled={saving} onClick={() => setAdminActive(admin, !admin.is_active)}>{admin.is_active ? "Desactivar" : "Reactivar"}</button>}</td></tr>)}
                {admins.length === 0 && <tr><td colSpan="5" className="empty">Todavía no hay administradores cargados.</td></tr>}
              </tbody></table></div>
              <p className="form-hint">El propietario no se puede desactivar desde este panel. Los administradores pueden gestionar empleados y asistencia; los supervisores tienen acceso de consulta.</p>
            </>}
          </section>}
          {section !== "inicio" && section !== "empleados" && section !== "turnos" && section !== "asistencia" && section !== "informes" && section !== "facial" && section !== "administradores" && <section className="panel-card coming-soon"><div className="coming-icon">✦</div><h3>{sections.find((s) => s[0] === section)?.[1]}</h3><p className="muted">Este módulo está previsto en el sistema y lo vamos a implementar en la siguiente etapa.</p><span className="status pending">En preparación</span></section>}
        </div>
      </main>
      {showNewAdmin && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) setShowNewAdmin(false); }}><section className="modal"><div className="modal-head"><div><p className="eyebrow">GESTIÓN DE ACCESOS</p><h3>Agregar administrador</h3></div><button className="close" disabled={saving} onClick={() => setShowNewAdmin(false)}>×</button></div><form onSubmit={createAdmin} className="employee-form"><label>Nombre y apellido *</label><input required maxLength="80" value={adminForm.display_name} onChange={(e) => setAdminForm({ ...adminForm, display_name: e.target.value })} placeholder="Ej. Juan Pérez" /><label>Usuario para iniciar sesión *</label><input required minLength="3" maxLength="24" pattern="[a-zA-Z0-9._-]+" value={adminForm.username} onChange={(e) => setAdminForm({ ...adminForm, username: e.target.value.toLowerCase() })} placeholder="Ej. juan.perez" autoComplete="off" /><label>Correo electrónico *</label><input type="email" required value={adminForm.email} onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} placeholder="nombre@empresa.com" autoComplete="off" /><label>Contraseña inicial *</label><input type="password" required minLength="10" value={adminForm.password} onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })} placeholder="Mínimo 10 caracteres" autoComplete="new-password" /><label>Tipo de acceso *</label><select value={adminForm.role} onChange={(e) => setAdminForm({ ...adminForm, role: e.target.value })}><option value="admin">Administrador — puede gestionar el sistema</option><option value="supervisor">Supervisor — solo consulta</option></select><p className="form-hint">La cuenta se crea confirmada y podrá iniciar sesión con el usuario y la contraseña asignados. El propietario conserva el control de los administradores.</p><div className="modal-actions"><button type="button" className="secondary" disabled={saving} onClick={() => setShowNewAdmin(false)}>Cancelar</button><button className="primary" disabled={saving || adminForm.password.length < 10}>{saving ? "Creando…" : "Crear acceso"}</button></div></form></section></div>}
      {employeeToDeactivate && <div className="modal-backdrop"><section className="modal"><div className="modal-head"><div><p className="eyebrow">BAJA DE EMPLEADO</p><h3>¿Dar de baja a {employeeToDeactivate.first_name} {employeeToDeactivate.last_name}?</h3></div><button className="close" disabled={saving} onClick={() => setEmployeeToDeactivate(null)}>×</button></div><p>El empleado dejará de figurar como activo y no podrá realizar nuevos fichajes. Se conservarán sus fichajes, horarios e historial; no se borrarán definitivamente.</p><div className="modal-actions"><button className="secondary" disabled={saving} onClick={() => setEmployeeToDeactivate(null)}>Cancelar</button><button className="danger-button" disabled={saving} onClick={() => changeEmployeeStatus(employeeToDeactivate, "inactive")}>{saving ? "Procesando..." : "Confirmar baja"}</button></div></section></div>}
      {employeeToDeletePermanently && <div className="modal-backdrop"><section className="modal"><div className="modal-head"><div><p className="eyebrow">ELIMINACIÓN DEFINITIVA</p><h3>¿Eliminar a {employeeToDeletePermanently.first_name} {employeeToDeletePermanently.last_name}?</h3></div><button className="close" disabled={saving} onClick={() => setEmployeeToDeletePermanently(null)}>×</button></div><p><strong>Esta acción no se puede deshacer.</strong> Se eliminarán sus datos personales, fichajes de entrada y salida, registros biométricos, horarios asignados, correcciones y solicitudes de horas extra. Los informes dejarán de incluir sus registros.</p><label className="face-label">Motivo de la eliminación *</label><textarea rows="3" value={permanentDeleteReason} onChange={(e) => setPermanentDeleteReason(e.target.value)} placeholder="Ej. Legajo cerrado y documentación archivada." /><div className="modal-actions"><button type="button" className="secondary" disabled={saving} onClick={() => setEmployeeToDeletePermanently(null)}>Cancelar</button><button className="danger-button" disabled={saving || permanentDeleteReason.trim().length < 5} onClick={permanentlyDeleteEmployee}>{saving ? "Eliminando…" : "Eliminar definitivamente"}</button></div></section></div>}
      {eventToPermanentlyDelete && <div className="modal-backdrop"><section className="modal"><div className="modal-head"><div><p className="eyebrow">ELIMINAR ASISTENCIA</p><h3>¿Eliminar definitivamente este fichaje?</h3></div><button className="close" disabled={saving} onClick={() => setEventToPermanentlyDelete(null)}>×</button></div><p><strong>Esta acción no se puede deshacer.</strong> El registro dejará de aparecer en Asistencia e Informes.</p><p><strong>{eventToPermanentlyDelete.employee_name}</strong> · {eventToPermanentlyDelete.event_kind === "entry" ? "Entrada" : "Salida"} · {new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "medium" }).format(new Date(eventToPermanentlyDelete.occurred_at))}</p><label className="face-label">Motivo de la eliminación *</label><textarea rows="3" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Ej. Fichaje cargado por error." /><div className="modal-actions"><button type="button" className="secondary" disabled={saving} onClick={() => setEventToPermanentlyDelete(null)}>Cancelar</button><button className="danger-button" disabled={saving || deleteReason.trim().length < 5} onClick={permanentlyDeleteAttendance}>{saving ? "Eliminando…" : "Eliminar definitivamente"}</button></div></section></div>}
      {eventToDelete && <div className="modal-backdrop"><section className="modal"><div className="modal-head"><div><p className="eyebrow">ANULAR FICHAJE</p><h3>¿Querés anular este registro?</h3></div><button className="close" disabled={saving} onClick={() => setEventToDelete(null)}>×</button></div><p className="muted">El registro quedará guardado en el historial como anulado y no bloqueará un nuevo fichaje.</p><p><strong>{eventToDelete.employee_name}</strong> · {eventToDelete.event_kind === "entry" ? "Entrada" : "Salida"}</p><label className="face-label">Motivo de la anulación *</label><textarea rows="3" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Ej. Se registró por error." /><div className="modal-actions"><button type="button" className="secondary" disabled={saving} onClick={() => setEventToDelete(null)}>Cancelar</button><button className="danger-button" disabled={saving || deleteReason.trim().length < 4} onClick={invalidateAttendance}>{saving ? "Anulando…" : "Confirmar anulación"}</button></div></section></div>}
      {showAssignment && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowAssignment(false); }}><section className="modal"><div className="modal-head"><div><p className="eyebrow">ASIGNACIÓN DE HORARIOS</p><h3>Asignar horario a empleado</h3></div><button className="close" onClick={() => setShowAssignment(false)}>×</button></div><form onSubmit={createAssignment} className="employee-form"><label>Empleado *</label><select required value={assignmentForm.employee_id} onChange={(e) => setAssignmentForm({ ...assignmentForm, employee_id: e.target.value })}><option value="">Seleccioná un empleado</option>{employees.filter((emp) => emp.status === "active").map((emp) => <option key={emp.id} value={emp.id}>{emp.last_name}, {emp.first_name} — {emp.employee_code}</option>)}</select><label>Horario *</label><select required value={assignmentForm.shift_template_id} onChange={(e) => setAssignmentForm({ ...assignmentForm, shift_template_id: e.target.value })}><option value="">Seleccioná un horario</option>{shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.name} ({String(shift.start_time).slice(0,5)} a {String(shift.end_time).slice(0,5)})</option>)}</select><label>Fecha del turno *</label><input type="date" required value={assignmentForm.shift_date} onChange={(e) => setAssignmentForm({ ...assignmentForm, shift_date: e.target.value })} /><div className="modal-actions"><button type="button" className="secondary" onClick={() => setShowAssignment(false)}>Cancelar</button><button className="primary" disabled={saving || !employees.some((emp) => emp.status === "active") || shifts.length === 0}>{saving ? "Guardando…" : "Asignar horario"}</button></div></form></section></div>}
      {showNewShift && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowNewShift(false); }}><section className="modal"><div className="modal-head"><div><p className="eyebrow">HORARIOS</p><h3>Crear turno</h3></div><button className="close" onClick={() => setShowNewShift(false)}>×</button></div><form onSubmit={createShift} className="employee-form"><label>Nombre del turno *</label><input required value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} placeholder="Ej. Jornada mañana" /><label>Hora de entrada *</label><input type="time" required value={shiftForm.start_time} onChange={(e) => setShiftForm({ ...shiftForm, start_time: e.target.value, crosses_midnight: e.target.value > shiftForm.end_time })} /><label>Hora de salida *</label><input type="time" required value={shiftForm.end_time} onChange={(e) => setShiftForm({ ...shiftForm, end_time: e.target.value, crosses_midnight: e.target.value < shiftForm.start_time })} /><label>Descanso (minutos)</label><input type="number" min="0" value={shiftForm.break_minutes} onChange={(e) => setShiftForm({ ...shiftForm, break_minutes: e.target.value })} /><p className="form-hint">{shiftForm.end_time < shiftForm.start_time ? "Este turno termina al día siguiente (cruza la medianoche)." : "Este turno termina el mismo día."}</p><div className="modal-actions"><button type="button" className="secondary" onClick={() => setShowNewShift(false)}>Cancelar</button><button className="primary" disabled={saving}>{saving ? "Guardando…" : "Guardar turno"}</button></div></form></section></div>}
      {showNew && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowNew(false); }}><section className="modal"><div className="modal-head"><div><p className="eyebrow">PERSONAL</p><h3>Nuevo empleado</h3></div><button className="close" onClick={() => setShowNew(false)}>×</button></div><form onSubmit={createEmployee} className="employee-form"><label>Legajo *</label><input required value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} /><label>Nombre *</label><input required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /><label>Apellido *</label><input required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /><label>DNI</label><input value={form.document_number} onChange={(e) => setForm({ ...form, document_number: e.target.value })} /><label>Fecha de ingreso</label><input type="date" value={form.hired_on} onChange={(e) => setForm({ ...form, hired_on: e.target.value })} /><label>Sector *</label><input required value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} placeholder="Ej. Obra, Taller, Administración" /><label>Categoría *</label><select required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="">Seleccioná una categoría</option><option>Ayudante</option><option>Medio oficial</option><option>Oficial</option><option>Especializado</option><option>Sereno</option></select><div className="form-section-title">Asignar horario (opcional)</div><label>Turno</label><select value={newEmployeeShiftId} onChange={(e) => setNewEmployeeShiftId(e.target.value)}><option value="">Sin asignar por ahora</option>{shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.name} ({String(shift.start_time).slice(0,5)} a {String(shift.end_time).slice(0,5)})</option>)}</select><label>Fecha desde la que rige</label><input type="date" value={newEmployeeShiftDate} onChange={(e) => setNewEmployeeShiftDate(e.target.value)} disabled={!newEmployeeShiftId} /><p className="form-hint">Podés crear el empleado sin horario y asignarlo más adelante.</p><div className="modal-actions"><button type="button" className="secondary" onClick={() => setShowNew(false)}>Cancelar</button><button className="primary" disabled={saving}>{saving ? "Guardando…" : "Guardar empleado"}</button></div></form></section></div>}
    </div>
  );
}
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import "./Doctors.css";

const feeFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

function patientsForDoctor(rows, doctorId) {
  const seen = new Set();
  const patients = [];

  for (const row of rows) {
    if (Number(row.Doctor_ID) !== doctorId || row.Patient_ID == null) continue;
    if (seen.has(row.Patient_ID)) continue;
    seen.add(row.Patient_ID);
    patients.push({
      Patient_ID: row.Patient_ID,
      Patient_Name: row.Patient_Name,
    });
  }

  return patients.sort((left, right) => {
    const byName = (left.Patient_Name || "").localeCompare(right.Patient_Name || "", undefined, {
      sensitivity: "base",
    });
    if (byName !== 0) return byName;
    return left.Patient_ID - right.Patient_ID;
  });
}

async function loadDoctorPatients(doctorId) {
  const pageSize = 1000;
  const rows = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("v_doctor_patients")
      .select("Doctor_ID, Patient_ID, Patient_Name")
      .eq("Doctor_ID", doctorId)
      .order("Patient_ID", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }

  return patientsForDoctor(rows, doctorId);
}

export default function Doctor() {
  const { doctorId } = useParams();
  const [doctor, setDoctor] = useState(null);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [patientError, setPatientError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadDoctor() {
      setLoading(true);
      const numericId = Number(doctorId);
      if (!Number.isInteger(numericId)) {
        if (!cancelled) {
          setDoctor(null);
          setPatients([]);
          setPatientError("");
          setError("This doctor page does not exist.");
          setLoading(false);
        }
        return;
      }

      const [doctorResult, patientResult] = await Promise.all([
        supabase
          .from("Doctors")
          .select(
            "Doctor_ID, Doctor_Name, Department_ID, Specialization, Consultation_Fee, Departments(Department_Name, Floor_Number)",
          )
          .eq("Doctor_ID", numericId)
          .maybeSingle(),
        loadDoctorPatients(numericId).then(
          (rows) => ({ rows, error: null }),
          (loadError) => ({ rows: [], error: loadError }),
        ),
      ]);

      if (cancelled) return;

      if (doctorResult.error) {
        setDoctor(null);
        setPatients([]);
        setPatientError("");
        setError(`Unable to load this doctor: ${doctorResult.error.message}`);
      } else if (!doctorResult.data) {
        setDoctor(null);
        setPatients([]);
        setPatientError("");
        setError("This doctor page does not exist.");
      } else {
        setDoctor(doctorResult.data);
        setError("");
        if (patientResult.error) {
          setPatients([]);
          setPatientError(`Unable to load patients: ${patientResult.error.message}`);
        } else {
          setPatients(patientResult.rows);
          setPatientError("");
        }
      }
      setLoading(false);
    }

    loadDoctor();
    return () => {
      cancelled = true;
    };
  }, [doctorId]);

  const departmentName = doctor?.Departments?.Department_Name || "Unassigned";
  const floorNumber = doctor?.Departments?.Floor_Number;
  const fee =
    doctor?.Consultation_Fee == null
      ? "Not recorded"
      : feeFormat.format(doctor.Consultation_Fee);

  return (
    <main className="doctors">
      <header className="doctors__header">
        <div>
          <Link className="doctors__back" to="/doctors">
            Return to doctors
          </Link>
          <p className="doctors__eyebrow">Doctors</p>
          <h1>{loading ? "Doctor" : doctor?.Doctor_Name || "Doctor"}</h1>
          {!loading && doctor && (
            <p className="doctors__intro">
              ID {doctor.Doctor_ID}
              {departmentName ? ` · ${departmentName}` : ""}
            </p>
          )}
        </div>
      </header>

      <section className="doctors__panel doctors__profile" aria-label="Doctor information">
        {loading && <p className="doctors__status">Loading doctor…</p>}
        {error && (
          <p className="doctors__error" role="alert">
            {error}
          </p>
        )}
        {!loading && doctor && (
          <dl className="doctors__details">
            <div>
              <dt>Name</dt>
              <dd>{doctor.Doctor_Name || "Unnamed doctor"}</dd>
            </div>
            <div>
              <dt>ID number</dt>
              <dd>{doctor.Doctor_ID}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{departmentName}</dd>
            </div>
            <div>
              <dt>Department ID</dt>
              <dd>{doctor.Department_ID ?? "Unassigned"}</dd>
            </div>
            <div>
              <dt>Floor</dt>
              <dd>{floorNumber ?? "Not recorded"}</dd>
            </div>
            <div>
              <dt>Specialization</dt>
              <dd>{doctor.Specialization || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Consultation fee</dt>
              <dd>{fee}</dd>
            </div>
            <div>
              <dt>Patients admitted</dt>
              <dd>{patientError ? "Not recorded" : patients.length.toLocaleString()}</dd>
            </div>
          </dl>
        )}
      </section>

      {!loading && doctor && (
        <section className="doctors__panel" aria-label="Patients for this doctor">
          <h2 className="doctors__section-title">Patients</h2>
          {patientError && (
            <p className="doctors__error" role="alert">
              {patientError}
            </p>
          )}
          {!patientError && patients.length === 0 && (
            <p className="doctors__status">No patients were found.</p>
          )}
          {!patientError && patients.length > 0 && (
            <div className="doctors__table-wrap">
              <table className="doctors__table">
                <thead>
                  <tr>
                    <th scope="col">Patient</th>
                    <th scope="col">ID number</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((patient) => (
                    <tr key={patient.Patient_ID}>
                      <td>
                        <Link className="doctors__page-link" to={`/patients/${patient.Patient_ID}`}>
                          {patient.Patient_Name || "Unnamed patient"}
                        </Link>
                      </td>
                      <td>{patient.Patient_ID}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

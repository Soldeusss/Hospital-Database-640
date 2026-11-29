import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import "./Doctors.css";

function doctorsInDepartment(rows, departmentId) {
  return rows
    .filter((doctor) => Number(doctor.Department_ID) === departmentId)
    .sort((left, right) => {
      const byName = (left.Doctor_Name || "").localeCompare(right.Doctor_Name || "", undefined, {
        sensitivity: "base",
      });
      if (byName !== 0) return byName;
      return left.Doctor_ID - right.Doctor_ID;
    });
}

export default function Department() {
  const { departmentId } = useParams();
  const [department, setDepartment] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [doctorError, setDoctorError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadDepartment() {
      setLoading(true);
      const numericId = Number(departmentId);
      if (!Number.isInteger(numericId)) {
        if (!cancelled) {
          setDepartment(null);
          setDoctors([]);
          setDoctorError("");
          setError("This department page does not exist.");
          setLoading(false);
        }
        return;
      }

      const [departmentResult, doctorResult] = await Promise.all([
        supabase
          .from("Departments")
          .select("Department_ID, Department_Name, Floor_Number")
          .eq("Department_ID", numericId)
          .maybeSingle(),
        supabase
          .from("Doctors")
          .select("Doctor_ID, Doctor_Name, Department_ID")
          .eq("Department_ID", numericId)
          .order("Doctor_Name", { ascending: true })
          .order("Doctor_ID", { ascending: true }),
      ]);

      if (cancelled) return;

      if (departmentResult.error) {
        setDepartment(null);
        setDoctors([]);
        setDoctorError("");
        setError(`Unable to load this department: ${departmentResult.error.message}`);
      } else if (!departmentResult.data) {
        setDepartment(null);
        setDoctors([]);
        setDoctorError("");
        setError("This department page does not exist.");
      } else {
        setDepartment(departmentResult.data);
        setError("");
        if (doctorResult.error) {
          setDoctors([]);
          setDoctorError(`Unable to load doctors: ${doctorResult.error.message}`);
        } else {
          setDoctors(doctorsInDepartment(doctorResult.data ?? [], numericId));
          setDoctorError("");
        }
      }
      setLoading(false);
    }

    loadDepartment();
    return () => {
      cancelled = true;
    };
  }, [departmentId]);

  const floor =
    department?.Floor_Number == null ? "Not recorded" : department.Floor_Number;

  return (
    <main className="doctors">
      <header className="doctors__header">
        <div>
          <Link className="doctors__back" to="/departments">
            Return to departments
          </Link>
          <p className="doctors__eyebrow">Departments</p>
          <h1>{loading ? "Department" : department?.Department_Name || "Department"}</h1>
          {!loading && department && (
            <p className="doctors__intro">
              ID {department.Department_ID}
              {department.Floor_Number == null ? "" : ` · Floor ${department.Floor_Number}`}
            </p>
          )}
        </div>
      </header>

      <section className="doctors__panel doctors__profile" aria-label="Department information">
        {loading && <p className="doctors__status">Loading department…</p>}
        {error && (
          <p className="doctors__error" role="alert">
            {error}
          </p>
        )}
        {!loading && department && (
          <dl className="doctors__details">
            <div>
              <dt>Department name</dt>
              <dd>{department.Department_Name || "Unnamed department"}</dd>
            </div>
            <div>
              <dt>Department ID</dt>
              <dd>{department.Department_ID}</dd>
            </div>
            <div>
              <dt>Floor number</dt>
              <dd>{floor}</dd>
            </div>
          </dl>
        )}
      </section>

      {!loading && department && (
        <section className="doctors__panel" aria-label="Doctors in this department">
          <h2 className="doctors__section-title">Doctors</h2>
          {doctorError && (
            <p className="doctors__error" role="alert">
              {doctorError}
            </p>
          )}
          {!doctorError && doctors.length === 0 && (
            <p className="doctors__status">No doctors were found.</p>
          )}
          {!doctorError && doctors.length > 0 && (
            <div className="doctors__table-wrap">
              <table className="doctors__table">
                <thead>
                  <tr>
                    <th scope="col">Doctor</th>
                    <th scope="col">ID number</th>
                  </tr>
                </thead>
                <tbody>
                  {doctors.map((doctor) => (
                    <tr key={doctor.Doctor_ID}>
                      <td>
                        <Link className="doctors__page-link" to={`/doctors/${doctor.Doctor_ID}`}>
                          {doctor.Doctor_Name || "Unnamed doctor"}
                        </Link>
                      </td>
                      <td>{doctor.Doctor_ID}</td>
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

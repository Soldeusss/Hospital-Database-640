import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import "./Doctors.css";

function doctorCount(department) {
  const doctors = department.Doctors;
  if (Array.isArray(doctors)) return doctors[0]?.count ?? 0;
  return doctors?.count ?? 0;
}

export default function Departments() {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadDepartments() {
      const { data, error: queryError } = await supabase
        .from("Departments")
        .select("Department_ID, Department_Name, Doctors(count)")
        .order("Department_ID", { ascending: true });

      if (cancelled) return;

      if (queryError) {
        setError(`Unable to load departments: ${queryError.message}`);
        setDepartments([]);
      } else {
        setError("");
        setDepartments(data ?? []);
      }
      setLoading(false);
    }

    loadDepartments();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="doctors">
      <header className="doctors__header">
        <div>
          <Link className="doctors__back" to="/directory">
            Return to directory
          </Link>
          <p className="doctors__eyebrow">Directory</p>
          <h1>Departments</h1>
          <p className="doctors__intro">
            Every hospital department, with its ID and the number of doctors
            in it.
          </p>
        </div>
        {!loading && !error && (
          <span className="doctors__count">
            {departments.length.toLocaleString()}{" "}
            {departments.length === 1 ? "department" : "departments"}
          </span>
        )}
      </header>

      <section className="doctors__panel" aria-label="Department directory">
        {loading && <p className="doctors__status">Loading departments…</p>}
        {error && (
          <p className="doctors__error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && departments.length === 0 && (
          <p className="doctors__status">No departments were found.</p>
        )}
        {!loading && !error && departments.length > 0 && (
          <div className="doctors__table-wrap">
            <table className="doctors__table">
              <thead>
                <tr>
                  <th scope="col">Department ID</th>
                  <th scope="col">Department Name</th>
                  <th scope="col">Amount of Doctors</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((department) => (
                  <tr key={department.Department_ID}>
                    <td>{department.Department_ID}</td>
                    <td>
                      <Link
                        className="doctors__page-link"
                        to={`/departments/${department.Department_ID}`}
                      >
                        {department.Department_Name || "Unnamed department"}
                      </Link>
                    </td>
                    <td>{doctorCount(department).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

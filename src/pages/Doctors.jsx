import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import "./Doctors.css";

function compareText(left, right) {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

export default function Doctors() {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sortColumn, setSortColumn] = useState("name");
  const [sortAscending, setSortAscending] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadDoctors() {
      const { data, error: queryError } = await supabase
        .from("Doctors")
        .select("Doctor_ID, Doctor_Name, Departments(Department_Name)")
        .order("Doctor_Name", { ascending: true });

      if (cancelled) return;

      if (queryError) {
        setError(`Unable to load doctors: ${queryError.message}`);
        setDoctors([]);
      } else {
        setError("");
        setDoctors(data ?? []);
      }
      setLoading(false);
    }

    loadDoctors();
    return () => {
      cancelled = true;
    };
  }, []);

  const sortedDoctors = useMemo(() => {
    const direction = sortAscending ? 1 : -1;
    return [...doctors].sort((left, right) => {
      const leftValue =
        sortColumn === "department"
          ? left.Departments?.Department_Name || ""
          : left.Doctor_Name || "";
      const rightValue =
        sortColumn === "department"
          ? right.Departments?.Department_Name || ""
          : right.Doctor_Name || "";
      const byColumn = compareText(leftValue, rightValue);
      if (byColumn !== 0) return byColumn * direction;
      const byName = compareText(left.Doctor_Name || "", right.Doctor_Name || "");
      if (sortColumn === "department" && byName !== 0) return byName;
      return left.Doctor_ID - right.Doctor_ID;
    });
  }, [doctors, sortAscending, sortColumn]);

  const sortBy = (column) => {
    if (sortColumn === column) {
      setSortAscending((ascending) => !ascending);
      return;
    }
    setSortColumn(column);
    setSortAscending(true);
  };

  return (
    <main className="doctors">
      <header className="doctors__header">
        <div>
          <Link className="doctors__back" to="/directory">
            Return to directory
          </Link>
          <p className="doctors__eyebrow">Directory</p>
          <h1>Doctors</h1>
          <p className="doctors__intro">
            Every doctor in the hospital, with an ID number, department, and a
            link to their page.
          </p>
        </div>
        {!loading && !error && (
          <span className="doctors__count">
            {doctors.length.toLocaleString()}{" "}
            {doctors.length === 1 ? "doctor" : "doctors"}
          </span>
        )}
      </header>

      <section className="doctors__panel" aria-label="Doctor directory">
        {loading && <p className="doctors__status">Loading doctors…</p>}
        {error && (
          <p className="doctors__error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && doctors.length === 0 && (
          <p className="doctors__status">No doctors were found.</p>
        )}
        {!loading && !error && doctors.length > 0 && (
          <div className="doctors__table-wrap">
            <table className="doctors__table">
              <thead>
                <tr>
                  <th scope="col" aria-sort={sortColumn === "name" ? (sortAscending ? "ascending" : "descending") : "none"}>
                    <button
                      type="button"
                      className={`doctors__sort${sortColumn === "name" ? " doctors__sort--active" : ""}`}
                      onClick={() => sortBy("name")}
                    >
                      Doctor
                      <span aria-hidden="true">
                        {sortColumn === "name" ? (sortAscending ? "↑" : "↓") : "↕"}
                      </span>
                    </button>
                  </th>
                  <th scope="col">ID number</th>
                  <th scope="col" aria-sort={sortColumn === "department" ? (sortAscending ? "ascending" : "descending") : "none"}>
                    <button
                      type="button"
                      className={`doctors__sort${sortColumn === "department" ? " doctors__sort--active" : ""}`}
                      onClick={() => sortBy("department")}
                    >
                      Department
                      <span aria-hidden="true">
                        {sortColumn === "department" ? (sortAscending ? "↑" : "↓") : "↕"}
                      </span>
                    </button>
                  </th>
                  <th scope="col">Page</th>
                </tr>
              </thead>
              <tbody>
                {sortedDoctors.map((doctor) => (
                  <tr key={doctor.Doctor_ID}>
                    <td>{doctor.Doctor_Name || "Unnamed doctor"}</td>
                    <td>{doctor.Doctor_ID}</td>
                    <td>{doctor.Departments?.Department_Name || "Unassigned"}</td>
                    <td>
                      <Link
                        className="doctors__page-link"
                        to={`/doctors/${doctor.Doctor_ID}`}
                      >
                        View page
                      </Link>
                    </td>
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

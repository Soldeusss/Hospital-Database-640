import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import "./Doctors.css";

async function loadUniqueMedications(shouldContinue = () => true) {
  const pageSize = 1000;
  const { count, error: countError } = await supabase
    .from("Medications")
    .select("Medication_ID", { count: "exact", head: true });

  if (countError) throw countError;
  if (!shouldContinue()) return [];

  const total = count ?? 0;
  const names = new Map();
  const ranges = [];
  for (let from = 0; from < total; from += pageSize) ranges.push(from);

  const waveSize = 8;
  for (let index = 0; index < ranges.length; index += waveSize) {
    if (!shouldContinue()) return [];
    const wave = ranges.slice(index, index + waveSize);
    const pages = await Promise.all(
      wave.map(async (from) => {
        const { data, error } = await supabase
          .from("Medications")
          .select("Medication_ID, Medication_Name, Admissions(Patient_ID)")
          .order("Medication_ID", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        return data ?? [];
      }),
    );

    for (const rows of pages) {
      for (const row of rows) {
        const name = row.Medication_Name?.trim() || "Unnamed medication";
        let current = names.get(name);
        if (!current) {
          current = { name, id: row.Medication_ID, patients: new Set() };
          names.set(name, current);
        } else if (row.Medication_ID < current.id) {
          current.id = row.Medication_ID;
        }
        const admission = Array.isArray(row.Admissions) ? row.Admissions[0] : row.Admissions;
        if (admission?.Patient_ID != null) current.patients.add(admission.Patient_ID);
      }
    }
  }

  return [...names.values()]
    .map(({ name, id, patients }) => ({ name, id, patients: patients.size }))
    .sort((left, right) =>
      left.name.localeCompare(right.name, undefined, { sensitivity: "base" }),
    );
}

export default function Medications() {
  const [medications, setMedications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sortColumn, setSortColumn] = useState("name");
  const [sortAscending, setSortAscending] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadMedications() {
      setLoading(true);
      try {
        const rows = await loadUniqueMedications(() => !cancelled);
        if (cancelled) return;
        setMedications(rows);
        setError("");
      } catch (loadError) {
        if (cancelled) return;
        setMedications([]);
        setError(`Unable to load medications: ${loadError.message || "Unknown error"}`);
      }
      if (!cancelled) setLoading(false);
    }

    loadMedications();
    return () => {
      cancelled = true;
    };
  }, []);

  const sortedMedications = useMemo(() => {
    const direction = sortAscending ? 1 : -1;
    return [...medications].sort((left, right) => {
      if (sortColumn === "id") {
        const byId = left.id - right.id;
        if (byId !== 0) return byId * direction;
      } else if (sortColumn === "patients") {
        const byPatients = left.patients - right.patients;
        if (byPatients !== 0) return byPatients * direction;
      } else {
        const byName = left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
        if (byName !== 0) return byName * direction;
      }
      const byName = left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
      if (byName !== 0) return byName;
      return left.id - right.id;
    });
  }, [medications, sortAscending, sortColumn]);

  const sortBy = (column) => {
    if (sortColumn === column) {
      setSortAscending((ascending) => !ascending);
      return;
    }
    setSortColumn(column);
    setSortAscending(true);
  };

  const sortState = (column) =>
    sortColumn === column ? (sortAscending ? "ascending" : "descending") : "none";

  const sortMark = (column) => {
    if (sortColumn !== column) return "↕";
    return sortAscending ? "↑" : "↓";
  };

  return (
    <main className="doctors">
      <header className="doctors__header">
        <div>
          <Link className="doctors__back" to="/directory">
            Return to directory
          </Link>
          <p className="doctors__eyebrow">Directory</p>
          <h1>Medications</h1>
          <p className="doctors__intro">
            Each medication available in the hospital, listed once with its
            first medication ID and the number of patients prescribed it.
          </p>
        </div>
        {!loading && !error && (
          <span className="doctors__count">
            {medications.length.toLocaleString()}{" "}
            {medications.length === 1 ? "medication" : "medications"}
          </span>
        )}
      </header>

      <section className="doctors__panel" aria-label="Medication directory">
        {loading && <p className="doctors__status">Loading medications…</p>}
        {error && (
          <p className="doctors__error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && medications.length === 0 && (
          <p className="doctors__status">No medications were found.</p>
        )}
        {!loading && !error && medications.length > 0 && (
          <div className="doctors__table-wrap">
            <table className="doctors__table">
              <thead>
                <tr>
                  <th scope="col" aria-sort={sortState("id")}>
                    <button
                      type="button"
                      className={`doctors__sort${sortColumn === "id" ? " doctors__sort--active" : ""}`}
                      onClick={() => sortBy("id")}
                    >
                      Medication ID
                      <span aria-hidden="true">{sortMark("id")}</span>
                    </button>
                  </th>
                  <th scope="col" aria-sort={sortState("name")}>
                    <button
                      type="button"
                      className={`doctors__sort${sortColumn === "name" ? " doctors__sort--active" : ""}`}
                      onClick={() => sortBy("name")}
                    >
                      Medication
                      <span aria-hidden="true">{sortMark("name")}</span>
                    </button>
                  </th>
                  <th scope="col" aria-sort={sortState("patients")}>
                    <button
                      type="button"
                      className={`doctors__sort${sortColumn === "patients" ? " doctors__sort--active" : ""}`}
                      onClick={() => sortBy("patients")}
                    >
                      Amount of Patients Prescribed
                      <span aria-hidden="true">{sortMark("patients")}</span>
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedMedications.map((medication) => (
                  <tr key={medication.name}>
                    <td>{medication.id}</td>
                    <td>{medication.name}</td>
                    <td>{medication.patients.toLocaleString()}</td>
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

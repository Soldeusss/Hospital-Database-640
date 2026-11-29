import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import "./Doctors.css";

const PAGE_SIZE = 50;
const BLOOD_ORDER = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const GENDERS = ["Male", "Female"];
const EMPTY_PATIENT_FORM = {
  name: "",
  gender: "",
  dob: "",
  blood: "",
  phone: "",
  city: "",
};

async function loadNextPatientId() {
  const { data, error } = await supabase
    .from("Patients")
    .select("Patient_ID")
    .order("Patient_ID", { ascending: false })
    .limit(1);
  if (error) throw error;
  return (Number(data?.[0]?.Patient_ID) || 0) + 1;
}

function bloodLabel(group) {
  return group?.trim() || "Not recorded";
}

function formatDate(value) {
  if (!value) return "Not recorded";
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

async function searchPatients(term) {
  const safe = term.replace(/[%_,()]/g, "").trim();
  if (!safe) return [];

  let query = supabase
    .from("Patients")
    .select("Patient_ID, Patient_Name, Gender, Date_of_Birth, City")
    .order("Patient_Name", { ascending: true })
    .order("Patient_ID", { ascending: true })
    .limit(5);

  query = /^\d+$/.test(safe)
    ? query.or(`Patient_Name.ilike.%${safe}%,Patient_ID.eq.${Number(safe)}`)
    : query.ilike("Patient_Name", `%${safe}%`);

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

async function loadBloodGroupCounts(shouldContinue = () => true) {
  const pageSize = 1000;
  const { count, error: countError } = await supabase
    .from("Patients")
    .select("Patient_ID", { count: "exact", head: true });

  if (countError) throw countError;
  if (!shouldContinue()) return [];

  const totals = new Map();
  const ranges = [];
  for (let from = 0; from < (count ?? 0); from += pageSize) ranges.push(from);

  const waveSize = 8;
  for (let index = 0; index < ranges.length; index += waveSize) {
    if (!shouldContinue()) return [];
    const wave = ranges.slice(index, index + waveSize);
    const pages = await Promise.all(
      wave.map(async (from) => {
        const { data, error } = await supabase
          .from("Patients")
          .select("Blood_Group")
          .order("Patient_ID", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        return data ?? [];
      }),
    );

    for (const rows of pages) {
      for (const row of rows) {
        const group = bloodLabel(row.Blood_Group);
        totals.set(group, (totals.get(group) ?? 0) + 1);
      }
    }
  }

  return [...totals.entries()]
    .map(([group, patients]) => ({ group, patients }))
    .sort(
      (left, right) =>
        right.patients - left.patients ||
        left.group.localeCompare(right.group, undefined, { sensitivity: "base" }),
    );
}

export default function Patients() {
  const navigate = useNavigate();
  const [patients, setPatients] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sortColumn, setSortColumn] = useState("name");
  const [sortAscending, setSortAscending] = useState(true);
  const [bloodFilter, setBloodFilter] = useState("all");
  const [bloodCounts, setBloodCounts] = useState([]);
  const [bloodLoading, setBloodLoading] = useState(true);
  const [bloodError, setBloodError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [nextId, setNextId] = useState(null);
  const [nextIdError, setNextIdError] = useState("");
  const [patientForm, setPatientForm] = useState(EMPTY_PATIENT_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadPatients() {
      setLoading(true);
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      let query = supabase
        .from("Patients")
        .select("Patient_ID, Patient_Name, City, Blood_Group", { count: "exact" });

      if (bloodFilter === "Not recorded") {
        query = query.is("Blood_Group", null);
      } else if (bloodFilter !== "all") {
        query = query.eq("Blood_Group", bloodFilter);
      }

      if (sortColumn === "id") {
        query = query.order("Patient_ID", { ascending: sortAscending });
      } else {
        query = query
          .order("Patient_Name", { ascending: sortAscending })
          .order("Patient_ID", { ascending: true });
      }

      const { data, count, error: queryError } = await query.range(from, to);

      if (cancelled) return;

      if (queryError) {
        setError(`Unable to load patients: ${queryError.message}`);
        setPatients([]);
        setTotal(0);
      } else {
        setError("");
        setPatients(data ?? []);
        setTotal(count ?? 0);
      }
      setLoading(false);
    }

    loadPatients();
    return () => {
      cancelled = true;
    };
  }, [bloodFilter, page, sortAscending, sortColumn]);

  useEffect(() => {
    let cancelled = false;

    async function loadCounts() {
      setBloodLoading(true);
      try {
        const rows = await loadBloodGroupCounts(() => !cancelled);
        if (cancelled) return;
        setBloodCounts(rows);
        setBloodError("");
      } catch (countError) {
        if (cancelled) return;
        setBloodCounts([]);
        setBloodError(`Unable to load blood group totals: ${countError.message || "Unknown error"}`);
      }
      if (!cancelled) setBloodLoading(false);
    }

    loadCounts();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const term = search.trim();
    if (!term) {
      setSearchResults([]);
      setSearchError("");
      setSearching(false);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const rows = await searchPatients(term);
        if (cancelled) return;
        setSearchResults(rows);
        setSearchError("");
      } catch (searchFailure) {
        if (cancelled) return;
        setSearchResults([]);
        setSearchError(`Unable to search patients: ${searchFailure.message || "Unknown error"}`);
      }
      if (!cancelled) setSearching(false);
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  const chooseBloodGroup = (event) => {
    setBloodFilter(event.target.value);
    setPage(1);
  };

  const updatePatientForm = (field) => (event) => {
    setPatientForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const openPatientForm = async () => {
    setFormOpen(true);
    setFormError("");
    setNextIdError("");
    setNextId(null);
    try {
      setNextId(await loadNextPatientId());
    } catch (loadError) {
      setNextIdError(`Unable to find the next patient ID: ${loadError.message || "Unknown error"}`);
    }
  };

  const closePatientForm = () => {
    setFormOpen(false);
    setPatientForm(EMPTY_PATIENT_FORM);
    setFormError("");
    setSaving(false);
  };

  const submitPatient = async (event) => {
    event.preventDefault();
    if (nextId == null || saving) return;
    setSaving(true);
    setFormError("");
    const { data, error: insertError } = await supabase
      .from("Patients")
      .insert({
        Patient_ID: nextId,
        Patient_Name: patientForm.name.trim(),
        Gender: patientForm.gender,
        Date_of_Birth: patientForm.dob,
        Blood_Group: patientForm.blood,
        Phone: patientForm.phone.trim(),
        City: patientForm.city.trim(),
      })
      .select("Patient_ID")
      .single();

    if (insertError) {
      setSaving(false);
      setFormError(`Unable to add this patient: ${insertError.message}`);
      try {
        setNextId(await loadNextPatientId());
      } catch {
        setNextId(null);
      }
      return;
    }

    navigate(`/patients/${data.Patient_ID}`);
  };

  const sortBy = (column) => {
    setPage(1);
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

  const bloodOptions = [...bloodCounts.map((row) => row.group)].sort((left, right) => {
    const leftIndex = BLOOD_ORDER.indexOf(left);
    const rightIndex = BLOOD_ORDER.indexOf(right);
    if (leftIndex !== -1 || rightIndex !== -1) {
      return (leftIndex === -1 ? BLOOD_ORDER.length : leftIndex) -
        (rightIndex === -1 ? BLOOD_ORDER.length : rightIndex);
    }
    return left.localeCompare(right, undefined, { sensitivity: "base" });
  });

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, total);

  return (
    <main className="doctors">
      <header className="doctors__header">
        <div>
          <Link className="doctors__back" to="/directory">
            Return to directory
          </Link>
          <p className="doctors__eyebrow">Directory</p>
          <h1>Patients</h1>
          <p className="doctors__intro">
            Every patient in the hospital, with an ID number, city, blood group,
            and a link to their page.
          </p>
          <button type="button" className="patients__add" onClick={openPatientForm}>
            Add patient
          </button>
        </div>
        {(total > 0 || !loading) && !error && (
          <div className="billing__summary">
            <span className="doctors__count">
              {total.toLocaleString()} {total === 1 ? "patient" : "patients"}
            </span>
            <section className="billing__revenue" aria-label="Patients by blood group">
              <p>Blood groups</p>
              {bloodLoading && <p className="billing__revenue-status">Loading blood groups…</p>}
              {bloodError && (
                <p className="billing__revenue-status" role="alert">
                  {bloodError}
                </p>
              )}
              {!bloodLoading && !bloodError && bloodCounts.length === 0 && (
                <p className="billing__revenue-status">No blood groups were found.</p>
              )}
              {!bloodLoading && !bloodError && bloodCounts.length > 0 && (
                <ul>
                  {bloodCounts.map((row) => (
                    <li key={row.group}>
                      <span>{row.group}</span>
                      <strong>{row.patients.toLocaleString()}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </header>

      {formOpen && (
        <section className="doctors__panel patients__form" aria-label="Add a patient">
          <h2>Add a patient</h2>
          <form onSubmit={submitPatient}>
            {nextIdError && (
              <p className="patients__form-error" role="alert">
                {nextIdError}
              </p>
            )}
            {formError && (
              <p className="patients__form-error" role="alert">
                {formError}
              </p>
            )}
            <div className="patients__fields">
              <label>
                Patient ID
                <input value={nextId ?? ""} readOnly required />
              </label>
              <label>
                Patient name
                <input
                  value={patientForm.name}
                  onChange={updatePatientForm("name")}
                  required
                />
              </label>
              <label>
                Gender
                <select
                  value={patientForm.gender}
                  onChange={updatePatientForm("gender")}
                  required
                >
                  <option value="">Select</option>
                  {GENDERS.map((gender) => (
                    <option key={gender} value={gender}>
                      {gender}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Date of birth
                <input
                  type="date"
                  value={patientForm.dob}
                  onChange={updatePatientForm("dob")}
                  required
                />
              </label>
              <label>
                Blood group
                <select
                  value={patientForm.blood}
                  onChange={updatePatientForm("blood")}
                  required
                >
                  <option value="">Select</option>
                  {BLOOD_ORDER.map((group) => (
                    <option key={group} value={group}>
                      {group}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Phone
                <input
                  type="tel"
                  value={patientForm.phone}
                  onChange={updatePatientForm("phone")}
                  required
                />
              </label>
              <label>
                City
                <input
                  value={patientForm.city}
                  onChange={updatePatientForm("city")}
                  required
                />
              </label>
            </div>
            <div className="patients__actions">
              <button type="button" className="patients__cancel" onClick={closePatientForm}>
                Cancel
              </button>
              <button type="submit" className="patients__submit" disabled={nextId == null || saving}>
                {saving ? "Adding patient…" : "Add patient"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="doctors__panel" aria-label="Patient directory">
        <form className="patients__search" role="search" onSubmit={(event) => event.preventDefault()}>
          <label htmlFor="patient-search">Search</label>
          <input
            id="patient-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name or ID"
          />
        </form>
        {search.trim() && (
          <div className="patients__search-results" aria-live="polite">
            {searching && <p className="doctors__status">Searching patients…</p>}
            {searchError && (
              <p className="doctors__error" role="alert">
                {searchError}
              </p>
            )}
            {!searching && !searchError && searchResults.length === 0 && (
              <p className="doctors__status">No patients were found.</p>
            )}
            {!searching && !searchError && searchResults.length > 0 && (
              <div className="doctors__table-wrap">
                <table className="doctors__table">
                  <thead>
                    <tr>
                      <th scope="col">Patient ID</th>
                      <th scope="col">Patient Name</th>
                      <th scope="col">Gender</th>
                      <th scope="col">Date of Birth</th>
                      <th scope="col">City</th>
                    </tr>
                  </thead>
                  <tbody>
                    {searchResults.map((patient) => (
                      <tr key={patient.Patient_ID}>
                        <td>{patient.Patient_ID}</td>
                        <td>
                          <Link className="doctors__page-link" to={`/patients/${patient.Patient_ID}`}>
                            {patient.Patient_Name || "Unnamed patient"}
                          </Link>
                        </td>
                        <td>{patient.Gender || "Not recorded"}</td>
                        <td>{formatDate(patient.Date_of_Birth)}</td>
                        <td>{patient.City || "Not recorded"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        <div className="billing__toolbar">
          <label htmlFor="blood-group-filter">Blood group</label>
          <select
            id="blood-group-filter"
            className={bloodFilter === "all" ? "" : "billing__filter--active"}
            value={bloodFilter}
            onChange={chooseBloodGroup}
          >
            <option value="all">All</option>
            {bloodOptions.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </select>
        </div>
        {loading && <p className="doctors__status">Loading patients…</p>}
        {error && (
          <p className="doctors__error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && patients.length === 0 && (
          <p className="doctors__status">No patients were found.</p>
        )}
        {!loading && !error && patients.length > 0 && (
          <>
            <div className="doctors__table-wrap">
              <table className="doctors__table">
                <thead>
                  <tr>
                    <th scope="col" aria-sort={sortState("name")}>
                      <button
                        type="button"
                        className={`doctors__sort${sortColumn === "name" ? " doctors__sort--active" : ""}`}
                        onClick={() => sortBy("name")}
                      >
                        Patient
                        <span aria-hidden="true">{sortMark("name")}</span>
                      </button>
                    </th>
                    <th scope="col" aria-sort={sortState("id")}>
                      <button
                        type="button"
                        className={`doctors__sort${sortColumn === "id" ? " doctors__sort--active" : ""}`}
                        onClick={() => sortBy("id")}
                      >
                        ID number
                        <span aria-hidden="true">{sortMark("id")}</span>
                      </button>
                    </th>
                    <th scope="col">City</th>
                    <th scope="col">Blood group</th>
                    <th scope="col">Page</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((patient) => (
                    <tr key={patient.Patient_ID}>
                      <td>{patient.Patient_Name || "Unnamed patient"}</td>
                      <td>{patient.Patient_ID}</td>
                      <td>{patient.City || "Not recorded"}</td>
                      <td>{bloodLabel(patient.Blood_Group)}</td>
                      <td>
                        <Link
                          className="doctors__page-link"
                          to={`/patients/${patient.Patient_ID}`}
                        >
                          View page
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="doctors__pager">
              <span>
                {rangeStart.toLocaleString()}–{rangeEnd.toLocaleString()} of{" "}
                {total.toLocaleString()}
              </span>
              <div className="doctors__pager-actions">
                <button
                  type="button"
                  onClick={() => setPage((current) => current - 1)}
                  disabled={page <= 1}
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPage((current) => current + 1)}
                  disabled={page >= pageCount}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

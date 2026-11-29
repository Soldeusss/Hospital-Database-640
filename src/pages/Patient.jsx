import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import "./Doctors.css";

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

function admissionTime(value) {
  if (!value) return 0;
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return 0;
  return new Date(year, month - 1, day).getTime();
}

function byNewestAdmission(left, right) {
  const byDate = admissionTime(right.Admission_Date) - admissionTime(left.Admission_Date);
  if (byDate !== 0) return byDate;
  return (Number(right.Admission_ID) || 0) - (Number(left.Admission_ID) || 0);
}

function patientRecords(rows, patientId, recordType) {
  const seen = new Set();
  const records = [];
  const unnamed =
    recordType === "medication" ? "Unnamed medication" : "Unnamed diagnosis";

  for (const row of rows) {
    if (Number(row.Patient_ID) !== patientId) continue;
    if (String(row.record_type || "").toLowerCase() !== recordType) continue;

    const description = row.description || unnamed;
    const dosage = row.dosage || "";
    const key = `${row.Admission_ID}|${description}|${dosage}`;
    if (seen.has(key)) continue;

    seen.add(key);
    records.push({
      description,
      dosage,
      Admission_ID: row.Admission_ID,
      Admission_Date: row.Admission_Date,
    });
  }

  return records.sort(byNewestAdmission);
}

function doctorsByAdmission(rows, patientId) {
  const seen = new Set();
  const doctors = [];

  for (const row of rows) {
    if (Number(row.Patient_ID) !== patientId || row.Doctor_ID == null) continue;
    const key = `${row.Admission_ID}|${row.Doctor_ID}`;
    if (seen.has(key)) continue;
    seen.add(key);
    doctors.push({
      Doctor_ID: row.Doctor_ID,
      Doctor_Name: row.Doctor_Name,
      Specialization: row.Specialization,
      Admission_ID: row.Admission_ID,
      Admission_Date: row.Admission_Date,
    });
  }

  return doctors.sort(byNewestAdmission);
}

function dateKey(value) {
  return value ? String(value).slice(0, 10) : "unknown";
}

const amountFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

function formatAmount(value) {
  if (value == null || value === "") return "Not recorded";
  return amountFormat.format(value);
}

function paymentLabel(billing) {
  const status = String(billing?.Payment_Status ?? "").trim().toLowerCase();
  if (status === "pending") return "Pending";
  return billing?.Payment_Mode?.trim() || "Not recorded";
}

function treatmentsFor(row) {
  const source = Array.isArray(row.Treatment)
    ? row.Treatment
    : row.Treatment
      ? [row.Treatment]
      : [];
  return source
    .filter((treatment) => treatment?.Treatment_ID != null)
    .map((treatment) => ({
      Treatment_ID: treatment.Treatment_ID,
      Treatment_Type: treatment.Treatment_Type?.trim() || "Not recorded",
      Treatment_Cost: treatment.Treatment_Cost ?? null,
      Medicine_Cost: treatment.Medicine_Cost ?? null,
      Lab_Cost: treatment.Lab_Cost ?? null,
    }))
    .sort((left, right) => Number(left.Treatment_ID) - Number(right.Treatment_ID));
}

function billsByAdmission(rows) {
  const bills = new Map();
  for (const row of rows) {
    if (row.Admission_ID == null) continue;
    const billing = Array.isArray(row.Billing) ? row.Billing[0] : row.Billing;
    bills.set(row.Admission_ID, {
      Admission_ID: row.Admission_ID,
      Admission_Date: row.Admission_Date,
      Total_Bill: billing?.Total_Bill ?? null,
      Payment: paymentLabel(billing),
      Insurance_Cover: billing?.Insurance_Cover ?? null,
      Final_Amount_Payable: billing?.Final_Amount_Payable ?? null,
      treatments: treatmentsFor(row),
    });
  }
  return bills;
}

function buildVisits(doctors, medications, diagnoses, admissions) {
  const visits = new Map();
  const bills = billsByAdmission(admissions);

  function visitFor(item) {
    const key = dateKey(item.Admission_Date);
    if (!visits.has(key)) {
      visits.set(key, {
        key,
        date: item.Admission_Date,
        admissions: new Map(),
        doctors: [],
        diagnoses: [],
        medications: [],
      });
    }
    const visit = visits.get(key);
    if (item.Admission_ID != null && !visit.admissions.has(item.Admission_ID)) {
      const bill = bills.get(item.Admission_ID);
      visit.admissions.set(item.Admission_ID, {
        Admission_ID: item.Admission_ID,
        Total_Bill: bill?.Total_Bill ?? null,
        Payment: bill?.Payment ?? "Not recorded",
        Insurance_Cover: bill?.Insurance_Cover ?? null,
        Final_Amount_Payable: bill?.Final_Amount_Payable ?? null,
        treatments: bill?.treatments ?? [],
      });
    }
    return visit;
  }

  for (const admission of bills.values()) visitFor(admission);
  for (const doctor of doctors) {
    const visit = visitFor(doctor);
    if (!visit.doctors.some((item) => item.Doctor_ID === doctor.Doctor_ID)) {
      visit.doctors.push(doctor);
    }
  }
  for (const diagnosis of diagnoses) visitFor(diagnosis).diagnoses.push(diagnosis);
  for (const medication of medications) visitFor(medication).medications.push(medication);

  return [...visits.values()]
    .map((visit) => ({
      ...visit,
      admissions: [...visit.admissions.values()].sort(
        (left, right) => (Number(right.Admission_ID) || 0) - (Number(left.Admission_ID) || 0),
      ),
    }))
    .sort((left, right) => admissionTime(right.date) - admissionTime(left.date));
}

export default function Patient() {
  const { patientId } = useParams();
  const [patient, setPatient] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [medications, setMedications] = useState([]);
  const [diagnoses, setDiagnoses] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [doctorError, setDoctorError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [billingError, setBillingError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadPatient() {
      setLoading(true);
      const numericId = Number(patientId);
      if (!Number.isInteger(numericId)) {
        if (!cancelled) {
          setPatient(null);
          setDoctors([]);
          setMedications([]);
          setDiagnoses([]);
          setAdmissions([]);
          setDoctorError("");
          setHistoryError("");
          setBillingError("");
          setError("This patient page does not exist.");
          setLoading(false);
        }
        return;
      }

      const [patientResult, doctorResult, historyResult, admissionResult] = await Promise.all([
        supabase
          .from("Patients")
          .select(
            "Patient_ID, Patient_Name, Gender, Date_of_Birth, Blood_Group, Phone, City",
          )
          .eq("Patient_ID", numericId)
          .maybeSingle(),
        supabase
          .from("v_doctor_patients")
          .select(
            "Doctor_ID, Doctor_Name, Specialization, Patient_ID, Admission_ID, Admission_Date",
          )
          .eq("Patient_ID", numericId),
        supabase
          .from("v_patient_treatment_history")
          .select(
            "Patient_ID, Admission_ID, Admission_Date, record_type, description, dosage",
          )
          .eq("Patient_ID", numericId),
        supabase
          .from("Admissions")
          .select(
            "Admission_ID, Admission_Date, Billing(Total_Bill, Insurance_Cover, Final_Amount_Payable, Payment_Mode, Payment_Status), Treatment(Treatment_ID, Treatment_Type, Treatment_Cost, Medicine_Cost, Lab_Cost)",
          )
          .eq("Patient_ID", numericId),
      ]);

      if (cancelled) return;

      if (patientResult.error) {
        setPatient(null);
        setDoctors([]);
        setMedications([]);
        setDiagnoses([]);
        setAdmissions([]);
        setError(`Unable to load this patient: ${patientResult.error.message}`);
        setDoctorError("");
        setHistoryError("");
        setBillingError("");
      } else if (!patientResult.data) {
        setPatient(null);
        setDoctors([]);
        setMedications([]);
        setDiagnoses([]);
        setAdmissions([]);
        setError("This patient page does not exist.");
        setDoctorError("");
        setHistoryError("");
        setBillingError("");
      } else {
        setPatient(patientResult.data);
        setError("");
        if (doctorResult.error) {
          setDoctors([]);
          setDoctorError(`Unable to load doctors: ${doctorResult.error.message}`);
        } else {
          setDoctors(doctorsByAdmission(doctorResult.data ?? [], numericId));
          setDoctorError("");
        }
        if (historyResult.error) {
          setMedications([]);
          setDiagnoses([]);
          setHistoryError(
            `Unable to load treatment history: ${historyResult.error.message}`,
          );
        } else {
          const history = historyResult.data ?? [];
          setMedications(patientRecords(history, numericId, "medication"));
          setDiagnoses(patientRecords(history, numericId, "diagnosis"));
          setHistoryError("");
        }
        if (admissionResult.error) {
          setAdmissions([]);
          setBillingError(`Unable to load billing: ${admissionResult.error.message}`);
        } else {
          setAdmissions(admissionResult.data ?? []);
          setBillingError("");
        }
      }
      setLoading(false);
    }

    loadPatient();
    return () => {
      cancelled = true;
    };
  }, [patientId]);

  const city = patient?.City || "Not recorded";
  const visits = useMemo(
    () => buildVisits(doctors, medications, diagnoses, admissions),
    [admissions, diagnoses, doctors, medications],
  );

  return (
    <main className="doctors">
      <header className="doctors__header">
        <div>
          <Link className="doctors__back" to="/patients">
            Return to patients
          </Link>
          <p className="doctors__eyebrow">Patients</p>
          <h1>{loading ? "Patient" : patient?.Patient_Name || "Patient"}</h1>
          {!loading && patient && (
            <p className="doctors__intro">
              ID {patient.Patient_ID}
              {patient.City ? ` · ${patient.City}` : ""}
            </p>
          )}
        </div>
      </header>

      <section className="doctors__panel doctors__profile" aria-label="Patient information">
        {loading && <p className="doctors__status">Loading patient…</p>}
        {error && (
          <p className="doctors__error" role="alert">
            {error}
          </p>
        )}
        {!loading && patient && (
          <dl className="doctors__details">
            <div>
              <dt>Name</dt>
              <dd>{patient.Patient_Name || "Unnamed patient"}</dd>
            </div>
            <div>
              <dt>ID number</dt>
              <dd>{patient.Patient_ID}</dd>
            </div>
            <div>
              <dt>Gender</dt>
              <dd>{patient.Gender || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Date of birth</dt>
              <dd>{formatDate(patient.Date_of_Birth)}</dd>
            </div>
            <div>
              <dt>Blood group</dt>
              <dd>{patient.Blood_Group || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{patient.Phone || "Not recorded"}</dd>
            </div>
            <div>
              <dt>City</dt>
              <dd>{city}</dd>
            </div>
          </dl>
        )}
      </section>

      {!loading && patient && (
        <section className="visits" aria-label="Admissions by date">
          {doctorError && (
            <p className="doctors__error" role="alert">
              {doctorError}
            </p>
          )}
          {historyError && (
            <p className="doctors__error" role="alert">
              {historyError}
            </p>
          )}
          {billingError && (
            <p className="doctors__error" role="alert">
              {billingError}
            </p>
          )}
          {!doctorError && !historyError && !billingError && visits.length === 0 && (
            <p className="visits__empty">No admissions were found.</p>
          )}
          {visits.map((visit) => (
            <article className="visits__card" key={visit.key}>
              <h2>{visit.date ? formatDate(visit.date) : "Date not recorded"}</h2>
              {visit.admissions.length > 0 && (
                <div className="visits__bills">
                  {visit.admissions.map((admission) => (
                    <div className="visits__admission" key={admission.Admission_ID}>
                      <dl className="visits__bill">
                        <div>
                          <dt>Admission ID</dt>
                          <dd>{admission.Admission_ID}</dd>
                        </div>
                        <div>
                          <dt>Billing cost</dt>
                          <dd>{formatAmount(admission.Total_Bill)}</dd>
                        </div>
                        <div>
                          <dt>Payment</dt>
                          <dd>{admission.Payment}</dd>
                        </div>
                        <div>
                          <dt>Insurance cover</dt>
                          <dd>{formatAmount(admission.Insurance_Cover)}</dd>
                        </div>
                        <div>
                          <dt>Amount payable</dt>
                          <dd>{formatAmount(admission.Final_Amount_Payable)}</dd>
                        </div>
                      </dl>
                      {admission.treatments.length === 0 ? (
                        <p className="visits__treatment-empty">No treatment was recorded.</p>
                      ) : (
                        admission.treatments.map((treatment) => (
                          <dl className="visits__bill" key={treatment.Treatment_ID}>
                            <div>
                              <dt>Treatment ID</dt>
                              <dd>{treatment.Treatment_ID}</dd>
                            </div>
                            <div>
                              <dt>Treatment type</dt>
                              <dd>{treatment.Treatment_Type}</dd>
                            </div>
                            <div>
                              <dt>Treatment cost</dt>
                              <dd>{formatAmount(treatment.Treatment_Cost)}</dd>
                            </div>
                            <div>
                              <dt>Medicine cost</dt>
                              <dd>{formatAmount(treatment.Medicine_Cost)}</dd>
                            </div>
                            <div>
                              <dt>Lab cost</dt>
                              <dd>{formatAmount(treatment.Lab_Cost)}</dd>
                            </div>
                          </dl>
                        ))
                      )}
                    </div>
                  ))}
                </div>
              )}
              {visit.doctors.length > 0 && (
                <div className="visits__group">
                  <h3>{visit.doctors.length === 1 ? "Doctor" : "Doctors"}</h3>
                  <ul>
                    {visit.doctors.map((doctor) => (
                      <li key={doctor.Doctor_ID}>
                        <Link to={`/doctors/${doctor.Doctor_ID}`}>
                          {doctor.Doctor_Name || "Unnamed doctor"}
                        </Link>
                        {doctor.Specialization ? <span>{doctor.Specialization}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {visit.diagnoses.length > 0 && (
                <div className="visits__group">
                  <h3>{visit.diagnoses.length === 1 ? "Diagnosis" : "Diagnoses"}</h3>
                  <ul>
                    {visit.diagnoses.map((diagnosis) => (
                      <li key={`${diagnosis.Admission_ID}|${diagnosis.description}`}>
                        <span className="doctors__record-name">{diagnosis.description}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {visit.medications.length > 0 && (
                <div className="visits__group">
                  <h3>
                    {visit.medications.length === 1 ? "Medication" : "Medications"}
                  </h3>
                  <ul>
                    {visit.medications.map((medication) => (
                      <li
                        key={`${medication.Admission_ID}|${medication.description}|${medication.dosage}`}
                      >
                        <span className="doctors__record-name">{medication.description}</span>
                        {medication.dosage ? <span>{medication.dosage}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

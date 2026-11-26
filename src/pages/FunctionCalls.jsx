import { useEffect, useMemo, useState } from "react";
import DataTable from "react-data-table-component";
import dbSchema from "../data/schema.json";
import { supabase } from "../lib/supabase.js";
import { PatientDisplayTable } from "../components/patientDisplayTable.jsx";
import {
  addPatient,
  searchPatients,
  searchPatientsFull,
  getPatientAdmissions,
  getAdmissionsByDate,
  getAdmittedPatientsByDoctor,
  getAllDoctorPatientCount,
  getPatientTreatmentHistory,
} from "../lib/dbFunctions.js";
import "./DbBrowser.css";

export default function FunctionCalls() {
  const [searchResults, setSearchResults] = useState([]);
  const [patientFullResults, setPatientFullResults] = useState([]);
  const [patientAdmissions, setPatientAdmissions] = useState([]);
  const [admissionsByDate, setAdmissionsByDate] = useState([]);
  const [doctorPatients, setDoctorPatients] = useState([]);
  const [doctorPatientCount, setDoctorPatientCount] = useState([]);
  const [patientTreatmentHistory, setPatientTreatmentHistory] = useState([]);

  return (
    <main className="db-browser">
      <header className="db-browser__header">
        <div>
          <p className="db-browser__eyebrow">Data workspace</p>
          <h1>Function Calls</h1>
          <p className="db-browser__intro">
            Admin control pannel panel for the database.
          </p>
        </div>
        <div className="db-browser__badge">
          <span className="db-browser__badge-dot" />
          Database Online
        </div>
      </header>

      {/** Add a new patient to the database */}
      <div className="add-patient-component">
        <button
          className="toggle-form-button"
          onClick={() => {
            const form = document.querySelector(".add-patient-form");
            if (form) {
              form.style.display =
                form.style.display === "none" ? "block" : "none";
            }
          }}
        >
          Add Patient
        </button>
        <div className="add-patient-form" style={{ display: "none" }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            {dbSchema.map((table) => {
              if (table.name === "Patients") {
                return table.columns.map((column) => (
                  //Date of birth should be a calendar selector
                  <div key={column.name}>
                    <label htmlFor={column.name}>{column.name}</label>
                    <input
                      type={column.name === "Date_of_Birth" ? "date" : "text"}
                      id={column.name}
                      name={column.name}
                    />
                  </div>
                ));
              }
              return null;
            })}
            <button
              type="submit"
              onClick={() => {
                // Get the values from the form inputs
                const formData = new FormData(document.querySelector("form"));
                const formValues = Object.fromEntries(formData.entries());
                console.log("Form values:", formValues);
                addPatient(
                  formValues.Patient_Name,
                  formValues.Gender,
                  formValues.Date_of_Birth,
                  formValues.Blood_Group,
                  formValues.Phone,
                  formValues.City,
                );
              }}
            >
              Submit New Patient
            </button>
          </form>
        </div>
      </div>

      {/** Search for patients in the database */}
      <div className="search-patients-component">
        <button
          className="toggle-search-patients-button"
          onClick={() => {
            const form = document.querySelector(".search-patients-form");
            if (form) {
              form.style.display =
                form.style.display === "none" ? "block" : "none";
            }
          }}
        >
          Search Patients
        </button>
        <div className="search-patients-form" style={{ display: "none" }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <input
              type="text"
              name="patient-search"
              placeholder="Patient Name or ID"
            />
            <button
              type="submit"
              onClick={async () => {
                // Save the search results in state to display them in a table
                const results = await searchPatients(
                  document.querySelector("input[name='patient-search']").value,
                );
                setSearchResults(results);
              }}
            >
              Submit Search
            </button>
          </form>
          <PatientDisplayTable
            sourceTable={searchResults}
            layoutArray={[
              "Patient_ID",
              "Patient_Name",
              "Gender",
              "Date_of_Birth",
              "City",
            ]}
          />
        </div>
      </div>

      {/** Search for a patient's full info by ID */}
      <div className="search-patient-full-component">
        <button
          className="toggle-search-patient-full-button"
          onClick={() => {
            const form = document.querySelector(".search-patient-full-form");
            if (form) {
              form.style.display =
                form.style.display === "none" ? "block" : "none";
            }
          }}
        >
          Search Patient Full Info
        </button>
        <div className="search-patient-full-form" style={{ display: "none" }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <input
              type="number"
              name="patient-search-full"
              placeholder="Patient ID"
            />
            <button
              type="submit"
              onClick={async () => {
                // Save the search results in state to display them in a table
                const results = await searchPatientsFull(
                  document.querySelector("input[name='patient-search-full']")
                    .value,
                );
                setPatientFullResults(results);
              }}
            >
              Submit Search
            </button>
          </form>
          <PatientDisplayTable
            sourceTable={patientFullResults}
            layoutArray={[
              "Patient_ID",
              "Patient_Name",
              "Gender",
              "Date_of_Birth",
              "Blood_Group",
              "Phone",
              "City",
            ]}
          />
        </div>
      </div>

      {/** View patient admissions or visits */}
      <div className="view-patient-admissions-component">
        <button
          className="toggle-view-patient-admissions-button"
          onClick={() => {
            const form = document.querySelector(
              ".view-patient-admissions-form",
            );
            if (form) {
              form.style.display =
                form.style.display === "none" ? "block" : "none";
            }
          }}
        >
          View Patient Admissions
        </button>
        <div
          className="view-patient-admissions-form"
          style={{ display: "none" }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <input
              type="number"
              name="patient-view-admissions"
              placeholder="Patient ID"
            />
            <button
              type="submit"
              onClick={async () => {
                const patientId = document.querySelector(
                  'input[name="patient-view-admissions"]',
                ).value;
                const admissions = await getPatientAdmissions(patientId);
                setPatientAdmissions(admissions);
              }}
            >
              Submit Search
            </button>
          </form>

          <PatientDisplayTable
            sourceTable={patientAdmissions}
            layoutArray={[
              "Patient_ID",
              "Patient_Name",
              "Gender",
              "Date_of_Birth",
              "Blood_Group",
              "Phone",
              "City",
              "Admission_Date",
              "Room_Type",
              "Discharge_Date",
            ]}
            compositeKey="Admission_Date + Patient_ID"
          />
        </div>
      </div>

      {/** View admissions by date */}
      <div className="view-admissions-by-date-component">
        <button
          className="toggle-view-admissions-by-date-button"
          onClick={() => {
            const form = document.querySelector(
              ".view-admissions-by-date-form",
            );
            if (form) {
              form.style.display =
                form.style.display === "none" ? "block" : "none";
            }
          }}
        >
          View Admissions by Date
        </button>
        <div
          className="view-admissions-by-date-form"
          style={{ display: "none" }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <input
              type="date"
              name="admissions-by-date"
              placeholder="Select Date"
            />
            <button
              type="submit"
              onClick={async () => {
                const date = document.querySelector(
                  'input[name="admissions-by-date"]',
                ).value;
                const admissions = await getAdmissionsByDate(date);
                setAdmissionsByDate(admissions);
              }}
            >
              Submit Search
            </button>
          </form>

          <PatientDisplayTable
            sourceTable={admissionsByDate}
            layoutArray={[
              "Admission_ID",
              "Patient_ID",
              "Doctor_ID",
              "Admission_Date",
              "Room_Type",
              "Discharge_Date",
            ]}
          />
        </div>
      </div>

      {/** View a doctor's admitted patients */}
      <div className="view-doctor-patients-component">
        <button
          className="toggle-view-doctor-patients-button"
          onClick={() => {
            const form = document.querySelector(".view-doctor-patients-form");
            if (form) {
              form.style.display =
                form.style.display === "none" ? "block" : "none";
            }
          }}
        >
          View Doctor's Admitted Patients
        </button>
        <div className="view-doctor-patients-form" style={{ display: "none" }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <input
              type="number"
              name="doctor-view-patients"
              placeholder="Doctor ID"
            />
            <button
              type="submit"
              onClick={async () => {
                const doctorId = document.querySelector(
                  'input[name="doctor-view-patients"]',
                ).value;
                const patients = await getAdmittedPatientsByDoctor(doctorId);
                setDoctorPatients(patients);
              }}
            >
              Submit Search
            </button>
          </form>

          <PatientDisplayTable
            sourceTable={doctorPatients}
            layoutArray={[
              "Doctor_ID",
              "Doctor_Name",
              "Specialization",
              "Patient_ID",
              "Patient_Name",
              "Admission_ID",
              "Admission_Date",
              "Room_Type",
            ]}
            compositeKey="Doctor_ID + Admission_ID"
          />
        </div>
      </div>

      {/** View the patient count of each doctor */}
      <div className="view-doctor-patient-count-component">
        <button
          className="toggle-view-doctor-patient-count-button"
          onClick={() => {
            const form = document.querySelector(
              ".view-doctor-patient-count-form",
            );
            if (form) {
              form.style.display =
                form.style.display === "none" ? "block" : "none";
            }
          }}
        >
          View Doctor Patient Count
        </button>
        <div
          className="view-doctor-patient-count-form"
          style={{ display: "none" }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <button
              type="submit"
              onClick={async () => {
                setDoctorPatientCount(await getAllDoctorPatientCount());
              }}
            >
              Get Doctor Patient Count
            </button>
          </form>
          <PatientDisplayTable
            sourceTable={doctorPatientCount}
            layoutArray={["Doctor_ID", "Doctor_Name", "admission_count"]}
            compositeKey="Doctor_ID + Doctor_Name"
          />
        </div>
      </div>

      {/** View a patient's treatment history */}
      <div className="view-patient-treatment-history-component">
        <button
          className="toggle-view-patient-treatment-history-button"
          onClick={() => {
            const form = document.querySelector(
              ".view-patient-treatment-history-form",
            );
            if (form) {
              form.style.display =
                form.style.display === "none" ? "block" : "none";
            }
          }}
        >
          View Patient Treatment History
        </button>
        <div
          className="view-patient-treatment-history-form"
          style={{ display: "none" }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <input
              type="number"
              name="patient-treatment-history"
              placeholder="Patient ID"
            />
            <button
              type="submit"
              onClick={async () => {
                const patientId = document.querySelector(
                  'input[name="patient-treatment-history"]',
                ).value;
                const history = await getPatientTreatmentHistory(patientId);
                setPatientTreatmentHistory(history);
              }}
            >
              Submit Search
            </button>
          </form>

          <PatientDisplayTable
            sourceTable={patientTreatmentHistory}
            layoutArray={[
              "Patient_ID",
              "Patient_Name",
              "Admission_ID",
              "Admission_Date",
              "record_type",
              "description",
              "dosage",
              "record_date",
            ]}
            compositeKey="Admission_ID + record_type"
          />
        </div>
      </div>

      {/** Queries 8.9 - 8.15 */}
    </main>
  );
}

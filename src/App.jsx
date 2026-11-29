import Home from "./pages/Home.jsx";
import FunctionCalls from "./pages/FunctionCalls.jsx";
import React from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import DbBrowser from "./pages/DbBrowser.jsx";
import Directory from "./pages/Directory.jsx";
import Doctors from "./pages/Doctors.jsx";
import Doctor from "./pages/Doctor.jsx";
import Patients from "./pages/Patients.jsx";
import Patient from "./pages/Patient.jsx";
import Billing from "./pages/Billing.jsx";
import Medications from "./pages/Medications.jsx";
import Departments from "./pages/Departments.jsx";
import Department from "./pages/Department.jsx";
import Diagnoses from "./pages/Diagnoses.jsx";

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/directory" element={<Directory />} />
        <Route path="/doctors" element={<Doctors />} />
        <Route path="/doctors/:doctorId" element={<Doctor />} />
        <Route path="/patients" element={<Patients />} />
        <Route path="/patients/:patientId" element={<Patient />} />
        <Route path="/billing" element={<Billing />} />
        <Route path="/medications" element={<Medications />} />
        <Route path="/departments" element={<Departments />} />
        <Route path="/departments/:departmentId" element={<Department />} />
        <Route path="/diagnoses" element={<Diagnoses />} />
        <Route path="/browser" element={<DbBrowser />} />
        <Route path="/admin" element={<FunctionCalls />} />
      </Routes>
    </Router>
  );
}

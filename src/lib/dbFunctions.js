import { supabase } from "./supabase.js";

export async function addPatient(
  Patient_Name,
  Gender,
  Date_of_Birth,
  Blood_Group,
  Phone,
  City,
) {
  console.log("Adding patient:", {
    Patient_Name,
    Gender,
    Date_of_Birth,
    Blood_Group,
    Phone,
    City,
  });
  Date_of_Birth = new Date(Date_of_Birth); // Convert to Date object
  const { data, error } = await supabase
    .from("Patients")
    .insert({
      Patient_Name: Patient_Name,
      Gender: Gender,
      Date_of_Birth: Date_of_Birth, // e.g. '1990-04-23'
      Blood_Group: Blood_Group,
      Phone: Phone,
      City: City,
    })
    .select();

  if (error) {
    console.error(error);
  } else {
    console.log(data);
  }
}

export async function searchPatients(searchTerm) {
  let query = supabase
    .from("Patients")
    .select("Patient_ID, Patient_Name, Gender, Date_of_Birth, City")
    .order("Patient_Name", { ascending: true })
    .limit(5);

  const term = searchTerm?.trim();
  if (term) {
    const safeTerm = term.replace(/,/g, "");
    // Only use ilike on text columns
    let filters = `Patient_Name.ilike.%${safeTerm}%`;

    // If the input is a valid number, match Patient_ID with .eq()
    if (!isNaN(Number(safeTerm))) {
      filters += `,Patient_ID.eq.${Number(safeTerm)}`;
    }

    query = query.or(filters);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Search error:", error);
    return [];
  }

  return data;
}

export async function searchPatientsFull(patientId) {
  const { data, error } = await supabase
    .from("Patients")
    .select(
      "Patient_ID, Patient_Name, Gender, Date_of_Birth, Blood_Group, Phone, City",
    )
    .eq("Patient_ID", patientId);

  if (error) {
    console.error("Error fetching patient:", error);
    return null;
  }

  return data; // Returns the patient object, or null if no match exists
}

export async function getPatientAdmissions(patientId) {
  const { data, error } = await supabase
    .from("v_patient_admissions")
    .select("*")
    .eq("Patient_ID", patientId)
    .order("Admission_Date", { ascending: false })
    .limit(10);

  if (error) {
    console.error("Error fetching patient admissions:", error);
    return [];
  }

  return data;
}

export async function getAdmissionsByDate(dateStr) {
  const nextDateObj = new Date(`${dateStr}T00:00:00Z`);
  nextDateObj.setUTCDate(nextDateObj.getUTCDate() + 1);
  const nextDate = nextDateObj.toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("Admissions")
    .select(
      "Admission_ID, Patient_ID, Doctor_ID, Admission_Date, Room_Type, Discharge_Date",
    )
    .gte("Admission_Date", `${dateStr}T00:00:00`)
    .lt("Admission_Date", `${nextDate}T00:00:00`)
    .order("Admission_Date", { ascending: true });

  if (error) {
    console.error("Error fetching admissions:", error);
    return [];
  }

  return data;
}

export async function getAdmittedPatientsByDoctor(doctorId) {
  const { data, error } = await supabase
    .from("v_doctor_patients")
    .select("*")
    .eq("Doctor_ID", doctorId)
    .order("Admission_Date", { ascending: false })
    .limit(300);

  if (error) {
    console.error("Error fetching doctor patients:", error);
    return [];
  }

  return data; // Always an array ready for .map()
}

export async function getAllDoctorPatientCount() {
  const { data, error } = await supabase
    .from("Doctors")
    .select("Doctor_ID, Doctor_Name, Admissions(count)");

  if (error) {
    console.error("Error fetching doctor admission counts:", error);
    return [];
  }

  // Change admission_count to be a single number instead of an array of objects
  let formattedData = data
    .map((doc) => ({
      Doctor_ID: doc.Doctor_ID,
      Doctor_Name: doc.Doctor_Name,
      admission_count: doc.Admissions?.[0]?.count ?? 0,
    }))
    .sort((a, b) => b.admission_count - a.admission_count);

  return formattedData;
}

export async function getPatientTreatmentHistory(patientId) {
  let targetPatientId = patientId;

  // If no ID was supplied, look up MIN("Patient_ID") as shown in the SQL query
  if (
    targetPatientId === undefined ||
    targetPatientId === null ||
    targetPatientId === ""
  ) {
    const { data: minRow, error: minError } = await supabase
      .from("v_patient_treatment_history")
      .select("Patient_ID")
      .order("Patient_ID", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (minError || !minRow) {
      console.error("Error finding minimum Patient_ID:", minError);
      return [];
    }

    targetPatientId = minRow.Patient_ID;
  }

  const { data, error } = await supabase
    .from("v_patient_treatment_history")
    .select(
      "Patient_ID, Patient_Name, Admission_ID, Admission_Date, record_type, description, dosage, record_date",
    )
    .eq("Patient_ID", targetPatientId)
    .order("Admission_Date", { ascending: false })
    .order("record_date", { ascending: false, nullsFirst: false });

  if (error) {
    console.error("Error fetching patient treatment history:", error);
    return [];
  }

  return data; // Always an array ready for .map()
}

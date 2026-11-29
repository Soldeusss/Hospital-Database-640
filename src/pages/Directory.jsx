import { Link } from "react-router-dom";
import savedSchema from "../data/schema.json";
import "./Directory.css";

const categories = Array.isArray(savedSchema) ? savedSchema : [];

function categoryPath(name) {
  if (name === "Doctors") return "/doctors";
  if (name === "Patients") return "/patients";
  if (name === "Billing") return "/billing";
  if (name === "Medications") return "/medications";
  if (name === "Departments") return "/departments";
  if (name === "Diagnoses") return "/diagnoses";
  return `/browser?table=${encodeURIComponent(name)}`;
}

export default function Directory() {
  return (
    <main className="directory">
      <header className="directory__header">
        <div>
          <Link className="directory__home" to="/">
            Return to homepage
          </Link>
          <p className="directory__eyebrow">Hospital records</p>
          <h1>Directory</h1>
          <p className="directory__intro">
            Choose a category to open its records.
          </p>
        </div>
      </header>

      <ul className="directory__grid">
        {categories.map((category) => (
          <li key={category.name}>
            <Link
              className="directory__card"
              to={categoryPath(category.name)}
            >
              <h2>{category.name}</h2>
              <p>{category.purpose}</p>
              <span>View records</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

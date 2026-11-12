import Home from "./pages/Home.jsx";
import React from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import DbBrowser from "./pages/DbBrowser.jsx";

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/browser" element={<DbBrowser />} />
      </Routes>
    </Router>
  );
}

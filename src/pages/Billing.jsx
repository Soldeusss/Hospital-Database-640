import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import "./Doctors.css";

const PAGE_SIZE = 50;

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

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

async function loadPaidRevenue(shouldContinue = () => true) {
  const pageSize = 1000;
  const { count, error: countError } = await supabase
    .from("Billing")
    .select("Admission_ID", { count: "exact", head: true })
    .eq("Payment_Status", "Paid");

  if (countError) throw countError;
  if (!shouldContinue()) return [];

  const paidCount = count ?? 0;
  const groups = new Map();
  const ranges = [];
  for (let from = 0; from < paidCount; from += pageSize) ranges.push(from);

  const waveSize = 8;
  for (let index = 0; index < ranges.length; index += waveSize) {
    if (!shouldContinue()) return [];
    const wave = ranges.slice(index, index + waveSize);
    const pages = await Promise.all(
      wave.map(async (from) => {
        const { data, error } = await supabase
          .from("Billing")
          .select("Payment_Mode, Final_Amount_Payable")
          .eq("Payment_Status", "Paid")
          .order("Admission_ID", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        return data ?? [];
      }),
    );

    for (const rows of pages) {
      for (const row of rows) {
        const mode = row.Payment_Mode?.trim() || "Not recorded";
        groups.set(mode, (groups.get(mode) ?? 0) + (Number(row.Final_Amount_Payable) || 0));
      }
    }
  }

  return [...groups.entries()]
    .map(([mode, total]) => ({ mode, total: roundMoney(total) }))
    .sort((left, right) => right.total - left.total);
}

export default function Billing() {
  const [bills, setBills] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sortColumn, setSortColumn] = useState("admission");
  const [sortAscending, setSortAscending] = useState(true);
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [revenue, setRevenue] = useState([]);
  const [revenueLoading, setRevenueLoading] = useState(true);
  const [revenueError, setRevenueError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadBills() {
      setLoading(true);
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      let query = supabase
        .from("Admissions")
        .select(
          "Admission_ID, Patients(Patient_ID, Patient_Name), Billing!inner(Admission_ID, Total_Bill, Payment_Mode, Payment_Status)",
          { count: "exact" },
        );

      if (paymentFilter === "pending") {
        query = query.eq("Billing.Payment_Status", "Pending");
      } else if (paymentFilter !== "all") {
        query = query
          .eq("Billing.Payment_Status", "Paid")
          .eq("Billing.Payment_Mode", paymentFilter);
      }

      if (sortColumn === "patient") {
        query = query
          .order("Patients(Patient_Name)", { ascending: sortAscending })
          .order("Admission_ID", { ascending: true });
      } else {
        query = query.order("Admission_ID", { ascending: sortAscending });
      }

      const { data, count, error: queryError } = await query.range(from, to);

      if (cancelled) return;

      if (queryError) {
        setError(`Unable to load billing: ${queryError.message}`);
        setBills([]);
        setTotal(0);
      } else {
        setError("");
        setBills(data ?? []);
        setTotal(count ?? 0);
      }
      setLoading(false);
    }

    loadBills();
    return () => {
      cancelled = true;
    };
  }, [page, paymentFilter, sortAscending, sortColumn]);

  useEffect(() => {
    let cancelled = false;

    async function loadRevenue() {
      setRevenueLoading(true);
      try {
        const rows = await loadPaidRevenue(() => !cancelled);
        if (cancelled) return;
        setRevenue(rows);
        setRevenueError("");
      } catch (revenueFailure) {
        if (cancelled) return;
        setRevenue([]);
        setRevenueError(
          `Unable to load paid revenue: ${revenueFailure.message || "Unknown error"}`,
        );
      }
      if (!cancelled) setRevenueLoading(false);
    }

    loadRevenue();
    return () => {
      cancelled = true;
    };
  }, []);

  const choosePayment = (event) => {
    setPaymentFilter(event.target.value);
    setPage(1);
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
          <h1>Billing</h1>
          <p className="doctors__intro">
            Every bill connected to its admission and the patient on that
            admission.
          </p>
        </div>
        {(total > 0 || !loading) && !error && (
          <div className="billing__summary">
            <span className="doctors__count">
              {total.toLocaleString()} {total === 1 ? "bill" : "bills"}
            </span>
            <section className="billing__revenue" aria-label="Paid revenue by payment mode">
              <p>Paid revenue</p>
              {revenueLoading && <p className="billing__revenue-status">Loading paid revenue…</p>}
              {revenueError && (
                <p className="billing__revenue-status" role="alert">
                  {revenueError}
                </p>
              )}
              {!revenueLoading && !revenueError && revenue.length === 0 && (
                <p className="billing__revenue-status">No paid bills were found.</p>
              )}
              {!revenueLoading && !revenueError && revenue.length > 0 && (
                <ul>
                  {revenue.map((row) => (
                    <li key={row.mode}>
                      <span>{row.mode}</span>
                      <strong>{formatAmount(row.total)}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </header>

      <section className="doctors__panel" aria-label="Billing records">
        <div className="billing__toolbar">
          <label htmlFor="payment-filter">Payment</label>
          <select
            id="payment-filter"
            className={paymentFilter === "all" ? "" : "billing__filter--active"}
            value={paymentFilter}
            onChange={choosePayment}
          >
            <option value="all">All</option>
            <option value="Cash">Cash</option>
            <option value="Card">Card</option>
            <option value="EMI">EMI</option>
            <option value="pending">Pending</option>
          </select>
        </div>
        {loading && <p className="doctors__status">Loading bills…</p>}
        {error && (
          <p className="doctors__error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && bills.length === 0 && (
          <p className="doctors__status">No bills were found.</p>
        )}
        {!loading && !error && bills.length > 0 && (
          <>
            <div className="doctors__table-wrap">
              <table className="doctors__table">
                <thead>
                  <tr>
                    <th scope="col" aria-sort={sortState("admission")}>
                      <button
                        type="button"
                        className={`doctors__sort${sortColumn === "admission" ? " doctors__sort--active" : ""}`}
                        onClick={() => sortBy("admission")}
                      >
                        Admission ID
                        <span aria-hidden="true">{sortMark("admission")}</span>
                      </button>
                    </th>
                    <th scope="col" aria-sort={sortState("patient")}>
                      <button
                        type="button"
                        className={`doctors__sort${sortColumn === "patient" ? " doctors__sort--active" : ""}`}
                        onClick={() => sortBy("patient")}
                      >
                        Patient
                        <span aria-hidden="true">{sortMark("patient")}</span>
                      </button>
                    </th>
                    <th scope="col">Billing amount</th>
                    <th scope="col">Payment</th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map((bill) => {
                    const billing = Array.isArray(bill.Billing) ? bill.Billing[0] : bill.Billing;
                    const patient = bill.Patients;
                    const patientId = patient?.Patient_ID;
                    const patientName = patient?.Patient_Name || "Unknown patient";

                    return (
                      <tr key={bill.Admission_ID}>
                        <td>{bill.Admission_ID}</td>
                        <td>
                          {patientId ? (
                            <Link
                              className="doctors__page-link"
                              to={`/patients/${patientId}`}
                            >
                              {patientName}
                            </Link>
                          ) : (
                            patientName
                          )}
                        </td>
                        <td>{formatAmount(billing?.Total_Bill)}</td>
                        <td>{paymentLabel(billing)}</td>
                      </tr>
                    );
                  })}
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

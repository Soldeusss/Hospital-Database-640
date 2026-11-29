import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import DataTable from "react-data-table-component";
import savedSchema from "../data/schema.json";
import { supabase } from "../lib/supabase.js";
import "./DbBrowser.css";

function tableInSchema(schema, tableName) {
  return schema.some((table) => table.name === tableName) ? tableName : "";
}

export default function DbBrowser() {
  const [searchParams] = useSearchParams();
  const tableFromUrl = searchParams.get("table") ?? "";
  const [schema] = useState(() => (Array.isArray(savedSchema) ? savedSchema : []));
  const [selectedTable, setSelectedTable] = useState(
    () => tableInSchema(schema, tableFromUrl) || schema[0]?.name || "",
  );
  const [dbData, setDbData] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRows, setTotalRows] = useState(0);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [sortColumn, setSortColumn] = useState("");
  const [sortDirection, setSortDirection] = useState("asc");
  const [error, setError] = useState("");

  useEffect(() => {
    const nextTable = tableInSchema(schema, tableFromUrl);
    if (!nextTable) return;
    setSelectedTable((current) => (current === nextTable ? current : nextTable));
    setPage(1);
    setSortColumn("");
    setSortDirection("asc");
  }, [schema, tableFromUrl]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedSearch(search.trim());
      setPage(1);
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!selectedTable) return undefined;

    let cancelled = false;
    const tableSchema = schema.find((table) => table.name === selectedTable);
    const primaryKey = tableSchema?.primaryKey?.[0];
    const validColumnNames = new Set(
      (tableSchema?.columns ?? []).map((column) => column.name),
    );
    const searchableColumns = (tableSchema?.columns ?? [])
      .filter((column) => ["text", "varchar"].includes(column.type))
      .map((column) => column.name);
    const numericColumns = (tableSchema?.columns ?? [])
      .filter((column) =>
        ["bigint", "integer", "numeric", "double precision", "real"].includes(
          column.type,
        ),
      )
      .map((column) => column.name);

    async function loadTable() {
      setLoading(true);
      try {
        let query = supabase
          .from(selectedTable)
          .select("*", { count: "estimated" })
          .range((page - 1) * pageSize, page * pageSize - 1);

        const orderColumn = validColumnNames.has(sortColumn)
          ? sortColumn
          : primaryKey;
        if (orderColumn) {
          query = query.order(orderColumn, {
            ascending: sortDirection === "asc",
          });
        }

        if (appliedSearch) {
          const safeSearch = appliedSearch.replace(/[^\w\s.-]/g, " ");
          const searchClauses = searchableColumns.map(
            (column) => `${column}.ilike.*${safeSearch}*`,
          );

          if (/^-?\d+(\.\d+)?$/.test(appliedSearch)) {
            searchClauses.push(
              ...numericColumns.map(
                (column) => `${column}.eq.${appliedSearch}`,
              ),
            );
          }

          if (searchClauses.length > 0) {
            query = query.or(searchClauses.join(","));
          }
        }

        const { data, count, error: queryError } = await query;
        if (queryError) throw queryError;

        if (!cancelled) {
          setError("");
          setDbData(data ?? []);
          setTotalRows(count ?? 0);
          setLoading(false);
        }
      } catch (queryError) {
        if (!cancelled) {
          setError(`Unable to load ${selectedTable}: ${queryError.message}`);
          setDbData([]);
          setTotalRows(0);
          setLoading(false);
        }
      }
    }

    loadTable();
    return () => {
      cancelled = true;
    };
  }, [
    appliedSearch,
    page,
    pageSize,
    schema,
    selectedTable,
    sortColumn,
    sortDirection,
  ]);

  const handleTableChange = (event) => {
    const tableName = event.target.value;
    setSelectedTable(tableName);
    setPage(1);
    setDbData([]);
    setSortColumn("");
    setSortDirection("asc");
  };

  const handleRowsPerPageChange = (newPageSize) => {
    setPageSize(newPageSize);
    setPage(1);
  };

  const handleSort = (column, direction) => {
    const columnName = column.id ?? column.name;
    if (!selectedTableSchema?.columns.some((item) => item.name === columnName))
      return;

    setSortColumn(columnName);
    setSortDirection(direction);
    setPage(1);
  };

  const selectedTableSchema = schema.find(
    (table) => table.name === selectedTable,
  );
  const columns = useMemo(
    () =>
      (selectedTableSchema?.columns ?? []).map((column) => ({
        id: column.name,
        name: column.name,
        selector: (row) => row[column.name],
        sortable: true,
        wrap: true,
      })),
    [selectedTableSchema],
  );

  const tableStyles = {
    table: {
      style: {
        backgroundColor: "transparent",
      },
    },
    headRow: {
      style: {
        minHeight: "52px",
        backgroundColor: "#f0f6f3",
        borderBottom: "1px solid #dce8e2",
        color: "#315148",
        fontSize: "0.72rem",
        fontWeight: 700,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
      },
    },
    headCells: {
      style: {
        paddingLeft: "20px",
        paddingRight: "20px",
      },
    },
    rows: {
      style: {
        minHeight: "58px",
        borderBottom: "1px solid #edf2ef",
        color: "#253d36",
        fontSize: "0.9rem",
        transition: "background-color 120ms ease",
      },
      highlightOnHoverStyle: {
        backgroundColor: "#f5faf7",
        cursor: "default",
      },
    },
    cells: {
      style: {
        paddingLeft: "20px",
        paddingRight: "20px",
      },
    },
    pagination: {
      style: {
        minHeight: "64px",
        borderTop: "1px solid #edf2ef",
        color: "#668079",
        fontSize: "0.8rem",
      },
    },
  };

  return (
    <main className="db-browser">
      <header className="db-browser__header">
        <div>
          <Link className="db-browser__home" to="/">
            Return to homepage
          </Link>
          <p className="db-browser__eyebrow">Data workspace</p>
          <h1>Hospital records</h1>
          <p className="db-browser__intro">
            Browse and search the connected database without leaving this view.
          </p>
        </div>
        <div className="db-browser__badge">
          <span className="db-browser__badge-dot" />
          Database Online
        </div>
      </header>

      <section className="db-browser__panel" aria-label="Database browser">
        <div className="db-browser__toolbar">
          <div className="db-browser__field db-browser__field--table">
            <label htmlFor="table-select">Table</label>
            <select
              id="table-select"
              value={selectedTable}
              onChange={handleTableChange}
              disabled={schema.length === 0}
            >
              {schema.map((table) => (
                <option key={table.name} value={table.name}>
                  {table.name}
                </option>
              ))}
            </select>
          </div>
          <div className="db-browser__field db-browser__field--search">
            <label htmlFor="table-search">Search records</label>
            <div className="db-browser__search">
              <span aria-hidden="true">⌕</span>
              <input
                id="table-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search text columns"
              />
            </div>
          </div>
        </div>

        <div className="db-browser__table-heading">
          <div>
            <h2>{selectedTable || "No table selected"}</h2>
            <p>
              {selectedTableSchema?.purpose ||
                "Select a table to view its records."}
            </p>
          </div>
          <span className="db-browser__count">
            {totalRows.toLocaleString()}{" "}
            {totalRows === 1 ? "record" : "records"}
          </span>
        </div>

        {error && (
          <p className="db-browser__error" role="alert">
            {error}
          </p>
        )}
        {schema.length === 0 && !error && (
          <p className="db-browser__empty">No public tables were found.</p>
        )}
        <DataTable
          columns={columns}
          data={dbData}
          customStyles={tableStyles}
          noDataComponent="No records match this view."
          pagination
          paginationServer
          paginationTotalRows={totalRows}
          paginationPerPage={pageSize}
          onChangePage={setPage}
          onChangeRowsPerPage={handleRowsPerPageChange}
          onSort={handleSort}
          sortServer
          progressPending={loading}
          progressComponent={
            <div className="db-browser__loading">Loading records…</div>
          }
        />
      </section>
    </main>
  );
}

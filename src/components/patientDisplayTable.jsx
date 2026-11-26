// Table component
export const PatientDisplayTable = ({
  sourceTable,
  layoutArray,
  compositeKey,
}) => {
  return (
    <div
      style={{
        maxHeight: "400px",
        width: "auto",
        overflow: "auto",
        scrollbarWidth: "thin",
        scrollbarColor: "#888 #5c5c5c",
      }}
    >
      <table>
        <thead>
          <tr>
            {layoutArray.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sourceTable.map((patient) => (
            <tr
              key={
                compositeKey
                  ? compositeKey
                      .split(" + ")
                      .map((k) => patient[k])
                      .join(" + ")
                  : patient.Patient_ID
              }
            >
              {layoutArray.map((header) => (
                <td key={header}>{patient[header]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

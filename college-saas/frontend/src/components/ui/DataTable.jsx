import LocalizedText from "./LocalizedText";
import TableActions from "./TableActions";
import React from "react";

/**
 * columns: [{ key, label, render?(row) }]
 * rows: array of data objects
 */
const DataTable = ({ columns, rows, loading, error, emptyMessage = "No records found.", rowClassName }) => {
  if (loading) {
    return (
      <div className="loading-state">
        <span className="spinner" />
        <p><LocalizedText>Loading...</LocalizedText></p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-state">
        <p><LocalizedText>{error}</LocalizedText></p>
      </div>
    );
  }

  if (!rows || rows.length === 0) {
    return (
      <div className="empty-state">
        <h4><LocalizedText>Nothing here yet</LocalizedText></h4>
        <p><LocalizedText>{emptyMessage}</LocalizedText></p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col"><LocalizedText>{col.label}</LocalizedText></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row._id || row.id} className={rowClassName?.(row)}>
              {columns.map((col) => (
                <td key={col.key}>{["actions","action","Actions"].includes(col.key) ? <TableActions>{col.render ? col.render(row) : null}</TableActions> : col.render ? col.render(row) : row[col.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default DataTable;

import React from "react";
import TableActions from "./TableActions";
import LocalizedText from "./LocalizedText";
export default function RowActions({ onEdit, actions = [] }) {
  return <TableActions>
    {onEdit && <button type="button" className="btn btn-secondary" onClick={onEdit}><LocalizedText>Edit</LocalizedText></button>}
    {actions.map(action => <button key={action.label} type="button" className={action.danger ? "danger-action" : "btn btn-secondary"} data-confirmation-handled={action.confirmationHandled || undefined} onClick={action.run}><LocalizedText>{action.label}</LocalizedText></button>)}
  </TableActions>;
}

import React, { createContext, useCallback, useContext, useState } from "react";

import LocalizedText, {useLanguage} from "../components/ui/LocalizedText";

const ToastContext = createContext(null);

import {localizeApiError} from "../utils/language";

let idCounter = 0;

export const ToastProvider = ({ children }) => {
  const language=useLanguage();
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = "info") => {
      const id = ++idCounter;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => removeToast(id), 4000);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            {t.type==="error" ? localizeApiError(t.message,language) : <LocalizedText>{t.message}</LocalizedText>}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);

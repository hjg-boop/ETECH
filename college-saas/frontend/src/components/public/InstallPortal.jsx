import LocalizedText from "../ui/LocalizedText";
import React, { createContext, useContext, useEffect, useState } from "react";
import Modal from "../ui/Modal";

const InstallContext = createContext(null);
const installed = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

export function InstallPortalProvider({ children }) {
  const [prompt, setPrompt] = useState(null);
  const [done, setDone] = useState(installed);
  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault();
      setPrompt(event);
    };
    const onInstalled = () => { setDone(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return <InstallContext.Provider value={{ prompt, setPrompt, done, setDone }}>{children}</InstallContext.Provider>;
}

export default function InstallPortal() {
  const install = useContext(InstallContext);
  const [help, setHelp] = useState(false);
  if (!install || install.done) return null;

  async function open() {
    if (!install.prompt) return setHelp(true);
    try {
      await install.prompt.prompt();
      if ((await install.prompt.userChoice).outcome === "accepted") install.setDone(true);
    } catch {
      setHelp(true);
    } finally {
      install.setPrompt(null);
    }
  }

  return <>
    <button type="button" className="btn btn-ghost btn-sm" onClick={open}><LocalizedText>Install portal</LocalizedText></button>
    {help && <Modal title="Install Campus Cloud" onClose={() => setHelp(false)}>
      <p><strong>iPhone or iPad:</strong> Open this college portal in Safari. Tap Share, then Add to Home Screen.</p>
      <p><strong>Android:</strong> Open this college portal in Chrome. Open the browser menu, then choose Install app or Add to Home screen.</p>
    </Modal>}
  </>;
}

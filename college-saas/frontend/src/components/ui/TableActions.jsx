import React, { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { createPortal } from "react-dom";
import { useLanguage } from "./LocalizedText";
import { tr } from "../../utils/language";
import "../../styles/table-actions.css";

const label = value => typeof value === "string" || typeof value === "number" ? String(value) : isValidElement(value) ? label(value.props.children) : Array.isArray(value) ? value.map(label).join(" ") : "";
const accessibleLabel = item => String(item.props["aria-label"] || item.props.title || label(item.props.children)).trim();
const destructive = item => Boolean(item.props["data-danger"] || /\b(delete|remove|undo)\b|తొలగించ|రద్దు చేయి/i.test(accessibleLabel(item)) || /\b(?:btn-danger|danger-action)\b/.test(item.props.className||""));
const isEdit = item => item.props["data-action"]==="edit" || /^(edit\b|సవరించ)/i.test(accessibleLabel(item));
function flatten(children) {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement(child)) return typeof child === "string" && !child.trim() ? [] : [child];
    if (child.type === React.Fragment || (["div", "span"].includes(child.type) && !child.props.role && !child.props.onClick)) return flatten(child.props.children);
    return [child];
  });
}
const movable = item => isValidElement(item) && ["button","a",Link,NavLink].includes(item.type) &&
  !(item.type==="button" && (item.props.type==="submit" || item.props.form || item.props.type==="reset"));
export default function TableActions({ children }) {
  const language = useLanguage();
  const popupId = useId();
  const trigger = useRef(null), popup = useRef(null);
  const [position, setPosition] = useState(null);
  const leaves = flatten(children);
  // Custom controls, submit buttons, status text and nested row-action components
  // keep their original rendering and form context. Only movable commands enter the popup.
  const items = leaves.filter(movable), other = leaves.filter(item=>!movable(item));
  const edit = items.find(isEdit);
  const primary = items.filter(item=>item===edit||item.props["data-primary"]);
  const remaining = items.filter(item=>!primary.includes(item));
  const secondary = remaining.sort((a,b)=>Number(destructive(a))-Number(destructive(b)));
  const useMenu = Boolean(secondary.length>1 || secondary.some(destructive) || (primary.length && secondary.length));
  const close = () => setPosition(null);
  const measure = () => {
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return null;
    const height = Math.min(360, secondary.length * 48 + 16);
    return { top: Math.max(8, Math.min(box.bottom + 4, window.innerHeight - height - 8)), left: Math.max(8, Math.min(box.right - 220, window.innerWidth - 228)) };
  };
  useEffect(() => {
    if (!position) return;
    const outside = event => { if (!trigger.current?.contains(event.target) && !popup.current?.contains(event.target)) close(); };
    const keyboard = event => {
      if (event.key === "Escape") { event.preventDefault(); close(); trigger.current?.focus(); }
      if (!popup.current?.contains(document.activeElement)) return;
      const entries=[...popup.current.querySelectorAll("button:not(:disabled),a[href]")];
      if (!entries.length) return;
      const index=entries.indexOf(document.activeElement);
      const next=event.key==="ArrowDown"?(index+1)%entries.length:event.key==="ArrowUp"?(index+entries.length-1)%entries.length:event.key==="Home"?0:event.key==="End"?entries.length-1:-1;
      if(next>=0){event.preventDefault();entries[next].focus();}
      if(event.key==="Tab" && ((event.shiftKey&&index===0)||(!event.shiftKey&&index===entries.length-1))){close();trigger.current?.focus();}
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keyboard);
    const reposition = () => setPosition(measure());
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    popup.current?.querySelector("button:not(:disabled),a[href]")?.focus({ preventScroll: true });
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", keyboard); window.removeEventListener("resize", reposition); window.removeEventListener("scroll", reposition, true); };
  }, [Boolean(position)]);
  const action = (element, index, inMenu=false) => {
    const danger=destructive(element), name=accessibleLabel(element);
    const content=typeof element.props.children==="string"?tr(element.props.children,language):element.props.children;
    const iconOnly=!/[\p{L}\p{N}]/u.test(label(element.props.children));
    return cloneElement(element, {
      key: element.key || index,
      ...(element.type === "button" ? { type: element.props.type || "button" } : {}),
      ...(element.props["aria-label"]?{"aria-label":tr(element.props["aria-label"],language)}:{}),
      className: `${element.props.className || ""} ${danger ? "danger-action" : ""}`,
      onClick: event => {
        if (danger && !element.props["data-confirmation-handled"] && !window.confirm(tr("Confirm deletion? This action cannot be undone.", language))) { event.preventDefault(); return; }
        close(); element.props.onClick?.(event);
      },
    }, inMenu&&iconOnly&&name?tr(element.props.title||name,language):content);
  };
  if(!items.length)return <>{children}</>;
  return <div className="table-actions">{other}
    {primary.map((item,i)=>action(item,i))}
    {!useMenu&&secondary.map((item,i)=>action(item,i))}
    {useMenu&&<button ref={trigger} type="button" className="btn btn-secondary action-trigger" aria-label={tr("More actions", language)} aria-expanded={Boolean(position)} aria-controls={position?popupId:undefined} onClick={() => {
      if (position) return close();
      setPosition(measure());
    }}>•••</button>}
    {position && useMenu && createPortal(<div id={popupId} ref={popup} className="table-action-popup" role="group" aria-label={tr("More actions", language)} style={position}>{secondary.map((item,i)=>action(item,i,true))}</div>, document.body)}
  </div>;
}

import React,{useSyncExternalStore} from "react";
import {tr,formatMessage} from "../../utils/language";
const subscribe=fn=>{window.addEventListener("campus-language",fn);window.addEventListener("storage",fn);return()=>{window.removeEventListener("campus-language",fn);window.removeEventListener("storage",fn);};};
export function useLanguage(){
 return useSyncExternalStore(subscribe,()=>localStorage.getItem("cp_language")||"en",()=>"en");
}
export default function LocalizedText({children, message, values}){
 const language=useLanguage();
 return message !== undefined ? formatMessage(message,values,language) : tr(children,language);
}

export const translate = text => tr(text, typeof localStorage === "undefined" ? "en" : localStorage.getItem("cp_language") || "en");

export const translateMessage = (message, values) => formatMessage(message,values,typeof localStorage === "undefined" ? "en" : localStorage.getItem("cp_language") || "en");

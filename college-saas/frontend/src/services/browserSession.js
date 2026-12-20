import axios from 'axios';
const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
let pending;
function csrf() {
  if (!pending) pending=axios.get(apiUrl+'/session/csrf',{withCredentials:true,headers:{'X-ETECH-Browser':'1'}})
    .then(r=>r.data.csrf).finally(()=>{pending=null;});
  return pending;
}
export const MISSING_API_MESSAGE = "This feature is unavailable on the current server. Refresh the portal or ask your administrator to update the frontend and API.";
export function normalizeApiError(error) {
  const response=error?.response;
  if(response?.status===404 && (response.data?.code==="ROUTE_NOT_FOUND" || response.data?.message==="Route not found")) {
    response.data={...response.data,message:MISSING_API_MESSAGE};
    error.message=MISSING_API_MESSAGE;
    window.dispatchEvent(new Event("campus-api-missing-route"));
  }
  return error;
}
export function configureBrowserSession(client) {
  client.defaults.withCredentials=true;
  client.interceptors.response.use(response=>response,error=>Promise.reject(normalizeApiError(error)));
  client.interceptors.request.use(async config=>{
    config.headers['X-ETECH-Browser']='1';
    if(!['get','head','options'].includes(config.method.toLowerCase())) config.headers['X-CSRF-Token']=await csrf();
    return config;
  });
}

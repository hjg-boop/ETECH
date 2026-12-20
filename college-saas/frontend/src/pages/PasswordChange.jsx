import React,{useState} from "react";
import api from "../services/api";
import {useAuth} from "../context/AuthContext";
import {useNavigate} from "react-router-dom";
export default function PasswordChange(){
 const [currentPassword,setCurrent]=useState(""),[newPassword,setNew]=useState(""),[error,setError]=useState("");
 const {logout}=useAuth(), navigate=useNavigate();
 return <main className="loading-state"><form className="card" onSubmit={async e=>{
  e.preventDefault();try {await api.put("/auth/change-password",{currentPassword,newPassword});await logout();navigate("/login",{replace:true});}
  catch(err){setError(err.response?.data?.message||"Password change failed");}
 }}><h2>Change password</h2><label>Current password<input type="password" autoComplete="current-password" required value={currentPassword} onChange={e=>setCurrent(e.target.value)}/></label>
 <label>New password<input type="password" autoComplete="new-password" minLength={12} required value={newPassword} onChange={e=>setNew(e.target.value)}/></label>
 {error&&<p role="alert">{error}</p>}<button className="btn btn-primary">Update password</button></form></main>;
}

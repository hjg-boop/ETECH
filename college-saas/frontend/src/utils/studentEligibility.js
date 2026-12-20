// Profile data is read from /auth/me; this is UI visibility only. The API
// independently checks the current tenant's allocation and service flag.
export function studentCanUse(profile, service) {
  if(service === "hostel") return profile?.residence === "hosteller" || Number(profile?._count?.hostelOccupancies || 0) > 0;
  if(service === "transport") return profile?.usesCollegeBus === true;
  return true;
}
export const studentServiceForPath = path => ({"/student/hostel":"hostel","/student/bus":"transport"}[path]);

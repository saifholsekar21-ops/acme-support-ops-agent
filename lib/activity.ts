const STORAGE_KEY="acme_activity_session";

// A session identifier is scoped to this browser tab and contains no user data.
export function getActivitySessionId():string {
  let id=sessionStorage.getItem(STORAGE_KEY);
  if(!id){id=crypto.randomUUID();sessionStorage.setItem(STORAGE_KEY,id);}
  return id;
}

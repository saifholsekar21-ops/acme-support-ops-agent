const dateFormatter=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short"});
export const formatDateTime=(value:string)=>dateFormatter.format(new Date(value));
export const formatLabel=(value:string)=>value.replaceAll("_"," ").replace(/\\b\\w/g,x=>x.toUpperCase());

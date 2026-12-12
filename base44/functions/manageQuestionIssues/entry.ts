import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
const json=(d:unknown,s=200)=>Response.json(d,{status:s}); const clean=(v:unknown,m:number)=>String(v??"").trim().slice(0,m);
export default async function(req:Request):Promise<Response>{
 if(req.method!=="POST") return json({ok:false,error:"method_not_allowed"},405);
 try{const base44=createClientFromRequest(req);let u:any;try{u=await base44.auth.me();}catch{return json({ok:false,error:"unauthenticated"},401);}if(u?.role!=="admin")return json({ok:false,error:"forbidden"},403);
 const b:any=await req.json().catch(()=>({})); if((b.action||"list")==="list"){const rows=await base44.asServiceRole.entities.QuestionIssueReport.list("-created_date",300);return json({ok:true,reports:Array.isArray(rows)?rows:[]});}
 if(b.action==="update"){const id=clean(b.id,100),status=["pending","review","resolved","rejected"].includes(b.status)?b.status:"";if(!id||!status)return json({ok:false,error:"validation_error"},400);const patch:any={status,admin_note:clean(b.admin_note,1500)};if(["resolved","rejected"].includes(status)){patch.resolved_at=new Date().toISOString();patch.resolved_by=String(u.email||u.id);}await base44.asServiceRole.entities.QuestionIssueReport.update(id,patch);return json({ok:true});}
 return json({ok:false,error:"invalid_action"},400);
 }catch{return json({ok:false,error:"internal_error"},500);}
}

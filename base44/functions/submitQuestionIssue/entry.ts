import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
const json=(d:unknown,s=200)=>Response.json(d,{status:s}); const clean=(v:unknown,m:number)=>String(v??"").trim().slice(0,m);
export default async function(req:Request):Promise<Response>{
 if(req.method!=="POST") return json({ok:false,error:"method_not_allowed"},405);
 try{ const base44=createClientFromRequest(req); const b:any=await req.json().catch(()=>({})); let u:any=null; try{u=await base44.auth.me();}catch{}
 const question=clean(b.question_code,180), game=clean(b.game_type,80), desc=clean(b.description,1500);
 const diff=["beginner","intermediate","advanced"].includes(b.difficulty)?b.difficulty:"unknown";
 const reason=["wrong_answer","translation","audio","typo","duplicate","other"].includes(b.reason_type)?b.reason_type:"other";
 if(question.length<2||game.length<2||desc.length<3) return json({ok:false,error:"validation_error"},400);
 const saved=await base44.asServiceRole.entities.QuestionIssueReport.create({question_code:question,game_type:game,difficulty:diff,reason_type:reason,description:desc,page_path:clean(b.page_path,200),reporter_user_id:u?.id?String(u.id):"",reporter_email:clean(u?.email,160),status:"pending",admin_note:"",schema_version:1});
 return json({ok:true,id:saved?.id||null}); }catch{return json({ok:false,error:"internal_error"},500);}
}

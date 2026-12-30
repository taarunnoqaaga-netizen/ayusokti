const SUPABASE_URL="https://tguzbulfnppqfwrqxgpg.supabase.co";
const PUBLISHABLE_KEY="sb_publishable_lnOkdYp5h8YLmQMnWfxsPw_J1eEYI2E";
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");res.setHeader("Content-Type","application/json; charset=utf-8");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
 try{
  const token=String(req.body?.token??"").trim();if(!token)return res.status(400).json({error:"Verification token is required"});
  const upstream=await fetch(SUPABASE_URL+"/functions/v1/admin-api",{method:"POST",headers:{"Content-Type":"application/json","apikey":PUBLISHABLE_KEY,"Authorization":"Bearer "+PUBLISHABLE_KEY,"Accept":"application/json"},body:JSON.stringify({action:"public.product.verify.link",token}),signal:AbortSignal.timeout(12000)});
  const text=await upstream.text();let data;try{data=text?JSON.parse(text):{};}catch{data={error:"Verification service returned an invalid response"};}
  return res.status(upstream.ok?200:upstream.status).json(data);
 }catch(error){console.error("Verification link check failed:",error);return res.status(502).json({error:"Verification service is temporarily unavailable"});}
}
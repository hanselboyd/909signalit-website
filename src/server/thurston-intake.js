import { createHash, timingSafeEqual } from "node:crypto";

// Dedicated notification credential. Never log provider payloads or customer data.
export async function notifyThurstonConsultation(data, leadId) {
  const key = process.env.TH_NOTIFICATION_RESEND_KEY?.trim();
  if (!key) return 'resend-not-configured';
  const body = {
    from: 'Thurston Hans <concierge@thurstonhans.com>',
    to: ['hanselboyd@gmail.com'],
    reply_to: data.email,
    subject: 'Thurston Hans consultation — '+data.serviceType,
    text: ['New consultation enquiry — Thurston Hans','CRM reference: '+leadId,'Name: '+data.fullName,'Email: '+data.email,'Phone: '+(data.phone||'Not provided'),'Area: '+(data.locality||'Not provided'),'Service: '+data.serviceType,'Details:',data.details,'Website enquiry only; no appointment is confirmed.'].join('\n')
  };
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method:'POST', redirect:'manual', signal:AbortSignal.timeout(5000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','User-Agent':'ThurstonHans-Railway/1.0','Idempotency-Key':'th-railway-consultation/'+data.requestId},
      body:JSON.stringify(body)
    });
    if (!response.ok) return 'resend-http-'+response.status;
    const receipt=await response.json();
    return typeof receipt?.id==='string' && receipt.id?'resend-accepted':'resend-invalid-response';
  } catch { return 'resend-fetch-failed'; }
}

export function registerThurstonIntake(app,prisma) {
  const services = new Set(['PC or Mac service','Rural property connectivity','Home network / Wi-Fi','Small-business IT','Fine art & printing services','Marketing & brand services','Book publishing & author services','Other technology enquiry','Microsoft 365 / email support','Remote IT support','POS / retail technology','SignalScan PC health check','Malware / security review','Backup / data recovery assessment']);
  const areas = new Set(['','Lonsdale','Hot Springs','Hot Springs Village','Lake Hamilton','Benton','Bryant','Other / nearby']);
  const digest = value => createHash('sha256').update(value).digest();
  const path = '/api/integrations/thurston-hans/consultations';
  app.post(path, async (req,res) => {
    res.set('Cache-Control','no-store');
    const secret = process.env.TH_INTAKE_SECRET;
    if (!secret || secret.length < 32) return res.status(503).json({ok:false});
    const auth = req.get('authorization') || '';
    if (!timingSafeEqual(digest(auth),digest('Bearer '+secret))) return res.status(401).json({ok:false});
    if (!req.is('application/json')) return res.status(415).json({ok:false});
    const b=req.body;
    if (!b || typeof b !== 'object' || Array.isArray(b)) return res.status(400).json({ok:false});
    const limits={requestId:36,fullName:90,email:120,phone:30,locality:50,serviceType:80,details:1200};
    const data={};
    for (const [key,max] of Object.entries(limits)) {
      if(typeof b[key]!=='string' || b[key].trim().length>max) return res.status(400).json({ok:false});
      data[key]=b[key].trim();
    }
    data.requestId=data.requestId.toLowerCase();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(data.requestId) || !data.fullName || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(data.email) || !areas.has(data.locality) || !services.has(data.serviceType) || data.details.length<12) return res.status(400).json({ok:false});
    const prefix='Thurston Hans consultation / '+data.requestId+' / ';
    const source=prefix+digest(JSON.stringify(data)).toString('hex');
    try {
      const result=await prisma.$transaction(async tx=>{
        await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(hashtextextended(${data.requestId}, 0))`;
        const existing=await tx.lead.findFirst({where:{source:{startsWith:prefix}},select:{id:true,source:true}});
        if(existing) return existing.source===source?{ok:true,created:false,leadId:existing.id}:{ok:false,conflict:true};
        const lead=await tx.lead.create({data:{name:data.fullName,phone:data.phone,email:data.email,city:data.locality,customerType:'Other',serviceRequested:data.serviceType,urgency:'Normal',preferredContact:data.phone?'Call':'Email',message:data.details,source,status:'New Lead',notes:'Thurston Hans website consultation; appointment not confirmed.'},select:{id:true}});
        return {ok:true,created:true,leadId:lead.id};
      },{timeout:7000});
      if(result.conflict) return res.status(409).json({ok:false});
      // Opt-in for the new website transport; legacy clients retain their existing behavior.
      if (b.notificationViaRailway===true) {
        result.notification=result.created?await notifyThurstonConsultation(data,result.leadId):'duplicate-not-repeated';
        if (result.created && result.notification!=='resend-accepted') console.warn('Thurston Hans notification failed: '+result.notification);
      }
      return res.status(result.created?201:200).json(result);
    } catch {
      console.error('Thurston Hans intake persistence failed');
      return res.status(503).json({ok:false});
    }
  });
}

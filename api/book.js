const {zone,parseSlot,busy,overlaps,eventId,calendarClient}=require('../lib/calendar-utils');
const mail=require('../lib/sign-mail');
const {notifyLead}=require('../lib/lead-mail');

// Google refuses attendee invites and Meet links from a service account without domain-wide delegation
// (403 forbiddenForServiceAccounts / 400 invalid conference type). Those bookings still go on the calendar,
// without the invite, and the visitor is confirmed by email instead.
const inviteRefused=err=>[400,403].includes(Number(err?.code));
const reason=err=>err?.errors?.[0]?.reason||err?.response?.data?.error?.errors?.[0]?.reason||'';
const logFailure=(label,err)=>console.error(label,err?.code||'calendar_unavailable',reason(err),String(err?.message||'').slice(0,300));

function when(start,end){
  const tz=zone(),fmt=o=>new Intl.DateTimeFormat('en-US',{timeZone:tz,...o});
  return `${fmt({weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(start)}, ${fmt({hour:'numeric',minute:'2-digit'}).format(start)} to ${fmt({hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(end)}`;
}

module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const input=req.body;
  if(!input||typeof input!=='object')return res.status(400).json({error:'Please provide your booking details.'});
  const {name,email,company='',notes='',date,time}=input;
  if(typeof name!=='string'||!name.trim()||name.length>160||typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof company!=='string'||company.length>200||typeof notes!=='string'||notes.length>4000)return res.status(400).json({error:'Please check your name, email, and message length.'});
  let slot,event,invited=true;
  try{
    slot=parseSlot(date,time);
    if(!slot)return res.status(400).json({error:'Choose a future weekday slot between 9 AM and 4 PM, with at least one hour’s notice.'});
    const calendar=calendarClient(),calendarId=process.env.GOOGLE_CALENDAR_ID;
    const availability=await calendar.freebusy.query({requestBody:{timeMin:slot.start.toISOString(),timeMax:slot.end.toISOString(),items:[{id:calendarId}]}});
    if(overlaps(slot,busy(calendarId,availability)))return res.status(409).json({error:'This time is no longer available. Please choose another slot.'});
    const id=eventId(slot.start);
    const base={
      id,summary:`Social Gear AI — ${name.trim()}`,
      description:`Booked via Social Gear AI\nName: ${name.trim()}\nEmail: ${email}\nCompany: ${company}\nNotes: ${notes}`,
      start:{dateTime:slot.start.toISOString(),timeZone:zone()},end:{dateTime:slot.end.toISOString(),timeZone:zone()},
      reminders:{useDefault:true}
    };
    try{
      event=await calendar.events.insert({calendarId,requestBody:{...base,attendees:[{email}],conferenceData:{createRequest:{requestId:id,conferenceSolutionKey:{type:'hangoutsMeet'}}}},conferenceDataVersion:1,sendUpdates:'all'});
    }catch(err){
      if(!inviteRefused(err))throw err;
      logFailure('Booking invite refused, saving without attendee:',err);
      invited=false;
      event=await calendar.events.insert({calendarId,requestBody:{...base,description:`${base.description}\n\nNo calendar invite was sent to the visitor. Send one from Google Calendar.`},sendUpdates:'none'});
    }
  }catch(err){
    if(Number(err.code)===409)return res.status(409).json({error:'This slot has already been reserved. Please select another time.'});
    logFailure('Booking request failed:',err);
    return res.status(503).json({error:'We could not confirm your booking. Please contact us before trying again.'});
  }

  const slotText=when(slot.start,slot.end);
  let confirmation=invited?'invite':'none';
  if(!invited){
    try{
      await mail.sendMail({to:[email],replyTo:mail.sender(),subject:'Your call with Social Gear AI is booked',text:[
        `Hi ${name.trim()},`,'',
        `Your call with Social Gear AI is booked for ${slotText}.`,'',
        'We will send the video link before the call. If you need to change the time, reply to this email.','',
        'Social Gear AI'
      ].join('\n')});
      confirmation='email';
    }catch(err){console.error('Booking confirmation email failed:',String(err?.message||'').slice(0,300));}
  }
  await notifyLead({
    subject:`New booking: ${name.trim()}, ${slotText}`,replyTo:email,
    heading:invited?'A call was booked on social-gear.com. Google sent the calendar invite.':'A call was booked on social-gear.com. Google did not send a calendar invite: send one with a video link from Google Calendar.',
    fields:[['When',slotText],['Name',name.trim()],['Email',email],['Company',company],['Visitor confirmed by',{invite:'calendar invite',email:'email',none:'nothing yet, contact them'}[confirmation]]],
    sections:[['Notes',notes]]
  });
  return res.status(200).json({success:true,eventId:event.data.id,start:event.data.start.dateTime,end:event.data.end.dateTime,meetLink:event.data.hangoutLink||null,timeZone:zone(),confirmation});
};

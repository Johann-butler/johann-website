/* JOHANN_CALENDAR_CHAT_V1: deterministic, owner-only, no AI calls, no background polling. */
(()=>{'use strict';
 const clean=(v,n=700)=>String(v??'').replace(/[\p{Cc}\p{Cf}]/gu,' ').slice(0,n);
 const fold=v=>String(v||'').toLocaleLowerCase('de-DE').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ß','ss');
 const dayOf=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ms));
 const timeOf=ms=>new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit'}).format(new Date(ms));
 const nextDay=day=>new Date(Date.parse(day+'T12:00:00Z')+86400000).toISOString().slice(0,10);
 const intent=q=>/(?:\btermin\w*\b|\bkalender\b|physio|kundentermin|abhol|geige|(?:was|welche).{0,30}(?:heute|morgen).{0,25}(?:ansteht|ansteht|steht|an\b|vor\b)|was steht.{0,35}an\b|was habe ich (?:heute|morgen) vor)/i.test(q);
 function format(result,question,at=Date.now()){
  const q=fold(question),s=result?.snapshot;
  if(/\b(?:anlegen|eintragen|loschen|absagen|verschieben|erstellen)\b|\btrag\b|\bbuche\b/.test(q))return 'Meine Kalenderanbindung liest Termine. Ich lege hier noch keine Termine an und ändere nichts. Bitte trage die Änderung direkt in Google Kalender ein.';
  if(!s)return clean(result?.reason||'Noch kein aktueller Kalenderstand von Asgard vorhanden. Bitte Asgard und die Kalenderkopplung prüfen.');
  if(!Number.isSafeInteger(s.observed_at)||s.observed_at>at+60000||at-s.observed_at>600000)return 'Der Kalenderstand ist nicht mehr aktuell bestätigt. Asgard muss laufen und eine frische Google-Abfrage übertragen. Ich behaupte deshalb nicht, dass du keine Termine hast.';
  if(s.state!=='ok')return 'Johann kann deinen Kalender gerade nicht aktuell bestätigen. '+clean(s.reason||'Bitte Google-Kopplung und Asgard prüfen.',240);
  if(!Array.isArray(s.events)||s.events.length>40)return 'Die Kalenderantwort ist unvollständig. Bitte erneut versuchen.';
  const today=dayOf(at),tomorrow=nextDay(today);
  const explicitDate=/\b(?:heute|morgen)\b/.test(q);
  if(/\b(?:ubermorgen|woche|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b|\d{1,2}\.\d{1,2}/.test(q))return 'Diese erste Kalenderabfrage umfasst heute und morgen. Frag zum Beispiel „Was steht morgen an?“ oder „Wann ist mein nächster Termin?“ Innerhalb dieses Ausschnitts suche ich auch nach Namen und Terminarten.';
  const preparation=/vorbereit|mitbring|unterlagen|notiz|beschreibung/.test(q);
  const next=/nachst|als nachstes|wann/.test(q)||preparation;
  const wanted=/\bmorgen\b/.test(q)?tomorrow:today;
  if(wanted<s.window_start||wanted>=s.window_end)return 'Der übermittelte Kalenderausschnitt passt nicht zum angefragten Tag. Bitte eine neue Synchronisierung von Asgard abwarten.';
  let items=s.events.filter(e=>e&&typeof e.title==='string'&&typeof e.day==='string'&&typeof e.all_day==='boolean');
  items=items.filter(e=>e.all_day||Number.isSafeInteger(e.starts_at)&&Number.isSafeInteger(e.ends_at));
  const stop=new Set('was wann wie wo wer welche welchen welcher welches habe hab hat haben ich mein meine meinen meiner mir mich muss mussen soll sollte bitte zeig zeigen sag sage steht stehen ansteht heute morgen nachster nachste nachstes nachsten als vor an denn alles ist sind fur zur zum der die das den dem des ein eine einen einem und oder bei von um mit auf alle termine termin kalender vorbereiten vorbereitung unterlagen brauche brauch brauchen mitbringen notizen notiz beschreibung'.split(' '));
  const filters=(q.match(/[a-z]{3,}/g)||[]).filter(t=>!stop.has(t)).map(t=>t.startsWith('physio')?'physio':t.startsWith('kunden')?'kunden':t.startsWith('abhol')?'abhol':t);
  for(const f of filters)items=items.filter(e=>fold(e.title+' '+e.note+' '+e.location).includes(f));
  if(next&&!explicitDate)items=items.filter(e=>!e.all_day&&e.starts_at>=at);
  else items=items.filter(e=>e.day===wanted);
  items.sort((a,b)=>a.day.localeCompare(b.day)||(a.all_day===b.all_day?(a.all_day?0:a.starts_at-b.starts_at):a.all_day?-1:1));
  const label=next&&!explicitDate?'Nächster passender Termin innerhalb von heute und morgen':(wanted===today?'Heute':'Morgen');
  if(!items.length)return (s.truncated?'Der Kalenderausschnitt ist unvollständig. Darin ist kein passender Termin enthalten.':'Im bestätigten Ausschnitt für '+(next&&!explicitDate?'heute und morgen':label.toLowerCase())+' finde ich keinen passenden Termin.')+'\nStand der Google-Abfrage: '+timeOf(s.observed_at)+' Uhr.';
  if(next&&!explicitDate)items=items.slice(0,1);
  const lines=items.slice(0,30).map(e=>{
   const day=e.day===today?'Heute':e.day===tomorrow?'Morgen':e.day;
   const clock=e.all_day?'Ganztägig':timeOf(e.starts_at)+'–'+timeOf(e.ends_at)+' Uhr';
   let text=day+' · '+clock+' · '+clean(e.title,160);
   if(e.location)text+='\nOrt: '+clean(e.location,120);
   if(e.note)text+='\nTerminnotiz: '+clean(e.note,240);
   else if(preparation)text+='\nKeine Beschreibung oder Vorbereitung im Kalender hinterlegt. Ich ergänze keine erfundenen Anforderungen.';
   return text;
  });
  return label+':\n\n'+lines.join('\n\n')+(s.truncated||items.length>30?'\n\nAchtung: Ausschnitt oder Anzeige unvollständig; weitere Termine oder Details können fehlen.':'')+'\n\nStand der Google-Abfrage: '+timeOf(s.observed_at)+' Uhr. Gelesen aus deinem Hauptkalender; nichts geändert.';
 }
 async function ask(question){
  if(typeof window.johannCalendarCall!=='function')return {reply:'Die Kalenderfunktion ist noch nicht vollständig in dieser Website geladen. Bitte Johann aktualisieren und mit deinem Owner-Konto anmelden.',private:true};
  try{
   const data=await window.johannCalendarCall({action:'owner_calendar_read'});
   return {reply:format(data,question),private:true};
  }catch(e){return {reply:clean(e.message||'Die Kalenderabfrage ist fehlgeschlagen. Es wird keine KI-Ersatzantwort mit erfundenen Terminen erzeugt.',450),private:true};}
 }
 window.JohannCalendar={ask,intent,format};
 window.addEventListener('johann-auth-state',()=>{if(!window.johannStudioIsOwner?.())document.querySelectorAll('[data-johann-private]').forEach(node=>node.remove());});
})();
